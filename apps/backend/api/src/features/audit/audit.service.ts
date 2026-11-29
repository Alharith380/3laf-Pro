import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

export interface AuditQuery {
  userId?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

/**
 * Audit log (B2 · Sprint 1, ticket 1.3).
 * Entries are immutable — enforced by a DB trigger (see migrations):
 * UPDATE/DELETE on audit_entries raise even for the DB owner role.
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(query: AuditQuery): Promise<{
    data: Record<string, unknown>[];
    meta: PageMeta;
  }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const where = {
      ...(query.userId ? { actorId: query.userId } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.from || query.to
        ? {
            at: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditEntry.findMany({
        where,
        orderBy: { at: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.auditEntry.count({ where }),
    ]);
    return {
      data: rows as unknown as Record<string, unknown>[],
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /** POST /admin/name-views — every real-name view is recorded (ن-33). */
  async recordNameView(
    input: { partyId: string; reason: string },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'audit.recordNameView', ...input, actorId },
      async ({ store }) => {
        return this.prisma.$transaction(async (tx) => {
          const row = await tx.nameView.create({
            data: {
              partyId: input.partyId,
              viewedBy: actorId,
              reason: input.reason,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'NameView',
              entityId: input.partyId,
              action: 'name.viewed',
              after: { reason: input.reason } as never,
            },
          });
          const res = row as unknown as Record<string, unknown>;
          await store(tx, res);
          return res;
        });
      },
    );
  }

  async nameViews(partyId?: string): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.nameView.findMany({
      where: partyId ? { partyId } : undefined,
      orderBy: { at: 'desc' },
      take: 100,
    });
    return rows as unknown as Record<string, unknown>[];
  }
}
