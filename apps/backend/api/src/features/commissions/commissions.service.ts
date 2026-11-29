import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { POLICY, EVENTS } from '../../shared/domain/constants';
import { asPrisma } from '../../database/unit-of-work';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

export interface RateView {
  brokerageBps: number;
  consignmentBps: number;
  collectorBps: number;
  validFrom: Date;
  validTo: Date | null;
}

/**
 * Commissions (B2 · Sprint 5 tickets 5.1/5.2).
 * Rates are effective-dated; a change NEVER applies to running deals (COM-3).
 * Only BROKERAGE_FEE is posted on delivery confirmation (2% of trader).
 */
@Injectable()
export class CommissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** GET /commissions/rates — current rates (fallback: POLICY constants). */
  async currentRates(at: Date = new Date()): Promise<RateView> {
    const row = await this.prisma.commissionRate.findFirst({
      where: {
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gt: at } }],
      },
      orderBy: { validFrom: 'desc' },
    });
    return (
      row ?? {
        brokerageBps: POLICY.brokerageBps,
        consignmentBps: POLICY.consignmentBps,
        collectorBps: POLICY.collectorBps,
        validFrom: new Date(0),
        validTo: null,
      }
    );
  }

  /** Rates as-of a booking/delivery date — used so old deals keep their rate. */
  async rateAt(type: 'BROKERAGE' | 'CONSIGNMENT' | 'COLLECTOR', at: Date): Promise<number> {
    const rates = await this.currentRates(at);
    if (type === 'BROKERAGE') return rates.brokerageBps;
    if (type === 'CONSIGNMENT') return rates.consignmentBps;
    return rates.collectorBps;
  }

  /** PATCH /commissions/rates — OWNER only (COM-1), effective-dated. */
  async updateRates(
    input: {
      brokerageBps: number;
      consignmentBps: number;
      collectorBps: number;
      validFrom: string;
    },
    actorId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'commissions.updateRates', ...input, actorId },
      async ({ store }) => {
        for (const [k, v] of Object.entries({
          brokerageBps: input.brokerageBps,
          consignmentBps: input.consignmentBps,
          collectorBps: input.collectorBps,
        })) {
          if (!Number.isInteger(v) || v < 0 || v > 10_000) {
            throw new DomainError('VALIDATION_ERROR', `نسبة غير صالحة: ${k}`, [
              { path: k },
            ]);
          }
        }
        const validFrom = new Date(input.validFrom);
        return this.prisma.$transaction(async (tx) => {
          // Close the previous open version (no retroactive edits — COM-3).
          await tx.commissionRate.updateMany({
            where: { validTo: null, validFrom: { lt: validFrom } },
            data: { validTo: validFrom },
          });
          const row = await tx.commissionRate.create({
            data: {
              brokerageBps: input.brokerageBps,
              consignmentBps: input.consignmentBps,
              collectorBps: input.collectorBps,
              validFrom,
              createdBy: actorId,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId,
              actorRole: 'OWNER',
              entityType: 'CommissionRate',
              entityId: row.id,
              action: 'commission.rate-changed',
              after: {
                brokerageBps: input.brokerageBps,
                consignmentBps: input.consignmentBps,
                collectorBps: input.collectorBps,
                validFrom: input.validFrom,
              } as never,
            },
          });
          const res: Record<string, unknown> = {
            id: row.id,
            brokerageBps: row.brokerageBps,
            consignmentBps: row.consignmentBps,
            collectorBps: row.collectorBps,
            validFrom: row.validFrom,
            validTo: row.validTo,
          };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** GET /commissions/rates/history (COM-3). */
  async history(): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.commissionRate.findMany({
      orderBy: { validFrom: 'desc' },
    });
    return rows as unknown as Record<string, unknown>[];
  }

  /** GET /commissions — posted commissions log. */
  async list(query: {
    type?: string;
    from?: string;
    to?: string;
  }): Promise<Record<string, unknown>[]> {
    const rows = await this.prisma.commission.findMany({
      where: {
        ...(query.type ? { type: query.type as never } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return rows as unknown as Record<string, unknown>[];
  }

  /**
   * On `delivery.confirmed`: brokerage 2% on the trader (COM-2) posted to the
   * ledger as BROKERAGE_FEE — only this fee type, nothing else (ticket 5.2).
   */
  async onDeliveryConfirmed(
    tx: Tx,
    input: {
      dealId: string;
      sellerId: string;
      amountCents: bigint;
      deliveredAt: Date;
      ledgerPort: {
        postEntry(
          tx: unknown,
          i: {
            reference: string;
            debit: 'TRADER_PAYABLE';
            credit: 'BROKERAGE_FEE';
            amountCents: bigint;
            createdBy: string;
            idempotencyKey: string;
            note?: string;
            creditPartyId?: string;
          },
        ): Promise<{ entryId: string }>;
      };
    },
  ): Promise<{ commissionCents: bigint } | null> {
    const db = asPrisma(tx);
    const bps = await this.rateAt('BROKERAGE', input.deliveredAt);
    // half-up rounding on bps (SPRINTS rounding rule)
    const raw = input.amountCents * BigInt(bps);
    const quotient = raw / 10_000n;
    const remainder = raw % 10_000n;
    const commissionCents =
      remainder * 2n >= 10_000n ? quotient + 1n : quotient;
    if (commissionCents <= 0n) return null;

    // Idempotent per deal: one brokerage commission per delivery.
    const existing = await db.commission.findFirst({
      where: { reference: `DEAL-${input.dealId}`, type: 'BROKERAGE' },
    });
    if (existing) return { commissionCents: existing.amountCents };

    const entry = await input.ledgerPort.postEntry(tx, {
      reference: `DEAL-${input.dealId}`,
      debit: 'TRADER_PAYABLE',
      credit: 'BROKERAGE_FEE',
      amountCents: commissionCents,
      createdBy: 'system:delivery.confirmed',
      idempotencyKey: `brokerage-${input.dealId}`,
      note: `عمولة وساطة ${bps / 100}%`,
      creditPartyId: input.sellerId,
    });

    await db.commission.create({
      data: {
        type: 'BROKERAGE',
        amountCents: commissionCents,
        partyId: input.sellerId,
        reference: `DEAL-${input.dealId}`,
        ledgerEntry: entry.entryId,
      },
    });
    await db.outboxEvent.create({
      data: {
        eventType: EVENTS.commissionPosted,
        payload: {
          type: 'BROKERAGE',
          dealId: input.dealId,
          amountCents: commissionCents.toString(),
        } as never,
      },
    });
    return { commissionCents };
  }
}
