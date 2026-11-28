import { DomainError } from './domain-error';

/**
 * Weight — integer kilograms (BigInt). No floats (SRS money/weight ADR).
 * 25000 = 25 tonnes. Accounting is done on the RECEIVED weight (DLV-2).
 */
export class Weight {
  private constructor(readonly kg: bigint) {}

  static fromKg(kg: bigint | number): Weight {
    if (typeof kg === 'number') {
      if (!Number.isInteger(kg)) {
        throw new DomainError('VALIDATION_ERROR', 'الوزن يجب أن يكون عدداً صحيحاً بالكيلوغرام');
      }
      return new Weight(BigInt(kg));
    }
    return new Weight(kg);
  }

  static zero(): Weight {
    return new Weight(0n);
  }

  add(other: Weight): Weight {
    return new Weight(this.kg + other.kg);
  }

  subtract(other: Weight): Weight {
    return new Weight(this.kg - other.kg);
  }

  /** Difference in bps against this weight (half-up on absolute). */
  diffBps(other: Weight): number {
    if (this.kg === 0n) return 0;
    const diff = (other.kg - this.kg) * 10_000n;
    const negative = diff < 0n;
    const abs = negative ? -diff : diff;
    const quotient = abs / this.kg;
    const remainder = abs % this.kg;
    const rounded = remainder * 2n >= this.kg ? quotient + 1n : quotient;
    const value = Number(negative ? -rounded : rounded);
    return value;
  }

  isZero(): boolean {
    return this.kg === 0n;
  }

  equals(other: Weight): boolean {
    return this.kg === other.kg;
  }

  toJSON(): number {
    if (this.kg > BigInt(Number.MAX_SAFE_INTEGER) || this.kg < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new DomainError('AMOUNT_TOO_LARGE', 'الوزن يتجاوز الحد الآمن للإرسال');
    }
    return Number(this.kg);
  }

  toString(): string {
    return this.kg.toString();
  }
}
