import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AUDIT_KEY, AuditMeta } from '../decorators/audit';
import { PrismaService } from '../../../database/prisma.service';

/**
 * Supplies `req.auditBefore` for @Audit handlers and persists a generic
 * before/after entry only when the service did not already write one for the
 * same (entityType, entityId, action) — services own their domain audit rows.
 */
@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const meta = this.reflector.get<AuditMeta | undefined>(
      AUDIT_KEY,
      context.getHandler(),
    );
    if (!meta) return next.handle();

    const req = context.switchToHttp().getRequest();
    const entityId = (req.params?.id as string | undefined) ?? undefined;
    if (entityId) req.auditBefore = await this.loadBefore(meta.entityType, entityId);
    const existing = entityId
      ? await this.prisma.auditEntry.count({
          where: { entityType: meta.entityType, entityId, action: meta.action },
        })
      : 0;

    return next.handle().pipe(
      tap(async (result: unknown) => {
        try {
          const targetId = entityId ?? extractId(result);
          if (targetId) {
            const after = await this.prisma.auditEntry.count({
              where: { entityType: meta.entityType, entityId: targetId, action: meta.action },
            });
            const threshold = entityId ? existing : 0;
            if (after > threshold) return; // service already audited this action
          }
          await this.prisma.auditEntry.create({
            data: {
              actorId: req.user?.id ?? 'system',
              actorRole: req.user?.role ?? 'system',
              entityType: meta.entityType,
              entityId: entityId ?? extractId(result) ?? 'unknown',
              action: meta.action,
              before: toJson(req.auditBefore) as never,
              after: toJson(result) as never,
              reason: (req.body?.reason as string | undefined) ?? null,
            },
          });
        } catch {
          /* audit must not break the main flow */
        }
      }),
    );
  }

  private async loadBefore(entityType: string, id: string): Promise<unknown> {
    switch (entityType) {
      case 'User':
        return this.prisma.user.findUnique({ where: { id } });
      case 'Shipment':
        return this.prisma.shipment.findUnique({ where: { id } });
      case 'Consignment':
        return this.prisma.consignment.findUnique({ where: { id } });
      case 'Deal':
        return this.prisma.deal.findUnique({ where: { id } });
      case 'Delivery':
        return this.prisma.delivery.findUnique({ where: { id } });
      case 'Dispute':
        return this.prisma.dispute.findUnique({ where: { id } });
      case 'Guarantee':
        return this.prisma.guarantee.findUnique({ where: { id } });
      case 'Settlement':
        return this.prisma.settlement.findUnique({ where: { id } });
      case 'Payment':
        return this.prisma.payment.findUnique({ where: { id } });
      default:
        return undefined;
    }
  }
}

function extractId(result: unknown): string | undefined {
  if (result && typeof result === 'object' && 'id' in result) {
    const id = (result as { id: unknown }).id;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

function toJson(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  try {
    return JSON.parse(
      JSON.stringify(value, (_k, v) =>
        typeof v === 'bigint' ? v.toString() : v,
      ),
    ) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}
