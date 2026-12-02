import { Injectable } from '@nestjs/common';
import { config } from '../../../../shared/infrastructure/config';
import {
  VehicleCheckInput,
  VehicleCheckPort,
  VehicleCheckResult,
} from '../../application/ports/vehicle-check.port';

const STATUSES = ['VERIFIED', 'MISMATCH', 'NOT_FOUND', 'UNAVAILABLE'];

/**
 * External vehicle-check adapter. In production it calls VEHICLE_CHECK_URL and
 * fails closed when the provider is not configured; the deterministic local
 * stub is only for development and tests.
 */
@Injectable()
export class VehicleCheckAdapter implements VehicleCheckPort {
  async check(input: VehicleCheckInput): Promise<VehicleCheckResult> {
    if (config.vehicleCheckUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5_000);
        const response = await fetch(config.vehicleCheckUrl, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(config.vehicleCheckToken
              ? { authorization: `Bearer ${config.vehicleCheckToken}` }
              : {}),
          },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!response.ok) {
          return { status: 'UNAVAILABLE', message: `external HTTP ${response.status}` };
        }
        const body = (await response.json()) as Record<string, unknown>;
        const status = String(body.status ?? '').toUpperCase();
        if (!STATUSES.includes(status)) {
          return { status: 'UNAVAILABLE', message: 'external response invalid' };
        }
        return {
          status: status as VehicleCheckResult['status'],
          message: typeof body.message === 'string' ? body.message : undefined,
          externalRef: typeof body.externalRef === 'string' ? body.externalRef : undefined,
        };
      } catch {
        return { status: 'UNAVAILABLE', message: 'external check timed out' };
      }
    }

    if (config.isProduction) {
      return {
        status: 'UNAVAILABLE',
        message: 'خدمة التحقق من المركبات غير مهيأة',
      };
    }

    const plate = input.plateNumber.toUpperCase();
    if (plate.includes('UNAVAILABLE')) return { status: 'UNAVAILABLE', message: 'خدمة التحقق غير متاحة' };
    if (plate.includes('MISMATCH') || plate.includes('BAD')) {
      return { status: 'MISMATCH', message: 'بيانات السيارة لا تتطابق مع السجل' };
    }
    if (plate.includes('NOTFOUND') || plate.includes('404')) {
      return { status: 'NOT_FOUND', message: 'اللوحة غير موجودة في السجل' };
    }
    return {
      status: 'VERIFIED',
      message: 'تم التحقق من السيارة',
      externalRef: `LOCAL-${plate}`,
    };
  }
}
