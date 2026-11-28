/** Outbox port — events are written inside the same transaction as state. */
export interface OutboxWriter {
  append(
    tx: unknown,
    event: { type: string; payload: Record<string, unknown> },
  ): Promise<void>;
}
