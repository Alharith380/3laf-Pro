import { DomainError } from './domain-error';

/**
 * Reference — a business document reference such as DEAL-123, PAY-9.
 * Non-empty, trimmed, bounded length.
 */
export class Reference {
  private constructor(readonly value: string) {}

  static of(raw: string): Reference {
    const value = (raw ?? '').trim();
    if (value.length === 0) {
      throw new DomainError('VALIDATION_ERROR', 'المرجع مطلوب');
    }
    if (value.length > 128) {
      throw new DomainError('VALIDATION_ERROR', 'المرجع طويل جداً');
    }
    return new Reference(value);
  }

  equals(other: Reference): boolean {
    return this.value === other.value;
  }

  toJSON(): string {
    return this.value;
  }

  toString(): string {
    return this.value;
  }
}
