/** B1 · Sprint 3 ticket 3.4 — external vehicle verification port. */
export interface VehicleCheckInput {
  plateNumber: string;
  vehicleNumber?: string;
  driverPhone?: string;
}

export interface VehicleCheckResult {
  status: 'VERIFIED' | 'MISMATCH' | 'NOT_FOUND' | 'UNAVAILABLE';
  message?: string;
  externalRef?: string;
}

export interface VehicleCheckPort {
  check(input: VehicleCheckInput): Promise<VehicleCheckResult>;
}

export const VEHICLE_CHECK_PORT = Symbol('VEHICLE_CHECK_PORT');
