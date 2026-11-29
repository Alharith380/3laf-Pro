import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { asPrisma, PrismaUnitOfWork } from '../../database/unit-of-work';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import { PricePort, LockedPriceResult } from '../../shared/application/ports/internal/price.port';
import { MaterialsService } from '../materials';
import { OutboxWriterImpl } from '../outbox';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

/**
 * Prices (B1 · Sprint 2 tickets 2.2/2.3).
 * Effective-dated: a new approved price closes the previous version at
 * validFrom; questions about the past are answered with getLockedPrice(at).
 */
@Injectable()
export class PricesService implements PricePort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly materials: MaterialsService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly outbox: OutboxWriterImpl,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** GET /prices — the currently effective price for each material/grade. */
  async current(
    materialId?: string,
    gradeId?: string,
    at: Date = new Date(),
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.priceRecord.findMany({
      where: {
        ...(materialId ? { materialId } : {}),
        ...(gradeId ? { gradeId } : {}),
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gt: at } }],
      },
      orderBy: { validFrom: 'desc' },
    });
    const seen = new Set<string>();
    const out: Record<string, unknown>[] = [];
    for (const p of rows) {
      const key = `${p.materialId}:${p.gradeId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(this.view(p));
    }
    return out;
  }

  /** GET /prices/history — every version with who/when/from/to. */
  async history(query: {
    materialId?: string;
    gradeId?: string;
    from?: string;
    to?: string;
  }): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.priceRecord.findMany({
      where: {
        ...(query.materialId ? { materialId: query.materialId } : {}),
        ...(query.gradeId ? { gradeId: query.gradeId } : {}),
        ...(query.from || query.to
          ? {
              validFrom: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { validFrom: 'desc' },
      take: 500,
    });
    return rows.map((p) => this.view(p));
  }

  /** GET /prices/trend — ascending series for the dashboard. */
  async trend(
    materialId?: string,
    gradeId?: string,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.priceRecord.findMany({
      where: {
        ...(materialId ? { materialId } : {}),
        ...(gradeId ? { gradeId } : {}),
      },
      orderBy: { validFrom: 'asc' },
      take: 500,
    });
    return rows.map((p) => ({
      materialId: p.materialId,
      gradeId: p.gradeId,
      priceCents: p.priceCents,
      validFrom: p.validFrom,
      validTo: p.validTo,
    }));
  }

  /**
   * POST /prices — OWNER only (controller). No retroactive edits: the new
   * value starts at validFrom and closes the version that was open before it.
   */
  async approve(
    input: {
      materialId: string;
      gradeId: string;
      priceCents: number;
      validFrom?: string;
      validTo?: string | null;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'prices.approve', ...input, actorId },
      async ({ store }) => {
        if (!Number.isInteger(input.priceCents) || input.priceCents <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'السعر يجب أن يكون عدداً صحيحاً موجباً بالسنت', [
            { path: 'priceCents' },
          ]);
        }
        await this.materials.requirePair(input.materialId, input.gradeId);
        const validFrom = input.validFrom ? new Date(input.validFrom) : new Date();
        if (Number.isNaN(validFrom.getTime())) {
          throw new DomainError('VALIDATION_ERROR', 'تاريخ النفاذ غير صالح', [
            { path: 'validFrom' },
          ]);
        }

        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          await db.priceRecord.updateMany({
            where: {
              materialId: input.materialId,
              gradeId: input.gradeId,
              validTo: null,
              validFrom: { lt: validFrom },
            },
            data: { validTo: validFrom },
          });
          const row = await db.priceRecord.create({
            data: {
              materialId: input.materialId,
              gradeId: input.gradeId,
              priceCents: BigInt(input.priceCents),
              approvedBy: actorId,
              validFrom,
              validTo: input.validTo ? new Date(input.validTo) : null,
            },
          });
          await db.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'PriceRecord',
              entityId: row.id,
              action: 'price.approved',
              after: {
                materialId: input.materialId,
                gradeId: input.gradeId,
                priceCents: input.priceCents,
                validFrom: validFrom.toISOString(),
              } as never,
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.priceChanged,
            payload: {
              materialId: input.materialId,
              gradeId: input.gradeId,
              priceCents: input.priceCents.toString(),
              validFrom: validFrom.toISOString(),
            },
          });
          const res = this.view(row);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** PricePort: price effective at the booking date. */
  async getLockedPrice(
    materialId: string,
    gradeId: string,
    at: Date,
  ): Promise<LockedPriceResult> {
    const row = await this.prisma.priceRecord.findFirst({
      where: {
        materialId,
        gradeId,
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gt: at } }],
      },
      orderBy: { validFrom: 'desc' },
    });
    if (!row) {
      throw new DomainError('PRICE_NOT_APPROVED', 'لا يوجد سعر معتمد لهذه المادة/الدرجة');
    }
    return { priceCents: row.priceCents };
  }

  private view(p: {
    id: string;
    materialId: string;
    gradeId: string;
    priceCents: bigint;
    approvedBy: string;
    approvedAt: Date;
    validFrom: Date;
    validTo: Date | null;
    material?: { name: string; unit: string } | null;
    grade?: { name: string } | null;
  }): Record<string, unknown> {
    return {
      id: p.id,
      materialId: p.materialId,
      materialName: p.material?.name,
      gradeId: p.gradeId,
      grade: p.grade?.name,
      priceCents: p.priceCents,
      currency: 'USD',
      unit: p.material?.unit ?? 'TON',
      approvedBy: p.approvedBy,
      approvedAt: p.approvedAt,
      validFrom: p.validFrom,
      validTo: p.validTo,
    };
  }
}
