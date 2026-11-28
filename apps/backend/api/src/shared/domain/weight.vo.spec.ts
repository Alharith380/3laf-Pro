import { DomainError } from './domain-error';
import { Weight } from './weight.vo';

describe('Weight (integer kg)', () => {
  it('keeps integer kilograms as BigInt', () => {
    expect(Weight.fromKg(25_000).kg).toBe(25_000n);
    expect(Weight.fromKg(25_000n).toString()).toBe('25000');
    expect(Weight.zero().isZero()).toBe(true);
  });

  it('rejects fractional kilograms', () => {
    expect(() => Weight.fromKg(10.5)).toThrow(DomainError);
  });

  it('adds and subtracts without precision loss', () => {
    expect(Weight.fromKg(25_200).subtract(Weight.fromKg(25_100)).kg).toBe(100n);
    expect(Weight.fromKg(25_000).add(Weight.fromKg(200)).kg).toBe(25_200n);
  });

  it('computes signed basis-point differences with half-up rounding', () => {
    expect(Weight.fromKg(25_000).diffBps(Weight.fromKg(25_125))).toBe(50);
    expect(Weight.fromKg(25_000).diffBps(Weight.fromKg(24_875))).toBe(-50);
    expect(Weight.fromKg(0).diffBps(Weight.fromKg(1))).toBe(0);
  });

  it('refuses to serialise weights beyond the JS safe integer range', () => {
    expect(Weight.fromKg(1).toJSON()).toBe(1);
    expect(() => Weight.fromKg(BigInt(Number.MAX_SAFE_INTEGER) + 1n).toJSON()).toThrow(
      DomainError,
    );
    try {
      Weight.fromKg(BigInt(Number.MAX_SAFE_INTEGER) + 1n).toJSON();
    } catch (error) {
      expect((error as DomainError).code).toBe('AMOUNT_TOO_LARGE');
    }
  });
});
