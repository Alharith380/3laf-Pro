import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { asPrisma, PrismaUnitOfWork } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import { LedgerService } from '../ledger';
import { OutboxWriterImpl } from '../outbox';
import { SettingsService } from '../settings';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

export interface Caller {
  id: string;
  role: string;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function halfUpDiv(value: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) return 0n;
  const abs = value < 0n ? -value : value;
  const rounded = (abs + divisor / 2n) / divisor;
  return value < 0n ? -rounded : rounded;
}

function amountFrom(priceCents: bigint, weightKg: bigint): bigint {
  return halfUpDiv(priceCents * weightKg, 1_000n);
}

function monthKeyOf(at: Date): string {
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Investor (ordinary user) capital lifecycle.
 *  - Registration creates InvestorProfile + InvestorCapital(PENDING_RECEIPT).
 *  - OFFICE_MANAGER approves and confirms receipt -> RECEIVED.
 *  - FINANCE_MANAGER posts CASH_BANK -> INVESTOR_CAPITAL -> POSTED.
 *  - On deal approval every POSTED investor gets an InvestorDealShare snapshot.
 *  - A monthly run groups those shares into per-investor payouts, which finance
 *    approves by posting the expense/payable and cash entries.
 */
@Injectable()
export class InvestorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly outbox: OutboxWriterImpl,
    private readonly idempotency: IdempotencyService,
  ) {}

  private async requireProfile(userId: string) {
    const profile = await this.prisma.investorProfile.findUnique({
      where: { userId },
      include: { capital: true, user: true },
    });
    if (!profile) throw new DomainError('NOT_FOUND', 'ملف المستثمر غير موجود');
    return profile;
  }

  private view(profile: Awaited<ReturnType<InvestorsService['requireProfile']>>) {
    const c = profile.capital;
    return {
      id: profile.userId,
      userId: profile.userId,
      fullName: profile.user.fullName,
      phone: profile.user.phone,
      accountStatus: profile.user.status,
      nationalId: profile.nationalId,
      iban: profile.iban,
      address: profile.address,
      requestedAmountCents: profile.requestedAmountCents,
      capitalAmountCents: c?.amountCents ?? profile.requestedAmountCents,
      capitalStatus: c?.status ?? 'PENDING_RECEIPT',
      receivedAt: c?.receivedAt ?? null,
      postedAt: c?.postedAt ?? null,
      rejectionReason: profile.user.rejectionReason ?? c?.rejectionReason ?? null,
      createdAt: profile.createdAt,
    };
  }

  /** GET /investors — admin only; finance sees only field roles by construction. */
  async list(query: { status?: string }) {
    const rows = await this.prisma.user.findMany({
      where: {
        role: 'INVESTOR',
        ...(query.status ? { status: query.status as never } : {}),
      },
      include: { investorProfile: { include: { capital: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows
      .filter((u) => u.investorProfile)
      .map((u) =>
        this.view({
          ...u.investorProfile!,
          user: u,
          capital: u.investorProfile!.capital,
        }),
      );
  }

  async getById(id: string) {
    return this.view(await this.requireProfile(id));
  }

  /** OFFICE_MANAGER approves the account and confirms cash receipt. */
  async approve(id: string, note: string | undefined, caller: Caller, idempotencyKey?: string) {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'investors.approve', id, note: note ?? null, actorId: caller.id },
      async ({ store }) => {
        const profile = await this.requireProfile(id);
        if (profile.user.status !== 'PENDING' || profile.capital?.status !== 'PENDING_RECEIPT') {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن اعتماد هذا الطلب');
        }
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          await db.user.update({ where: { id }, data: { status: 'ACTIVE' } });
          await db.investorCapital.update({
            where: { investorId: id },
            data: {
              status: 'RECEIVED',
              receivedById: caller.id,
              receivedAt: new Date(),
              receiptNote: note ?? null,
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'InvestorCapital',
              entityId: id,
              action: 'investor.approved',
              after: { status: 'RECEIVED' } as never,
              reason: note ?? 'تأكيد استلام مبلغ المستثمر',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.investorApproved,
            payload: {
              investorId: id,
              message: 'تم اعتماد حسابك وتأكيد استلام مبلغ الاستثمار',
            },
          });
          const updated = await db.investorProfile.findUnique({
            where: { userId: id },
            include: { capital: true, user: true },
          });
          const res = this.view(updated!);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async reject(id: string, reason: string, caller: Caller, idempotencyKey?: string) {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'investors.reject', id, reason, actorId: caller.id },
      async ({ store }) => {
        if (!reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب الرفض مطلوب', [{ path: 'reason' }]);
        }
        const profile = await this.requireProfile(id);
        if (profile.user.status !== 'PENDING') {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن رفض هذا الطلب');
        }
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          await db.user.update({
            where: { id },
            data: { status: 'REJECTED', rejectionReason: reason },
          });
          await db.investorCapital.update({
            where: { investorId: id },
            data: { status: 'REJECTED', rejectionReason: reason },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'InvestorCapital',
              entityId: id,
              action: 'investor.rejected',
              after: { status: 'REJECTED', reason } as never,
              reason,
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.userRejected,
            payload: { userId: id, investorId: id, reason },
          });
          const res = await this.getById(id);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** FINANCE_MANAGER posts the received cash into the capital account. */
  async postCapital(id: string, caller: Caller, idempotencyKey?: string) {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'investors.postCapital', id, actorId: caller.id },
      async ({ store }) => {
        const profile = await this.requireProfile(id);
        const capital = profile.capital;
        if (!capital) throw new DomainError('NOT_FOUND', 'رأس مال المستثمر غير موجود');
        if (capital.status === 'POSTED') {
          const res = this.view(profile) as Record<string, unknown>;
          return this.prisma.$transaction(async (tx) => {
            await store(tx, res);
            return res;
          });
        }
        if (capital.status !== 'RECEIVED') {
          throw new DomainError(
            'CAPITAL_NOT_RECEIVED',
            'لم يؤكد مدير المكتب استلام المبلغ بعد',
          );
        }
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const entry = await this.ledger.postEntry(tx, {
            reference: `INVESTOR-CAPITAL-${id}`,
            debit: 'CASH_BANK',
            credit: 'INVESTOR_CAPITAL',
            creditPartyId: id,
            amountCents: capital.amountCents,
            createdBy: caller.id,
            idempotencyKey: `investor-capital-${id}`,
            note: 'رأس مال مستثمر مستلم',
          });
          await db.investorCapital.update({
            where: { investorId: id },
            data: {
              status: 'POSTED',
              postedById: caller.id,
              postedAt: new Date(),
              ledgerEntryId: entry.entryId,
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'InvestorCapital',
              entityId: id,
              action: 'investor.capital-posted',
              after: { status: 'POSTED', amountCents: capital.amountCents.toString() } as never,
              reason: 'إضافة مبلغ المستثمر إلى رأس المال',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.investorCapitalPosted,
            payload: { investorId: id, message: 'تمت إضافة مبلغك إلى رأس مال المنصة' },
          });
          const res = await this.getById(id);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** Called atomically from DealsService.approve(). */
  async createSharesForDeal(
    input: {
      dealId: string;
      priceCents: bigint;
      weightKg: bigint;
      approvedAt: Date;
    },
    tx?: Tx,
  ): Promise<void> {
    const db = tx ? asPrisma(tx) : this.prisma;
    const capitals = await db.investorCapital.findMany({
      where: { status: 'POSTED' },
      select: { investorId: true, amountCents: true },
    });
    if (!capitals.length) return;
    const totalPoolCents = capitals.reduce((sum, c) => sum + c.amountCents, 0n);
    if (totalPoolCents <= 0n) return;

    const profitBps = BigInt(await this.settings.getNumber('investorProfitBps'));
    const dealProfitBps = BigInt(await this.settings.getNumber('investorDealProfitBps'));
    const grossCents = amountFrom(input.priceCents, input.weightKg);
    const profitBaseCents = halfUpDiv(grossCents * dealProfitBps, 10_000n);
    const monthKey = monthKeyOf(input.approvedAt);

    const data = capitals.map((c) => {
      const shareBps = Number(halfUpDiv(c.amountCents * 10_000n, totalPoolCents));
      const profitCents = halfUpDiv(
        profitBaseCents * BigInt(shareBps) * profitBps,
        10_000n * 10_000n,
      );
      return {
        dealId: input.dealId,
        investorId: c.investorId,
        capitalCents: c.amountCents,
        totalPoolCents,
        shareBps,
        profitBaseCents,
        profitBps: Number(profitBps),
        profitCents,
        monthKey,
      };
    });
    await db.investorDealShare.createMany({ data, skipDuplicates: true });
  }

  /** Called atomically from DealsService.cancel(). */
  async cancelSharesForDeal(dealId: string, tx?: Tx): Promise<void> {
    const db = tx ? asPrisma(tx) : this.prisma;
    await db.investorDealShare.updateMany({
      where: { dealId, status: 'ACTIVE' },
      data: { status: 'CANCELLED' },
    });
  }

  /** GET /investors/me — investor's own data and capital summary. */
  async myProfile(userId: string) {
    const profile = await this.requireProfile(userId);
    const [paid, pending, shares, pool] = await Promise.all([
      this.prisma.investorProfitPayout.aggregate({
        where: { investorId: userId, status: 'PAID' },
        _sum: { amountCents: true },
      }),
      this.prisma.investorProfitPayout.aggregate({
        where: { investorId: userId, status: 'PENDING' },
        _sum: { amountCents: true },
      }),
      this.prisma.investorDealShare.count({
        where: { investorId: userId, status: 'ACTIVE' },
      }),
      this.prisma.investorCapital.aggregate({
        where: { status: 'POSTED' },
        _sum: { amountCents: true },
      }),
    ]);
    return {
      ...this.view(profile),
      investedDealsCount: shares,
      totalPoolCents: pool._sum.amountCents ?? 0n,
      paidProfitCents: paid._sum.amountCents ?? 0n,
      pendingProfitCents: pending._sum.amountCents ?? 0n,
    };
  }

  /** GET /investors/me/deals — every deal this investor's money entered. */
  async myDeals(userId: string, from?: string, to?: string) {
    const shares = await this.prisma.investorDealShare.findMany({
      where: {
        investorId: userId,
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!shares.length) return [];
    const deals = await this.prisma.deal.findMany({
      where: { id: { in: shares.map((s) => s.dealId) } },
    });
    const shipments = await this.prisma.shipment.findMany({
      where: { id: { in: deals.map((d) => d.shipmentId) } },
      select: { id: true, materialId: true, gradeId: true, plateNumber: true },
    });
    const dealMap = new Map(deals.map((d) => [d.id, d]));
    const shipmentMap = new Map(shipments.map((s) => [s.id, s]));
    return shares.map((s) => {
      const deal = dealMap.get(s.dealId);
      const shipment = deal ? shipmentMap.get(deal.shipmentId) : undefined;
      return {
        id: s.id,
        dealId: s.dealId,
        dealStatus: deal?.status ?? 'UNKNOWN',
        shipmentId: deal?.shipmentId ?? null,
        materialId: shipment?.materialId ?? null,
        plateNumber: shipment?.plateNumber ?? null,
        monthKey: s.monthKey,
        status: s.status,
        capitalCents: s.capitalCents,
        totalPoolCents: s.totalPoolCents,
        shareBps: s.shareBps,
        profitBaseCents: s.profitBaseCents,
        profitBps: s.profitBps,
        profitCents: s.profitCents,
        createdAt: s.createdAt,
      };
    });
  }

  async myProfits(userId: string) {
    const rows = await this.prisma.investorProfitPayout.findMany({
      where: { investorId: userId },
      include: { run: true },
      orderBy: { run: { monthKey: 'desc' } },
    });
    return rows.map((p) => ({
      id: p.id,
      monthKey: p.run.monthKey,
      amountCents: p.amountCents,
      status: p.status,
      paidAt: p.paidAt,
      runStatus: p.run.status,
    }));
  }

  private monthBounds(monthKey: string): { start: Date; end: Date } {
    if (!MONTH_RE.test(monthKey)) {
      throw new DomainError('VALIDATION_ERROR', 'صيغة الشهر غير صحيحة (YYYY-MM)', [
        { path: 'monthKey' },
      ]);
    }
    const [year, month] = monthKey.split('-').map(Number);
    return {
      start: new Date(Date.UTC(year, month - 1, 1)),
      end: new Date(Date.UTC(year, month, 1)),
    };
  }

  /** Monthly DRAFT run — safe to repeat for the same month. */
  async createProfitRun(monthKey: string, caller: Caller, idempotencyKey?: string) {
    return this.idempotency.run(
      idempotencyKey,
      { action: 'investors.createProfitRun', monthKey, actorId: caller.id },
      async ({ store }) => {
        const existing = await this.prisma.investorProfitRun.findUnique({
          where: { monthKey },
          include: { payouts: true },
        });
        if (existing) {
          return this.prisma.$transaction(async (tx) => {
            await store(tx, existing);
            return existing;
          });
        }
        const { start, end } = this.monthBounds(monthKey);

        const shares = await this.prisma.investorDealShare.findMany({
          where: {
            status: 'ACTIVE',
            monthKey,
            createdAt: { gte: start, lt: end },
          },
        });
        if (!shares.length) {
          throw new DomainError('NOT_FOUND', 'لا توجد صفقات مشاركة في هذا الشهر');
        }
        const deals = await this.prisma.deal.findMany({
          where: { id: { in: [...new Set(shares.map((s) => s.dealId))] } },
          select: { id: true, status: true },
        });
        const cancelled = new Set(
          deals.filter((d) => d.status === 'CANCELLED').map((d) => d.id),
        );
        const grouped = new Map<string, { total: bigint; shareIds: string[] }>();
        for (const s of shares) {
          if (cancelled.has(s.dealId)) continue;
          const entry = grouped.get(s.investorId) ?? { total: 0n, shareIds: [] };
          entry.total += s.profitCents;
          entry.shareIds.push(s.id);
          grouped.set(s.investorId, entry);
        }
        if (!grouped.size) {
          throw new DomainError('NOT_FOUND', 'لا توجد أرباح مستحقة في هذا الشهر');
        }

        const totalCents = [...grouped.values()].reduce((sum, g) => sum + g.total, 0n);
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          let run;
          try {
            run = await db.investorProfitRun.create({
              data: {
                monthKey,
                totalCents,
                createdById: caller.id,
                payouts: {
                  create: [...grouped.entries()].map(([investorId, g]) => ({
                    investorId,
                    amountCents: g.total,
                    shareIds: g.shareIds as never,
                  })),
                },
              },
              include: { payouts: true },
            });
          } catch (e) {
            if ((e as { code?: string }).code === 'P2002') {
              const winner = await db.investorProfitRun.findUnique({
                where: { monthKey },
                include: { payouts: true },
              });
              if (winner) {
                await store(db, winner);
                return winner;
              }
            }
            throw e;
          }
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'InvestorProfitRun',
              entityId: run.id,
              action: 'investor.profit-run-created',
              after: { monthKey, totalCents: totalCents.toString() } as never,
              reason: 'حساب أرباح المستثمرين عن الشهر',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.investorProfitDue,
            payload: {
              monthKey,
              notifyUserIds: [...grouped.keys()],
            },
          });
          await store(db, run);
          return run;
        });
      },
    );
  }

  async listProfitRuns() {
    return this.prisma.investorProfitRun.findMany({
      include: { payouts: true },
      orderBy: { monthKey: 'desc' },
    });
  }

  async getProfitRun(id: string) {
    const run = await this.prisma.investorProfitRun.findUnique({
      where: { id },
      include: { payouts: true },
    });
    if (!run) throw new DomainError('NOT_FOUND', 'دفعة الأرباح غير موجودة');
    return run;
  }

  /** FINANCE_MANAGER approves and pays the monthly run. */
  async approveProfitRun(id: string, caller: Caller, idempotencyKey?: string) {
    return this.idempotency.run(
      idempotencyKey,
      { action: 'investors.approveProfitRun', id, actorId: caller.id },
      async ({ store }) => {
        const run = await this.getProfitRun(id);
        if (run.status === 'APPROVED') {
          return this.prisma.$transaction(async (tx) => {
            await store(tx, run);
            return run;
          });
        }

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          for (const payout of run.payouts) {
            const ref = `INVESTOR-PROFIT-${run.monthKey}-${payout.investorId}`;
            const accrual = await this.ledger.postEntry(tx, {
              reference: `${ref}-ACCRUE`,
              debit: 'INVESTOR_PROFIT_EXPENSE',
              credit: 'INVESTOR_PROFIT_PAYABLE',
              creditPartyId: payout.investorId,
              amountCents: payout.amountCents,
              createdBy: caller.id,
              idempotencyKey: `${ref}-accrue`,
              note: `أرباح مستثمر عن ${run.monthKey}`,
            });
            const payment = await this.ledger.postEntry(tx, {
              reference: `${ref}-PAY`,
              debit: 'INVESTOR_PROFIT_PAYABLE',
              credit: 'CASH_BANK',
              debitPartyId: payout.investorId,
              amountCents: payout.amountCents,
              createdBy: caller.id,
              idempotencyKey: `${ref}-pay`,
              note: `صرف أرباح مستثمر عن ${run.monthKey}`,
            });
            const settlement = await db.settlement.create({
              data: {
                partyId: payout.investorId,
                amountCents: payout.amountCents,
                dueDate: new Date(),
                status: 'EXECUTED',
                approvedBy: caller.id,
                approvedAt: new Date(),
                executedAt: new Date(),
                createdBy: caller.id,
              },
            });
            await db.investorProfitPayout.update({
              where: { id: payout.id },
              data: {
                status: 'PAID',
                ledgerEntryId: payment.entryId || accrual.entryId,
                settlementId: settlement.id,
                paidAt: new Date(),
              },
            });
            await this.outbox.append(tx, {
              type: EVENTS.investorProfitPaid,
              payload: {
                investorId: payout.investorId,
                monthKey: run.monthKey,
                amountCents: payout.amountCents.toString(),
                settlementId: settlement.id,
              },
            });
          }
          const updated = await db.investorProfitRun.update({
            where: { id },
            data: {
              status: 'APPROVED',
              approvedById: caller.id,
              approvedAt: new Date(),
            },
            include: { payouts: true },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'InvestorProfitRun',
              entityId: id,
              action: 'investor.profit-run-approved',
              after: { status: 'APPROVED', monthKey: run.monthKey } as never,
              reason: 'اعتماد وصرف أرباح المستثمرين',
            },
          });
          await store(db, updated);
          return updated;
        });
      },
    );
  }
}
