import { DomainError } from '../../shared/domain/domain-error';

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED';
export type DisputeDecision = 'ACCEPT' | 'DEDUCT' | 'RETURN' | 'REJECT';

const NEXT: Record<DisputeStatus, DisputeStatus[]> = {
  OPEN: ['UNDER_REVIEW', 'RESOLVED', 'REJECTED'],
  UNDER_REVIEW: ['RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

export function assertDisputeTransition(from: string, to: DisputeStatus, action: string): void {
  if (!NEXT[from as DisputeStatus]?.includes(to)) {
    throw new DomainError(
      'INVALID_TRANSITION',
      `لا يمكن ${action} نزاعاً بحالة ${from}`,
    );
  }
}
