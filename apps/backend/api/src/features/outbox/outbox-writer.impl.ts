import { Injectable } from '@nestjs/common';
import { asPrisma } from '../../database/unit-of-work';
import { OutboxWriter } from '../../shared/application/ports/outbox';
import { Tx } from '../../shared/application/ports/unit-of-work';

/**
 * Appends an event to OutboxEvent using the SAME transaction as the state
 * change. Never call this with the root Prisma client for financial flows.
 */
@Injectable()
export class OutboxWriterImpl implements OutboxWriter {
  async append(
    tx: unknown,
    event: { type: string; payload: Record<string, unknown> },
  ): Promise<void> {
    if (!tx) {
      throw new Error('OUTBOX_REQUIRES_TRANSACTION');
    }
    const db = asPrisma(tx as Tx);
    await db.outboxEvent.create({
      data: {
        eventType: event.type,
        payload: event.payload as never,
      },
    });
  }
}
