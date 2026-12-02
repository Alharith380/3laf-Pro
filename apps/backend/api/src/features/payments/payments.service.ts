import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS, PAYMENT_RECORD_STATUS } from '../../shared/domain/constants';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { assertEnum, PAYMENT_STATUSES } from '../../shared/domain/enum-guards';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

interface Caller {
  id: string;
  role: string;
}

export interface ApplyPaymentResult {
  paymentId: string;
  status: string;
  recordStatus: string;
  entryId?: string;
  suspense?: boolean;
}

/**
 * Payments (B2 · Sprint 5 tickets 5.3/5.4).
 * Hard rules:
 *  - PENDING never posts a ledger entry — entries only on CONFIRMED (PAY-4)
 *  - duplicate reference ⇒ DUPLICATE_PAYMENT_REFERENCE (PAY-2)
 *  - two results for one reference ⇒ 409 DUPLICATE_PAYMENT_RESULT
 *  - FAILED returns the deal to UNPAID with a reason
 *  - UNKNOWN receiver ⇒ SUSPENSE account
 */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(query: {
    partyId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    assertEnum('status', query.status, PAYMENT_STATUSES);
    const where = {
      ...(query.partyId ? { partyId: query.partyId } : {}),
      ...(query.status ? { status: query.status as never } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
        include: { result: true },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return {
      data: rows.map((p) => this.view(p)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  async getById(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const p = await this.prisma.payment.findUnique({
      where: { id },
      include: { result: true },
    });
    if (!p) throw new DomainError('NOT_FOUND', 'الدفعة غير موجودة');
    if (!ADMIN.includes(caller.role) && p.partyId !== caller.id) {
      throw new DomainError('NOT_FOUND', 'الدفعة غير موجودة');
    }
    return this.view(p);
  }

  /** POST /payments — FINANCE_MANAGER records manually (PAY-1). */
  async create(
    input: {
      partyId: string;
      amountCents: number;
      paidAt: string;
      method: 'CASH' | 'TRANSFER' | 'WALLET';
      reference: string;
      attachmentId?: string;
      exchangeRateToUsd?: number | null;
      note?: string;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { ...input, actorId },
      async ({ store }) => {
        if (input.amountCents <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'المبلغ يجب أن يكون موجباً');
        }
        const dup = await this.prisma.payment.findUnique({
          where: { reference: input.reference },
        });
        if (dup) {
          throw new DomainError(
            'DUPLICATE_PAYMENT_REFERENCE',
            'رقم الدفعة المرجعي مستعمل',
          );
        }

        const response = await this.prisma.$transaction(async (tx) => {
          const payment = await tx.payment.create({
            data: {
              partyId: input.partyId,
              amountCents: BigInt(input.amountCents),
              paidAt: new Date(input.paidAt),
              method: input.method,
              reference: input.reference,
              attachmentId: input.attachmentId ?? null,
              exchangeRateToUsd:
                input.exchangeRateToUsd != null
                  ? String(input.exchangeRateToUsd)
                  : null,
              note: input.note ?? null,
              recordStatus: 'PENDING', // electronic result not yet in
              status: 'UNPAID',
              createdBy: actorId,
            },
          });

          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.paymentRecorded,
              payload: {
                paymentId: payment.id,
                partyId: input.partyId,
                amountCents: input.amountCents,
              } as never,
            },
          });
          const res = {
            id: payment.id,
            recordStatus: payment.recordStatus,
            amountCents: payment.amountCents,
            reference: payment.reference,
          };
          await store(tx, res);
          return res;
        });

        return response;
      },
    );
  }

  /**
   * POST /payments/:id/confirm — manual confirmation only (not for
   * electronic results; those go through /payments/:id/result).
   */
  async confirm(
    id: string,
    actorId: string,
    idempotencyKey?: string,
  ): Promise<ApplyPaymentResult> {
    return this.idempotency.run<ApplyPaymentResult>(
      idempotencyKey,
      { action: 'payments.confirm', id, actorId },
      async ({ store }) => {
        return this.prisma.$transaction(async (tx) => {
          const payment = await tx.payment.findUnique({ where: { id } });
          if (!payment) throw new DomainError('NOT_FOUND', 'الدفعة غير موجودة');
          if (payment.recordStatus === 'CONFIRMED') {
            throw new DomainError('DUPLICATE_ENTRY', 'الدفعة مؤكدة مسبقاً');
          }
          const res = await this.apply(tx, id, 'CONFIRMED', { actorId });
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /**
   * POST /payments/:id/result — electronic result (PAY-4).
   * Matching by reference: a second result for the SAME reference is
   * rejected with 409 DUPLICATE_PAYMENT_RESULT (payment-result rule).
   */
  async recordResult(
    id: string,
    input: {
      status: 'CONFIRMED' | 'FAILED' | 'PENDING' | 'UNKNOWN';
      resultRef?: string;
      failureCode?: string;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<ApplyPaymentResult> {
    return this.idempotency.run<ApplyPaymentResult>(
      idempotencyKey,
      { action: 'payments.result', id, ...input, actorId },
      async ({ store }) => {
        const payment = await this.prisma.payment.findUnique({
          where: { id },
          include: { result: true },
        });
        if (!payment) throw new DomainError('NOT_FOUND', 'الدفعة غير موجودة');

        if (payment.result) {
          // One result per reference — the second is rejected outright.
          throw new DomainError(
            'DUPLICATE_PAYMENT_RESULT',
            'نتيجة دفع مكررة بمرجع واحد',
          );
        }
        if (
          !(
            PAYMENT_RECORD_STATUS as readonly string[]
          ).includes(input.status)
        ) {
          throw new DomainError('VALIDATION_ERROR', 'حالة نتيجة غير صالحة');
        }

        if (input.status === 'PENDING') {
          // Reserve the amount, no ledger entry, no confirmation notification.
          const res: ApplyPaymentResult = {
            paymentId: id,
            status: payment.status,
            recordStatus: 'PENDING',
          };
          await this.prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id },
              data: { recordStatus: 'PENDING' },
            });
            await tx.paymentResult.create({
              data: {
                paymentId: id,
                reference: payment.reference,
                status: 'PENDING',
                resultRef: input.resultRef ?? null,
              },
            });
            await store(tx, res);
          });
          return res;
        }

        if (input.status === 'FAILED') {
          const res: ApplyPaymentResult = { paymentId: id, status: 'UNPAID', recordStatus: 'FAILED' };
          await this.prisma.$transaction(async (tx) => {
            await tx.paymentResult.create({
              data: {
                paymentId: id,
                reference: payment.reference,
                status: 'FAILED',
                failureCode: input.failureCode ?? null,
              },
            });
            await tx.payment.update({
              where: { id },
              data: {
                recordStatus: 'FAILED',
                status: 'UNPAID',
                failureReason: input.failureCode ?? 'فشلت العملية',
              },
            });
            await tx.outboxEvent.create({
              data: {
                eventType: EVENTS.paymentResultFailed,
                payload: {
                  paymentId: id,
                  reference: payment.reference,
                  failureCode: input.failureCode ?? null,
                } as never,
              },
            });
            await store(tx, res);
          });
          return res;
        }

        return this.prisma.$transaction(async (tx) => {
          const res = await this.apply(tx, id, input.status, {
            actorId,
            resultRef: input.resultRef,
          });
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** GET /payments/suspense — unknown receivers (PAY-2). */
  async suspense(): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.payment.findMany({
      where: { suspense: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((p) => this.view(p));
  }

  /**
   * The single apply path: creates EXACTLY one ledger entry per confirmed
   * payment and updates party balances. PENDING never reaches here.
   */
  private async apply(
    tx: Tx,
    id: string,
    status: string,
    opts: { actorId: string; resultRef?: string },
  ): Promise<ApplyPaymentResult> {
    const db = asPrisma(tx);
    const payment = await db.payment.findUnique({
      where: { id },
      include: { result: true },
    });
    if (!payment) throw new DomainError('NOT_FOUND', 'الدفعة غير موجودة');
    if (payment.recordStatus === 'CONFIRMED') {
      throw new DomainError('DUPLICATE_ENTRY', 'الدفعة مؤكدة مسبقاً');
    }
    if (payment.result && payment.result.status !== 'PENDING') {
      throw new DomainError(
        'DUPLICATE_PAYMENT_RESULT',
        'نتيجة دفع مكررة بمرجع واحد',
      );
    }

    const isSuspense = payment.suspense;
    const entry = await this.postPaymentEntry(db, payment, isSuspense, opts);

    await db.payment.update({
      where: { id },
      data: {
        recordStatus: 'CONFIRMED',
        confirmedAt: new Date(),
        status: payment.status === 'UNPAID' ? 'PAID' : payment.status,
        suspense: isSuspense,
      },
    });

    if (!payment.result) {
      await db.paymentResult.create({
        data: {
          paymentId: id,
          reference: payment.reference,
          status: 'CONFIRMED',
          resultRef: opts.resultRef ?? null,
        },
      });
    } else {
      await db.paymentResult.update({
        where: { id: payment.result.id },
        data: { status: 'CONFIRMED', resultRef: opts.resultRef ?? null },
      });
    }

    await db.outboxEvent.create({
      data: {
        eventType: EVENTS.paymentResultConfirmed,
        payload: {
          paymentId: id,
          reference: payment.reference,
          amountCents: payment.amountCents.toString(),
        } as never,
      },
    });

    return {
      paymentId: id,
      status: 'PAID',
      recordStatus: 'CONFIRMED',
      entryId: entry,
      suspense: isSuspense,
    };
  }

  private async postPaymentEntry(
    db: ReturnType<typeof asPrisma>,
    payment: {
      id: string;
      partyId: string;
      amountCents: bigint;
      reference: string;
    },
    suspense: boolean,
    opts: { actorId: string },
  ): Promise<string> {
    // Exactly one entry per payment reference (DUPLICATE_ENTRY guard).
    const existing = await db.ledgerEntry.findFirst({
      where: { reference: `PAY-${payment.reference}` },
    });
    if (existing) return existing.id;

    const seqRows = await db.$queryRaw<
      { id: string; nextValue: number }[]
    >`SELECT id, "nextValue" FROM "ReceiptSequence" WHERE id = 'singleton' FOR UPDATE`;
    void seqRows;
    const current = await db.receiptSequence.findUnique({
      where: { id: 'singleton' },
    });
    const receiptNumber = current?.nextValue ?? 1;
    await db.receiptSequence.update({
      where: { id: 'singleton' },
      data: { nextValue: receiptNumber + 1 },
    });

    const created = await db.ledgerEntry.create({
      data: {
        receiptNumber,
        debit: suspense ? 'SUSPENSE' : 'CASH_BANK',
        credit: 'CRUSHER_RECEIVABLE',
        debitPartyId: suspense ? null : payment.partyId,
        creditPartyId: payment.partyId,
        amountCents: payment.amountCents,
        reference: `PAY-${payment.reference}`,
        note: 'تسجيل دفعة',
        createdBy: opts.actorId,
      },
    });

    await db.account.upsert({
      where: { key: `${suspense ? 'SUSPENSE' : 'CASH_BANK'}:GLOBAL` },
      update: {},
      create: {
        key: `${suspense ? 'SUSPENSE' : 'CASH_BANK'}:GLOBAL`,
        code: suspense ? 'SUSPENSE' : 'CASH_BANK',
        label: suspense ? 'SUSPENSE' : 'CASH_BANK',
      },
    });
    await db.account.upsert({
      where: { key: `CRUSHER_RECEIVABLE:${payment.partyId}` },
      update: {},
      create: {
        key: `CRUSHER_RECEIVABLE:${payment.partyId}`,
        code: 'CRUSHER_RECEIVABLE',
        partyId: payment.partyId,
        label: 'CRUSHER_RECEIVABLE',
      },
    });

    return created.id;
  }

  private view(p: {
    id: string;
    partyId: string;
    amountCents: bigint;
    paidAt: Date;
    method: string;
    reference: string;
    attachmentId: string | null;
    exchangeRateToUsd: unknown;
    note: string | null;
    status: string;
    recordStatus: string;
    failureReason: string | null;
    suspense: boolean;
    confirmedAt: Date | null;
    createdAt: Date;
    result?: {
      status: string;
      resultRef: string | null;
      failureCode: string | null;
    } | null;
  }): Record<string, unknown> {
    return {
      id: p.id,
      partyId: p.partyId,
      amountCents: p.amountCents,
      paidAt: p.paidAt,
      method: p.method,
      reference: p.reference,
      attachmentId: p.attachmentId,
      exchangeRateToUsd: p.exchangeRateToUsd ?? null,
      note: p.note,
      status: p.status,
      recordStatus: p.recordStatus,
      failureReason: p.failureReason,
      suspense: p.suspense,
      confirmedAt: p.confirmedAt,
      result: p.result
        ? {
            status: p.result.status,
            resultRef: p.result.resultRef,
            failureCode: p.result.failureCode,
          }
        : null,
      createdAt: p.createdAt,
    };
  }
}
