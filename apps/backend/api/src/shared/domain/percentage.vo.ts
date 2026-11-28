import { DomainError } from './domain-error';

/**
 * Percentage — integer basis points (bps). 250 = 2.5%.
 */
export class Percentage {
  private constructor(readonly bps: number) {}

  static fromBps(bps: number): Percentage {
    if (!Number.isInteger(bps)) {
      throw new DomainError('VALIDATION_ERROR', 'النسبة يجب أن تكون عدداً صحيحاً بالنقاط');
    }
    return new Percentage(bps);
  }

  static fromPercent(percent: number): Percentage {
    if (!Number.isFinite(percent)) {
      throw new DomainError('VALIDATION_ERROR', 'نسبة غير صالحة');
    }
    // half-up to bps
    const raw = percent * 100;
    const rounded = Math.sign(raw) * Math.round(Math.abs(raw));
    return new Percentage(rounded);
  }

  toDecimal(): number {
    return this.bps / 10_000;
  }

  equals(other: Percentage): boolean {
    return this.bps === other.bps;
  }

  toJSON(): number {
    return this.bps;
  }
}
