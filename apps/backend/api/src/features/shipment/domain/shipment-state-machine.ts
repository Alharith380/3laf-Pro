import { DomainError } from '../../../shared/domain/domain-error';

export type ShipmentState =
  | 'REGISTERED'
  | 'APPROVED'
  | 'REJECTED'
  | 'LISTED'
  | 'BOOKED'
  | 'LOADING'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'IN_DISPUTE'
  | 'EXPIRED'
  | 'RELIST_REQUESTED';

const ALLOWED: Record<ShipmentState, ShipmentState[]> = {
  REGISTERED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['LISTED', 'REJECTED', 'CANCELLED'],
  REJECTED: [],
  LISTED: ['BOOKED', 'EXPIRED', 'CANCELLED', 'IN_DISPUTE'],
  BOOKED: ['LOADING', 'CANCELLED', 'IN_DISPUTE'],
  LOADING: ['IN_TRANSIT', 'CANCELLED', 'IN_DISPUTE'],
  IN_TRANSIT: ['DELIVERED', 'IN_DISPUTE'],
  DELIVERED: ['CLOSED', 'IN_DISPUTE'],
  CLOSED: [],
  CANCELLED: [],
  IN_DISPUTE: ['LISTED', 'BOOKED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED', 'CANCELLED'],
  EXPIRED: ['RELIST_REQUESTED', 'CANCELLED'],
  RELIST_REQUESTED: ['LISTED', 'CANCELLED'],
};

/** Every undefined transition is rejected with the contract error code. */
export function assertShipmentTransition(from: string, to: ShipmentState): void {
  const allowed = ALLOWED[from as ShipmentState] ?? [];
  if (!allowed.includes(to)) {
    throw new DomainError('INVALID_TRANSITION', `انتقال الشحنة من ${from} إلى ${to} غير مسموح`);
  }
}

export function canTransition(from: string, to: ShipmentState): boolean {
  return (ALLOWED[from as ShipmentState] ?? []).includes(to);
}
