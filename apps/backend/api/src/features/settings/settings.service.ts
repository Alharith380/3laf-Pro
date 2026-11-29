import { Global, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { POLICY } from '../../shared/domain/constants';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

/**
 * Policy store: values in the `Policy` table take precedence over the
 * constants fallback when reading at a point in time (getPolicy(key, at)).
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** GET /settings/policies — versions effective at `at` (default: now). */
  async listPolicies(
    key?: string,
    at: Date = new Date(),
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.policy.findMany({
      where: {
        ...(key ? { key } : {}),
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gt: at } }],
      },
      orderBy: [{ key: 'asc' }, { validFrom: 'desc' }],
    });
    return rows.map((p) => ({
      key: p.key,
      valueJson: p.valueJson,
      validFrom: p.validFrom,
      validTo: p.validTo,
    }));
  }

  async getPolicy(key: string, at: Date = new Date()): Promise<unknown> {
    const row = await this.prisma.policy.findFirst({
      where: {
        key,
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gt: at } }],
      },
      orderBy: { validFrom: 'desc' },
    });
    if (row) return row.valueJson;
    return (POLICY as Record<string, unknown>)[key];
  }

  /** Convenience for typed numeric policies. */
  async getNumber(key: string, at: Date = new Date()): Promise<number> {
    const v = await this.getPolicy(key, at);
    if (typeof v === 'number') return v;
    if (v && typeof v === 'object' && 'value' in (v as object)) {
      return Number((v as { value: unknown }).value);
    }
    const fallback = (POLICY as Record<string, unknown>)[key];
    return typeof fallback === 'number' ? fallback : 0;
  }

  /** POST /settings/policies — closes the previous version's validTo. */
  async upsertPolicy(
    input: {
      key: string;
      valueJson: unknown;
      validFrom: string;
      validTo?: string | null;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<void> {
    await this.idempotency.run(
      idempotencyKey,
      { action: 'settings.upsertPolicy', ...input, actorId },
      async ({ store }) => {
        return this.prisma.$transaction(async (tx) => {
          await tx.policy.updateMany({
            where: {
              key: input.key,
              validTo: null,
              validFrom: { lt: new Date(input.validFrom) },
            },
            data: { validTo: new Date(input.validFrom) },
          });
          const row = await tx.policy.create({
            data: {
              key: input.key,
              valueJson: input.valueJson as never,
              validFrom: new Date(input.validFrom),
              validTo: input.validTo ? new Date(input.validTo) : null,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'Policy',
              entityId: input.key,
              action: 'policy.upserted',
              after: { key: input.key, validFrom: input.validFrom } as never,
            },
          });
          const res = { key: row.key, valueJson: row.valueJson, validFrom: row.validFrom, validTo: row.validTo };
          await store(tx, res);
          return res;
        });
      },
    );
  }
}

void Global;
