import { DomainError } from './domain-error';

/**
 * Express cannot JSON.stringify BigInt. The contract sends money/weight as
 * JSON integers (see main.ts BigInt.prototype.toJSON), so normalise BigInt to
 * a safe Number here — before the interceptor returns the envelope. Values
 * beyond Number.MAX_SAFE_INTEGER are rejected instead of losing precision.
 */
export function jsonSafe<T>(value: T): T {
  if (typeof value === 'bigint') {
    if (
      value > BigInt(Number.MAX_SAFE_INTEGER) ||
      value < BigInt(Number.MIN_SAFE_INTEGER)
    ) {
      throw new DomainError(
        'AMOUNT_TOO_LARGE',
        'القيمة تتجاوز الحد الآمن للإرسال في JSON',
      );
    }
    return Number(value) as T;
  }
  if (Array.isArray(value)) return value.map((item) => jsonSafe(item)) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = jsonSafe(item);
    }
    return out as T;
  }
  return value;
}
