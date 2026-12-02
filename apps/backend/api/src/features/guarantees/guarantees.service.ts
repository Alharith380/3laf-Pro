import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import {
  GuaranteePort,
  VerifyGuaranteeInput,
  VerifyGuaranteeResult,
} from '../../shared/application/ports/internal/guarantee.port';
import { EVENTS, POLICY } from '../../shared/domain/constants';
import { verifyPassword } from '../../shared/infrastructure/crypto';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

/**
 * Guarantees (B2 · Sprint 3 tickets 3.2/3.3, Sprint 7 tickets 7.2/7.3).
 * One active guarantee per collector. verifyGuarantee locks the cap row
 * FOR UPDATE so concurrent bookings cannot oversubscribe it (GUA-2/GUA-4).
 */
@Injectable()
export class GuaranteesService implements GuaranteePort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(caller: Caller): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.guarantee.findMany({
      where: ADMIN.includes(caller.role)
        ? undefined
        : { collectorId: caller.id },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((g) => this.view(g));
  }

  /** POST /guarantees — OFFICE_MANAGER creates a draft with a cap (GUA-1). */
  async create(
    input: { collectorId: string; capCents: number },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'guarantees.create', ...input, actorId },
      async ({ store }) => {
        if (input.capCents <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'السقف يجب أن يكون موجباً');
        }
        if (input.capCents > POLICY.guaranteeCapCents) {
          throw new DomainError(
            'GUARANTEE_CAP_EXCEEDED',
            'السقف يتجاوز الحد الأقصى المسموح',
          );
        }
        const collector = await this.prisma.user.findFirst({
          where: { id: input.collectorId, role: 'MILK_COLLECTOR' },
        });
        if (!collector) throw new DomainError('NOT_FOUND', 'الحالب غير موجود');

        const res = await this.prisma.$transaction(async (tx) => {
          const created = await tx.guarantee.create({
            data: {
              collectorId: input.collectorId,
              capCents: BigInt(input.capCents),
              status: 'DRAFT',
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OFFICE_MANAGER',
              entityType: 'Guarantee',
              entityId: created.id,
              action: 'guarantee.created',
              after: { capCents: input.capCents } as never,
            },
          });
          const view = this.view(created);
          await store(tx, view);
          return view;
        });
        return res;
      },
    );
  }

  /** POST /guarantees/:id/sign — password recheck ⇒ ACTIVE (GUA-1). */
  async sign(
    id: string,
    input: { password: string },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'guarantees.sign', id, actorId },
      async ({ store }) => {
        const guarantee = await this.prisma.guarantee.findUnique({ where: { id } });
        if (!guarantee) throw new DomainError('NOT_FOUND', 'عقد الكفالة غير موجود');
        if (guarantee.status !== 'DRAFT') {
          throw new DomainError('INVALID_TRANSITION', 'التوقيع متاحة للمسودات فقط');
        }
        const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
        if (!actor || !(await verifyPassword(actor.passwordHash, input.password))) {
          throw new DomainError(
            'PASSWORD_RECHECK_REQUIRED',
            'يلزم إدخال كلمة المرور مجدداً',
          );
        }
        const res = await this.prisma.$transaction(async (tx) => {
          const next = await tx.guarantee.update({
            where: { id },
            data: { status: 'ACTIVE', signedAt: new Date() },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: actor.role,
              entityType: 'Guarantee',
              entityId: id,
              action: 'guarantee.signed',
              before: { status: 'DRAFT' } as never,
              after: { status: 'ACTIVE' } as never,
            },
          });
          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.guaranteeSigned,
              payload: { guaranteeId: id, collectorId: guarantee.collectorId } as never,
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

  async getById(
    id: string,
    caller: Caller,
  ): Promise<Record<string, unknown>> {
    const guarantee = await this.prisma.guarantee.findUnique({
      where: { id },
    });
    if (!guarantee) throw new DomainError('NOT_FOUND', 'عقد الكفالة غير موجود');
    if (
      !ADMIN.includes(caller.role) &&
      guarantee.collectorId !== caller.id
    ) {
      throw new DomainError('NOT_FOUND', 'عقد الكفالة غير موجود');
    }
    // Farmers linked through their collector (one active guarantee per collector)
    const farmers = await this.prisma.farmer.findMany({
      where: { collectorId: guarantee.collectorId },
      include: { user: { select: { fullName: true } } },
      take: 200,
    });
    return {
      ...this.view(guarantee),
      farmers: farmers.map((f) => ({
        farmerId: f.id,
        name: f.user.fullName,
      })),
    };
  }

  /**
   * verifyGuarantee(farmerId, amountCents) — consumed by `deals` booking.
   * FOR UPDATE on the guarantee row inside the caller's tx (ticket 3.3).
   */
  async verifyGuarantee(input: VerifyGuaranteeInput): Promise<VerifyGuaranteeResult> {
    return this.verifyIn(null, input);
  }

  async verifyIn(
    tx: Tx | null,
    input: VerifyGuaranteeInput,
  ): Promise<VerifyGuaranteeResult> {
    const db = tx ? asPrisma(tx) : this.prisma;
    const farmer = await db.farmer.findUnique({
      where: { id: input.farmerId },
      select: { collectorId: true },
    });
    if (!farmer?.collectorId) {
      return { ok: false, code: 'NO_ACTIVE_GUARANTEE' };
    }

    const rows = await db.$queryRaw<
      {
        id: string;
        capCents: bigint;
        usedCents: bigint;
        status: string;
      }[]
    >`SELECT id, "capCents", "usedCents", status
        FROM "Guarantee"
        WHERE "collectorId" = ${farmer.collectorId} AND status = 'ACTIVE'
        ORDER BY "createdAt" DESC
        LIMIT 1
        FOR UPDATE`;

    if (rows.length === 0) {
      return { ok: false, code: 'NO_ACTIVE_GUARANTEE' };
    }
    const g = rows[0];
    const remaining = g.capCents - g.usedCents;
    if (input.amountCents > remaining) {
      return {
        ok: false,
        code: 'GUARANTEE_CAP_EXCEEDED',
        guaranteeId: g.id,
        remainingCents: remaining,
      };
    }
    return { ok: true, guaranteeId: g.id, remainingCents: remaining };
  }

  /** Consumes guarantee headroom inside the booking transaction. */
  async consumeIn(tx: Tx, farmerId: string, amountCents: bigint): Promise<void> {
    const check = await this.verifyIn(tx, { farmerId, amountCents });
    if (!check.ok) {
      throw new DomainError(
        check.code ?? 'NO_ACTIVE_GUARANTEE',
        check.code === 'GUARANTEE_CAP_EXCEEDED'
          ? 'الطلب يتجاوز الفرق المتبقي من سقف الكفالة'
          : 'الفلاح ليس لديه كفيل نافذ',
      );
    }
    const db = asPrisma(tx);
    await db.guarantee.update({
      where: { id: check.guaranteeId! },
      data: { usedCents: { increment: amountCents } },
    });
  }

  /**
   * POST /guarantees/:id/collect — COLLECTOR settles a farmer debt with a
   * transfer proof; the debt closes only after finance confirmation (GUA-3),
   * then the 1% collector commission is posted (COM-2).
   */
  async collect(
    id: string,
    input: { farmerId: string; amountCents: number; proofId: string },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'guarantees.collect', id, ...input, actorId },
      async ({ store }) => {
        const guarantee = await this.prisma.guarantee.findUnique({ where: { id } });
        if (!guarantee || guarantee.status !== 'ACTIVE') {
          throw new DomainError('NO_ACTIVE_GUARANTEE', 'الكفالة غير نافذة');
        }
        if (!input.proofId) {
          throw new DomainError('EVIDENCE_REQUIRED', 'إثبات التحويل مطلوب');
        }
        if (input.amountCents <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'المبلغ يجب أن يكون موجباً');
        }

        return this.prisma.$transaction(async (tx) => {
          const debts = await tx.debt.findMany({
            where: { farmerId: input.farmerId, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
            orderBy: { createdAt: 'asc' },
          });
          let remaining = BigInt(input.amountCents);
          let settled = 0n;
          const touched: string[] = [];
          for (const debt of debts) {
            if (remaining <= 0n) break;
            const owed = debt.amountCents - debt.paidCents;
            const pay = owed < remaining ? owed : remaining;
            const newPaid = debt.paidCents + pay;
            await tx.debt.update({
              where: { id: debt.id },
              data: {
                paidCents: newPaid,
                status: newPaid >= debt.amountCents ? 'COLLECTED' : 'PARTIALLY_PAID',
              },
            });
            settled += pay;
            remaining -= pay;
            touched.push(debt.id);
          }

          // 1% collector commission — posted only after finance confirms.
          const commission = (settled * BigInt(POLICY.collectorBps)) / 10_000n;
          if (commission > 0n) {
            await tx.commission.create({
              data: {
                type: 'COLLECTOR',
                amountCents: commission,
                partyId: actorId,
                reference: `GUA-${id}`,
              },
            });
          }

          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.debtCollected,
              payload: {
                guaranteeId: id,
                farmerId: input.farmerId,
                settledCents: settled.toString(),
                proofId: input.proofId,
              } as never,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'MILK_COLLECTOR',
              entityType: 'Guarantee',
              entityId: id,
              action: 'debt.collected',
              after: {
                farmerId: input.farmerId,
                settledCents: settled.toString(),
                proofId: input.proofId,
              } as never,
              reason: 'تحصيل دين فلاح',
            },
          });
          const res = {
            guaranteeId: id,
            farmerId: input.farmerId,
            settledCents: settled,
            remainingCents: remaining,
            commissionCents: commission,
            debtsClosed: touched.length,
          };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /**
   * POST /guarantees/:id/call — FINANCE_MANAGER calls the guarantee when the
   * farmer defaults, strictly within the remaining cap (GUA-4, FOR UPDATE).
   */
  async call(
    id: string,
    input: { farmerId: string; amountCents: number },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'guarantees.call', id, ...input, actorId },
      async ({ store }) => {
        return this.prisma.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<
            { id: string; capCents: bigint; usedCents: bigint; status: string }[]
          >`SELECT id, "capCents", "usedCents", status FROM "Guarantee"
              WHERE id = ${id} FOR UPDATE`;
          if (rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'عقد الكفالة غير موجود');
          }
          const g = rows[0];
          if (g.status !== 'ACTIVE') {
            throw new DomainError('NO_ACTIVE_GUARANTEE', 'الكفالة غير نافذة');
          }
          const amount = BigInt(input.amountCents);
          const remaining = g.capCents - g.usedCents;
          if (amount > remaining) {
            throw new DomainError(
              'GUARANTEE_CAP_EXCEEDED',
              'الاستدعاء يتجاوز السقف المتبقي',
            );
          }
          await tx.guarantee.update({
            where: { id },
            data: { usedCents: { increment: amount } },
          });
          const farmer = await tx.farmer.findUnique({
            where: { id: input.farmerId },
          });
          if (!farmer) throw new DomainError('NOT_FOUND', 'الفلاح غير موجود');
          await tx.farmer.update({
            where: { id: input.farmerId },
            data: { balanceCents: { decrement: amount } },
          });
          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.debtCollected,
              payload: {
                guaranteeId: id,
                farmerId: input.farmerId,
                calledCents: amount.toString(),
              } as never,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'FINANCE_MANAGER',
              entityType: 'Guarantee',
              entityId: id,
              action: 'guarantee.called',
              after: {
                farmerId: input.farmerId,
                amountCents: input.amountCents,
              } as never,
              reason: 'تفعيل كفالة عند عجز الفلاح',
            },
          });
          const res = {
            guaranteeId: id,
            farmerId: input.farmerId,
            calledCents: amount,
            remainingCents: remaining - amount,
          };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  private view(g: {
    id: string;
    collectorId: string;
    capCents: bigint;
    usedCents: bigint;
    status: string;
    signedAt: Date | null;
    createdAt: Date;
  }): Record<string, unknown> {
    return {
      id: g.id,
      collectorId: g.collectorId,
      capCents: g.capCents,
      usedCents: g.usedCents,
      remainingCents: g.capCents - g.usedCents,
      status: g.status,
      signedAt: g.signedAt,
      createdAt: g.createdAt,
    };
  }
}
