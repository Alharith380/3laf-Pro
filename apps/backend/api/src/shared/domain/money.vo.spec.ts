import { DomainError } from './domain-error';
import { Money } from './money.vo';
import { Percentage } from './percentage.vo';

describe('Money / Percentage (integer cents and bps)', () => {
  it('preserves cents exactly', () => {
    expect(Money.fromCents(2_510_000).cents).toBe(2_510_000n);
    expect(Money.fromCents(2_510_000n).toString()).toBe('2510000');
    expect(Money.zero().isZero()).toBe(true);
  });

  it('applies bps with half-up rounding, preserving sign', () => {
    expect(Money.fromCents(2_510_000).applyBps(200).cents).toBe(50_200n);
    expect(Money.fromCents(1).applyBps(5_000).cents).toBe(1n);
    expect(Money.fromCents(-1).applyBps(5_000).cents).toBe(-1n);
    expect(Money.fromCents(1).applyBps(4_999).cents).toBe(0n);
    expect(() => Money.fromCents(100).applyBps(1.5)).toThrow(DomainError);
  });

  it('compares and arithmetically combines amounts', () => {
    const gross = Money.fromCents(2_490_000n);
    const fee = Money.fromCents(49_800n);
    const deduction = Money.fromCents(100_000n);
    expect(gross.subtract(fee).subtract(deduction).cents).toBe(2_340_200n);
    expect(gross.add(fee).compare(gross)).toBe(1);
    expect(fee.compare(gross)).toBe(-1);
    expect(fee.equals(Money.fromCents(49_800))).toBe(true);
  });

  it('converts percentages without float drift', () => {
    expect(Percentage.fromPercent(2.5).bps).toBe(250);
    expect(Percentage.fromBps(250).toDecimal()).toBe(0.025);
    expect(() => Percentage.fromBps(1.5)).toThrow(DomainError);
  });

  it('refuses to serialise unsafe amounts', () => {
    expect(Money.fromCents(100).toJSON()).toBe(100);
    expect(() => Money.fromCents(BigInt(Number.MAX_SAFE_INTEGER) + 1n).toJSON()).toThrow(
      DomainError,
    );
  });
});
