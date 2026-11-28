/**
 * Unit of Work port — every financial operation runs inside
 * unitOfWork.run(async (tx) => …) and writes its OutboxEvent in the same tx.
 */
export type Tx = Record<string, unknown>;

export interface UnitOfWork {
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
