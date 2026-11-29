import { Injectable } from '@nestjs/common';
import { PrismaUnitOfWork, asPrisma } from '../../database/unit-of-work';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS, POLICY } from '../../shared/domain/constants';
import { Weight } from '../../shared/domain/weight.vo';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { pageOf, skipOf } from '../../shared/application/pagination';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { CommissionsService } from '../commissions';
import { LedgerService } from '../ledger';
import { OutboxWriterImpl } from '../outbox';
import { SettingsService } from '../settings';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';
import { assertDeliveryTransition, DeliveryState } from './delivery.state';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const SYSTEM = { id: 'system:auto-confirm', role: 'OFFICE_MANAGER' };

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
  lockedPriceCents: bigint;
  lockedWeightKg: bigint;
  createdAt: Date;
};

type DeliveryRow = {
  id: string;
  dealId: string;
  loadedWeightKg: bigint | null;
  receivedWeightKg: bigint | null;
  leftAt: Date | null;
  arrivedAt: Date | null;
  confirmedAt: Date | null;
  autoConfirmAt: Date | null;
  notes: string | null;
  status: string;
};

export interface DeliveryPreview {
  dealId: string;
  expectedWeightKg: bigint;
  loadedWeightKg: bigint | null;
  receivedWeightKg: bigint | null;
  differenceKg: bigint;
  toleranceKg: bigint;
  withinTolerance: boolean;
  wouldOpenDispute: boolean;
  estimatedHoldCents: bigint;
  accountingWeightKg: bigint;
}

function halfUpDiv(value: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) return 0n;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const rounded = (abs + divisor / 2n) / divisor;
  return negative ? -rounded : rounded;
}

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly settings: SettingsService,
    private readonly outbox: OutboxWriterImpl,
    private readonly ledger: LedgerService,
    private readonly commissions: CommissionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** GET /delivery — party-scoped list with pagination meta. */
  async list(
    query: { status?: string; dealId?: string; page?: number; limit?: number },
    caller: Caller,
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    let visibleDealIds: string[] | undefined;
    if (!ADMIN.includes(caller.role)) {
      const deals = await this.prisma.deal.findMany({
        where: { OR: [{ buyerId: caller.id }, { sellerId: caller.id }] },
        select: { id: true },
      });
      visibleDealIds = deals.map((d) => d.id);
      if (query.dealId && !visibleDealIds.includes(query.dealId)) {
        return { data: [], meta: buildMeta(page.page, page.limit, 0) };
      }
    }
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.dealId ? { dealId: query.dealId } : {}),
      ...(visibleDealIds ? { dealId: { in: visibleDealIds } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.delivery.count({ where }),
    ]);
    const deals = await this.prisma.deal.findMany({
      where: { id: { in: rows.map((r) => r.dealId) } },
      select: { id: true, lockedWeightKg: true, createdAt: true },
    });
    const byId = new Map(deals.map((d) => [d.id, d]));
    const data = [];
    for (const row of rows) {
      const deal = byId.get(row.dealId);
      const toleranceBps = deal
        ? await this.settings.getNumber('toleranceBps', deal.createdAt)
        : POLICY.toleranceBps;
      data.push(this.view(row, deal, toleranceBps));
    }
    return { data, meta: buildMeta(page.page, page.limit, total) };
  }

  /** GET /delivery/:dealId — no names, only weights/state/timer. */
  async get(dealId: string, caller: Caller): Promise<Record<string, unknown>> {
    const deal = await this.requireDeal(dealId);
    this.requireParty(deal, caller);
    const delivery = await this.requireDelivery(dealId);
    const toleranceBps = await this.settings.getNumber('toleranceBps', deal.createdAt);
    return this.view(delivery, deal, toleranceBps);
  }

  /** GET /delivery/:dealId/preview — read-only, never writes (DLV-7). */
  async preview(
    dealId: string,
    receivedWeightKg?: number,
    caller?: Caller,
  ): Promise<DeliveryPreview> {
    const deal = await this.requireDeal(dealId);
    if (caller) this.requireParty(deal, caller);
    const delivery = await this.prisma.delivery.findUnique({ where: { dealId } });
    const toleranceBps = await this.settings.getNumber('toleranceBps', deal.createdAt);
    return this.buildPreview(
      deal,
      delivery,
      toleranceBps,
      receivedWeightKg === undefined ? undefined : Weight.fromKg(receivedWeightKg).kg,
    );
  }

  /** POST /delivery/:dealId/load — APPROVED → LOADING → IN_TRANSIT. */
  async load(
    dealId: string,
    input: { loadedWeightKg: number; leftAt?: string },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'delivery.load', dealId, ...input, actorId: caller.id },
      async ({ store }) => {
        const loaded = Weight.fromKg(input.loadedWeightKg).kg;
        if (loaded <= 0n) {
          throw new DomainError('VALIDATION_ERROR', 'وزن التحميل يجب أن يكون موجباً', [
            { path: 'loadedWeightKg' },
          ]);
        }
        const before = await this.requireDeal(dealId);
        this.requireParty(before, caller);
        if (before.status !== 'APPROVED') {
          throw new DomainError('APPROVAL_REQUIRED', 'يجب اعتماد الصفقة قبل التحميل');
        }
        const toleranceBps = await this.settings.getNumber('toleranceBps', before.createdAt);

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const deal = await this.lockDeal(tx, dealId);
          if (deal.status !== 'APPROVED') {
            throw new DomainError('APPROVAL_REQUIRED', 'يجب اعتماد الصفقة قبل التحميل');
          }
          assertDeliveryTransition(deal.status, 'LOADING');
          const delivery = await this.ensureDelivery(tx, deal);
          assertDeliveryTransition(delivery.status, 'LOADING');
          const leftAt = input.leftAt ? new Date(input.leftAt) : new Date();

          await db.deal.update({ where: { id: dealId }, data: { status: 'LOADING' } });
          await db.delivery.update({
            where: { id: delivery.id },
            data: { status: 'LOADING' },
          });
          await db.deal.update({ where: { id: dealId }, data: { status: 'IN_TRANSIT' } });
          const row = await db.delivery.update({
            where: { id: delivery.id },
            data: { status: 'IN_TRANSIT', loadedWeightKg: loaded, leftAt },
          });
          await this.audit(tx, caller, dealId, 'delivery.loaded', {
            loadedWeightKg: loaded.toString(),
            leftAt: leftAt.toISOString(),
          });
          await this.outbox.append(tx, {
            type: EVENTS.deliveryConfirmed,
            payload: {
              dealId,
              buyerId: deal.buyerId,
              sellerId: deal.sellerId,
              notificationType: 'LOADING_RECORDED',
            },
          });
          const view = this.view(row, before, toleranceBps);
          await store(db, view);
          return view;
        });
      },
    );
  }

  /** POST /delivery/:dealId/receive — records weights and starts the timer. */
  async receive(
    dealId: string,
    input: { receivedWeightKg: number; notes?: string },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'delivery.receive', dealId, ...input, actorId: caller.id },
      async ({ store }) => {
        const received = Weight.fromKg(input.receivedWeightKg).kg;
        if (received <= 0n) {
          throw new DomainError('VALIDATION_ERROR', 'وزن الاستلام يجب أن يكون موجباً', [
            { path: 'receivedWeightKg' },
          ]);
        }
        const before = await this.requireDeal(dealId);
        this.requireParty(before, caller);
        if (!['IN_TRANSIT', 'LOADING'].includes(before.status)) {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن الاستلام قبل التحميل');
        }
        const toleranceBps = await this.settings.getNumber('toleranceBps', before.createdAt);

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const deal = await this.lockDeal(tx, dealId);
          if (!['IN_TRANSIT', 'LOADING'].includes(deal.status)) {
            throw new DomainError('INVALID_TRANSITION', 'لا يمكن الاستلام قبل التحميل');
          }
          const delivery = await this.ensureDelivery(tx, deal);
          if (delivery.loadedWeightKg === null) {
            throw new DomainError('INVALID_TRANSITION', 'يجب تسجيل التحميل قبل الاستلام');
          }
          const now = new Date();
          const hours = await this.settings.getNumber('autoConfirmHours', deal.createdAt);
          const row = await db.delivery.update({
            where: { id: delivery.id },
            data: {
              receivedWeightKg: received,
              arrivedAt: now,
              notes: input.notes ?? delivery.notes,
              autoConfirmAt: new Date(now.getTime() + hours * 3_600_000),
            },
          });
          const preview = this.buildPreview(deal, row, toleranceBps);
          if (preview.wouldOpenDispute) {
            // The disputes feature subscribes to weight.mismatch and opens the
            // dispute in its own transaction; the event is in THIS transaction.
            await db.deal.update({ where: { id: dealId }, data: { status: 'IN_DISPUTE' } });
            await db.shipment.update({
              where: { id: deal.shipmentId },
              data: { status: 'IN_DISPUTE' },
            });
            await this.outbox.append(tx, {
              type: EVENTS.weightMismatch,
              payload: {
                dealId,
                shipmentId: deal.shipmentId,
                openedBy: caller.id,
                buyerId: deal.buyerId,
                sellerId: deal.sellerId,
                differenceKg: preview.differenceKg.toString(),
                toleranceKg: preview.toleranceKg.toString(),
                estimatedHoldCents: preview.estimatedHoldCents.toString(),
              },
            });
          } else {
            await this.outbox.append(tx, {
              type: EVENTS.deliveryConfirmed,
              payload: {
                dealId,
                buyerId: deal.buyerId,
                sellerId: deal.sellerId,
                notificationType: 'ARRIVED',
              },
            });
            await this.outbox.append(tx, {
              type: EVENTS.deliveryConfirmed,
              payload: {
                dealId,
                buyerId: deal.buyerId,
                sellerId: deal.sellerId,
                notificationType: 'CONFIRMATION_DUE',
              },
            });
          }
          await this.audit(tx, caller, dealId, 'delivery.received', {
            receivedWeightKg: received.toString(),
            differenceKg: preview.differenceKg.toString(),
            withinTolerance: preview.withinTolerance,
          });
          const view = this.view(row, before, toleranceBps);
          await store(db, view);
          return view;
        });
      },
    );
  }

  /** POST /delivery/:dealId/confirm — posts ledger entries and brokerage once. */
  async confirm(
    dealId: string,
    input: { note?: string; reason?: string },
    caller: Caller,
    onBehalf = false,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'delivery.confirm', dealId, ...input, actorId: caller.id, onBehalf },
      async ({ store }) => {
        const before = await this.requireDeal(dealId);
        if (onBehalf && !ADMIN.includes(caller.role)) {
          throw new DomainError('FORBIDDEN', 'تأكيد النيابة للإدارة فقط');
        }
        this.requireParty(before, caller);
        if (before.status === 'IN_DISPUTE') {
          throw new DomainError('AMOUNT_HELD_FOR_DISPUTE', 'جزء من المبلغ محجوز لنزاع');
        }
        if (before.status !== 'IN_TRANSIT') {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن تأكيد هذه الصفقة');
        }
        if (onBehalf && !input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب التأكيد نيابةً مطلوب', [
            { path: 'reason' },
          ]);
        }

        const delivery = await this.requireDelivery(dealId);
        if (delivery.receivedWeightKg === null) {
          throw new DomainError('INVALID_TRANSITION', 'يجب تسجيل وزن الاستلام أولاً');
        }
        // A resolved dispute already settled the contested portion through its
        // hold/correction entries, so confirmation may settle the remainder even
        // though the raw weights are outside tolerance (DSP-5).
        const settledDispute = await this.prisma.dispute.findFirst({
          where: { dealId, status: { in: ['RESOLVED', 'REJECTED'] } },
          select: { id: true },
        });
        const toleranceBps = await this.settings.getNumber('toleranceBps', before.createdAt);
        const preview = this.buildPreview(before, delivery, toleranceBps);
        if (!preview.withinTolerance && !settledDispute) {
          throw new DomainError('WEIGHT_MISMATCH', 'فارق الوزن يتجاوز التفاوت المسموح');
        }

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const deal = await this.lockDeal(tx, dealId);
          if (deal.status === 'IN_DISPUTE') {
            throw new DomainError('AMOUNT_HELD_FOR_DISPUTE', 'جزء من المبلغ محجوز لنزاع');
          }
          assertDeliveryTransition(deal.status, 'DELIVERED');
          const openDispute = await db.dispute.findFirst({
            where: { dealId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
            select: { id: true },
          });
          if (openDispute) {
            throw new DomainError('AMOUNT_HELD_FOR_DISPUTE', 'جزء من المبلغ محجوز لنزاع');
          }
          const settledDisputeRow = await db.dispute.findFirst({
            where: { dealId, status: { in: ['RESOLVED', 'REJECTED'] } },
            select: { id: true },
          });
          const current = await this.ensureDelivery(tx, deal);
          if (current.receivedWeightKg === null) {
            throw new DomainError('INVALID_TRANSITION', 'يجب تسجيل وزن الاستلام أولاً');
          }
          const freshPreview = this.buildPreview(deal, current, toleranceBps);
          if (!freshPreview.withinTolerance && !settledDisputeRow) {
            throw new DomainError('WEIGHT_MISMATCH', 'فارق الوزن يتجاوز التفاوت المسموح');
          }

          const amountCents = halfUpDiv(
            freshPreview.accountingWeightKg * deal.lockedPriceCents,
            1_000n,
          );
          const commission = await this.commissions.onDeliveryConfirmed(tx, {
            dealId,
            sellerId: deal.sellerId,
            amountCents,
            deliveredAt: new Date(),
            ledgerPort: this.ledger,
          });
          const commissionCents = commission?.commissionCents ?? 0n;
          // A dispute deduction was already posted as a hold → correction entry;
          // never pay that portion a second time at confirmation.
          const deducted = await db.dispute.aggregate({
            where: { dealId },
            _sum: { deductedCents: true },
          });
          const deductionCents = deducted._sum.deductedCents ?? 0n;
          const netCents = amountCents - commissionCents - deductionCents;
          let payableEntryId: string | undefined;
          if (netCents > 0n) {
            const entry = await this.ledger.postEntry(tx, {
              reference: `DELIVERY-${dealId}`,
              debit: 'TRADER_PAYABLE',
              credit: 'CASH_BANK',
              amountCents: netCents,
              createdBy: caller.id,
              idempotencyKey: `delivery-${dealId}`,
              note: onBehalf ? input.reason : input.note,
              debitPartyId: deal.sellerId,
            });
            payableEntryId = entry.entryId;
          }

          const confirmedAt = new Date();
          const row = await db.delivery.update({
            where: { id: current.id },
            data: {
              status: 'DELIVERED',
              confirmedAt,
              notes: input.note ?? input.reason ?? current.notes,
            },
          });
          await db.deal.update({ where: { id: dealId }, data: { status: 'DELIVERED' } });
          await db.shipment.update({
            where: { id: deal.shipmentId },
            data: { status: 'DELIVERED' },
          });
          await this.audit(tx, caller, dealId, onBehalf ? 'delivery.confirmed-on-behalf' : 'delivery.confirmed', {
            amountCents: amountCents.toString(),
            commissionCents: commissionCents.toString(),
            deductedCents: deductionCents.toString(),
            reason: input.reason ?? null,
            onBehalf,
          }, onBehalf ? caller.id : undefined);
          await this.outbox.append(tx, {
            type: EVENTS.deliveryConfirmed,
            payload: {
              dealId,
              shipmentId: deal.shipmentId,
              buyerId: deal.buyerId,
              sellerId: deal.sellerId,
              actorId: caller.id,
              amountCents: amountCents.toString(),
              onBehalf,
            },
          });
          const res = {
            dealId,
            status: 'DELIVERED',
            delivery: this.view(row, before, toleranceBps),
            ledgerEntryIds: payableEntryId ? [payableEntryId] : [],
            amountCents,
          };
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** POST /delivery/:dealId/confirm-on-behalf — office manager + reason. */
  async confirmOnBehalf(
    dealId: string,
    input: { reason: string; note?: string },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.confirm(dealId, input, caller, true, idempotencyKey);
  }

  /** 48-hour auto confirmation, stopped by an open dispute (DLV-4). */
  async autoConfirmDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.delivery.findMany({
      where: {
        confirmedAt: null,
        autoConfirmAt: { lte: now },
        status: 'IN_TRANSIT',
      },
      select: { dealId: true },
    });
    let confirmed = 0;
    for (const row of due) {
      const deal = await this.prisma.deal.findUnique({ where: { id: row.dealId } });
      if (!deal || deal.status !== 'IN_TRANSIT') continue;
      const dispute = await this.prisma.dispute.findFirst({
        where: { dealId: row.dealId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
        select: { id: true },
      });
      if (dispute) continue;
      try {
        await this.confirm(row.dealId, { note: 'auto-confirm after 48h' }, SYSTEM);
        confirmed++;
      } catch (error) {
        if (error instanceof DomainError) continue;
        throw error;
      }
    }
    return confirmed;
  }

  async requireDeal(id: string): Promise<DealRow> {
    const row = await this.prisma.deal.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
    return row;
  }

  private async requireDelivery(dealId: string): Promise<DeliveryRow> {
    const row = await this.prisma.delivery.findUnique({ where: { dealId } });
    if (!row) throw new DomainError('NOT_FOUND', 'عملية التسليم غير موجودة');
    return row;
  }

  private async lockDeal(tx: Tx, dealId: string): Promise<DealRow> {
    const db = asPrisma(tx);
    const rows = await db.$queryRaw<DealRow[]>`SELECT * FROM "Deal" WHERE id = ${dealId} FOR UPDATE`;
    const row = rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
    return row;
  }

  /** A delivery row is created on first write (approval does not create one). */
  private async ensureDelivery(tx: Tx, deal: DealRow): Promise<DeliveryRow> {
    const db = asPrisma(tx);
    const existing = await db.delivery.findUnique({ where: { dealId: deal.id } });
    if (existing) return existing;
    return db.delivery.upsert({
      where: { dealId: deal.id },
      create: { dealId: deal.id, status: 'APPROVED' },
      update: {},
    });
  }

  private buildPreview(
    deal: DealRow,
    delivery: DeliveryRow | null,
    toleranceBps: number,
    overrideReceived?: bigint,
  ): DeliveryPreview {
    const expected = deal.lockedWeightKg;
    const loaded = delivery?.loadedWeightKg ?? null;
    const received = overrideReceived ?? delivery?.receivedWeightKg ?? null;
    const base = received ?? loaded ?? expected;
    const difference = received !== null
      ? received - (loaded ?? expected)
      : loaded !== null
        ? loaded - expected
        : 0n;
    const tolerance = halfUpDiv(expected * BigInt(toleranceBps), 10_000n);
    const within = difference >= -tolerance && difference <= tolerance;
    const accounting = received ?? expected;
    const grossCents = halfUpDiv(accounting * deal.lockedPriceCents, 1_000n);
    return {
      dealId: deal.id,
      expectedWeightKg: expected,
      loadedWeightKg: loaded,
      receivedWeightKg: received,
      differenceKg: difference,
      toleranceKg: tolerance,
      withinTolerance: within,
      wouldOpenDispute: !within,
      estimatedHoldCents: within ? 0n : grossCents,
      accountingWeightKg: accounting,
    };
  }

  private requireParty(deal: DealRow, caller: Caller): void {
    if (ADMIN.includes(caller.role)) return;
    if (deal.buyerId !== caller.id && deal.sellerId !== caller.id) {
      throw new DomainError('NOT_DEAL_PARTY', 'الطرف ليس أحد طرفي الصفقة');
    }
  }

  private async audit(
    tx: Tx,
    caller: Caller,
    dealId: string,
    action: string,
    after: Record<string, unknown>,
    overrideActor?: string,
  ): Promise<void> {
    const db = asPrisma(tx);
    await db.auditEntry.create({
      data: {
        actorId: overrideActor ?? caller.id,
        actorRole: caller.role,
        entityType: 'Delivery',
        entityId: dealId,
        action,
        after: after as never,
      },
    });
  }

  private view(
    row: DeliveryRow,
    deal?: Pick<DealRow, 'id' | 'lockedWeightKg' | 'createdAt'> | DealRow,
    toleranceBps: number = POLICY.toleranceBps,
  ): Record<string, unknown> {
    const expected = deal?.lockedWeightKg ?? 0n;
    const difference = row.receivedWeightKg !== null
      ? row.receivedWeightKg - (row.loadedWeightKg ?? expected)
      : row.loadedWeightKg !== null
        ? row.loadedWeightKg - expected
        : 0n;
    const tolerance = halfUpDiv(expected * BigInt(toleranceBps), 10_000n);
    return {
      dealId: row.dealId,
      loadedWeightKg: row.loadedWeightKg,
      receivedWeightKg: row.receivedWeightKg,
      toleranceBps,
      differenceKg: difference,
      withinTolerance: difference >= -tolerance && difference <= tolerance,
      status: row.status as DeliveryState,
      autoConfirmAt: row.autoConfirmAt,
      accountingWeightKg: row.receivedWeightKg ?? row.loadedWeightKg ?? expected,
      leftAt: row.leftAt,
      arrivedAt: row.arrivedAt,
      confirmedAt: row.confirmedAt,
      notes: row.notes,
    };
  }
}
