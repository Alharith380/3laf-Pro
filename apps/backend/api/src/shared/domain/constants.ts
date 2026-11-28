/**
 * Approved constants — copied verbatim from SPRINTS_BACKEND.md.
 * These are the FALLBACK values. Values stored in the `Policy` table
 * (key, valueJson, validFrom, validTo) take precedence via getPolicy(key, at).
 */
export const POLICY = {
  toleranceBps: 50, // 0.5%
  autoConfirmHours: 48,
  disputeWindowHours: 24,
  shipmentExpiryHours: 72,
  overdueFreezeDays: 7,
  payoutFreezeHours: 24,
  settlementWeekdays: [1, 4], // الإثنين والخميس
  ownerApprovalAboveCents: 10_000_000,
  creditLimitCents: 10_000_000,
  exposureCapCents: 100_000_000,
  guaranteeCapCents: 5_000_000,
  // Credit term for a farmer buying on credit (days). Overridable by the
  // OWNER through the Policy store (key: debtTermDays).
  debtTermDays: 30,
  brokerageBps: 200, // 2%
  consignmentBps: 700, // 7%
  collectorBps: 100, // 1%
  latePenaltyBps: 100, // 1% من قيمة الصفقة بعد التحميل
  accessTokenTtlSeconds: 43_200, // 12 ساعة، لا refresh في v1
  // Investor (ordinary user): 50$ minimum, 20% of deal profit, deal profit is
  // a configurable share of the deal's trade value (cost is not recorded yet).
  investorMinInvestmentCents: 5_000,
  investorProfitBps: 2_000,
  investorDealProfitBps: 1_000,
} as const;

export const ROLES = [
  'OWNER',
  'OFFICE_MANAGER',
  'FINANCE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
  'INVESTOR',
] as const;
export type Role = (typeof ROLES)[number];

export const FIELD_ROLES = [
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
  'INVESTOR',
] as const;
export type FieldRole = (typeof FIELD_ROLES)[number];

/**
 * A shipment added by a trader is visible to every ACTIVE account except
 * milk collectors, investors and finance managers (who have no operational
 * role in a shipment). Kept as a role allow-list so the outbox fan-out is
 * independent of any one feature.
 */
export const SHIPMENT_NOTIFICATION_ROLES = [
  'OWNER',
  'OFFICE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
] as const;

export const EVENTS = {
  userApproved: 'user.approved',
  userRejected: 'user.rejected',
  userFrozen: 'user.frozen',
  passwordReset: 'user.password-reset',
  priceChanged: 'price.changed',
  shipmentApproved: 'shipment.approved',
  shipmentExpired: 'shipment.expired',
  shipmentRelisted: 'shipment.relisted',
  shipmentBooked: 'shipment.booked',
  vehicleVerified: 'vehicle.verified',
  vehicleMismatch: 'vehicle.mismatch',
  vehicleCheckFailed: 'vehicle.check-failed',
  creditExceeded: 'credit.exceeded',
  guaranteeSigned: 'guarantee.signed',
  debtCollected: 'debt.collected',
  dealApproved: 'deal.approved',
  dealCancelled: 'deal.cancelled',
  deliveryConfirmed: 'delivery.confirmed',
  weightMismatch: 'weight.mismatch',
  paymentRecorded: 'payment.recorded',
  paymentResultConfirmed: 'payment.result-confirmed',
  paymentResultFailed: 'payment.result-failed',
  commissionPosted: 'commission.posted',
  disputeOpened: 'dispute.opened',
  disputeResolved: 'dispute.resolved',
  disputeWindowReopened: 'dispute.window-reopened',
  settlementDue: 'settlement.due',
  settlementExecuted: 'settlement.executed',
  settlementDeferred: 'settlement.deferred',
  consignmentSold: 'consignment.sold',
  farmerBalanceNegative: 'farmer.balance-negative',
  investorApproved: 'investor.approved',
  investorCapitalPosted: 'investor.capital-posted',
  investorProfitDue: 'investor.profit-due',
  investorProfitPaid: 'investor.profit-paid',
  invoiceIssued: 'invoice.issued',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

// حالات التحقق الخارجي للسيارة (VEH) — انظر ENDPOINTS.md §5
export const VERIFICATION_STATUS = [
  'NOT_CHECKED',
  'PENDING',
  'VERIFIED',
  'MISMATCH',
  'NOT_FOUND',
  'UNAVAILABLE',
  'OVERRIDE',
] as const;
export type VerificationStatusValue = (typeof VERIFICATION_STATUS)[number];

export const PAYMENT_RECORD_STATUS = [
  'PENDING',
  'CONFIRMED',
  'FAILED',
  'UNKNOWN',
] as const;
export type PaymentRecordStatusValue = (typeof PAYMENT_RECORD_STATUS)[number];
