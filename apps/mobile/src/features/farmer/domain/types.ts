export interface FarmerAccount { farmerId: string; farmerName: string; collectorLabel?: string; debtCents: number; guaranteeCapCents: number; guaranteeRemainingCents: number; balanceCents: number; balanceNegative: boolean; creditAllowed: boolean; consignmentCount: number; }
export interface Farmer { id: string; fullName: string; phone?: string; companyName?: string; account?: FarmerAccount; }
export interface FeedRequest { id: string; status: string; material?: { name: string }; grade?: string; weightKg: number; createdAt?: string; }
export interface Consignment { id: string; status: string; material?: { name: string }; grade?: string; weightKg: number; dropPointId?: string; priceCents?: number; createdAt?: string; }
