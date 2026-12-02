import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS, POLICY } from '../../shared/domain/constants';
import {
  CONSIGNMENT_STATUSES,
  assertEnum,
} from '../../shared/domain/enum-guards';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { LedgerService } from '../ledger';
import { SettingsService } from '../settings';
import { ShipmentService } from '../shipment';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

/**
 * Consignment (B1: intake/list · B2: netting & offsets — Sprint 7).
 * B2 ticket 7.1 `/settle`: deduct 7% consignment fee, offset the farmer's
 * debt FIRST, then post the remainder to FARMER_BALANCE (CON-3/CON-4).
 * No advance is ever paid (NO_ADVANCE_ALLOWED / CON-5).
 */
@Injectable()
export class ConsignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly shipments: ShipmentService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(
    query: { status?: string } = {},
    caller: Caller,
  ): Promise<Record<string, unknown>[]> {
    assertEnum('status', query.status, CONSIGNMENT_STATUSES);
    let farmerId: string | undefined;
    if (!ADMIN.includes(caller.role)) {
      const farmer = await this.prisma.farmer.findUnique({
        where: { userId: caller.id },
        select: { id: true },
      });
      if (!farmer) return [];
      farmerId = farmer.id;
    }
    const rows = await this.prisma.consignment.findMany({
      where: {
        ...(farmerId ? { farmerId } : {}),
        ...(query.status ? { status: query.status as never } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { farmer: { include: { user: { select: { fullName: true } } } } },
    });
    return rows.map((c) => this.view(c));
  }

  async getById(
    id: string,
    caller: Caller,
  ): Promise<Record<string, unknown>> {
    const c = await this.prisma.consignment.findUnique({
      where: { id },
      include: {
        farmer: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
    });
    if (!c) throw new DomainError('NOT_FOUND', 'شحنة الأمانة غير موجودة');
    if (!ADMIN.includes(caller.role) && c.farmer.user.id !== caller.id) {
      throw new DomainError('NOT_FOUND', 'شحنة الأمانة غير موجودة');
    }
    return this.view(c);
  }

  /** POST /consignments — farmer hands over produce ⇒ RECEIVED (CON-1). */
  async intake(
    input: {
      farmerId: string;
      materialId: string;
      gradeId: string;
      weightKg: number;
      dropPointId?: string;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'consignments.intake', ...input, actorId },
      async ({ store }) => {
        if (input.weightKg <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'الوزن يجب أن يكون موجباً');
        }
        const farmer = await this.prisma.farmer.findUnique({
          where: { id: input.farmerId },
        });
        if (!farmer) throw new DomainError('NOT_FOUND', 'الفلاح غير موجود');

        return this.prisma.$transaction(async (tx) => {
          const created = await tx.consignment.create({
            data: {
              farmerId: input.farmerId,
              materialId: input.materialId,
              gradeId: input.gradeId,
              weightKg: BigInt(input.weightKg),
              dropPointId: input.dropPointId ?? null,
              status: 'RECEIVED',
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'FARMER',
              entityType: 'Consignment',
              entityId: created.id,
              action: 'consignment.received',
              after: { weightKg: input.weightKg } as never,
            },
          });
          const res = { ...this.view(created), advanceCents: 0, advanceAllowed: false };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** POST /consignments/:id/list — reuse the shipment listing rules (CON-2). */
  async listForSale(
    id: string,
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'consignments.listForSale', id, actorId },
      async ({ store }) => {
        const c = await this.prisma.consignment.findUnique({
          where: { id },
          include: { farmer: { include: { user: true } } },
        });
        if (!c) throw new DomainError('NOT_FOUND', 'شحنة الأمانة غير موجودة');
        if (c.status !== 'RECEIVED') {
          throw new DomainError(
            'INVALID_TRANSITION',
            'يمكن عرض محصول الأمانة مرة واحدة من حالة الاستلام فقط',
          );
        }
        const traderId = c.farmer.user.id;
        const shipment = await this.shipments.createForConsignment(
          {
            consignmentId: id,
            traderId,
            materialId: c.materialId,
            gradeId: c.gradeId,
            weightKg: c.weightKg,
            plateNumber: `CONS-${id}`,
            deliveryZone: c.dropPointId,
          },
          { id: actorId, role: 'OFFICE_MANAGER' },
        );

        return this.prisma.$transaction(async (tx) => {
          const row = await tx.consignment.update({
            where: { id },
            data: {
              status: 'LISTED',
              shipmentId: String(shipment.id),
              listedAt: new Date(),
              priceCents: shipment.lockedPriceCents as bigint,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OFFICE_MANAGER',
              entityType: 'Consignment',
              entityId: id,
              action: 'consignment.listed',
              before: { status: c.status } as never,
              after: {
                status: 'LISTED',
                shipmentId: shipment.id,
                priceCents: String(shipment.lockedPriceCents),
              } as never,
              reason: 'عرض محصول الأمانة للبيع',
            },
          });
          const res = { ...this.view(row), shipmentId: shipment.id };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /**
   * POST /consignments/:id/settle — FINANCE_MANAGER (B2 ticket 7.1).
   * Order is fixed: debt offset FIRST, then FARMER_BALANCE (CON-4).
   * Runs in one tx: fee entry + debt settlement + balance entry + event.
   */
  async settle(
    id: string,
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'consignments.settle', id, actorId },
      async ({ store }) =>
        this.prisma.$transaction((txRaw) =>
          this.settleIn(txRaw as unknown as Tx, id, actorId, (res) =>
            store(asPrisma(txRaw as any), res),
          ),
        ),
    );
  }

  async settleIn(
    tx: Tx,
    id: string,
    actorId: string,
    store?: (response: Record<string, unknown>) => Promise<void>,
  ): Promise<Record<string, unknown>> {
    const db = asPrisma(tx);
    const c = await db.consignment.findUnique({ where: { id } });
    if (!c) throw new DomainError('NOT_FOUND', 'شحنة الأمانة غير موجودة');
    // Check idempotency before the state gate so a replay returns the stable
    // 409 DUPLICATE_ENTRY instead of a misleading 422 INVALID_TRANSITION.
    if (c.settledAt) {
      throw new DomainError('DUPLICATE_ENTRY', 'تمت التسوية مسبقاً');
    }
    if (c.status !== 'SOLD') {
      throw new DomainError(
        'INVALID_TRANSITION',
        'التسوية متاحة بعد البيع فقط',
      );
    }
    if (!c.priceCents) {
      throw new DomainError('PRICE_NOT_APPROVED', 'لا يوجد سعر بيع معتمد');
    }

    const sale = await db.consignmentSale.findFirst({
      where: { consignmentId: id },
    });
    if (!sale) {
      throw new DomainError('NOT_FOUND', 'لا يوجد بيع مرتبط بهذه الشحنة');
    }

    const consignmentBps = await this.settings.getNumber('consignmentBps');
    const gross = sale.amountCents;
    const rawFee = gross * BigInt(consignmentBps);
    const fee =
      (rawFee / 10_000n) * 10_000n === rawFee
        ? rawFee / 10_000n
        : rawFee / 10_000n + 1n; // half-up
    const net = gross - fee;

    // 1) Offset farmer debt FIRST (CON-4).
    const debts = await db.debt.findMany({
      where: { farmerId: c.farmerId, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
      orderBy: { createdAt: 'asc' },
    });
    let remaining = net;
    let offset = 0n;
    const closedDebts: string[] = [];
    for (const debt of debts) {
      if (remaining <= 0n) break;
      const owed = debt.amountCents - debt.paidCents;
      const pay = owed < remaining ? owed : remaining;
      const newPaid = debt.paidCents + pay;
      await db.debt.update({
        where: { id: debt.id },
        data: {
          paidCents: newPaid,
          status: newPaid >= debt.amountCents ? 'COLLECTED' : 'PARTIALLY_PAID',
        },
      });
      offset += pay;
      remaining -= pay;
      if (newPaid >= debt.amountCents) closedDebts.push(debt.id);
    }

    // 2) Fee entry (CONSIGNMENT_FEE) — one entry, idempotent.
    const feeRef = `CON-${id}`;
    if (!(await db.ledgerEntry.findFirst({ where: { reference: feeRef } }))) {
      await this.ledger.postEntry(tx, {
        reference: feeRef,
        debit: 'FARMER_RECEIVABLE',
        credit: 'CONSIGNMENT_FEE',
        amountCents: fee,
        createdBy: actorId,
        idempotencyKey: `consignment-fee-${id}`,
        note: `عمولة أمانة ${consignmentBps / 100}%`,
        debitPartyId: c.farmerId,
      });
    }

    // 3) Debt offset entries — one per closed debt.
    for (const debtId of closedDebts) {
      const ref = `CON-${id}-DEBT-${debtId}`;
      if (await db.ledgerEntry.findFirst({ where: { reference: ref } })) continue;
      const debt = debts.find((d) => d.id === debtId)!;
      await this.ledger.postEntry(tx, {
        reference: ref,
        debit: 'FARMER_RECEIVABLE',
        credit: 'FARMER_BALANCE',
        amountCents: debt.amountCents - debt.paidCents + 0n,
        createdBy: actorId,
        idempotencyKey: `offset-${debtId}`,
        note: 'مقاصّة دين الفلاح',
        debitPartyId: c.farmerId,
        creditPartyId: c.farmerId,
      });
    }

    // 4) Remainder to FARMER_BALANCE (may be negative → guaranteed later).
    if (remaining !== 0n) {
      const ref = `CON-${id}-BAL`;
      if (!(await db.ledgerEntry.findFirst({ where: { reference: ref } }))) {
        await this.ledger.postEntry(tx, {
          reference: ref,
          debit: remaining > 0n ? 'CASH_BANK' : 'FARMER_BALANCE',
          credit: remaining > 0n ? 'FARMER_BALANCE' : 'CASH_BANK',
          amountCents: remaining > 0n ? remaining : -remaining,
          createdBy: actorId,
          idempotencyKey: `balance-${id}`,
          note: 'رصيد الفلاح بعد المقاصّة',
          debitPartyId: c.farmerId,
          creditPartyId: c.farmerId,
        });
      }
    }

    // 5) Update farmer balance (FRM-1: may go negative, never clamped).
    //    Only the remainder (net minus debt offset) moves to the balance.
    if (remaining !== 0n) {
      await db.farmer.update({
        where: { id: c.farmerId },
        data: { balanceCents: { increment: remaining } },
      });
    }
    const farmerAfter = await db.farmer.findUnique({
      where: { id: c.farmerId },
    });
    if (farmerAfter && farmerAfter.balanceCents < 0n) {
      await db.outboxEvent.create({
        data: {
          eventType: EVENTS.farmerBalanceNegative,
          payload: {
            farmerId: c.farmerId,
            balanceCents: farmerAfter.balanceCents.toString(),
          } as never,
        },
      });
    }

    await db.consignment.update({
      where: { id },
      data: { status: 'SETTLED', settledAt: new Date() },
    });

    const res = {
      consignmentId: id,
      grossCents: gross,
      feeCents: fee,
      offsetCents: offset,
      remainderCents: remaining,
      debtsClosed: closedDebts.length,
      status: 'SETTLED',
    };
    if (store) await store(res);
    return res;
  }

  private view(c: {
    id: string;
    farmerId: string;
    materialId: string;
    gradeId: string;
    weightKg: bigint;
    status: string;
    priceCents: bigint | null;
    shipmentId?: string | null;
    receivedAt: Date;
    settledAt: Date | null;
    farmer?: { user: { fullName: string } };
  }): Record<string, unknown> {
    return {
      id: c.id,
      farmerId: c.farmerId,
      farmerName: c.farmer?.user.fullName,
      materialId: c.materialId,
      gradeId: c.gradeId,
      weightKg: c.weightKg,
      status: c.status,
      priceCents: c.priceCents,
      shipmentId: c.shipmentId ?? null,
      receivedAt: c.receivedAt,
      settledAt: c.settledAt,
    };
  }
}

void POLICY;
