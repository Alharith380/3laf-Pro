import { Injectable } from '@nestjs/common';
import {
  DomainEvent,
  EventBus,
  EventHandler,
} from '../application/ports/event-bus';
import { PrismaService } from '../../database/prisma.service';
import { appLogger } from './logger';

interface Registration {
  handlerName: string;
  handler: EventHandler;
}

/**
 * In-process event bus with exactly-once semantics:
 * every handler records `processedEventId = eventId:handlerName` in
 * ProcessedEvent and ignores duplicates (SPRINTS rule #2).
 */
@Injectable()
export class EventBusImpl implements EventBus {
  private readonly registrations = new Map<string, Registration[]>();

  constructor(private readonly prisma: PrismaService) {}

  subscribe(type: string, handlerName: string, handler: EventHandler): void {
    const list = this.registrations.get(type) ?? [];
    if (list.some((r) => r.handlerName === handlerName)) return;
    list.push({ handlerName, handler });
    this.registrations.set(type, list);
  }

  async publish(event: DomainEvent): Promise<void> {
    const list = this.registrations.get(event.type) ?? [];
    for (const { handlerName, handler } of list) {
      const processedEventId = `${event.id}:${handlerName}`;
      try {
        const created = await this.prisma.processedEvent.createMany({
          data: [{ eventId: processedEventId, listenerName: handlerName }],
          skipDuplicates: true,
        });
        if (created.count === 0) continue; // already processed — ignore duplicate
        await handler(event);
      } catch (err) {
        // Roll back the dedupe marker so a retry can re-run the handler.
        await this.prisma.processedEvent
          .deleteMany({ where: { eventId: processedEventId } })
          .catch(() => undefined);
        appLogger.error(
          `handler failed: ${event.type}/${handlerName}`,
          String(err),
        );
        throw err;
      }
    }
  }
}
