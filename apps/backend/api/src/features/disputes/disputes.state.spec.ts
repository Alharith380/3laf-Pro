import { DomainError } from '../../shared/domain/domain-error';
import { assertDisputeTransition, DisputeStatus } from './disputes.state';

const valid: Array<[string, DisputeStatus]> = [
  ['OPEN', 'UNDER_REVIEW'],
  ['OPEN', 'RESOLVED'],
  ['OPEN', 'REJECTED'],
  ['UNDER_REVIEW', 'RESOLVED'],
  ['UNDER_REVIEW', 'REJECTED'],
];

describe('disputes.state', () => {
  it.each(valid)('allows %s → %s', (from, to) => {
    expect(() => assertDisputeTransition(from, to, 'بت')).not.toThrow();
  });

  it('never allows leaving a terminal state', () => {
    for (const from of ['RESOLVED', 'REJECTED', 'UNKNOWN']) {
      for (const to of ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED'] as DisputeStatus[]) {
        expect(() => assertDisputeTransition(from, to, 'إعادة فتح')).toThrow(DomainError);
      }
    }
  });

  it('does not allow reopening UNDER_REVIEW', () => {
    try {
      assertDisputeTransition('UNDER_REVIEW', 'OPEN', 'إعادة فتح');
      throw new Error('expected a DomainError');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe('INVALID_TRANSITION');
    }
  });
});
