import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { asPrisma, PrismaUnitOfWork } from '../../database/unit-of-work';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import { assertEnum, DEAL_STATUSES } from '../../shared/domain/enum-guards';
import { Weight } from '../../shared/domain/weight.vo';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { pageOf, skipOf } from '../../shared/application/pagination';
import { CreditService } from '../credit';
import { GuaranteesService } from '../guarantees';
import { InvestorsService } from '../investors';
import { LedgerService } from '../ledger';
import { OutboxWriterImpl } from '../outbox';
import { PricesService } from '../prices';
import { SettingsService } from '../settings';
import { PseudonymService, ShipmentService } from '../shipment';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

type DealRow = {
  id: string;
  shipmentId: string;
  buyerId: string;
  sellerId: string;
  status: string;
  paymentTerms: string;
  lockedPriceCents: bigint;
  lockedWeightKg: bigint;
  buyerLabel: string | null;
  traderLabel: string | null;
  cancelledReason: string | null;
  penaltyCents: bigint;
  createdAt: Date;
};

function halfUpDiv(value: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) return 0n;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const rounded = (abs + divisor / 2n) / divisor;
  return negative ? -rounded : rounded;
}

/** priceCents is per TON; lockedWeightKg is KG. No floats are used. */
function amountFrom(priceCents: bigint, weightKg: bigint): bigint {
  return halfUpDiv(priceCents * weightKg, 1_000n);
}

/** Exact integer-cents label for human-readable notification text. */
function moneyLabel(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = absolute / 100n;
  const fraction = absolute % 100n;
  return `${negative ? '-' : ''}${whole.toLocaleString('en-US')}.${fraction.toString().padStart(2, '0')} ر.س`;
}

@Injectable()
export class DealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly shipments: ShipmentService,
    private readonly prices: PricesService,
    private readonly credit: CreditService,
    private readonly guarantees: GuaranteesService,
    private readonly investors: InvestorsService,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly outbox: OutboxWriterImpl,
    private readonly pseudonym: PseudonymService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** POST /deals/book — atomic first-booking-wins with a row lock. */
  async book(
    input: { shipmentId: string; paymentTerms: 'CASH' | 'CREDIT' },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (!idempotencyKey?.trim()) {
      throw new DomainError('VALIDATION_ERROR', 'Idempotency-Key مطلوب لحجز الشحنة', [
        { path: 'Idempotency-Key' },
      ]);
    }
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ ...input, userId: caller.id }))
      .digest('hex');

    const cached = await this.prisma.idempotencyRecord.findUnique({
      where: { key: idempotencyKey },
    });
    if (cached) {
      if (cached.requestHash !== requestHash) {
        throw new DomainError('IDEMPOTENCY_CONFLICT', 'نفس المفتاح بطلب مختلف');
      }
      return cached.responseJson as Record<string, unknown>;
    }

    // Checks and reads happen before the tx where safe; all writes + the
    // duplicate-booking guard happen inside the tx.
    const shipment = await this.shipments.requireById(input.shipmentId);
    const locked = await this.prices.getLockedPrice(
      shipment.materialId,
      shipment.gradeId,
      new Date(),
    );
    const weight = Weight.fromKg(shipment.expectedWeightKg).kg;
    const amountCents = amountFrom(locked.priceCents, weight);
    const farmer = caller.role === 'FARMER'
      ? await this.prisma.farmer.findUnique({ where: { userId: caller.id }, select: { id: true } })
      : null;

    try {
      const response = await this.unitOfWork.run(async (tx) => {
        const db = asPrisma(tx);
        const existing = await db.deal.findUnique({ where: { shipmentId: input.shipmentId } });
        if (existing) {
          throw new DomainError('SHIPMENT_ALREADY_BOOKED', 'الشحنة محجوزة لطرف آخر');
        }
        const row = await this.shipments.requireBookableIn(tx, input.shipmentId);

        if (input.paymentTerms === 'CREDIT' && caller.role === 'CRUSHER') {
          const check = await this.credit.checkCreditIn(tx, {
            crusherId: caller.id,
            amountCents,
          });
          if (!check.allowed) {
            throw new DomainError(
              check.code ?? 'CREDIT_LIMIT_EXCEEDED',
              check.code === 'CREDIT_ACCOUNT_FROZEN'
                ? 'حساب المجرشة مجمد للتأخر'
                : 'الشراء بالأجل يتجاوز سقف المجرشة',
            );
          }
          await this.credit.consumeIn(tx, caller.id, amountCents);
        }
        if (caller.role === 'FARMER') {
          if (!farmer) {
            throw new DomainError('NO_ACTIVE_GUARANTEE', 'الفلاح ليس لديه كفيل نافذ');
          }
          const check = await this.guarantees.verifyIn(tx, {
            farmerId: farmer.id,
            amountCents,
          });
          if (!check.ok) {
            throw new DomainError(
              check.code ?? 'NO_ACTIVE_GUARANTEE',
              check.code === 'GUARANTEE_CAP_EXCEEDED'
                ? 'الطلب يتجاوز الفرق المتبقي من سقف الكفالة'
                : 'الفلاح ليس لديه كفيل نافذ',
            );
          }
          await this.guarantees.consumeIn(tx, farmer.id, amountCents);
        }

        const now = new Date();
        const hours = await this.settings.getNumber('shipmentExpiryHours');
        const deal = await db.deal.create({
          data: {
            shipmentId: input.shipmentId,
            buyerId: caller.id,
            sellerId: row.traderId,
            status: 'PENDING_APPROVAL',
            paymentTerms: input.paymentTerms,
            lockedPriceCents: locked.priceCents,
            lockedWeightKg: weight,
            buyerLabel: this.pseudonym.buyerLabel(caller.id),
            traderLabel: this.pseudonym.traderLabel(row.traderId),
          },
        });

        // A farmer buying on credit incurs a real, open debt at booking time.
        // It is created before the collector disclosure so the new debt is
        // itemised in the same message, and stays inside this transaction.
        if (caller.role === 'FARMER' && input.paymentTerms === 'CREDIT' && farmer) {
          await db.debt.create({
            data: {
              farmerId: farmer.id,
              originRef: `DEAL-${deal.id}`,
              amountCents,
              paidCents: 0n,
              status: 'OPEN',
            },
          });
        }

        await db.shipment.update({
          where: { id: input.shipmentId },
          data: { status: 'BOOKED' },
        });

        // CON-3: link a consignment listing to its one and only deal.
        const consignment = await db.consignment.findUnique({
          where: { shipmentId: input.shipmentId },
        });
        if (consignment) {
          if (consignment.status !== 'LISTED') {
            throw new DomainError(
              'INVALID_TRANSITION',
              'محصول الأمانة غير معروض للبيع',
            );
          }
          const priorSale = await db.consignmentSale.findUnique({
            where: { consignmentId: consignment.id },
          });
          if (priorSale) {
            throw new DomainError('DUPLICATE_ENTRY', 'تم بيع محصول الأمانة مسبقاً');
          }
          await db.consignmentSale.create({
            data: {
              consignmentId: consignment.id,
              dealId: deal.id,
              amountCents: amountCents,
            },
          });
          await db.consignment.update({
            where: { id: consignment.id },
            data: { status: 'SOLD', priceCents: locked.priceCents, soldAt: now },
          });
          const farmer = await db.farmer.findUnique({
            where: { id: consignment.farmerId },
            select: { userId: true },
          });
          await this.outbox.append(tx, {
            type: EVENTS.consignmentSold,
            payload: {
              consignmentId: consignment.id,
              dealId: deal.id,
              farmerId: farmer?.userId ?? consignment.farmerId,
              amountCents: amountCents.toString(),
            },
          });
        }

        await db.auditEntry.create({
          data: {
            actorId: caller.id,
            actorRole: caller.role,
            entityType: 'Deal',
            entityId: deal.id,
            action: 'deal.booked',
            after: {
              shipmentId: input.shipmentId,
              lockedPriceCents: locked.priceCents.toString(),
              lockedWeightKg: weight.toString(),
            } as never,
          },
        });
        await this.outbox.append(tx, {
          type: EVENTS.shipmentBooked,
          payload: {
            dealId: deal.id,
            shipmentId: input.shipmentId,
            buyerId: caller.id,
            sellerId: row.traderId,
            priceCents: locked.priceCents.toString(),
            weightKg: weight.toString(),
          },
        });

        // A farmer's credit purchase is guaranteed by their milk collector.
        // Tell that collector the exact debts they are now backing, including
        // the guarantee headroom consumed by this very booking.
        if (caller.role === 'FARMER' && input.paymentTerms === 'CREDIT' && farmer) {
          await this.notifyCollectorOnCreditPurchase(tx, {
            farmerId: farmer.id,
            buyerUserId: caller.id,
            dealId: deal.id,
            shipmentId: input.shipmentId,
            amountCents,
          });
        }

        const response = {
          dealId: deal.id,
          shipmentId: input.shipmentId,
          status: deal.status,
          lockedPriceCents: Number(locked.priceCents),
          lockedWeightKg: Number(weight),
          buyerLabel: deal.buyerLabel,
          expiresAt: new Date(now.getTime() + hours * 3_600_000).toISOString(),
        };
        await db.idempotencyRecord.create({
          data: {
            key: idempotencyKey,
            requestHash,
            responseJson: response as never,
          },
        });
        return response;
      });
      return response;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const winner = await this.prisma.idempotencyRecord.findUnique({
          where: { key: idempotencyKey },
        });
        if (winner) {
          if (winner.requestHash !== requestHash) {
            throw new DomainError('IDEMPOTENCY_CONFLICT', 'نفس المفتاح بطلب مختلف');
          }
          return winner.responseJson as Record<string, unknown>;
        }
      }
      throw error;
    }
  }

  /**
   * Collector-facing disclosure for a farmer buying on credit.
   *
   * The collector is identified by Farmer.collectorId (a User id), and the
   * message itemises every open Debt — including the Debt row just created for
   * this credit purchase — plus the guarantee cap/usage and the farmer's
   * balance. `farmerUserId` is intentionally NOT a key understood by the
   * outbox handler, so the debtor's row id is never mistaken for a user id.
   */
  private async notifyCollectorOnCreditPurchase(
    tx: Tx,
    input: {
      farmerId: string;
      buyerUserId: string;
      dealId: string;
      shipmentId: string;
      amountCents: bigint;
    },
  ): Promise<void> {
    const db = asPrisma(tx);
    const farmer = await db.farmer.findUnique({
      where: { id: input.farmerId },
      select: {
        collectorId: true,
        balanceCents: true,
        user: { select: { fullName: true } },
        debts: {
          where: { status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
          orderBy: { createdAt: 'asc' },
          select: { originRef: true, amountCents: true, paidCents: true },
        },
      },
    });
    if (!farmer?.collectorId) return;

    const guarantee = await db.guarantee.findFirst({
      where: { collectorId: farmer.collectorId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      select: { capCents: true, usedCents: true },
    });

    const debtLines = farmer.debts.map(
      (debt) => `${debt.originRef}: ${moneyLabel(debt.amountCents - debt.paidCents)}`,
    );
    const totalDebtCents = farmer.debts.reduce(
      (sum, debt) => sum + (debt.amountCents - debt.paidCents),
      0n,
    );
    const message = [
      `الفلاح ${farmer.user.fullName} اشترى الشحنة ${input.shipmentId} بالأجل بقيمة ${moneyLabel(input.amountCents)} ضمن الصفقة ${input.dealId}.`,
      `ديونه المسجلة: ${debtLines.length ? debtLines.join('، ') : 'لا توجد ديون مسجلة بعد'}`,
      `إجمالي ديونه المسجلة ${moneyLabel(totalDebtCents)}.`,
      guarantee
        ? `سقف كفالتك ${moneyLabel(guarantee.capCents)}، المستخدم ${moneyLabel(guarantee.usedCents)}، المتبقي ${moneyLabel(guarantee.capCents - guarantee.usedCents)}.`
        : 'لا توجد كفالة نافذة.',
      `رصيد الفلاح ${moneyLabel(farmer.balanceCents)}.`,
    ].join(' ');

    await this.outbox.append(tx, {
      type: EVENTS.shipmentBooked,
      payload: {
        dealId: input.dealId,
        shipmentId: input.shipmentId,
        farmerUserId: input.buyerUserId,
        notifyUserIds: [farmer.collectorId],
        notificationType: 'DEAL_BOOKED',
        notificationTitle: 'شراء فلاح بالأجل — ديونه الحالية',
        notificationMessage: message,
      },
    });
  }

  async list(
    query: { status?: string; page?: number; limit?: number },
    caller: Caller,
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    assertEnum('status', query.status, DEAL_STATUSES);
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(ADMIN.includes(caller.role) ? {} : { OR: [{ buyerId: caller.id }, { sellerId: caller.id }] }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.deal.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.deal.count({ where }),
    ]);
    return {
      data: rows.map((row) => this.view(row)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  async getById(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const row = await this.requireById(id);
    this.requireParty(row, caller);
    return this.view(row, true);
  }

  async approve(id: string, caller: Caller, idempotencyKey?: string): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'deals.approve', id, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        if (before.status !== 'PENDING_APPROVAL') {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن اعتماد هذه الصفقة');
        }
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.deal.update({
            where: { id },
            data: { status: 'APPROVED' },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Deal',
              entityId: id,
              action: 'deal.approved',
              before: { status: before.status } as never,
              after: { status: 'APPROVED' } as never,
              reason: 'اعتماد الصفقة',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.dealApproved,
            payload: { dealId: id, buyerId: before.buyerId, sellerId: before.sellerId },
          });
          await this.investors.createSharesForDeal(
            {
              dealId: id,
              priceCents: before.lockedPriceCents,
              weightKg: before.lockedWeightKg,
              approvedAt: new Date(),
            },
            tx,
          );
          const res = await this.view(row, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /**
   * POST /deals/:id/cancel — confirm=false is a side-effect-free preview.
   * After loading the only truthful answer is allowed:false; an authorised
   * cancellation attempt still posts the late penalty before returning the
   * contract error code.
   */
  async cancel(
    id: string,
    input: { reason: string; confirm: boolean },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'deals.cancel', id, reason: input.reason, confirm: input.confirm, actorId: caller.id },
      async ({ store }) => {
        if (!input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب الإلغاء مطلوب', [{ path: 'reason' }]);
        }
        const deal = await this.requireById(id);
        this.requireParty(deal, caller);
        const loaded = ['LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED'].includes(deal.status);
        const penaltyCents = halfUpDiv(
          deal.lockedPriceCents * deal.lockedWeightKg * BigInt(await this.settings.getNumber('latePenaltyBps', deal.createdAt)),
          10_000n * 1_000n,
        );
        const requiresAdminApproval = deal.status === 'APPROVED';
        if (!input.confirm) {
          const preview = {
            allowed: !loaded,
            ...(loaded ? { error: 'CANNOT_CANCEL_AFTER_LOADING' } : {}),
            penaltyCents: loaded ? penaltyCents : 0n,
            requiresAdminApproval,
          };
          await this.prisma.$transaction(async (tx) => {
            await store(tx, preview);
          });
          return preview;
        }
        if (loaded) {
          if (ADMIN.includes(caller.role)) {
            await this.unitOfWork.run(async (tx) => {
              await this.ledger.postEntry(tx, {
                reference: `DEAL-${id}-LATE-PENALTY`,
                debit: 'CRUSHER_RECEIVABLE',
                credit: 'BROKERAGE_FEE',
                amountCents: penaltyCents,
                createdBy: caller.id,
                idempotencyKey: `late-penalty-${id}`,
                note: input.reason,
                debitPartyId: deal.buyerId,
              });
              await this.outbox.append(tx, {
                type: EVENTS.dealCancelled,
                payload: { dealId: id, reason: input.reason, penaltyCents: penaltyCents.toString() },
              });
            });
          }
          throw new DomainError('CANNOT_CANCEL_AFTER_LOADING', 'الإلغاء بعد التحميل غير مسموح');
        }
        if (requiresAdminApproval && !ADMIN.includes(caller.role)) {
          throw new DomainError('FORBIDDEN', 'الإلغاء بعد اعتماد الصفقة يحتاج موافقة الإدارة');
        }
        if (deal.status !== 'PENDING_APPROVAL' && deal.status !== 'APPROVED') {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن إلغاء هذه الصفقة');
        }

        const amountCents = amountFrom(deal.lockedPriceCents, deal.lockedWeightKg);
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.deal.update({
            where: { id },
            data: { status: 'CANCELLED', cancelledReason: input.reason },
          });
          await this.investors.cancelSharesForDeal(id, tx);
          await db.shipment.update({
            where: { id: deal.shipmentId },
            data: { status: 'CANCELLED' },
          });
          if (deal.paymentTerms === 'CREDIT' && caller.role === 'CRUSHER') {
            await db.creditAccount.updateMany({
              where: { crusherId: deal.buyerId },
              data: { usedCents: { decrement: amountCents }, exposureCents: { decrement: amountCents } },
            });
          }
          const farmer = await db.farmer.findUnique({
            where: { userId: deal.buyerId },
            select: { id: true, collectorId: true },
          });
          if (farmer) {
            const guarantees = await db.guarantee.findMany({
              where: { collectorId: farmer.collectorId ?? '', status: 'ACTIVE' },
              orderBy: { createdAt: 'desc' },
            });
            if (guarantees[0]) {
              await db.guarantee.update({
                where: { id: guarantees[0].id },
                data: { usedCents: { decrement: amountCents } },
              });
            }
          }
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Deal',
              entityId: id,
              action: 'deal.cancelled',
              before: { status: deal.status } as never,
              after: { status: 'CANCELLED', reason: input.reason } as never,
              reason: input.reason,
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.dealCancelled,
            payload: { dealId: id, reason: input.reason, buyerId: deal.buyerId, sellerId: deal.sellerId },
          });
          const res = await this.view(row, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async statement(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const deal = await this.requireById(id);
    this.requireParty(deal, caller);
    const grossCents = amountFrom(deal.lockedPriceCents, deal.lockedWeightKg);
    const brokerageBps = await this.settings.getNumber('brokerageBps', deal.createdAt);
    const commissionCents = halfUpDiv(grossCents * BigInt(brokerageBps), 10_000n);
    return {
      dealId: deal.id,
      status: deal.status,
      paymentTerms: deal.paymentTerms,
      lockedPriceCents: deal.lockedPriceCents,
      lockedWeightKg: deal.lockedWeightKg,
      grossCents,
      commissionBps: brokerageBps,
      commissionCents,
      netCents: grossCents - commissionCents,
      penaltyCents: deal.penaltyCents,
      createdAt: deal.createdAt,
    };
  }

  async requireById(id: string): Promise<DealRow> {
    const row = await this.prisma.deal.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
    return row;
  }

  private requireParty(deal: DealRow, caller: Caller): void {
    if (ADMIN.includes(caller.role)) return;
    if (deal.buyerId !== caller.id && deal.sellerId !== caller.id) {
      throw new DomainError('NOT_DEAL_PARTY', 'الطرف ليس أحد طرفي الصفقة');
    }
  }

  private view(row: DealRow, detailed = false): Record<string, unknown> {
    const base: Record<string, unknown> = {
      id: row.id,
      shipmentId: row.shipmentId,
      status: row.status,
      paymentTerms: row.paymentTerms,
      lockedPriceCents: row.lockedPriceCents,
      lockedWeightKg: row.lockedWeightKg,
      buyerLabel: row.buyerLabel,
      traderLabel: row.traderLabel,
      createdAt: row.createdAt,
    };
    if (detailed) {
      base.cancelledReason = row.cancelledReason;
      base.penaltyCents = row.penaltyCents;
    }
    // Real names are intentionally absent. Administration records every name
    // view through POST /admin/name-views (B2-owned endpoint).
    return base;
  }
}
