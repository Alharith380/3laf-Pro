/**
 * The single error type thrown across the application.
 * Rendered by the exception filter as:
 *   { success: false, error: { code, message, details } }
 */
export class DomainError extends Error {
  readonly code: string;
  readonly details: unknown[];
  readonly httpStatus: number;

  constructor(
    code: string,
    message: string,
    details: unknown[] = [],
    httpStatus?: number,
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
    this.httpStatus = httpStatus ?? inferStatus(code);
    Object.setPrototypeOf(this, DomainError.prototype);
  }
}

/** HTTP status inference for the contract error codes (ENDPOINTS.md §1). */
const STATUS_BY_CODE: Record<string, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  ACCOUNT_PENDING: 403,
  ACCOUNT_FROZEN: 403,
  NOT_DEAL_PARTY: 403,
  NAME_VIEW_NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  DUPLICATE_PHONE: 409,
  SHIPMENT_ALREADY_BOOKED: 409,
  SHIPMENT_NOT_LISTED: 409,
  DUPLICATE_PAYMENT_REFERENCE: 409,
  IDEMPOTENCY_CONFLICT: 409,
  DUPLICATE_ENTRY: 409,
  UNKNOWN_PAYMENT_RECEIVER: 409,
  DUPLICATE_PAYMENT_RESULT: 409,
  SHIPMENT_EXPIRED: 410,
  VEHICLE_CHECK_UNAVAILABLE: 503,
  PAYMENT_GATEWAY_UNAVAILABLE: 503,
  MEDIA_STORAGE_UNAVAILABLE: 503,
  VALIDATION_ERROR: 422,
  INVALID_TRANSITION: 422,
  PRICE_NOT_APPROVED: 422,
  CREDIT_LIMIT_EXCEEDED: 422,
  CREDIT_ACCOUNT_FROZEN: 422,
  NO_ACTIVE_GUARANTEE: 422,
  GUARANTEE_CAP_EXCEEDED: 422,
  APPROVAL_REQUIRED: 422,
  CANNOT_CANCEL_AFTER_LOADING: 422,
  WEIGHT_MISMATCH: 422,
  EVIDENCE_REQUIRED: 422,
  DISPUTE_WINDOW_CLOSED: 422,
  AMOUNT_HELD_FOR_DISPUTE: 422,
  SETTLEMENT_NOT_DUE: 422,
  SETTLEMENT_APPROVAL_REQUIRED: 422,
  PASSWORD_RECHECK_REQUIRED: 422,
  PAYOUT_CHANGE_FROZEN: 422,
  NO_ADVANCE_ALLOWED: 422,
  VEHICLE_MISMATCH: 422,
  VERIFICATION_REQUIRED: 422,
  RELIST_APPROVAL_REQUIRED: 422,
  DISPUTE_REOPEN_NOT_ALLOWED: 422,
  AMOUNT_TOO_LARGE: 422,
  NOT_IMPLEMENTED: 501,
  UNBALANCED_ENTRY: 422,
  DUPLICATE_PAYMENT_RESULT_2: 409,
  CAPITAL_NOT_RECEIVED: 409,
};

function inferStatus(code: string): number {
  return STATUS_BY_CODE[code] ?? 500;
}

export const isDomainError = (e: unknown): e is DomainError =>
  e instanceof DomainError;
