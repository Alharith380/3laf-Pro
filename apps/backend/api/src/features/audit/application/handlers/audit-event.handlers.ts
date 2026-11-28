import { Injectable, OnModuleInit } from '@nestjs/common';
import { EVENTS } from '../../../../shared/domain/constants';
import { EventBusImpl } from '../../../../shared/infrastructure/event-bus.impl';
import { PrismaService } from '../../../../database/prisma.service';

const HANDLER = 'audit.user-status';

/**
 * Sprint 2.3 B2 — audit consumers for user.approved / user.frozen.
 * UsersService already writes the domain audit row synchronously; this
 * listener is idempotent and only fills the gap when an event arrives from
 * another producer (replay / import), keeping exactly-one audit per action.
 */
@Injectable()
export class AuditEventHandlers implements OnModuleInit {
  constructor(
    private readonly bus: EventBusImpl,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.bus.subscribe(EVENTS.userApproved, HANDLER, (event) =>
      this.record(event.payload, 'user.approved', 'ACTIVE'),
    );
    this.bus.subscribe(EVENTS.userFrozen, HANDLER, (event) =>
      this.record(event.payload, 'user.frozen', 'FROZEN'),
    );
  }

  private async record(
    payload: Record<string, unknown>,
    action: string,
    status: string,
  ): Promise<void> {
    const entityId = payload['userId'];
    if (typeof entityId !== 'string' || !entityId) return;
    const existing = await this.prisma.auditEntry.count({
      where: { entityType: 'User', entityId, action },
    });
    if (existing > 0) return;
    await this.prisma.auditEntry.create({
      data: {
        actorId: typeof payload['actorId'] === 'string' ? payload['actorId'] : 'system',
        actorRole: 'OFFICE_MANAGER',
        entityType: 'User',
        entityId,
        action,
        before: (payload['before'] ?? {}) as never,
        after: (payload['after'] ?? { status }) as never,
        reason: typeof payload['reason'] === 'string' ? payload['reason'] : null,
      },
    });
  }
}
