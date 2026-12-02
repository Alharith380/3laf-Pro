import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EventBusImpl } from './event-bus.impl';
import { appLogger } from './logger';

interface OutboxRow {
  id: string;
  eventType: string;
  payload: unknown;
  occurredAt: Date;
  attempts: number;
  lastError: string | null;
}

/**
 * Outbox publisher: polls unpublished OutboxEvent rows and dispatches them
 * to the event bus with retry/backoff. Each row is claimed with
 * `FOR UPDATE SKIP LOCKED`, so several API instances can poll at the same
 * time without publishing the same event twice. An event is marked published
 * only after every handler succeeded — exactly-once effect after restarts.
 */
@Injectable()
export class OutboxPublisher {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly backoffMs = [0, 500, 2_000, 10_000, 30_000];

  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: EventBusImpl,
  ) {}

  start(intervalMs = 1_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Process one batch immediately (used by tests too). */
  async tick(limit = 50): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const events = await this.prisma.outboxEvent.findMany({
        where: { publishedAt: null },
        // Fresh events first. Ordering purely by occurredAt lets a batch of
        // repeatedly failing rows occupy every poll slot and starve newer
        // events indefinitely; `attempts` keeps the poison rows behind them.
        orderBy: [{ attempts: 'asc' }, { occurredAt: 'asc' }],
        take: limit,
        select: { id: true },
      });
      let published = 0;
      for (const event of events) {
        const result = await this.processOne(event.id);
        if (result === 'published') published++;
      }
      return published;
    } finally {
      this.running = false;
    }
  }

  private async processOne(
    id: string,
  ): Promise<'published' | 'retried' | 'skipped'> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT id, "eventType", payload, "occurredAt", attempts, "lastError"
          FROM "OutboxEvent"
          WHERE id = ${id} AND "publishedAt" IS NULL
          FOR UPDATE SKIP LOCKED`;
        const row = rows[0];
        if (!row) return 'skipped';

        const backoff =
          this.backoffMs[Math.min(row.attempts, this.backoffMs.length - 1)];
        if (row.attempts > 0 && row.lastError) {
          const age = Date.now() - row.occurredAt.getTime();
          if (age < backoff) return 'skipped';
        }

        try {
          await this.bus.publish({
            id: row.id,
            type: row.eventType,
            payload: row.payload as Record<string, unknown>,
            occurredAt: row.occurredAt,
          });
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: { publishedAt: new Date(), lastError: null },
          });
          return 'published';
        } catch (err) {
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: {
              attempts: { increment: 1 },
              lastError: String(err).slice(0, 500),
            },
          });
          appLogger.warn(`outbox retry scheduled: ${row.eventType}`, String(err));
          return 'retried';
        }
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }
}
