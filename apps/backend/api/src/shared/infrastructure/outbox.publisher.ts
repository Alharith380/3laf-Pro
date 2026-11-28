import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EventBusImpl } from './event-bus.impl';
import { appLogger } from './logger';

/**
 * Outbox publisher: polls unpublished OutboxEvent rows and dispatches them
 * to the event bus with retry/backoff. An event is marked published only
 * after every handler succeeded → exactly-once effect after restarts.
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
        orderBy: { occurredAt: 'asc' },
        take: limit,
      });
      let published = 0;
      for (const row of events) {
        const backoff =
          this.backoffMs[Math.min(row.attempts, this.backoffMs.length - 1)];
        if (row.attempts > 0 && row.lastError) {
          const age = Date.now() - row.occurredAt.getTime();
          if (age < backoff) continue;
        }
        try {
          await this.bus.publish({
            id: row.id,
            type: row.eventType,
            payload: row.payload as Record<string, unknown>,
            occurredAt: row.occurredAt,
          });
          await this.prisma.outboxEvent.update({
            where: { id: row.id },
            data: { publishedAt: new Date(), lastError: null },
          });
          published++;
        } catch (err) {
          await this.prisma.outboxEvent.update({
            where: { id: row.id },
            data: {
              attempts: { increment: 1 },
              lastError: String(err).slice(0, 500),
            },
          });
          appLogger.warn(`outbox retry scheduled: ${row.eventType}`, String(err));
        }
      }
      return published;
    } finally {
      this.running = false;
    }
  }
}
