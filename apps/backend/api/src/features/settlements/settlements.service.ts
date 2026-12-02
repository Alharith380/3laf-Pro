import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS, POLICY } from '../../shared/domain/constants';
import { maskAccount } from '../../shared/domain/mask';
import {
  SETTLEMENT_STATUSES,
  assertEnum,
} from '../../shared/domain/enum-guards';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { LedgerService } from '../ledger';
import { SettingsService } from '../settings';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

/**
 * Settlements (B2 · Sprint 6).
 *  - Scheduled Mon/Thu from Policy; holidays roll to the next workday (STL-6)
 *  - No trader payout before the crusher's payment unless credit-approved
 *    and within exposureCapCents (STL-2/STL-3)
 *  - Execute above ownerApprovalAboveCents requires OWNER approval (STL-3)
 *  - Payout change freezes payouts 24h ⇒ DEFERRED keeps the amount reserved
 *    with no ledger entry, then returns to SCHEDULED (STL-5/STL-7)
 */
@Injectable()
export class SettlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(query: {
    status?: string;
    dueDate?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    assertEnum('status', query.status, SETTLEMENT_STATUSES);
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.dueDate
        ? {
            dueDate: {
              gte: new Date(query.dueDate),
              lt: new Date(new Date(query.dueDate).getTime() + 86_400_000),
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.settlement.findMany({
        where,
        orderBy: { dueDate: 'asc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.settlement.count({ where }),
    ]);
    return {
      data: rows.map((s) => this.view(s)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  async getById(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const s = await this.prisma.settlement.findUnique({ where: { id } });
    if (!s) throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
    if (!ADMIN.includes(caller.role) && s.partyId !== caller.id) {
      throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
    }
    return this.view(s);
  }

  /**
   * GET /settlements/dues — dues per party. A trader's due is NOT paid
   * before the crusher's payment unless credit-approved within the cap.
   */
  async dues(): Promise<Record<string, unknown>[]> {
    const settlements = await this.prisma.settlement.findMany({
      where: { status: { in: ['SCHEDULED', 'DEFERRED'] } },
      orderBy: { dueDate: 'asc' },
    });
    const exposureCap = BigInt(
      await this.settings.getNumber('exposureCapCents'),
    );

    const byParty = new Map<string, { amountCents: bigint; ids: string[] }>();
    for (const s of settlements) {
      const agg = byParty.get(s.partyId) ?? { amountCents: 0n, ids: [] };
      agg.amountCents += s.amountCents;
      agg.ids.push(s.id);
      byParty.set(s.partyId, agg);
    }

    const out: Record<string, unknown>[] = [];
    for (const [partyId, agg] of byParty) {
      // Exposure gate: dues beyond the cap are flagged, not paid.
      const exposure = await this.totalExposure();
      const beyondCap = exposure > exposureCap;
      out.push({
        partyId,
        dueCents: agg.amountCents,
        settlementIds: agg.ids,
        exposureCents: exposure,
        exposureCapCents: exposureCap,
        payable: !beyondCap,
        ...(beyondCap ? { blockedReason: 'CREDIT_LIMIT_EXCEEDED' } : {}),
      });
    }
    return out;
  }

  /**
   * POST /settlements/:id/execute — FINANCE_MANAGER.
   * DEFERRED during the payout-freeze window: no entry, no payout (STL-7).
   */
  async execute(
    id: string,
    actorId: string,
    txOverride?: Tx,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    const run = async (
      tx: Tx,
      store?: (response: Record<string, unknown>) => Promise<void>,
    ): Promise<Record<string, unknown>> => {
      const db = asPrisma(tx);
      const rows = await db.$queryRaw<
        {
          id: string;
          partyId: string;
          amountCents: bigint;
          status: string;
          deferredUntil: Date | null;
          dueDate: Date;
        }[]
      >`SELECT id, "partyId", "amountCents", status, "deferredUntil", "dueDate"
          FROM "Settlement" WHERE id = ${id} FOR UPDATE`;

      if (rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
      }
      const s = rows[0];

      if (s.status === 'DEFERRED') {
        throw new DomainError(
          'PAYOUT_CHANGE_FROZEN',
          'الصرف مؤجل أثناء فترة التجميد',
        );
      }
      if (s.status === 'EXECUTED') {
        throw new DomainError('DUPLICATE_ENTRY', 'التسوية منفّذة مسبقاً');
      }

      const payoutChangedAt = await this.payoutChangedAt(db, s.partyId);
      const freezeHours = await this.settings.getNumber('payoutFreezeHours');
      if (payoutChangedAt) {
        const freezeEnd = new Date(
          payoutChangedAt.getTime() + freezeHours * 3_600_000,
        );
        if (new Date() < freezeEnd) {
          await db.settlement.update({
            where: { id },
            data: {
              status: 'DEFERRED',
              deferredReason: 'صرف مستحقك مؤجل حتى انتهاء تجميد تغيير الحساب',
              deferredUntil: freezeEnd,
            },
          });
          await db.outboxEvent.create({
            data: {
              eventType: EVENTS.settlementDeferred,
              payload: {
                settlementId: id,
                partyId: s.partyId,
                deferredReason: 'payout-account-freeze',
                deferredUntil: freezeEnd.toISOString(),
                amountCents: s.amountCents.toString(),
              } as never,
            },
          });
          const res = {
            id,
            status: 'DEFERRED',
            deferredReason: 'صرف مستحقك مؤجل حتى انتهاء تجميد تغيير الحساب',
            deferredUntil: freezeEnd,
            amountCents: s.amountCents,
          };
          if (store) await store(res);
          return res;
        }
      }

      // Owner approval gate (STL-3).
      const approvalAbove = BigInt(
        await this.settings.getNumber('ownerApprovalAboveCents'),
      );
      const settlement = await db.settlement.findUnique({ where: { id } });
      if (
        settlement &&
        settlement.amountCents > approvalAbove &&
        !settlement.approvedAt
      ) {
        throw new DomainError(
          'SETTLEMENT_APPROVAL_REQUIRED',
          'المبلغ فوق سقف المالك ويلزم موافقة المالك',
        );
      }

      // Not due yet (STL-3).
      if (settlement && settlement.dueDate > new Date()) {
        throw new DomainError('SETTLEMENT_NOT_DUE', 'لم يحن موعد التسوية بعد');
      }

      // Exposure gate (STL-2).
      const exposureCap = BigInt(
        await this.settings.getNumber('exposureCapCents'),
      );
      const exposure = await this.totalExposureIn(db);
      if (exposure > exposureCap) {
        throw new DomainError(
          'CREDIT_LIMIT_EXCEEDED',
          'التعرّض يتجاوز السقف المسموح',
        );
      }

      // Exactly one ledger entry per settlement (idempotent by reference).
      const reference = `STL-${id}`;
      const existing = await db.ledgerEntry.findFirst({
        where: { reference },
      });
      let entryId: string | undefined;
      if (!existing) {
        const posted = await this.ledger.postEntry(tx, {
          reference,
          debit: 'CASH_BANK',
          credit: 'TRADER_PAYABLE',
          amountCents: s.amountCents,
          createdBy: actorId,
          idempotencyKey: `settle-${id}`,
          note: 'تنفيذ تسوية',
          creditPartyId: s.partyId,
        });
        entryId = posted.entryId;
      } else {
        entryId = existing.id;
      }

      await db.settlement.update({
        where: { id },
        data: { status: 'EXECUTED', executedAt: new Date() },
      });
      await db.outboxEvent.create({
        data: {
          eventType: EVENTS.settlementExecuted,
          payload: {
            settlementId: id,
            partyId: s.partyId,
            amountCents: s.amountCents.toString(),
          } as never,
        },
      });
      const res = {
        id,
        status: 'EXECUTED',
        entryId,
        amountCents: s.amountCents,
      };
      if (store) await store(res);
      return res;
    };

    if (txOverride) return run(txOverride);
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'settlements.execute', id, actorId },
      async ({ store }) =>
        this.prisma.$transaction((tx) =>
          run(tx as unknown as Tx, (res) => store(asPrisma(tx as any), res)),
        ),
    );
  }

  /** POST /settlements/:id/approve — OWNER for amounts above the cap (STL-3). */
  async approve(
    id: string,
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'settlements.approve', id, actorId },
      async ({ store }) => {
        const res = await this.prisma.$transaction(async (tx) => {
          const s = await tx.settlement.findUnique({ where: { id } });
          if (!s) throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
          if (s.status === 'EXECUTED') {
            throw new DomainError('INVALID_TRANSITION', 'التسوية منفّذة مسبقاً');
          }
          const next = await tx.settlement.update({
            where: { id },
            data: { approvedBy: actorId, approvedAt: new Date(), status: 'IN_REVIEW' },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'Settlement',
              entityId: id,
              action: 'settlement.approved',
              before: { status: s.status } as never,
              after: { status: next.status, amountCents: s.amountCents.toString() } as never,
            },
          });
          const view = this.view(next);
          await store(tx, view);
          return view;
        });
        return res;
      },
    );
  }

  /** GET /settlements/:id/statements — per-party statements (STL-4). */
  async statements(
    id: string,
    caller: Caller,
  ): Promise<Record<string, unknown>> {
    const s = await this.prisma.settlement.findUnique({ where: { id } });
    if (!s) throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
    if (!ADMIN.includes(caller.role) && s.partyId !== caller.id) {
      throw new DomainError('NOT_FOUND', 'التسوية غير موجودة');
    }
    return this.ledger.statement(s.partyId);
  }

  /**
   * POST /me/payout-account — password recheck + 24h freeze (STL-5).
   */
  async changePayoutAccount(
    userId: string,
    input: { account: string; password: string },
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'settlements.changePayoutAccount', userId, account: input.account },
      async ({ store }) => {
        const { verifyPassword } = await import('../../shared/infrastructure/crypto');
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !(await verifyPassword(user.passwordHash, input.password))) {
          throw new DomainError(
            'PASSWORD_RECHECK_REQUIRED',
            'يلزم إدخال كلمة المرور مجدداً',
          );
        }
        const freezeHours = await this.settings.getNumber('payoutFreezeHours');
        const now = new Date();
        const freezeEnd = new Date(now.getTime() + freezeHours * 3_600_000);

        const res = {
          payoutAccount: maskAccount(input.account),
          frozenUntil: freezeEnd,
          message: 'تم تغيير حساب الاستلام، ويُجمَّد الصرف 24 ساعة',
        };

        await this.prisma.$transaction(async (tx) => {
          // Payouts inside the window flip to DEFERRED (no entry, amount kept).
          await tx.settlement.updateMany({
            where: {
              partyId: userId,
              status: 'SCHEDULED',
              dueDate: { lte: freezeEnd },
            },
            data: {
              status: 'DEFERRED',
              deferredReason: 'صرف مستحقك مؤجل حتى انتهاء تجميد تغيير الحساب',
              deferredUntil: freezeEnd,
            },
          });

          await tx.user.update({
            where: { id: userId },
            data: { payoutAccount: input.account, payoutChangedAt: now },
          });
          await tx.auditEntry.create({
            data: {
              actorId: userId,
              actorRole: user.role,
              entityType: 'User',
              entityId: userId,
              action: 'payout-account.changed',
              before: { payoutAccount: maskAccount(user.payoutAccount) } as never,
              after: {
                payoutAccount: maskAccount(input.account),
                frozenUntil: freezeEnd.toISOString(),
              } as never,
              reason: 'تغيير حساب الاستلام',
            },
          });
          await store(tx, res);
        });

        return res;
      },
    );
  }

  /**
   * Schedule job: reactivate DEFERRED rows once their freeze expires (STL-7)
   * and emit settlement.due on settlement days (STL-1/STL-6).
   */
  async runSchedule(now: Date = new Date()): Promise<{
    created: number;
    reactivated: number;
  }> {
    const weekdays: number[] =
      (await this.settings.getPolicy('settlementWeekdays', now)) as number[];
    const days = Array.isArray(weekdays)
      ? weekdays
      : [...POLICY.settlementWeekdays];

    // 1) Reactivate DEFERRED whose freeze window has passed.
    const reactivated = await this.prisma.settlement.updateMany({
      where: { status: 'DEFERRED', deferredUntil: { lte: now } },
      data: { status: 'SCHEDULED', deferredReason: null, deferredUntil: null },
    });

    // 2) On a settlement day, emit settlement.due for rows due by that day.
    const due = days.includes(now.getDay())
      ? await this.prisma.settlement.findMany({
          where: {
            status: 'SCHEDULED',
            dueDate: { lte: this.rollToDate(now, days) },
          },
          take: 100,
        })
      : [];
    for (const s of due) {
      await this.prisma.$transaction(async (tx) => {
        const already = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "OutboxEvent"
          WHERE "eventType" = ${EVENTS.settlementDue}
            AND payload->>'settlementId' = ${s.id}
          LIMIT 1`;
        if (already.length === 0) {
          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.settlementDue,
              payload: {
                settlementId: s.id,
                partyId: s.partyId,
                amountCents: s.amountCents.toString(),
              } as never,
            },
          });
        }
      });
    }
    return { created: due.length, reactivated: reactivated.count };
  }

  /** Creates a scheduled settlement row (used by seeds/tests). */
  async schedule(input: {
    partyId: string;
    amountCents: bigint;
    dueDate: Date;
  }): Promise<Record<string, unknown>> {
    const s = await this.prisma.settlement.create({
      data: {
        partyId: input.partyId,
        amountCents: input.amountCents,
        dueDate: input.dueDate,
        status: 'SCHEDULED',
      },
    });
    return this.view(s);
  }

  private async payoutChangedAt(
    db: ReturnType<typeof asPrisma>,
    partyId: string,
  ): Promise<Date | null> {
    const user = await db.user.findUnique({
      where: { id: partyId },
      select: { payoutChangedAt: true },
    });
    return user?.payoutChangedAt ?? null;
  }

  private async totalExposure(): Promise<bigint> {
    const rows = await this.prisma.creditAccount.aggregate({
      _sum: { exposureCents: true },
    });
    return rows._sum.exposureCents ?? 0n;
  }

  private async totalExposureIn(
    db: ReturnType<typeof asPrisma>,
  ): Promise<bigint> {
    const rows = await db.creditAccount.aggregate({
      _sum: { exposureCents: true },
    });
    return rows._sum.exposureCents ?? 0n;
  }

  /** Roll a date to the next allowed settlement weekday (STL-6 holiday rule). */
  private rollToDate(now: Date, days: number[]): Date {
    const d = new Date(now);
    for (let i = 0; i < 8; i++) {
      if (days.includes(d.getDay())) return d;
      d.setDate(d.getDate() + 1);
    }
    return d;
  }

  private view(s: {
    id: string;
    partyId: string;
    amountCents: bigint;
    dueDate: Date;
    status: string;
    deferredReason: string | null;
    deferredUntil: Date | null;
    approvedBy: string | null;
    approvedAt: Date | null;
    executedAt: Date | null;
    createdAt: Date;
  }): Record<string, unknown> {
    return {
      id: s.id,
      partyId: s.partyId,
      amountCents: s.amountCents,
      dueDate: s.dueDate,
      status: s.status,
      deferredReason: s.deferredReason,
      deferredUntil: s.deferredUntil,
      approvedBy: s.approvedBy,
      approvedAt: s.approvedAt,
      executedAt: s.executedAt,
      createdAt: s.createdAt,
    };
  }
}
