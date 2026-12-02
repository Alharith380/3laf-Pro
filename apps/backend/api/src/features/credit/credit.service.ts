import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import {
  CheckCreditInput,
  CheckCreditResult,
  CreditPort,
} from '../../shared/application/ports/internal/credit.port';
import { POLICY, EVENTS } from '../../shared/domain/constants';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

/**
 * Credit accounts (B2 · Sprint 2, ticket 2.1).
 * Concurrency: SELECT … FOR UPDATE on the account row inside the tx —
 * two simultaneous booking requests serialize here (credit-concurrency).
 */
@Injectable()
export class CreditService implements CreditPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** B2 2.1 — create/ensure an account for a crusher. */
  async ensureAccount(crusherId: string): Promise<void> {
    await this.prisma.creditAccount.upsert({
      where: { crusherId },
      update: {},
      create: {
        crusherId,
        limitCents: BigInt(POLICY.creditLimitCents),
        exposureCents: 0n,
        status: 'OK',
      },
    });
  }

  /**
   * checkCredit — the port consumed by `deals` at booking (ORD-5).
   * Locks the row FOR UPDATE when called with an explicit tx.
   */
  async checkCredit(input: CheckCreditInput): Promise<CheckCreditResult> {
    return this.checkCreditIn(null, input);
  }

  /** Same check but inside an existing transaction with a row lock. */
  async checkCreditIn(
    tx: Tx | null,
    input: CheckCreditInput,
  ): Promise<CheckCreditResult> {
    const db = tx ? asPrisma(tx) : this.prisma;
    const rows = await db.$queryRaw<
      {
        id: string;
        limitCents: bigint;
        usedCents: bigint;
        exposureCents: bigint;
        status: string;
      }[]
    >`SELECT id, "limitCents", "usedCents", "exposureCents", status
        FROM "CreditAccount"
        WHERE "crusherId" = ${input.crusherId}
        FOR UPDATE`;

    if (rows.length === 0) {
      // No account yet → default limit, treated as OK (nothing consumed).
      await this.ensureAccount(input.crusherId).catch(() => undefined);
      return { allowed: true, remainingCents: BigInt(POLICY.creditLimitCents) };
    }

    const acc = rows[0];
    if (acc.status === 'FROZEN') {
      return {
        allowed: false,
        code: 'CREDIT_ACCOUNT_FROZEN',
        remainingCents: 0n,
      };
    }

    const remaining = acc.limitCents - acc.usedCents;
    if (input.amountCents > remaining) {
      return {
        allowed: false,
        code: 'CREDIT_LIMIT_EXCEEDED',
        remainingCents: remaining,
      };
    }
    if (
      acc.exposureCents + input.amountCents >
      BigInt(POLICY.exposureCapCents)
    ) {
      return {
        allowed: false,
        code: 'CREDIT_LIMIT_EXCEEDED',
        remainingCents: BigInt(POLICY.exposureCapCents) - acc.exposureCents,
      };
    }
    return { allowed: true, remainingCents: remaining - input.amountCents };
  }

  /** Consume credit inside a booking transaction (FOR UPDATE held). */
  async consumeIn(
    tx: Tx,
    crusherId: string,
    amountCents: bigint,
  ): Promise<void> {
    const check = await this.checkCreditIn(tx, {
      crusherId,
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
    const db = asPrisma(tx);
    await db.creditAccount.updateMany({
      where: { crusherId },
      data: {
        usedCents: { increment: amountCents },
        exposureCents: { increment: amountCents },
      },
    });
    await db.outboxEvent.create({
      data: {
        eventType: EVENTS.creditExceeded,
        payload: { crusherId, amountCents: amountCents.toString() } as never,
      },
    });
  }

  /** GET /credit — all crusher limits. */
  async list(): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.creditAccount.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((a) => this.view(a));
  }

  async getByCrusher(
    crusherId: string,
    caller: Caller,
  ): Promise<Record<string, unknown>> {
    if (!ADMIN.includes(caller.role) && crusherId !== caller.id) {
      throw new DomainError('NOT_FOUND', 'حساب الائتمان غير موجود');
    }
    const acc = await this.prisma.creditAccount.findUnique({
      where: { crusherId },
    });
    if (!acc) {
      if (caller.role === 'CRUSHER') {
        return {
          crusherId,
          limitCents: 0n,
          usedCents: 0n,
          remainingCents: 0n,
          exposureCents: 0n,
          exposureCapCents: BigInt(POLICY.exposureCapCents),
          status: 'OK',
        };
      }
      throw new DomainError('NOT_FOUND', 'حساب الائتمان غير موجود');
    }
    return this.view(acc);
  }

  /** PATCH /credit/:crusherId — OWNER sets the limit (CRD-1). */
  async setLimit(
    crusherId: string,
    limitCents: bigint,
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'credit.setLimit', crusherId, limitCents: limitCents.toString(), actorId },
      async ({ store }) => {
        await this.ensureAccount(crusherId);
        const acc = await this.prisma.$transaction(async (tx) => {
          const before = await tx.creditAccount.findUnique({
            where: { crusherId },
          });
          const next = await tx.creditAccount.update({
            where: { crusherId },
            data: { limitCents },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'CreditAccount',
              entityId: crusherId,
              action: 'credit.limit-changed',
              before: { limitCents: before?.limitCents.toString() } as never,
              after: { limitCents: limitCents.toString() } as never,
            },
          });
          const res = this.view(next);
          await store(tx, res);
          return res;
        });
        return acc;
      },
    );
  }

  /** POST /credit/:crusherId/freeze — CRD-2 manual freeze. */
  async freeze(
    crusherId: string,
    actorId: string,
    reason: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'credit.freeze', crusherId, actorId, reason },
      async ({ store }) => {
        await this.ensureAccount(crusherId);
        return this.prisma.$transaction(async (tx) => {
          const before = await tx.creditAccount.findUnique({
            where: { crusherId },
          });
          const updated = await tx.creditAccount.update({
            where: { crusherId },
            data: {
              status: 'FROZEN',
              overdueSince: before?.overdueSince ?? new Date(),
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'FINANCE_MANAGER',
              entityType: 'CreditAccount',
              entityId: crusherId,
              action: 'credit.frozen',
              before: { status: before?.status } as never,
              after: { status: 'FROZEN', reason } as never,
              reason,
            },
          });
          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.creditExceeded,
              payload: { crusherId, reason } as never,
            },
          });
          const res = this.view(updated);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  private view(a: {
    crusherId: string;
    limitCents: bigint;
    usedCents: bigint;
    exposureCents: bigint;
    status: string;
  }): Record<string, unknown> {
    return {
      crusherId: a.crusherId,
      limitCents: a.limitCents,
      usedCents: a.usedCents,
      remainingCents: a.limitCents - a.usedCents,
      exposureCents: a.exposureCents,
      exposureCapCents: BigInt(POLICY.exposureCapCents),
      status: a.status,
    };
  }
}
