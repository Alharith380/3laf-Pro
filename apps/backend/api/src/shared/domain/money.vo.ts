import { DomainError } from './domain-error';

/**
 * Money — integer cents (BigInt). No floats anywhere (LED-4).
 * 750000 = $7,500.00
 */
export class Money {
  private constructor(readonly cents: bigint) {}

  static fromCents(cents: bigint | number): Money {
    const c = typeof cents === 'number' ? BigInt(cents) : cents;
    if (typeof c !== 'bigint') {
      throw new DomainError('VALIDATION_ERROR', 'المبلغ يجب أن يكون عدداً صحيحاً بالسنت');
    }
    return new Money(c);
  }

  static zero(): Money {
    return new Money(0n);
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return new Money(this.cents - other.cents);
  }

  /** Half-up rounding on the absolute value, preserving sign. */
  applyBps(bps: number): Money {
    if (!Number.isInteger(bps)) {
      throw new DomainError('VALIDATION_ERROR', 'النسبة يجب أن تكون عدداً صحيحاً بالنقاط');
    }
    const raw = this.cents * BigInt(bps);
    const negative = raw < 0n;
    const abs = negative ? -raw : raw;
    const half = 5_000n; // bps denominator 10_000 / 2
    const quotient = abs / 10_000n;
    const remainder = abs % 10_000n;
    const rounded = remainder * 2n >= 10_000n ? quotient + 1n : quotient;
    void half;
    return new Money(negative ? -rounded : rounded);
  }

  isNegative(): boolean {
    return this.cents < 0n;
  }

  isZero(): boolean {
    return this.cents === 0n;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  compare(other: Money): number {
    if (this.cents < other.cents) return -1;
    if (this.cents > other.cents) return 1;
    return 0;
  }

  toJSON(): number {
    // Reject values beyond JS safe integer instead of silently losing precision.
    if (this.cents > BigInt(Number.MAX_SAFE_INTEGER) || this.cents < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new DomainError('AMOUNT_TOO_LARGE', 'المبلغ يتجاوز الحد الآمن للإرسال');
    }
    return Number(this.cents);
  }

  toString(): string {
    return this.cents.toString();
  }
}
