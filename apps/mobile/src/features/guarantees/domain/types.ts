export interface Guarantee { id: string; collectorId: string; collectorLabel?: string; status: string; capCents: number; remainingCents: number; farmerIds?: string[]; createdAt?: string; }
export interface CollectResult { id?: string; status?: string; collectedCents?: number; commissionCents?: number; message?: string; }
