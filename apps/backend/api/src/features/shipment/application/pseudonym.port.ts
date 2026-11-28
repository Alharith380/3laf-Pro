import { createHash } from 'crypto';

/** Descriptive anonymous labels — real names require /admin/name-views. */
export interface PseudonymPort {
  traderLabel(traderId: string): string;
  buyerLabel(buyerId: string): string;
  collectorLabel(collectorId: string): string;
}

function suffix(id: string): string {
  return createHash('sha256').update(id).digest('hex').slice(0, 3).toUpperCase();
}

export class PseudonymService implements PseudonymPort {
  traderLabel(traderId: string): string {
    return `تاجر #A${suffix(traderId)}`;
  }

  buyerLabel(buyerId: string): string {
    return `مجرشة #B${suffix(buyerId)}`;
  }

  collectorLabel(collectorId: string): string {
    return `حالب #C${suffix(collectorId)}`;
  }
}
