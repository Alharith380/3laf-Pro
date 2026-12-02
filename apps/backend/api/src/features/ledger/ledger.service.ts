import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import {
  LedgerPort,
  PostEntryInput,
  PostEntryResult,
} from '../../shared/application/ports/internal/ledger.port';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

/**
 * Append-only ledger (B2 · Sprint 4).
 *  - Entries are balanced: sum(debit) === sum(credit) per entry pair (UNBALANCED_ENTRY)
 *  - A unique receipt number per entry (DB sequence via ReceiptSequence row lock)
 *  - Closed periods reject new entries
 *  - UPDATE/DELETE blocked by a DB trigger (append-only even for DB role)
 *  - Balance is ALWAYS computed as the sum of entries — never a stored field (LED-1)
 */
@Injectable()
export class LedgerService implements LedgerPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * postEntry — the single write path (SPRINTS rule #3).
   * Idempotency: same idempotencyKey returns the original entry (DUPLICATE_ENTRY
   * is raised when the key was used with a different payload).
   */
  async postEntry(tx: unknown, input: PostEntryInput): Promise<PostEntryResult> {
    const db = tx ? asPrisma(tx as Tx) : this.prisma;

    if (input.amountCents <= 0n) {
      throw new DomainError('VALIDATION_ERROR', 'قيمة القيد يجب أن تكون موجبة');
    }
    if (input.debit === input.credit) {
      throw new DomainError(
        'UNBALANCED_ENTRY',
        'الطرف المدين والدائن لا يمكن أن يكونا نفس الحساب',
      );
    }

    // Idempotency by (reference + idempotencyKey) — replay-safe.
    const idemRef = `${input.reference}#${input.idempotencyKey}`;
    const existing = await db.ledgerEntry.findFirst({
      where: { reference: idemRef },
    });
    if (existing) {
      const sameAmount =
        existing.amountCents === input.amountCents &&
        existing.debit === input.debit &&
        existing.credit === input.credit;
      if (!sameAmount) {
        throw new DomainError(
          'IDEMPOTENCY_CONFLICT',
          'نفس المفتاح بطلب مختلف',
        );
      }
      return { entryId: existing.id, receiptNumber: existing.receiptNumber };
    }

    // Reject posting into a closed period.
    const now = new Date();
    const closed = await db.ledgerPeriod.findFirst({
      where: { closedAt: { not: null }, startsAt: { lte: now } },
    });
    if (closed) {
      throw new DomainError('INVALID_TRANSITION', 'الفترة المحاسبية مغلقة');
    }

    // Lock the singleton sequence row for a unique receipt number.
    const seqRows = await db.$queryRaw<
      { id: string; nextValue: number }[]
    >`SELECT id, "nextValue" FROM "ReceiptSequence" WHERE id = 'singleton' FOR UPDATE`;
    if (seqRows.length === 0) {
      await db.receiptSequence.create({ data: { id: 'singleton', nextValue: 1 } });
    }
    const seq = (db as unknown as PrismaLike).receiptSequence;
    const current = await seq.findUnique({ where: { id: 'singleton' } });
    const receiptNumber = current?.nextValue ?? 1;
    await seq.update({
      where: { id: 'singleton' },
      data: { nextValue: receiptNumber + 1 },
    });

    const entry = await db.ledgerEntry.create({
      data: {
        receiptNumber,
        debit: input.debit as never,
        credit: input.credit as never,
        debitPartyId: input.debitPartyId ?? null,
        creditPartyId: input.creditPartyId ?? null,
        amountCents: input.amountCents,
        reference: idemRef,
        note: input.note ?? null,
        createdBy: input.createdBy,
      },
    });

    // Maintain account rows (the "account tree" LED-3).
    const dbx = db as unknown as PrismaLike;
    await this.touchAccount(dbx, input.debit, input.debitPartyId);
    await this.touchAccount(dbx, input.credit, input.creditPartyId);

    return { entryId: entry.id, receiptNumber: entry.receiptNumber };
  }

  /** Convenience for callers without an explicit tx; still atomic. */
  async post(input: PostEntryInput): Promise<PostEntryResult> {
    return this.prisma.$transaction((tx) => this.postEntry(tx, input));
  }

  /** GET /ledger/accounts — the chart of accounts (LED-3). */
  async accounts(): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.account.findMany({ orderBy: { code: 'asc' } });
    return rows.map((a) => ({
      id: a.id,
      code: a.code,
      partyId: a.partyId,
      label: a.label,
    }));
  }

  /** GET /ledger/entries — read-only (LED-1: no PATCH/DELETE endpoints). */
  async entries(query: {
    account?: string;
    reference?: string;
    from?: string;
    to?: string;
    partyId?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 50);
    const where = {
      ...(query.reference ? { reference: { contains: query.reference } } : {}),
      ...(query.account
        ? {
            OR: [
              { debit: query.account as never },
              { credit: query.account as never },
            ],
          }
        : {}),
      ...(query.partyId
        ? {
            OR: [
              { debitPartyId: query.partyId },
              { creditPartyId: query.partyId },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            occurredAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    return {
      data: rows.map((e) => this.entryView(e)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /**
   * GET /ledger/balance — balance = sum of entries, never a stored field.
   * For a scoped account: amounts debited to it minus amounts credited from it.
   */
  async balance(
    account?: string,
    partyId?: string,
  ): Promise<Record<string, unknown>> {
    const rows = await this.prisma.ledgerEntry.findMany({
      where: {
        ...(account
          ? { OR: [{ debit: account as never }, { credit: account as never }] }
          : {}),
        ...(partyId
          ? { OR: [{ debitPartyId: partyId }, { creditPartyId: partyId }] }
          : {}),
      },
      select: { debit: true, credit: true, amountCents: true },
    });
    let debitTotal = 0n;
    let creditTotal = 0n;
    let balance = 0n;
    for (const r of rows) {
      debitTotal += r.amountCents;
      creditTotal += r.amountCents;
      if (account) {
        if (r.debit === account) balance += r.amountCents;
        if (r.credit === account) balance -= r.amountCents;
      } else {
        balance += r.amountCents; // unscoped = total posted volume
      }
    }
    return {
      account: account ?? null,
      partyId: partyId ?? null,
      balanceCents: balance,
      entryCount: rows.length,
      debitTotalCents: debitTotal,
      creditTotalCents: creditTotal,
    };
  }

  /** GET /ledger/statement — party statement (STL-4). */
  async statement(
    partyId: string,
    from?: string,
    to?: string,
  ): Promise<Record<string, unknown>> {
    const rows = await this.prisma.ledgerEntry.findMany({
      where: {
        OR: [{ debitPartyId: partyId }, { creditPartyId: partyId }],
        ...(from || to
          ? {
              occurredAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { occurredAt: 'asc' },
    });
    let running = 0n;
    const lines = rows.map((e) => {
      const isDebitSide = e.debitPartyId === partyId;
      running += isDebitSide ? e.amountCents : -e.amountCents;
      return { ...this.entryView(e), runningCents: running };
    });
    return {
      partyId,
      from: from ?? null,
      to: to ?? null,
      lines,
      closingBalanceCents: running,
    };
  }

  /**
   * POST /ledger/reverse — creates the OPPOSITE entry pointing at the
   * original via reversesEntryId. The original never changes (LED-1/DSP-5).
   */
  async reverse(
    input: { entryId: string; reason: string },
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'ledger.reverse', entryId: input.entryId, reason: input.reason, actorId },
      async ({ store }) => {
        if (!input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب العكس مطلوب');
        }
        const original = await this.prisma.ledgerEntry.findUnique({
          where: { id: input.entryId },
        });
        if (!original) throw new DomainError('NOT_FOUND', 'القيد غير موجود');
        if (original.reversesEntryId) {
          throw new DomainError('DUPLICATE_ENTRY', 'القيد معكوس مسبقاً');
        }

        return this.prisma.$transaction(async (tx) => {
          const result = await this.postEntry(tx, {
            reference: `REV-${original.receiptNumber}`,
            debit: original.credit as never,
            credit: original.debit as never,
            amountCents: original.amountCents,
            createdBy: actorId,
            idempotencyKey: `reverse-${original.id}`,
            note: input.reason,
            debitPartyId: original.creditPartyId ?? undefined,
            creditPartyId: original.debitPartyId ?? undefined,
          });

          await tx.ledgerEntry.updateMany({
            where: { id: result.entryId },
            data: { reversesEntryId: original.id },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole,
              entityType: 'LedgerEntry',
              entityId: original.id,
              action: 'ledger.reversed',
              after: { reversalEntryId: result.entryId, reason: input.reason } as never,
              reason: input.reason,
            },
          });

          const res = {
            originalEntryId: original.id,
            reversalEntryId: result.entryId,
            receiptNumber: result.receiptNumber,
            amountCents: original.amountCents,
            reason: input.reason,
          } as Record<string, unknown>;
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** Opens/closes an accounting period (used by settlements). */
  async closePeriod(periodId: string, actorId: string): Promise<void> {
    const period = await this.prisma.ledgerPeriod.findUnique({
      where: { id: periodId },
    });
    if (!period) throw new DomainError('NOT_FOUND', 'الفترة غير موجودة');
    if (period.closedAt) {
      throw new DomainError('INVALID_TRANSITION', 'الفترة مغلقة مسبقاً');
    }
    const closedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.ledgerPeriod.update({
        where: { id: periodId },
        data: { closedAt },
      });
      await tx.auditEntry.create({
        data: {
          actorId,
          actorRole: 'FINANCE_MANAGER',
          entityType: 'LedgerPeriod',
          entityId: periodId,
          action: 'period.closed',
          before: { closedAt: null } as never,
          after: { closedAt: closedAt.toISOString() } as never,
        },
      });
    });
  }

  private async touchAccount(
    db: PrismaLike,
    code: string,
    partyId?: string | null,
  ): Promise<void> {
    const key = `${code}:${partyId ?? 'GLOBAL'}`;
    await db.account.upsert({
      where: { key },
      update: {},
      create: { key, code: code as never, partyId: partyId ?? null, label: code },
    });
  }

  private entryView(e: {
    id: string;
    receiptNumber: number;
    occurredAt: Date;
    debit: string;
    credit: string;
    amountCents: bigint;
    reference: string;
    note: string | null;
    createdBy: string;
    reversesEntryId: string | null;
  }): Record<string, unknown> {
    return {
      id: e.id,
      receiptNumber: e.receiptNumber,
      date: e.occurredAt,
      debit: e.debit,
      credit: e.credit,
      amountCents: e.amountCents,
      reference: e.reference,
      note: e.note,
      createdBy: e.createdBy,
      reversesEntryId: e.reversesEntryId,
    };
  }
}

/** Loose typing for whichever client (tx or root) we were handed. */
interface PrismaLike {
  receiptSequence: {
    findUnique(a: {
      where: { id: string };
    }): Promise<{ nextValue: number } | null>;
    update(a: {
      where: { id: string };
      data: { nextValue: number };
    }): Promise<unknown>;
  };
  account: {
    upsert(a: Record<string, unknown>): Promise<unknown>;
  };
  ledgerEntry: {
    findUnique(a: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    findFirst(a: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    create(a: Record<string, unknown>): Promise<Record<string, unknown>>;
    updateMany(a: Record<string, unknown>): Promise<unknown>;
    findMany(a: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  };
  ledgerPeriod: {
    findFirst(a: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    findUnique(a: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    update(a: Record<string, unknown>): Promise<unknown>;
  };
  $queryRaw<T>(a: unknown): Promise<T>;
}
