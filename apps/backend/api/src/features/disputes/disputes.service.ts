import { Injectable } from '@nestjs/common';
import { asPrisma, PrismaUnitOfWork } from '../../database/unit-of-work';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import {
  DISPUTE_STATUSES,
  assertEnum,
} from '../../shared/domain/enum-guards';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { pageOf, skipOf } from '../../shared/application/pagination';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { LedgerService } from '../ledger';
import { MediaService } from '../media';
import { OutboxWriterImpl } from '../outbox';
import { SettingsService } from '../settings';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';
import {
  assertDisputeTransition,
  DisputeDecision,
  DisputeStatus,
} from './disputes.state';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

type DisputeRow = {
  id: string;
  dealId: string;
  shipmentId: string | null;
  openedBy: string;
  status: string;
  decision: string | null;
  description: string;
  evidenceIds: unknown;
  deductedCents: bigint;
  heldCents: bigint;
  holdEntryId: string | null;
  correctionEntryId: string | null;
  windowClosesAt: Date;
  windowReopenedAt: Date | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  resolutionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
};

interface OpenInput {
  dealId: string;
  description: string;
  evidenceIds: string[];
}

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly settings: SettingsService,
    private readonly media: MediaService,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxWriterImpl,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** GET /disputes */
  async list(
    query: { status?: string; page?: number; limit?: number },
    caller: Caller,
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    assertEnum('status', query.status, DISPUTE_STATUSES);
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    let visibleDealIds: string[] | undefined;
    if (!ADMIN.includes(caller.role)) {
      const deals = await this.prisma.deal.findMany({
        where: { OR: [{ buyerId: caller.id }, { sellerId: caller.id }] },
        select: { id: true },
      });
      visibleDealIds = deals.map((d) => d.id);
    }
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(visibleDealIds ? { dealId: { in: visibleDealIds } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.dispute.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.dispute.count({ where }),
    ]);
    return {
      data: rows.map((row) => this.view(row)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /** GET /disputes/:id */
  async get(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const row = await this.requireById(id);
    await this.requireParty(row, caller);
    return this.view(row);
  }

  /** POST /disputes — manual opening within the 24-hour window (DSP-1/2). */
  async open(
    input: OpenInput,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'disputes.open', ...input, actorId: caller.id },
      async ({ store }) => {
        if (!input.description?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'وصف النزاع مطلوب', [
            { path: 'description' },
          ]);
        }
        const evidence = await this.media.requireOwned(input.evidenceIds ?? [], caller.id);
        if (evidence.length === 0) {
          throw new DomainError('EVIDENCE_REQUIRED', 'النزاع يحتاج صوراً أو وزناً كدليل');
        }
        const deal = await this.prisma.deal.findUnique({ where: { id: input.dealId } });
        if (!deal) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
        this.requireDealParty(deal, caller);
        const delivery = await this.prisma.delivery.findUnique({ where: { dealId: input.dealId } });
        const windowStart = delivery?.arrivedAt ?? deal.createdAt;
        const hours = await this.settings.getNumber('disputeWindowHours', deal.createdAt);
        if (windowStart.getTime() + hours * 3_600_000 < Date.now()) {
          throw new DomainError('DISPUTE_WINDOW_CLOSED', 'انقضت مهلة فتح النزاع');
        }
        const existing = await this.prisma.dispute.findFirst({
          where: { dealId: input.dealId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
          select: { id: true },
        });
        if (existing) {
          throw new DomainError('INVALID_TRANSITION', 'يوجد نزاع مفتوح لهذه الصفقة');
        }

        const heldCents = await this.contestedAmount(input.dealId, deal.createdAt);
        return this.openInTx(
          {
            dealId: input.dealId,
            shipmentId: deal.shipmentId,
            openedBy: caller.id,
            description: input.description.trim(),
            evidenceIds: evidence,
            buyerId: deal.buyerId,
            sellerId: deal.sellerId,
            heldCents,
            hours,
            automatic: false,
          },
          caller.id,
          (db, res) => store(db, res),
        );
      },
    );
  }

  /** Subscriber to weight.mismatch (DSP-1): opens a dispute + holds funds. */
  async openFromWeightMismatch(payload: Record<string, unknown>): Promise<void> {
    const dealId = String(payload['dealId'] ?? '');
    if (!dealId) return;
    const deal = await this.prisma.deal.findUnique({ where: { id: dealId } });
    if (!deal) return;
    const existing = await this.prisma.dispute.findFirst({
      where: { dealId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
      select: { id: true },
    });
    if (existing) return;
    const hours = await this.settings.getNumber('disputeWindowHours', deal.createdAt);
    const estimated = payload['estimatedHoldCents'];
    const heldCents =
      typeof estimated === 'string' || typeof estimated === 'number'
        ? BigInt(estimated)
        : await this.contestedAmount(dealId, deal.createdAt);
    await this.openInTx(
      {
        dealId,
        shipmentId: deal.shipmentId,
        openedBy: String(payload['openedBy'] ?? 'system:weight.mismatch'),
        description: `فارق الوزن ${String(payload['differenceKg'] ?? '')} كجم يتجاوز التفاوت المسموح`,
        // The two weights in the event are the evidence for an automatic dispute.
        evidenceIds: ['weight:loaded', 'weight:received'],
        buyerId: deal.buyerId,
        sellerId: deal.sellerId,
        heldCents,
        hours,
        automatic: true,
      },
      String(payload['openedBy'] ?? 'system:weight.mismatch'),
    );
  }

  /** POST /disputes/:id/evidence — evidence is appended, never replaced. */
  async addEvidence(
    id: string,
    evidenceIds: string[],
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'disputes.addEvidence', id, evidenceIds, actorId: caller.id },
      async ({ store }) => {
        const row = await this.requireById(id);
        await this.requireParty(row, caller);
        if (['RESOLVED', 'REJECTED'].includes(row.status)) {
          throw new DomainError('INVALID_TRANSITION', 'انتهى النزاع');
        }
        const owned = await this.media.requireOwned(evidenceIds, caller.id);
        if (owned.length === 0) {
          throw new DomainError('EVIDENCE_REQUIRED', 'يلزم دليل واحد على الأقل');
        }
        const current = (row.evidenceIds as string[] | null) ?? [];
        const res = await this.prisma.$transaction(async (tx) => {
          const updated = await tx.dispute.update({
            where: { id },
            data: { evidenceIds: [...new Set([...current, ...owned])] as never },
          });
          const view = this.view(updated);
          await store(tx, view);
          return view;
        });
        return res;
      },
    );
  }

  /** POST /disputes/:id/review — decision + append-only correction entry. */
  async review(
    id: string,
    input: {
      decision: DisputeDecision;
      deductCents: number | bigint;
      note?: string;
    },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'disputes.review', id, ...input, actorId: caller.id },
      async ({ store }) => {
        const row = await this.requireById(id);
        const decision = input.decision;
        if (!['ACCEPT', 'DEDUCT', 'RETURN', 'REJECT'].includes(decision)) {
          throw new DomainError('VALIDATION_ERROR', 'قرار النزاع غير صالح', [
            { path: 'decision' },
          ]);
        }
        const deductCents = BigInt(input.deductCents ?? 0);
        if (deductCents < 0n) {
          throw new DomainError('VALIDATION_ERROR', 'قيمة الخصم لا يمكن أن تكون سالبة');
        }
        if (deductCents > row.heldCents) {
          throw new DomainError('AMOUNT_HELD_FOR_DISPUTE', 'الخصم يتجاوز المبلغ المحجوز');
        }
        if (!row.holdEntryId && ['ACCEPT', 'DEDUCT'].includes(decision)) {
          throw new DomainError('AMOUNT_HELD_FOR_DISPUTE', 'لا يوجد مبلغ محجوز لهذا النزاع');
        }
        if (decision === 'DEDUCT' && deductCents === 0n) {
          throw new DomainError('VALIDATION_ERROR', 'قيمة الخصم مطلوبة عند قرار DEDUCT');
        }
        const next: DisputeStatus = decision === 'REJECT' ? 'REJECTED' : 'RESOLVED';
        assertDisputeTransition(row.status, next, 'البت في');

        const deal = await this.prisma.deal.findUnique({ where: { id: row.dealId } });
        if (!deal) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const current = await db.dispute.findUnique({ where: { id } });
          if (!current) throw new DomainError('NOT_FOUND', 'النزاع غير موجود');
          assertDisputeTransition(current.status, next, 'البت في');

          let correctionEntryId = current.correctionEntryId;
          const actualDeduct = decision === 'ACCEPT'
            ? current.heldCents
            : ['DEDUCT'].includes(decision)
              ? deductCents
              : 0n;
          if (current.holdEntryId && current.heldCents > 0n) {
            if (actualDeduct > 0n) {
              const deduction = await this.ledger.postEntry(tx, {
                reference: `DISPUTE-${id}-DEDUCT`,
                debit: 'DISPUTE_HOLD',
                credit: 'CASH_BANK',
                amountCents: actualDeduct,
                createdBy: caller.id,
                idempotencyKey: `dispute-deduct-${id}`,
                note: input.note,
              });
              correctionEntryId = deduction.entryId;
            }
            const released = current.heldCents - actualDeduct;
            if (released > 0n) {
              const release = await this.ledger.postEntry(tx, {
                reference: `DISPUTE-${id}-RELEASE`,
                debit: 'DISPUTE_HOLD',
                credit: 'TRADER_PAYABLE',
                amountCents: released,
                createdBy: caller.id,
                idempotencyKey: `dispute-release-${id}`,
                note: input.note,
                creditPartyId: deal.sellerId,
              });
              if (!correctionEntryId) correctionEntryId = release.entryId;
            }
          }

          const updated = await db.dispute.update({
            where: { id },
            data: {
              status: next,
              decision,
              deductedCents: actualDeduct,
              correctionEntryId,
              reviewedBy: caller.id,
              reviewNote: input.note ?? null,
              resolutionNote: input.note ?? null,
              resolvedAt: new Date(),
            },
          });
          // The disputed part is settled by the correction entries above; the
          // remaining payable is confirmed by the normal timer/flow (DLV-4/DSP-5).
          await db.deal.update({ where: { id: row.dealId }, data: { status: 'IN_TRANSIT' } });
          await db.shipment.update({
            where: { id: deal.shipmentId },
            data: { status: 'IN_TRANSIT' },
          });
          await db.delivery.updateMany({
            where: { dealId: row.dealId, confirmedAt: null },
            data: { autoConfirmAt: new Date() },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Dispute',
              entityId: id,
              action: 'dispute.reviewed',
              before: { status: current.status } as never,
              after: {
                status: next,
                decision,
                deductedCents: actualDeduct.toString(),
                note: input.note ?? null,
              } as never,
              reason: input.note ?? null,
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.disputeResolved,
            payload: {
              disputeId: id,
              dealId: row.dealId,
              buyerId: deal.buyerId,
              sellerId: deal.sellerId,
              decision,
              deductedCents: actualDeduct.toString(),
            },
          });
          const view = this.view(updated);
          await store(db, view);
          return view;
        });
      },
    );
  }

  /** POST /disputes/:id/reopen-window — DSP-6, audited exception. */
  async reopenWindow(
    id: string,
    input: { reason: string; ownerApproved?: boolean },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'disputes.reopenWindow', id, ...input, actorId: caller.id },
      async ({ store }) => {
        const allowed =
          caller.role === 'OWNER' ||
          (caller.role === 'OFFICE_MANAGER' && input.ownerApproved === true);
        if (!allowed) {
          throw new DomainError(
            'DISPUTE_REOPEN_NOT_ALLOWED',
            'إعادة فتح المهلة تحتاج موافقة المالك',
          );
        }
        if (!input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب إعادة الفتح مطلوب', [
            { path: 'reason' },
          ]);
        }
        const before = await this.requireById(id);
        if (['RESOLVED', 'REJECTED'].includes(before.status)) {
          throw new DomainError('INVALID_TRANSITION', 'لا يُعاد فتح نزاع انتهى');
        }
        if (before.windowClosesAt.getTime() > Date.now()) {
          throw new DomainError('INVALID_TRANSITION', 'مهلة النزاع لم تنقضِ بعد');
        }
        const hours = await this.settings.getNumber('disputeWindowHours', before.createdAt);
        const now = new Date();
        const closesAt = new Date(now.getTime() + hours * 3_600_000);
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.dispute.update({
            where: { id },
            data: {
              status: 'UNDER_REVIEW',
              windowReopenedAt: now,
              windowClosesAt: closesAt,
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Dispute',
              entityId: id,
              action: 'dispute.window-reopened',
              before: {
                status: before.status,
                windowClosesAt: before.windowClosesAt.toISOString(),
              } as never,
              after: {
                status: 'UNDER_REVIEW',
                windowClosesAt: closesAt.toISOString(),
                ownerApproved: input.ownerApproved ?? caller.role === 'OWNER',
              } as never,
              reason: input.reason.trim(),
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.disputeWindowReopened,
            payload: {
              disputeId: id,
              dealId: before.dealId,
              reason: input.reason.trim(),
              actorId: caller.id,
            },
          });
          const res = {
            id: row.id,
            status: row.status,
            windowReopenedAt: row.windowReopenedAt,
            windowClosesAt: row.windowClosesAt,
          };
          await store(db, res);
          return res;
        });
      },
    );
  }

  async requireById(id: string): Promise<DisputeRow> {
    const row = await this.prisma.dispute.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'النزاع غير موجود');
    return row;
  }

  private async openInTx(
    input: {
      dealId: string;
      shipmentId: string;
      openedBy: string;
      description: string;
      evidenceIds: string[];
      buyerId: string;
      sellerId: string;
      heldCents: bigint;
      hours: number;
      automatic: boolean;
    },
    actorId: string,
    store?: (db: ReturnType<typeof asPrisma>, response: Record<string, unknown>) => Promise<void>,
  ): Promise<Record<string, unknown>> {
    const now = new Date();
    let holdEntryId: string | null = null;
    return this.unitOfWork.run(async (tx) => {
      const db = asPrisma(tx);
      const deal = await db.deal.findUnique({ where: { id: input.dealId } });
      if (!deal) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
      const duplicate = await db.dispute.findFirst({
        where: { dealId: input.dealId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
        select: { id: true },
      });
      if (duplicate) {
        throw new DomainError('INVALID_TRANSITION', 'يوجد نزاع مفتوح لهذه الصفقة');
      }
      if (input.heldCents > 0n) {
        const hold = await this.ledger.postEntry(tx, {
          reference: `DISPUTE-${input.dealId}`,
          debit: 'TRADER_PAYABLE',
          credit: 'DISPUTE_HOLD',
          amountCents: input.heldCents,
          createdBy: actorId,
          idempotencyKey: `dispute-hold-${input.dealId}`,
          note: input.description,
          debitPartyId: deal.sellerId,
        });
        holdEntryId = hold.entryId;
      }
      const dispute = await db.dispute.create({
        data: {
          dealId: input.dealId,
          shipmentId: input.shipmentId,
          openedBy: input.openedBy,
          description: input.description,
          evidenceIds: input.evidenceIds as never,
          heldCents: input.heldCents,
          holdEntryId,
          windowClosesAt: new Date(now.getTime() + input.hours * 3_600_000),
        },
      });
      await db.deal.update({ where: { id: input.dealId }, data: { status: 'IN_DISPUTE' } });
      await db.shipment.update({
        where: { id: input.shipmentId },
        data: { status: 'IN_DISPUTE' },
      });
      await db.auditEntry.create({
        data: {
          actorId,
          actorRole: 'CRUSHER',
          entityType: 'Dispute',
          entityId: dispute.id,
          action: input.automatic ? 'dispute.auto-opened' : 'dispute.opened',
          after: {
            dealId: input.dealId,
            heldCents: input.heldCents.toString(),
            evidenceIds: input.evidenceIds,
          } as never,
          reason: input.description,
        },
      });
      await this.outbox.append(tx, {
        type: EVENTS.disputeOpened,
        payload: {
          disputeId: dispute.id,
          dealId: input.dealId,
          buyerId: input.buyerId,
          sellerId: input.sellerId,
          openedBy: input.openedBy,
          automatic: input.automatic,
        },
      });
      const view = this.view(dispute);
      if (store) await store(db, view);
      return view;
    });
  }

  private async contestedAmount(dealId: string, at: Date): Promise<bigint> {
    const deal = await this.prisma.deal.findUnique({ where: { id: dealId } });
    const delivery = await this.prisma.delivery.findUnique({ where: { dealId } });
    if (!deal || !delivery || !deal.lockedWeightKg) return 0n;
    const weight = delivery.receivedWeightKg ?? delivery.loadedWeightKg ?? deal.lockedWeightKg;
    const grossCents = (weight * deal.lockedPriceCents) / 1_000n;
    const bps = await this.settings.getNumber('toleranceBps', at);
    return (grossCents * BigInt(bps)) / 10_000n || grossCents;
  }

  private async requireParty(row: DisputeRow, caller: Caller): Promise<void> {
    if (ADMIN.includes(caller.role)) return;
    const deal = await this.prisma.deal.findUnique({ where: { id: row.dealId } });
    if (!deal) throw new DomainError('NOT_FOUND', 'الصفقة غير موجودة');
    this.requireDealParty(deal, caller);
  }

  private requireDealParty(
    deal: { buyerId: string; sellerId: string },
    caller: Caller,
  ): void {
    if (ADMIN.includes(caller.role)) return;
    if (deal.buyerId !== caller.id && deal.sellerId !== caller.id) {
      throw new DomainError('NOT_DEAL_PARTY', 'الطرف ليس أحد طرفي الصفقة');
    }
  }

  private view(row: DisputeRow): Record<string, unknown> {
    return {
      id: row.id,
      dealId: row.dealId,
      shipmentId: row.shipmentId,
      openedBy: row.openedBy,
      status: row.status as DisputeStatus,
      decision: row.decision,
      description: row.description,
      evidenceIds: (row.evidenceIds as string[] | null) ?? [],
      heldCents: row.heldCents,
      deductedCents: row.deductedCents,
      holdEntryId: row.holdEntryId,
      correctionEntryId: row.correctionEntryId,
      windowClosesAt: row.windowClosesAt,
      windowReopenedAt: row.windowReopenedAt,
      reviewedBy: row.reviewedBy,
      reviewNote: row.reviewNote,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
    };
  }
}
