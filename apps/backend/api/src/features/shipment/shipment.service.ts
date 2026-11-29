import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { asPrisma, PrismaUnitOfWork } from '../../database/unit-of-work';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS, SHIPMENT_NOTIFICATION_ROLES } from '../../shared/domain/constants';
import {
  SHIPMENT_STATUSES,
  assertEnum,
} from '../../shared/domain/enum-guards';
import { Weight } from '../../shared/domain/weight.vo';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { pageOf, skipOf } from '../../shared/application/pagination';
import { MaterialsService } from '../materials';
import { MediaService } from '../media';
import { OutboxWriterImpl } from '../outbox';
import { PricesService } from '../prices';
import { SettingsService } from '../settings';
import { assertShipmentTransition, ShipmentState } from './domain/shipment-state-machine';
import { PseudonymService } from './application/pseudonym.port';
import {
  VehicleCheckAdapter,
} from './infrastructure/adapters/vehicle-check.adapter';
import { VehicleCheckResult } from './application/ports/vehicle-check.port';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const VERIFIED = ['VERIFIED', 'OVERRIDE'];

export interface Caller {
  id: string;
  role: string;
}

type ShipmentRow = {
  id: string;
  traderId: string;
  materialId: string;
  gradeId: string;
  expectedWeightKg: bigint;
  plateNumber: string;
  driverName: string | null;
  driverPhone: string | null;
  vehicleNumber: string | null;
  photoIds: unknown;
  deliveryZone: string | null;
  deliveryAddress: string | null;
  status: string;
  verification: string;
  verificationMessage: string | null;
  verifiedAt: Date | null;
  overrideReason: string | null;
  listedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
};

@Injectable()
export class ShipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly materials: MaterialsService,
    private readonly media: MediaService,
    private readonly prices: PricesService,
    private readonly settings: SettingsService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly outbox: OutboxWriterImpl,
    private readonly vehicleCheck: VehicleCheckAdapter,
    private readonly pseudonym: PseudonymService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(
    query: { status?: string; materialId?: string; gradeId?: string; page?: number; limit?: number },
    caller: Caller,
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    assertEnum('status', query.status, SHIPMENT_STATUSES);
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.materialId ? { materialId: query.materialId } : {}),
      ...(query.gradeId ? { gradeId: query.gradeId } : {}),
      ...(caller.role === 'TRADER' ? { traderId: caller.id } : {}),
      ...(!ADMIN.includes(caller.role) && caller.role !== 'TRADER'
        ? { status: { in: ['LISTED', 'BOOKED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED'] as never[] } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.shipment.count({ where }),
    ]);
    return {
      data: await Promise.all(rows.map((row) => this.view(row))),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  async expiring(
    query: { page?: number; limit?: number },
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const soon = new Date(Date.now() + 24 * 60 * 60 * 1_000);
    const where = {
      status: 'LISTED' as never,
      expiresAt: { gt: new Date(), lte: soon },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        orderBy: { expiresAt: 'asc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.shipment.count({ where }),
    ]);
    return {
      data: await Promise.all(rows.map((row) => this.view(row))),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /** POST /shipments — TRADER only; the external vehicle check starts at once. */
  async create(
    input: {
      materialId: string;
      gradeId: string;
      expectedWeightKg: number;
      plateNumber: string;
      driverName?: string;
      driverPhone?: string;
      vehicleNumber?: string;
      photoIds?: string[];
      deliveryZone?: string;
      deliveryAddress?: string;
    },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    const key = idempotencyKey?.trim();
    const requestPayload = { action: 'shipments.create', ...input, actorId: caller.id };
    const requestHash = key ? this.idempotency.hash(requestPayload) : '';
    if (key) {
      const cached = await this.idempotency.get(key);
      if (cached) {
        this.idempotency.assertSame(cached.requestHash, requestHash);
        const err = (cached.responseJson as any)?.__idempotencyError;
        if (err) throw new DomainError(err.code, err.message, err.details ?? [], err.status ?? 409);
        return cached.responseJson as Record<string, unknown>;
      }
    }

    const execute = async (): Promise<Record<string, unknown>> => {
      if (!input.plateNumber?.trim()) {
        throw new DomainError('VALIDATION_ERROR', 'رقم اللوحة مطلوب', [
          { path: 'plateNumber' },
        ]);
      }
      const weight = Weight.fromKg(input.expectedWeightKg);
      if (weight.kg <= 0n) {
        throw new DomainError('VALIDATION_ERROR', 'الوزن المتوقع يجب أن يكون موجباً', [
          { path: 'expectedWeightKg' },
        ]);
      }
      await this.materials.requirePair(input.materialId, input.gradeId);
      const photoIds = await this.media.requireOwned(input.photoIds ?? [], caller.id);

      const provisional = { status: 'REGISTERED', verification: 'PENDING' } as Record<string, unknown>;
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.shipment.create({
          data: {
            traderId: caller.id,
            materialId: input.materialId,
            gradeId: input.gradeId,
            expectedWeightKg: weight.kg,
            plateNumber: input.plateNumber.trim(),
            driverName: input.driverName ?? null,
            driverPhone: input.driverPhone ?? null,
            vehicleNumber: input.vehicleNumber ?? null,
            photoIds: photoIds as never,
            deliveryZone: input.deliveryZone ?? null,
            deliveryAddress: input.deliveryAddress ?? null,
            status: 'REGISTERED',
            verification: 'PENDING',
            verificationMessage: 'جارٍ التحقق من السيارة',
          },
        });
        if (key) {
          await this.idempotency.store(tx, key, requestHash, { ...provisional, id: created.id });
        }
        return created;
      });

      const finalizeError = async (error: DomainError): Promise<never> => {
        if (key) {
          await this.prisma.$transaction(async (tx) => {
            await tx.idempotencyRecord.update({
              where: { key },
              data: {
                responseJson: {
                  __idempotencyError: {
                    code: error.code,
                    message: error.message,
                    details: error.details,
                    status: (error as any).status ?? 409,
                  },
                } as never,
              },
            });
          });
        }
        throw error;
      };

      const result = await this.vehicleCheck.check({
        plateNumber: row.plateNumber,
        vehicleNumber: row.vehicleNumber ?? undefined,
        driverPhone: row.driverPhone ?? undefined,
      });
      await this.recordVehicleResult(row.id, result, caller);
      if (result.status === 'UNAVAILABLE') {
        return finalizeError(
          new DomainError(
            'VEHICLE_CHECK_UNAVAILABLE',
            'واجهة التحقق الخارجية غير متاحة؛ حُفظت المسودة، أعد المحاولة لاحقاً',
            [],
            503,
          ),
        );
      }
      if (result.status === 'MISMATCH') {
        return finalizeError(new DomainError('VEHICLE_MISMATCH', 'بيانات السيارة لا تتطابق مع السجل'));
      }

      let finalRes: Record<string, unknown> | null = null;
      await this.unitOfWork.run(async (tx) => {
        await this.announceShipment(tx, row.id, row.traderId, row.plateNumber, weight.kg);
        const updated = await asPrisma(tx).shipment.findUniqueOrThrow({ where: { id: row.id } });
        finalRes = {
          id: updated.id,
          status: updated.status,
          verification: this.verificationView(updated),
        };
        if (key) {
          await asPrisma(tx).idempotencyRecord.update({
            where: { key },
            data: { responseJson: finalRes as never },
          });
        }
      });
      return finalRes!;
    };

    try {
      return await execute();
    } catch (error) {
      if (key && (error as { code?: string }).code === 'P2002') {
        const winner = await this.idempotency.get(key);
        if (winner) {
          this.idempotency.assertSame(winner.requestHash, requestHash);
          const err = (winner.responseJson as any)?.__idempotencyError;
          if (err) throw new DomainError(err.code, err.message, err.details ?? [], err.status ?? 409);
          return winner.responseJson as Record<string, unknown>;
        }
      }
      throw error;
    }
  }

  /**
   * Fan-out for a trader's new shipment. The audience is resolved inside the
   * same transaction as the outbox event, so recipients and event are atomic.
   * SHIPMENT_LISTED is a contract type; the explicit title/message make the
   * "new shipment" meaning unambiguous to every recipient.
   */
  private async announceShipment(
    tx: Tx,
    shipmentId: string,
    traderId: string,
    plateNumber: string,
    weightKg: bigint,
  ): Promise<void> {
    const db = asPrisma(tx);
    const audience = await db.user.findMany({
      where: {
        role: { in: [...SHIPMENT_NOTIFICATION_ROLES] as never },
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    await this.outbox.append(tx, {
      type: EVENTS.shipmentApproved,
      payload: {
        shipmentId,
        traderId,
        notifyUserIds: audience.map((user) => user.id),
        notificationType: 'SHIPMENT_LISTED',
        notificationTitle: 'شحنة جديدة أضافها تاجر',
        notificationMessage: `أُضيفت شحنة جديدة للوحة ${plateNumber} بوزن متوقع ${weightKg.toString()} كغ.`,
      },
    });
  }

  async getById(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const row = await this.prisma.shipment.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'الشحنة غير موجودة');
    if (!ADMIN.includes(caller.role)) {
      if (caller.role === 'TRADER') {
        if (row.traderId !== caller.id) throw new DomainError('NOT_FOUND', 'الشحنة غير موجودة');
      } else {
        const deal = await this.prisma.deal.findFirst({
          where: { shipmentId: id, buyerId: caller.id },
          select: { id: true },
        });
        if (!deal) throw new DomainError('NOT_FOUND', 'الشحنة غير موجودة');
      }
    }
    return this.view(row, caller, true);
  }

  /** POST /shipments/:id/verify — TRADER retries the external check. */
  async verify(
    id: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.verify', id, actorId: caller.id },
      async ({ store }) => {
        const row = await this.requireById(id);
        this.requireTraderOwner(row, caller);
        if (['BOOKED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED'].includes(row.status)) {
          throw new DomainError('INVALID_TRANSITION', 'لا يمكن إعادة تحقق شحنة بعد الحجز');
        }
        const result = await this.vehicleCheck.check({
          plateNumber: row.plateNumber,
          vehicleNumber: row.vehicleNumber ?? undefined,
          driverPhone: row.driverPhone ?? undefined,
        });
        await this.recordVehicleResult(id, result, caller);
        if (result.status === 'UNAVAILABLE') {
          throw new DomainError(
            'VEHICLE_CHECK_UNAVAILABLE',
            'واجهة التحقق الخارجية غير متاحة؛ حاول لاحقاً',
            [],
            503,
          );
        }
        if (result.status === 'MISMATCH') {
          throw new DomainError('VEHICLE_MISMATCH', 'بيانات السيارة لا تتطابق مع السجل');
        }
        const updated = await this.requireById(id);
        const res = await this.view(updated, caller, true);
        await this.prisma.$transaction(async (tx) => { await store(tx, res); });
        return res;
      },
    );
  }

  /** POST /shipments/:id/verify-override — OFFICE_MANAGER + written reason. */
  async verifyOverride(
    id: string,
    reason: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.verifyOverride', id, reason, actorId: caller.id },
      async ({ store }) => {
        if (!reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب التجاوز مطلوب', [{ path: 'reason' }]);
        }
        const before = await this.requireById(id);
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: {
              verification: 'OVERRIDE',
              verificationMessage: reason.trim(),
              overrideReason: reason.trim(),
              verifiedAt: new Date(),
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.verification-overridden',
              before: { verification: before.verification } as never,
              after: { verification: 'OVERRIDE', reason } as never,
              reason: reason.trim(),
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.vehicleVerified,
            payload: { shipmentId: id, status: 'OVERRIDE', reason },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** POST /shipments/:id/review — OFFICE_MANAGER, reason required on MISMATCH. */
  async review(
    id: string,
    input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.review', id, ...input, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        if (before.verification === 'MISMATCH' && !input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب المراجعة إجباري عند تعارض بيانات السيارة', [
            { path: 'reason' },
          ]);
        }
        if (input.decision === 'REJECT' && !input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب الرفض مطلوب', [{ path: 'reason' }]);
        }
        const next: ShipmentState = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        assertShipmentTransition(before.status, next);
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: { status: next },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.reviewed',
              before: { status: before.status } as never,
              after: { status: next, reason: input.reason ?? null } as never,
              reason: input.reason ?? null,
            },
          });
          if (next === 'APPROVED') {
            await this.outbox.append(tx, {
              type: EVENTS.shipmentApproved,
              payload: { shipmentId: id, traderId: before.traderId },
            });
          }
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /** POST /shipments/:id/list — a successful external check is mandatory. */
  async listForSale(
    id: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.listForSale', id, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        if (!VERIFIED.includes(before.verification)) {
          throw new DomainError('VERIFICATION_REQUIRED', 'لا يُعرض الشحنة قبل نجاح التحقق الخارجي');
        }
        assertShipmentTransition(before.status, 'LISTED');
        const hours = await this.settings.getNumber('shipmentExpiryHours');
        const now = new Date();
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: {
              status: 'LISTED',
              listedAt: now,
              expiresAt: new Date(now.getTime() + hours * 3_600_000),
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.listed',
              before: { status: before.status } as never,
              after: { status: 'LISTED', expiresAt: row.expiresAt?.toISOString() ?? null } as never,
              reason: 'عرض الشحنة بعد نجاح التحقق',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.shipmentApproved,
            payload: {
              shipmentId: id,
              traderId: before.traderId,
              notificationType: 'SHIPMENT_LISTED',
            },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  /**
   * CON-2: list consigned produce through the shipment state machine.
   * Office approval substitutes for the external vehicle check, and an
   * approved price is mandatory before the shipment may enter the market.
   */
  async createForConsignment(
    input: {
      consignmentId: string;
      traderId: string;
      materialId: string;
      gradeId: string;
      weightKg: bigint;
      plateNumber: string;
      deliveryZone?: string | null;
    },
    actor: Caller,
  ): Promise<Record<string, unknown>> {
    const locked = await this.prices.getLockedPrice(
      input.materialId,
      input.gradeId,
      new Date(),
    );
    const hours = await this.settings.getNumber('shipmentExpiryHours');
    const now = new Date();
    const created = await this.unitOfWork.run(async (tx) => {
      const db = asPrisma(tx);
      const row = await db.shipment.create({
        data: {
          traderId: input.traderId,
          materialId: input.materialId,
          gradeId: input.gradeId,
          expectedWeightKg: input.weightKg,
          plateNumber: input.plateNumber,
          deliveryZone: input.deliveryZone ?? null,
          status: 'LISTED',
          verification: 'OVERRIDE',
          verificationMessage: 'موافقة المكتب على عرض الأمانة',
          overrideReason: 'موافقة المكتب على عرض الأمانة',
          verifiedAt: now,
          listedAt: now,
          expiresAt: new Date(now.getTime() + hours * 3_600_000),
        },
      });
      await db.auditEntry.create({
        data: {
          actorId: actor.id,
          actorRole: actor.role,
          entityType: 'Shipment',
          entityId: row.id,
          action: 'shipment.listed-for-consignment',
          after: {
            consignmentId: input.consignmentId,
            shipmentId: row.id,
            status: 'LISTED',
            verification: 'OVERRIDE',
          } as never,
          reason: 'عرض محصول الأمانة بموافقة المكتب',
        },
      });
      await this.outbox.append(tx, {
        type: EVENTS.shipmentApproved,
        payload: {
          shipmentId: row.id,
          traderId: input.traderId,
          consignmentId: input.consignmentId,
          notificationType: 'SHIPMENT_LISTED',
        },
      });
      return row;
    });
    return { ...(await this.view(created, actor, true)), lockedPriceCents: locked.priceCents };
  }

  async relistRequest(
    id: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.relistRequest', id, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        this.requireTraderOwner(before, caller);
        assertShipmentTransition(before.status, 'RELIST_REQUESTED');
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: { status: 'RELIST_REQUESTED' },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.relist-requested',
              before: { status: before.status } as never,
              after: { status: 'RELIST_REQUESTED' } as never,
              reason: 'طلب إعادة عرض شحنة منتهية',
            },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async relist(
    id: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.relist', id, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        if (before.status !== 'RELIST_REQUESTED') {
          throw new DomainError(
            'RELIST_APPROVAL_REQUIRED',
            'إعادة العرض بعد الانتهاء تنتظر طلباً وموافقة المكتب',
          );
        }
        assertShipmentTransition(before.status, 'LISTED');
        const hours = await this.settings.getNumber('shipmentExpiryHours');
        const now = new Date();
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: {
              status: 'LISTED',
              listedAt: now,
              expiresAt: new Date(now.getTime() + hours * 3_600_000),
            },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.relisted',
              before: { status: before.status } as never,
              after: { status: 'LISTED' } as never,
              reason: 'موافقة المكتب على إعادة العرض',
            },
          });
          await this.outbox.append(tx, {
            type: EVENTS.shipmentRelisted,
            payload: { shipmentId: id, traderId: before.traderId },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async withdraw(
    id: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.withdraw', id, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        this.requireTraderOwner(before, caller);
        assertShipmentTransition(before.status, 'CANCELLED');
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: { status: 'CANCELLED' },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.withdrawn',
              before: { status: before.status } as never,
              after: { status: 'CANCELLED' } as never,
              reason: 'سحب الشحنة من العرض',
            },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async cancel(
    id: string,
    reason: string,
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.cancel', id, reason, actorId: caller.id },
      async ({ store }) => {
        if (!reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب الإلغاء مطلوب', [{ path: 'reason' }]);
        }
        const before = await this.requireById(id);
        if (caller.role === 'TRADER') this.requireTraderOwner(before, caller);
        assertShipmentTransition(before.status, 'CANCELLED');
        return this.unitOfWork.run(async (tx) => {
          const db = asPrisma(tx);
          const row = await db.shipment.update({
            where: { id },
            data: { status: 'CANCELLED' },
          });
          await db.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.cancelled',
              before: { status: before.status } as never,
              after: { status: 'CANCELLED' } as never,
              reason: reason.trim(),
            },
          });
          const res = await this.view(row, caller, true);
          await store(db, res);
          return res;
        });
      },
    );
  }

  async patch(
    id: string,
    input: {
      materialId?: string;
      gradeId?: string;
      expectedWeightKg?: number;
      plateNumber?: string;
      driverName?: string;
      driverPhone?: string;
      vehicleNumber?: string;
      photoIds?: string[];
      deliveryZone?: string;
      deliveryAddress?: string;
    },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'shipments.patch', id, ...input, actorId: caller.id },
      async ({ store }) => {
        const before = await this.requireById(id);
        if (caller.role === 'TRADER') this.requireTraderOwner(before, caller);
        if (before.status !== 'REGISTERED') {
          throw new DomainError('INVALID_TRANSITION', 'يمكن التعديل قبل اعتماد الشحنة فقط');
        }
        const materialId = input.materialId ?? before.materialId;
        const gradeId = input.gradeId ?? before.gradeId;
        await this.materials.requirePair(materialId, gradeId);
        const weight = input.expectedWeightKg === undefined
          ? before.expectedWeightKg
          : Weight.fromKg(input.expectedWeightKg).kg;
        const photoIds = input.photoIds
          ? await this.media.requireOwned(input.photoIds, before.traderId)
          : (before.photoIds as string[] | null) ?? [];
        const updated = await this.prisma.$transaction(async (tx) => {
          const next = await tx.shipment.update({
            where: { id },
            data: {
              materialId,
              gradeId,
              expectedWeightKg: weight,
              ...(input.plateNumber !== undefined ? { plateNumber: input.plateNumber.trim() } : {}),
              ...(input.driverName !== undefined ? { driverName: input.driverName } : {}),
              ...(input.driverPhone !== undefined ? { driverPhone: input.driverPhone } : {}),
              ...(input.vehicleNumber !== undefined ? { vehicleNumber: input.vehicleNumber } : {}),
              ...(input.deliveryZone !== undefined ? { deliveryZone: input.deliveryZone } : {}),
              ...(input.deliveryAddress !== undefined ? { deliveryAddress: input.deliveryAddress } : {}),
              photoIds: photoIds as never,
            },
          });
          await tx.auditEntry.create({
            data: {
              actorId: caller.id,
              actorRole: caller.role,
              entityType: 'Shipment',
              entityId: id,
              action: 'shipment.updated',
              before: { status: before.status, plateNumber: before.plateNumber } as never,
              after: { status: before.status, plateNumber: next.plateNumber } as never,
            },
          });
          const res = await this.view(next, caller, true);
          await store(tx, res);
          return res;
        });
        return updated;
      },
    );
  }

  /** GET /market — only LISTED, unexpired shipments; seller identity is hidden. */
  async market(
    query: {
      materialId?: string;
      gradeId?: string;
      minWeightKg?: number;
      maxWeightKg?: number;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const where = {
      status: 'LISTED' as never,
      ...(query.materialId ? { materialId: query.materialId } : {}),
      ...(query.gradeId ? { gradeId: query.gradeId } : {}),
      ...(query.minWeightKg !== undefined || query.maxWeightKg !== undefined
        ? {
            expectedWeightKg: {
              ...(query.minWeightKg !== undefined ? { gte: BigInt(query.minWeightKg) } : {}),
              ...(query.maxWeightKg !== undefined ? { lte: BigInt(query.maxWeightKg) } : {}),
            },
          }
        : {}),
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        orderBy: { listedAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.shipment.count({ where }),
    ]);
    return {
      data: await Promise.all(rows.map((row) => this.view(row))),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  /** GET /market/:shipmentId — anonymous detail for prospective buyers. */
  async marketDetail(id: string): Promise<Record<string, unknown>> {
    const row = await this.prisma.shipment.findUnique({ where: { id } });
    if (!row || row.status !== 'LISTED') {
      throw new DomainError('SHIPMENT_NOT_LISTED', 'الشحنة ليست معروضة في السوق');
    }
    if (row.expiresAt && row.expiresAt <= new Date()) {
      throw new DomainError('SHIPMENT_EXPIRED', 'انتهت مدة عرض الشحنة', [], 410);
    }
    return this.view(row, undefined, true);
  }

  /** 72-hour expiry job — writes shipment.expired in the same transaction. */
  async expireDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.shipment.findMany({
      where: { status: 'LISTED', expiresAt: { lte: now } },
      select: { id: true, traderId: true },
    });
    for (const row of due) {
      await this.unitOfWork.run(async (tx) => {
        const db = asPrisma(tx);
        const current = await db.shipment.findUnique({ where: { id: row.id } });
        if (!current || current.status !== 'LISTED') return;
        await db.shipment.update({ where: { id: row.id }, data: { status: 'EXPIRED' } });
        await this.outbox.append(tx, {
          type: EVENTS.shipmentExpired,
          payload: { shipmentId: row.id, traderId: row.traderId },
        });
      });
    }
    return due.length;
  }

  /** Used by deals: row lock + status/expiry checks inside the booking tx. */
  async requireBookableIn(tx: unknown, shipmentId: string): Promise<ShipmentRow> {
    const db = asPrisma(tx as Tx);
    const rows = await db.$queryRaw<ShipmentRow[]>`SELECT * FROM "Shipment" WHERE id = ${shipmentId} FOR UPDATE`;
    const row = rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'الشحنة غير موجودة');
    if (row.status === 'EXPIRED' || (row.expiresAt && row.expiresAt <= new Date())) {
      throw new DomainError('SHIPMENT_EXPIRED', 'انتهت مدة عرض الشحنة', [], 410);
    }
    if (row.status !== 'LISTED') {
      throw new DomainError('SHIPMENT_NOT_LISTED', 'الشحنة ليست معروضة للحجز');
    }
    if (!VERIFIED.includes(row.verification)) {
      throw new DomainError('VERIFICATION_REQUIRED', 'لا يمكن حجز شحنة بلا تحقق ناجح');
    }
    return row;
  }

  async requireById(id: string): Promise<ShipmentRow> {
    const row = await this.prisma.shipment.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'الشحنة غير موجودة');
    return row;
  }

  private requireTraderOwner(row: ShipmentRow, caller: Caller): void {
    if (row.traderId !== caller.id) {
      throw new DomainError('FORBIDDEN', 'الشحنة لا تخصك');
    }
  }

  private async recordVehicleResult(
    id: string,
    result: VehicleCheckResult,
    caller: Caller,
  ): Promise<void> {
    const before = await this.requireById(id);
    const status = result.status;
    await this.unitOfWork.run(async (tx) => {
      const db = asPrisma(tx);
      await db.shipment.update({
        where: { id },
        data: {
          verification: status,
          verificationMessage: result.message ?? null,
          verifiedAt: new Date(),
        },
      });
      await db.auditEntry.create({
        data: {
          actorId: caller.id,
          actorRole: caller.role,
          entityType: 'Shipment',
          entityId: id,
          action: 'shipment.vehicle-checked',
          before: { verification: before.verification } as never,
          after: {
            verification: status,
            externalRef: result.externalRef ?? null,
            checkedAt: new Date().toISOString(),
          } as never,
        },
      });
      const eventType =
        status === 'VERIFIED'
          ? EVENTS.vehicleVerified
          : status === 'MISMATCH'
            ? EVENTS.vehicleMismatch
            : EVENTS.vehicleCheckFailed;
      await this.outbox.append(tx, {
        type: eventType,
        payload: {
          shipmentId: id,
          traderId: before.traderId,
          plateNumber: before.plateNumber,
          status,
          externalRef: result.externalRef ?? null,
          message: result.message ?? null,
        },
      });
    });
  }

  private verificationView(row: ShipmentRow) {
    return {
      status: row.verification,
      checkedAt: row.verifiedAt,
      message: row.verificationMessage,
      ...(row.overrideReason ? { reason: row.overrideReason } : {}),
    };
  }

  private async view(
    row: ShipmentRow,
    caller?: Caller,
    detailed = false,
  ): Promise<Record<string, unknown>> {
    const material = await this.prisma.material.findUnique({
      where: { id: row.materialId },
      select: { name: true, unit: true },
    });
    const grade = await this.prisma.materialGrade.findUnique({
      where: { id: row.gradeId },
      select: { name: true },
    });
    const base: Record<string, unknown> = {
      id: row.id,
      status: row.status,
      material: { name: material?.name ?? '', grade: grade?.name ?? '' },
      materialId: row.materialId,
      gradeId: row.gradeId,
      expectedWeightKg: row.expectedWeightKg,
      traderLabel: this.pseudonym.traderLabel(row.traderId),
      deliveryZone: row.deliveryZone,
      deliveryAddress: row.deliveryAddress,
      vehicle: { plateNumber: row.plateNumber, driverName: row.driverName },
      listedAt: row.listedAt,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    };
    if (detailed) {
      try {
        const locked = await this.prices.getLockedPrice(row.materialId, row.gradeId, new Date());
        base.priceCents = locked.priceCents;
      } catch {
        base.priceCents = null;
      }
      base.photoIds = (row.photoIds as string[] | null) ?? [];
      if (caller && (ADMIN.includes(caller.role) || caller.id === row.traderId)) {
        base.verification = this.verificationView(row);
      }
    }
    return base;
  }
}
