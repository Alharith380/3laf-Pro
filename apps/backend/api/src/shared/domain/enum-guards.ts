import { DomainError } from './domain-error';

/** Prisma enum values mirrored here so bad query filters yield 422, not 500. */
export const ROLES = [
  'OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'TRADER', 'CRUSHER',
  'FARMER', 'MILK_COLLECTOR',
] as const;
export const ACCOUNT_STATUSES = ['PENDING', 'ACTIVE', 'FROZEN', 'REJECTED'] as const;
export const MATERIAL_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export const SHIPMENT_STATUSES = [
  'REGISTERED', 'APPROVED', 'REJECTED', 'LISTED', 'BOOKED', 'LOADING',
  'IN_TRANSIT', 'DELIVERED', 'CLOSED', 'CANCELLED', 'IN_DISPUTE',
  'EXPIRED', 'RELIST_REQUESTED',
] as const;
export const DEAL_STATUSES = [
  'PENDING_APPROVAL', 'APPROVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED',
  'CLOSED', 'CANCELLED', 'IN_DISPUTE',
] as const;
export const PAYMENT_STATUSES = [
  'UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERPAID', 'REFUNDED',
] as const;
export const DISPUTE_STATUSES = [
  'OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED',
] as const;
export const SETTLEMENT_STATUSES = [
  'SCHEDULED', 'IN_REVIEW', 'DEFERRED', 'EXECUTED', 'FAILED',
] as const;
export const CONSIGNMENT_STATUSES = [
  'RECEIVED', 'LISTED', 'SOLD', 'SETTLED', 'CANCELLED',
] as const;

export function assertEnum(
  path: string,
  value: string | undefined,
  allowed: readonly string[],
): void {
  if (value && !allowed.includes(value)) {
    throw new DomainError('VALIDATION_ERROR', `قيمة ${path} غير صالحة`, [{ path }]);
  }
}
