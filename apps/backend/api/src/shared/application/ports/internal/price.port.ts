/**
 * Internal port: locked price read by `deals` at booking time.
 * Owner: B2 · Sprint 1 (ticket 1.4) — signature only; implementation
 * is delivered by B1 prices in Sprint 2 and handed over in Sprint 4.
 */
export interface LockedPriceResult {
  priceCents: bigint;
}

export interface PricePort {
  getLockedPrice(
    materialId: string,
    gradeId: string,
    at: Date,
  ): Promise<LockedPriceResult>;
}
