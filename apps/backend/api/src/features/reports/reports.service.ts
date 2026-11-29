import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { SettingsService } from '../settings';

const FINANCIAL_REPORTS = [
  'statements',
  'aging',
  'commissions',
  'shipments',
  'price-history',
  'settlement-summary',
  'exposure',
] as const;
export type FinancialReportName = (typeof FINANCIAL_REPORTS)[number];

/**
 * Reports (B2 · Sprint 8 tickets 8.2/8.3, Sprint 10 ticket 10.2).
 * HARD RULE: financial numbers come from the LEDGER directly — never from
 * a projection (ticket 8.3). The dashboard is operational and may lag.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** GET /reports/dashboard — operational projection (RPT-1). */
  async dashboard(): Promise<Record<string, unknown>> {
    const [
      pendingShipments,
      openDeals,
      paymentsToRecord,
      overdueDebts,
      balances,
      nextSettlement,
      priceRows,
    ] = await Promise.all([
      this.prisma.shipment.count({
        where: { status: { in: ['REGISTERED', 'APPROVED'] } },
      }),
      this.prisma.deal.count({
        where: { status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
      }),
      this.prisma.payment.count({ where: { recordStatus: 'PENDING' } }),
      this.prisma.debt.aggregate({
        where: { status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        _sum: { amountCents: true, paidCents: true },
      }),
      this.prisma.farmer.aggregate({ _sum: { balanceCents: true } }),
      this.prisma.settlement.findFirst({
        where: { status: 'SCHEDULED' },
        orderBy: { dueDate: 'asc' },
        select: { dueDate: true },
      }),
      this.prisma.priceRecord.findMany({
        orderBy: { validFrom: 'asc' },
        take: 50,
      }),
    ]);

    const overdueDebtsCents =
      (overdueDebts._sum.amountCents ?? 0n) -
      (overdueDebts._sum.paidCents ?? 0n);

    return {
      pendingShipments,
      openDeals,
      totalBalancesCents: balances._sum.balanceCents ?? 0n,
      overdueDebtsCents,
      paymentsToRecord,
      nextSettlementAt: nextSettlement?.dueDate ?? null,
      priceTrend: priceRows.map((p) => ({
        materialId: p.materialId,
        gradeId: p.gradeId,
        priceCents: p.priceCents,
        at: p.validFrom,
      })),
    };
  }

  /** GET /reports/:name — financial reports sourced from ledger; operational reports also served. */
  async financial(
    name: string,
    query: { from?: string; to?: string; groupBy?: string },
  ): Promise<Record<string, unknown>> {
    if (!(FINANCIAL_REPORTS as readonly string[]).includes(name)) {
      throw new DomainError('NOT_FOUND', 'تقرير غير موجود');
    }
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    switch (name) {
      case 'statements':
        return this.statementsReport(from, to);
      case 'aging':
        return this.agingReport();
      case 'commissions':
        return this.commissionsReport(from, to);
      case 'shipments':
        return this.shipmentsReport(from, to);
      case 'price-history':
        return this.priceHistoryReport(from, to);
      case 'settlement-summary':
        return this.settlementSummaryReport(from, to);
      case 'exposure':
        return this.exposureReport();
      default:
        throw new DomainError('NOT_FOUND', 'تقرير غير موجود');
    }
  }

  /** GET /reports/:name/export?format=csv (RPT-3). */
  async exportCsv(
    name: string,
    query: { from?: string; to?: string; groupBy?: string },
  ): Promise<string> {
    const report = await this.financial(name, query);
    const rows = Array.isArray(report.rows)
      ? (report.rows as Record<string, unknown>[])
      : [report as Record<string, unknown>];
    if (rows.length === 0) return '';
    const headers = Object.keys(rows[0]);
    const escape = (v: unknown): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => escape(r[h])).join(','));
    }
    return lines.join('\n');
  }

  /**
   * Exposure report (Sprint 10 ticket 10.2) — computed from the LEDGER,
   * not from a projection: exposure = open receivables minus payments.
   */
  async exposureReport(): Promise<Record<string, unknown>> {
    const rows = await this.prisma.ledgerEntry.findMany({
      where: {
        OR: [{ debit: 'CRUSHER_RECEIVABLE' }, { credit: 'CRUSHER_RECEIVABLE' }],
      },
      select: {
        debit: true,
        credit: true,
        amountCents: true,
        creditPartyId: true,
        debitPartyId: true,
        occurredAt: true,
      },
    });

    const byParty = new Map<
      string,
      { exposureCents: bigint; oldestAt: Date | null }
    >();
    for (const r of rows) {
      if (r.debit === 'CRUSHER_RECEIVABLE' && r.debitPartyId) {
        const agg = byParty.get(r.debitPartyId) ?? {
          exposureCents: 0n,
          oldestAt: null,
        };
        agg.exposureCents += r.amountCents;
        if (!agg.oldestAt || r.occurredAt < agg.oldestAt) {
          agg.oldestAt = r.occurredAt;
        }
        byParty.set(r.debitPartyId, agg);
      }
      if (r.credit === 'CRUSHER_RECEIVABLE' && r.creditPartyId) {
        const agg = byParty.get(r.creditPartyId) ?? {
          exposureCents: 0n,
          oldestAt: null,
        };
        agg.exposureCents -= r.amountCents;
        byParty.set(r.creditPartyId, agg);
      }
    }

    const now = Date.now();
    const rowsOut = [...byParty.entries()].map(([partyId, agg]) => {
      const ageDays = agg.oldestAt
        ? Math.floor((now - agg.oldestAt.getTime()) / 86_400_000)
        : 0;
      return {
        partyId,
        exposureCents: agg.exposureCents,
        oldestOpenAt: agg.oldestAt,
        ageDays,
        bucket: ageDays > 30 ? '30+' : ageDays > 14 ? '15-30' : ageDays > 7 ? '8-14' : '0-7',
      };
    });

    const total = rowsOut.reduce((s, r) => s + r.exposureCents, 0n);
    return {
      totalExposureCents: total,
      exposureCapCents: BigInt(
        await this.settings.getNumber('exposureCapCents'),
      ),
      rows: rowsOut,
    };
  }

  // ── report builders (all read the ledger directly) ──────────────────

  private async statementsReport(from?: Date, to?: Date) {
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        ...(from || to
          ? {
              occurredAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      orderBy: { occurredAt: 'asc' },
    });
    const byParty = new Map<string, bigint>();
    for (const e of entries) {
      if (e.debitPartyId) {
        byParty.set(
          e.debitPartyId,
          (byParty.get(e.debitPartyId) ?? 0n) + e.amountCents,
        );
      }
      if (e.creditPartyId) {
        byParty.set(
          e.creditPartyId,
          (byParty.get(e.creditPartyId) ?? 0n) - e.amountCents,
        );
      }
    }
    return {
      name: 'statements',
      from: from ?? null,
      to: to ?? null,
      rows: [...byParty.entries()].map(([partyId, balanceCents]) => ({
        partyId,
        balanceCents,
      })),
      entryCount: entries.length,
    };
  }

  private async agingReport() {
    // Financial aging from ledger receivable accounts (ledger-direct).
    const receivableAccounts = ['CRUSHER_RECEIVABLE', 'FARMER_RECEIVABLE'] as const;
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        OR: [
          { debit: { in: [...receivableAccounts] as never[] } },
          { credit: { in: [...receivableAccounts] as never[] } },
        ],
      },
      select: {
        debit: true,
        credit: true,
        debitPartyId: true,
        creditPartyId: true,
        amountCents: true,
        occurredAt: true,
      },
      orderBy: { occurredAt: 'asc' },
    });
    const byParty = new Map<string, { balance: bigint; oldestDebitAt: Date | null }>();
    for (const e of entries) {
      if (receivableAccounts.includes(e.debit as any) && e.debitPartyId) {
        const agg = byParty.get(e.debitPartyId) ?? { balance: 0n, oldestDebitAt: null };
        agg.balance += e.amountCents;
        if (!agg.oldestDebitAt || e.occurredAt < agg.oldestDebitAt) agg.oldestDebitAt = e.occurredAt;
        byParty.set(e.debitPartyId, agg);
      }
      if (receivableAccounts.includes(e.credit as any) && e.creditPartyId) {
        const agg = byParty.get(e.creditPartyId) ?? { balance: 0n, oldestDebitAt: null };
        agg.balance -= e.amountCents;
        byParty.set(e.creditPartyId, agg);
      }
    }
    const now = Date.now();
    const buckets = { '0-7': 0n, '8-14': 0n, '15-30': 0n, '30+': 0n };
    let totalCents = 0n;
    for (const agg of byParty.values()) {
      if (agg.balance <= 0n) continue;
      totalCents += agg.balance;
      const age = agg.oldestDebitAt ? Math.floor((now - agg.oldestDebitAt.getTime()) / 86_400_000) : 0;
      if (age <= 7) buckets['0-7'] += agg.balance;
      else if (age <= 14) buckets['8-14'] += agg.balance;
      else if (age <= 30) buckets['15-30'] += agg.balance;
      else buckets['30+'] += agg.balance;
    }
    return {
      name: 'aging',
      rows: Object.entries(buckets).map(([bucket, amountCents]) => ({ bucket, amountCents })),
      totalCents,
    };
  }

  private async commissionsReport(from?: Date, to?: Date) {
    // Financial commissions from ledger fee accounts (ledger-direct).
    const feeAccounts = ['BROKERAGE_FEE', 'CONSIGNMENT_FEE', 'COLLECTOR_FEE'] as const;
    const rows = await this.prisma.ledgerEntry.findMany({
      where: {
        credit: { in: [...feeAccounts] as never[] },
        ...(from || to
          ? { occurredAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
          : {}),
      },
      select: { credit: true, amountCents: true },
    });
    const byType = new Map<string, { totalCents: bigint; count: number }>();
    for (const r of rows) {
      const type =
        r.credit === 'BROKERAGE_FEE'
          ? 'BROKERAGE'
          : r.credit === 'CONSIGNMENT_FEE'
            ? 'CONSIGNMENT'
            : 'COLLECTOR';
      const agg = byType.get(type) ?? { totalCents: 0n, count: 0 };
      agg.totalCents += r.amountCents;
      agg.count += 1;
      byType.set(type, agg);
    }
    return {
      name: 'commissions',
      rows: [...byType.entries()].map(([type, v]) => ({ type, totalCents: v.totalCents, count: v.count })),
      grandTotalCents: rows.reduce((s, c) => s + c.amountCents, 0n),
    };
  }

  private async shipmentsReport(from?: Date, to?: Date) {
    // Operational report (not a financial ledger figure).
    const rows = await this.prisma.shipment.groupBy({
      by: ['status'],
      _count: true,
      where: {
        ...(from || to
          ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
          : {}),
      },
    });
    return {
      name: 'shipments',
      rows: rows.map((r) => ({ status: r.status, count: r._count })),
    };
  }

  private async priceHistoryReport(from?: Date, to?: Date) {
    // Operational/catalog report (not a financial ledger figure).
    const rows = await this.prisma.priceRecord.findMany({
      where: {
        ...(from || to
          ? { validFrom: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
          : {}),
      },
      orderBy: { validFrom: 'asc' },
    });
    return {
      name: 'price-history',
      rows: rows.map((p) => ({
        materialId: p.materialId,
        gradeId: p.gradeId,
        priceCents: p.priceCents,
        validFrom: p.validFrom,
        validTo: p.validTo,
      })),
    };
  }

  private async settlementSummaryReport(from?: Date, to?: Date) {
    // Financial settlement summary; amounts sourced from ledger settlement entries.
    const settlements = await this.prisma.settlement.findMany({
      where: {
        ...(from || to
          ? { dueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
          : {}),
      },
      select: { id: true, status: true, amountCents: true },
    });
    const refs = settlements.map((s) => `STL-${s.id}`);
    const ledgerRows = refs.length
      ? await this.prisma.ledgerEntry.findMany({
          where: { reference: { in: refs } },
          select: { reference: true, amountCents: true },
        })
      : [];
    const ledgerByRef = new Map<string, bigint>();
    for (const r of ledgerRows) {
      ledgerByRef.set(r.reference, (ledgerByRef.get(r.reference) ?? 0n) + r.amountCents);
    }
    const byStatus = new Map<string, { count: number; totalCents: bigint }>();
    for (const s of settlements) {
      const agg = byStatus.get(s.status) ?? { count: 0, totalCents: 0n };
      agg.count += 1;
      // Prefer ledger amount when posted; fall back to settlement amount for scheduled/unposted.
      agg.totalCents += ledgerByRef.get(`STL-${s.id}`) ?? s.amountCents;
      byStatus.set(s.status, agg);
    }
    return {
      name: 'settlement-summary',
      rows: [...byStatus.entries()].map(([status, v]) => ({
        status,
        count: v.count,
        totalCents: v.totalCents,
      })),
    };
  }
}
