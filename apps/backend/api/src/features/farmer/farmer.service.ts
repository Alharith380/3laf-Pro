import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

export interface Caller {
  id: string;
  role: string;
}

/**
 * Farmers (B2 · Sprint 3 tickets 3.1/3.4, Sprint 7 ticket 7.4).
 * FRM-1: the balance MAY be negative — shown to farmer, guarantor and
 * administration, never clamped to zero.
 */
@Injectable()
export class FarmerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(query: {
    page?: number;
    limit?: number;
  }): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.farmer.findMany({
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
        include: { user: { select: { fullName: true, phone: true } } },
      }),
      this.prisma.farmer.count(),
    ]);
    return {
      data: rows.map((r) => this.summary(r)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /** POST /farmers — link a farmer user to a collector after approval (FRM-2). */
  async create(
    input: { userId: string; collectorId: string },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'farmers.create', ...input, actorId },
      async ({ store }) => {
        const farmerUser = await this.prisma.user.findUnique({
          where: { id: input.userId },
        });
        if (!farmerUser) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
        if (farmerUser.role !== 'FARMER') {
          throw new DomainError('VALIDATION_ERROR', 'المستخدم ليس فلاحاً');
        }
        const collector = await this.prisma.user.findFirst({
          where: {
            id: input.collectorId,
            role: { in: ['MILK_COLLECTOR'] },
          },
        });
        if (!collector) {
          throw new DomainError('NOT_FOUND', 'الحالب غير موجود');
        }
        const existing = await this.prisma.farmer.findUnique({
          where: { userId: input.userId },
        });
        if (existing) {
          throw new DomainError('DUPLICATE_ENTRY', 'الفلاح مربوط مسبقاً');
        }
        try {
          const farmer = await this.prisma.$transaction(async (tx) => {
            const created = await tx.farmer.create({
              data: { userId: input.userId, collectorId: input.collectorId },
            });
            await tx.auditEntry.create({
              data: {
                actorId,
                actorRole: 'OFFICE_MANAGER',
                entityType: 'Farmer',
                entityId: created.id,
                action: 'farmer.linked',
                after: { collectorId: input.collectorId } as never,
              },
            });
            return created;
          });
          const res = await this.account(farmer.id);
          await this.prisma.$transaction(async (tx) => {
            await store(tx, res);
          });
          return res;
        } catch (e) {
          if (e instanceof DomainError && e.code === 'DUPLICATE_ENTRY') {
            const dup = await this.prisma.farmer.findUnique({ where: { userId: input.userId } });
            if (dup) {
              const res = await this.account(dup.id);
              await this.prisma.$transaction(async (tx) => {
                await store(tx, res);
              });
              return res;
            }
          }
          throw e;
        }
      },
    );
  }

  /**
   * GET /farmers/:id/account — includes negative balance (FRM-1).
   * Visible to administration, the farmer and their collector.
   */
  async account(farmerId: string): Promise<Record<string, unknown>> {
    const farmer = await this.prisma.farmer.findUnique({
      where: { id: farmerId },
      include: {
        user: { select: { id: true, fullName: true } },
        debts: { where: { status: { in: ['OPEN', 'PARTIALLY_PAID'] } } },
        consignments: true,
      },
    });
    if (!farmer) throw new DomainError('NOT_FOUND', 'الفلاح غير موجود');

    const debtCents = farmer.debts.reduce(
      (sum, d) => sum + (d.amountCents - d.paidCents),
      0n,
    );

    let guaranteeCapCents = 0n;
    let guaranteeRemainingCents = 0n;
    if (farmer.collectorId) {
      const guarantee = await this.prisma.guarantee.findFirst({
        where: { collectorId: farmer.collectorId, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
      });
      if (guarantee) {
        guaranteeCapCents = guarantee.capCents;
        guaranteeRemainingCents = guarantee.capCents - guarantee.usedCents;
      }
    }

    const balanceCents = farmer.balanceCents;
    if (balanceCents < 0n) {
      // Emit only on the transition into negative (dedupe: one open event
      // per farmer is enough — the notification handler ignores repeats).
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.outboxEvent.findFirst({
          where: {
            eventType: EVENTS.farmerBalanceNegative,
            publishedAt: null,
            payload: { equals: { farmerId: farmer.id } },
          },
        });
        if (!existing) {
          await tx.outboxEvent.create({
            data: {
              eventType: EVENTS.farmerBalanceNegative,
              payload: {
                farmerId: farmer.id,
                balanceCents: balanceCents.toString(),
              } as never,
            },
          });
        }
      });
    }

    return {
      farmerId: farmer.id,
      farmerName: farmer.user.fullName,
      collectorLabel: farmer.collectorId
        ? `حالب #${farmer.collectorId.slice(-2).toUpperCase()}`
        : null,
      collectorId: farmer.collectorId,
      debtCents,
      guaranteeCapCents,
      guaranteeRemainingCents,
      balanceCents,
      balanceNegative: balanceCents < 0n,
      creditAllowed: true,
      consignmentCount: farmer.consignments.length,
    };
  }

  /** GET /farmers — administration + collector scope. */
  async listForCollector(
    collectorId: string,
    isAdmin: boolean,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.farmer.findMany({
      where: isAdmin ? undefined : { collectorId },
      include: { user: { select: { fullName: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => this.summary(r));
  }

  /** POST /farmers/feed-requests (FRM-1) — no advance, no partial sale. */
  async feedRequest(
    farmerId: string,
    input: { materialId: string; gradeId: string; weightKg: number },
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'farmers.feedRequest', farmerId, ...input },
      async ({ store }) => {
        if (input.weightKg <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'الوزن يجب أن يكون موجباً');
        }
        const farmer = await this.prisma.farmer.findUnique({
          where: { id: farmerId },
        });
        if (!farmer) throw new DomainError('NOT_FOUND', 'الفلاح غير موجود');
        return this.prisma.$transaction(async (tx) => {
          const request = await tx.feedRequest.create({
            data: {
              farmerId,
              materialId: input.materialId,
              gradeId: input.gradeId,
              weightKg: BigInt(input.weightKg),
            },
          });
          const res = request as unknown as Record<string, unknown>;
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /**
   * GET /farmers/aggregated-orders — orders grouped until a truck is full
   * (FRM-3). One truck ≈ 25t per the contract's nominal load.
   */
  async aggregatedOrders(): Promise<Record<string, unknown>[]> {
    const pending = await this.prisma.feedRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      include: { farmer: { include: { user: { select: { fullName: true } } } } },
    });
    const TRUCK_KG = 25_000n;
    const groups = new Map<
      string,
      { materialId: string; gradeId: string; totalKg: bigint; orders: unknown[] }
    >();
    for (const r of pending) {
      const key = `${r.materialId}:${r.gradeId}`;
      const g =
        groups.get(key) ??
        { materialId: r.materialId, gradeId: r.gradeId, totalKg: 0n, orders: [] };
      g.totalKg += r.weightKg;
      g.orders.push({
        id: r.id,
        farmerId: r.farmerId,
        farmerName: r.farmer.user.fullName,
        weightKg: r.weightKg,
        createdAt: r.createdAt,
      });
      groups.set(key, g);
    }
    return [...groups.entries()].map(([key, g]) => ({
      key,
      materialId: g.materialId,
      gradeId: g.gradeId,
      totalKg: g.totalKg,
      truckCapacityKg: TRUCK_KG,
      truckFull: g.totalKg >= TRUCK_KG,
      shortfallKg: g.totalKg >= TRUCK_KG ? 0n : TRUCK_KG - g.totalKg,
      orders: g.orders,
    }));
  }

  /** GET /farmers/me/account — never trusts a caller-supplied farmer id. */
  async accountByUser(userId: string): Promise<Record<string, unknown>> {
    const farmer = await this.byUserId(userId);
    return this.account(farmer.id);
  }

  /**
   * GET /farmers/:id/account — administration, the farmer himself or the
   * collector who guarantees him. Anyone else gets NOT_FOUND.
   */
  async accountFor(
    farmerId: string,
    caller: Caller,
  ): Promise<Record<string, unknown>> {
    const row = await this.prisma.farmer.findUnique({
      where: { id: farmerId },
      select: { userId: true, collectorId: true },
    });
    const allowed =
      row &&
      (ADMIN.includes(caller.role) ||
        row.userId === caller.id ||
        (caller.role === 'MILK_COLLECTOR' && row.collectorId === caller.id));
    if (!row || !allowed) {
      throw new DomainError('NOT_FOUND', 'الفلاح غير موجود');
    }
    return this.account(farmerId);
  }

  /** Resolves the Farmer row for the logged-in FARMER user (1:1). */
  async byUserId(userId: string): Promise<{ id: string }> {
    const farmer = await this.prisma.farmer.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!farmer) {
      throw new DomainError('NOT_FOUND', 'حساب الفلاح غير مرتبط بعد');
    }
    return farmer;
  }

  private summary(r: {
    id: string;
    balanceCents: bigint;
    collectorId: string | null;
    user: { fullName: string; phone: string };
  }): Record<string, unknown> {
    return {
      id: r.id,
      farmerName: r.user.fullName,
      phone: r.user.phone,
      collectorId: r.collectorId,
      balanceCents: r.balanceCents,
      balanceNegative: r.balanceCents < 0n,
    };
  }
}
