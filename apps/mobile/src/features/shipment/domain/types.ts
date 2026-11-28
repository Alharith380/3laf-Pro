export interface Verification { status: string; checkedAt?: string | null; message?: string; externalRef?: string; }
export interface Shipment {
  id: string;
  status: string;
  material: { id?: string; name: string; grade?: string };
  materialId?: string;
  gradeId?: string;
  expectedWeightKg: number;
  priceCents?: number;
  traderLabel?: string;
  deliveryZone?: string;
  deliveryAddress?: string;
  vehicle?: { plateNumber: string; vehicleNumber?: string; driverName?: string; driverPhone?: string };
  verification?: Verification;
  createdAt?: string;
  expiresAt?: string;
}

export interface CreateShipmentInput {
  materialId: string;
  gradeId: string;
  expectedWeightKg: number;
  plateNumber: string;
  driverName: string;
  driverPhone: string;
  vehicleNumber?: string;
  photoIds: string[];
  deliveryZone: string;
  deliveryAddress: string;
}
