/** A domain event flowing through the outbox / event bus. */
export interface DomainEvent {
  /** OutboxEvent row id — used as processedEventId for exactly-once. */
  id: string;
  type: string;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

export type EventHandler = (event: DomainEvent) => Promise<void>;

/** In-process event bus. Handlers are registered per event type. */
export interface EventBus {
  subscribe(type: string, handlerName: string, handler: EventHandler): void;
  publish(event: DomainEvent): Promise<void>;
}
