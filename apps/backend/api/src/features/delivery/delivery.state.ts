import { DomainError } from '../../shared/domain/domain-error';

/** Deal/delivery flow shared by /delivery endpoints (DLV-2, DLV-4). */
export const DELIVERY_STATES = [
  'APPROVED',
  'LOADING',
  'IN_TRANSIT',
  'DELIVERED',
  'CLOSED',
] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

const NEXT: Record<DeliveryState, DeliveryState[]> = {
  APPROVED: ['LOADING'],
  LOADING: ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED: ['CLOSED'],
  CLOSED: [],
};

export function assertDeliveryTransition(from: string, to: DeliveryState): void {
  if (!NEXT[from as DeliveryState]?.includes(to)) {
    throw new DomainError(
      'INVALID_TRANSITION',
      `لا يمكن نقل التسليم من ${from} إلى ${to}`,
    );
  }
}
