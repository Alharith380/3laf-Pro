import { DomainError } from '../../shared/domain/domain-error';
import { assertDeliveryTransition, DeliveryState } from './delivery.state';

const valid: Array<[string, DeliveryState]> = [
  ['APPROVED', 'LOADING'],
  ['LOADING', 'IN_TRANSIT'],
  ['IN_TRANSIT', 'DELIVERED'],
  ['DELIVERED', 'CLOSED'],
];

describe('delivery.state', () => {
  it.each(valid)('allows %s → %s', (from, to) => {
    expect(() => assertDeliveryTransition(from, to)).not.toThrow();
  });

  it.each([
    ['APPROVED', 'DELIVERED'],
    ['LOADING', 'APPROVED'],
    ['IN_TRANSIT', 'LOADING'],
    ['DELIVERED', 'IN_TRANSIT'],
    ['CLOSED', 'DELIVERED'],
    ['UNKNOWN', 'LOADING'],
  ])('rejects %s → %s with INVALID_TRANSITION', (from, to) => {
    expect(() => assertDeliveryTransition(from, to as DeliveryState)).toThrow(DomainError);
    try {
      assertDeliveryTransition(from, to as DeliveryState);
    } catch (error) {
      expect((error as DomainError).code).toBe('INVALID_TRANSITION');
    }
  });
});
