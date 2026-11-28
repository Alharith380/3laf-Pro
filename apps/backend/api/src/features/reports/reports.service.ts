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

  /** GET /reports/:name — six financial reports, straight from the ledger. */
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
    const debts = await this.prisma.debt.findMany({
      where: { status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
    });
    const now = Date.now();
    const buckets = { '0-7': 0n, '8-14': 0n, '15-30': 0n, '30+': 0n };
    for (const d of debts) {
      const age = Math.floor((now - d.createdAt.getTime()) / 86_400_000);
      const open = d.amountCents - d.paidCents;
      if (age <= 7) buckets['0-7'] += open;
      else if (age <= 14) buckets['8-14'] += open;
      else if (age <= 30) buckets['15-30'] += open;
      else buckets['30+'] += open;
    }
    return {
      name: 'aging',
      rows: Object.entries(buckets).map(([bucket, amountCents]) => ({
        bucket,
        amountCents,
      })),
      totalCents: debts.reduce((s, d) => s + (d.amountCents - d.paidCents), 0n),
    };
  }

  private async commissionsReport(from?: Date, to?: Date) {
    const rows = await this.prisma.commission.findMany({
      where: {
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
    });
    const byType = new Map<string, bigint>();
    for (const c of rows) {
      byType.set(c.type, (byType.get(c.type) ?? 0n) + c.amountCents);
    }
    return {
      name: 'commissions',
      rows: [...byType.entries()].map(([type, totalCents]) => ({
        type,
        totalCents,
        count: rows.filter((r) => r.type === type).length,
      })),
      grandTotalCents: rows.reduce((s, c) => s + c.amountCents, 0n),
    };
  }

  private async shipmentsReport(from?: Date, to?: Date) {
    const rows = await this.prisma.shipment.groupBy({
      by: ['status'],
      _count: true,
      where: {
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
    });
    return {
      name: 'shipments',
      rows: rows.map((r) => ({ status: r.status, count: r._count })),
    };
  }

  private async priceHistoryReport(from?: Date, to?: Date) {
    const rows = await this.prisma.priceRecord.findMany({
      where: {
        ...(from || to
          ? {
              validFrom: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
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
    const rows = await this.prisma.settlement.groupBy({
      by: ['status'],
      _count: true,
      _sum: { amountCents: true },
      where: {
        ...(from || to
          ? {
              dueDate: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
    });
    return {
      name: 'settlement-summary',
      rows: rows.map((r) => ({
        status: r.status,
        count: r._count,
        totalCents: r._sum.amountCents ?? 0n,
      })),
    };
  }
}
