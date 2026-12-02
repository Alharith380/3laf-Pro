import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { hashPassword } from '../../shared/infrastructure/crypto';
import { EVENTS, FIELD_ROLES } from '../../shared/domain/constants';
import { maskAccount } from '../../shared/domain/mask';
import {
  ACCOUNT_STATUSES,
  ROLES,
  assertEnum,
} from '../../shared/domain/enum-guards';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

export interface ListUsersQuery {
  role?: string;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
  /** Role of the caller: FINANCE_MANAGER must never see office/admin accounts. */
  viewerRole?: string;
}

/**
 * Users administration (B2 · Sprint 1, ticket 1.2).
 * OFFICE_MANAGER approves/rejects; reset-password requires written reason
 * and invalidates old tokens (USR-5). No POST /auth/forgot in v1.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(query: ListUsersQuery): Promise<{
    data: Record<string, unknown>[];
    meta: PageMeta;
  }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    assertEnum('role', query.role, ROLES);
    assertEnum('status', query.status, ACCOUNT_STATUSES);
    const financeOnly = query.viewerRole === 'FINANCE_MANAGER';
    if (financeOnly && query.role && !(FIELD_ROLES as readonly string[]).includes(query.role)) {
      // Finance asked for an office/admin role: expose nothing rather than leak it.
      return { data: [], meta: buildMeta(page.page, page.limit, 0) };
    }
    const roleWhere = financeOnly
      ? query.role
        ? { role: query.role as never }
        : { role: { in: [...FIELD_ROLES] as never } }
      : query.role
        ? { role: query.role as never }
        : {};
    const where = {
      ...roleWhere,
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.q
        ? {
            OR: [
              { fullName: { contains: query.q, mode: 'insensitive' as const } },
              { phone: { contains: query.q } },
              { companyName: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
        select: {
          id: true,
          fullName: true,
          phone: true,
          role: true,
          status: true,
          companyName: true,
          rejectionReason: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data: rows, meta: buildMeta(page.page, page.limit, total) };
  }

  async getById(id: string, viewerRole?: string): Promise<Record<string, unknown>> {
    return this.getByIdIn(this.prisma, id, viewerRole);
  }

  private async getByIdIn(
    db: Prisma.TransactionClient | PrismaService,
    id: string,
    viewerRole?: string,
  ): Promise<Record<string, unknown>> {
    const user = await db.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true,
        status: true,
        companyName: true,
        rejectionReason: true,
        payoutAccount: true, // masked below
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
    if (viewerRole === 'FINANCE_MANAGER' && !(FIELD_ROLES as readonly string[]).includes(user.role)) {
      throw new DomainError('FORBIDDEN', 'لا تملك صلاحية عرض هذا الحساب');
    }
    return { ...user, payoutAccount: maskAccount(user.payoutAccount) };
  }

  /** POST /users — create an admin or ready field user. */
  async create(
    input: {
      fullName: string;
      phone: string;
      password: string;
      role: string;
      companyName?: string;
      status?: string;
    },
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      {
        action: 'users.create',
        fullName: input.fullName,
        phone: input.phone,
        role: input.role,
        companyName: input.companyName,
        status: input.status,
        actorId,
      },
      async ({ store }) => {
        if (!input.password || input.password.length < 8) {
          throw new DomainError(
            'VALIDATION_ERROR',
            'كلمة المرور يجب أن تكون 8 أحرف على الأقل',
            [{ path: 'password' }],
          );
        }
        const passwordHash = await hashPassword(input.password);
        const res = await this.prisma.$transaction(async (tx) => {
          const dup = await tx.user.findUnique({ where: { phone: input.phone } });
          if (dup) throw new DomainError('DUPLICATE_PHONE', 'رقم الهاتف مسجّل مسبقاً');

          const user = await tx.user.create({
            data: {
              fullName: input.fullName,
              phone: input.phone,
              passwordHash,
              role: input.role as never,
              status: (input.status as never) ?? 'ACTIVE',
              companyName: input.companyName ?? null,
            },
          });
          await this.audit(actorId, actorRole, 'User', user.id, 'user.created', null, {
            role: user.role,
            status: user.status,
          }, tx);
          const view = await this.getByIdIn(tx, user.id);
          await store(tx, view);
          return view;
        });
        return res;
      },
    );
  }

  async patch(
    id: string,
    input: { fullName?: string; companyName?: string; phone?: string },
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'users.patch', id, ...input, actorId },
      async ({ store }) => {
        const before = await this.getById(id);
        return this.prisma.$transaction(async (tx) => {
          const existing = await tx.user.findUnique({ where: { id } });
          if (!existing) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
          if (input.phone && input.phone !== existing.phone) {
            const dup = await tx.user.findUnique({ where: { phone: input.phone } });
            if (dup) throw new DomainError('DUPLICATE_PHONE', 'رقم الهاتف مسجّل مسبقاً');
          }
          await tx.user.update({
            where: { id },
            data: {
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.companyName !== undefined
                ? { companyName: input.companyName }
                : {}),
              ...(input.phone !== undefined ? { phone: input.phone } : {}),
            },
          });
          const afterUser = await tx.user.findUnique({
            where: { id },
            select: {
              id: true, fullName: true, phone: true, role: true, status: true,
              companyName: true, rejectionReason: true, payoutAccount: true,
              createdAt: true, updatedAt: true,
            },
          });
          const after = (afterUser
            ? { ...afterUser, payoutAccount: maskAccount(afterUser.payoutAccount) }
            : before) as Record<string, unknown>;
          await this.audit(actorId, actorRole, 'User', id, 'user.updated', before, after, tx);
          await store(tx, after);
          return after;
        });
      },
    );
  }

  /** OFFICE_MANAGER approves a pending registration (USR-1). */
  async approve(
    id: string,
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'users.approve', id, actorId },
      async ({ store }) =>
        this.prisma.$transaction(async (tx) => {
          const user = await tx.user.findUnique({ where: { id } });
          if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
          if (user.status !== 'PENDING') {
            throw new DomainError('INVALID_TRANSITION', 'الموافقة متاحة للطلبات المعلّقة فقط');
          }
          const before = { status: user.status };
          const after = await tx.user.update({
            where: { id },
            data: { status: 'ACTIVE', rejectionReason: null },
          });
          await this.audit(actorId, actorRole, 'User', id, 'user.approved', before, {
            status: after.status,
          }, tx);
          await this.emit(EVENTS.userApproved, {
            userId: id,
            actorId,
            fullName: after.fullName,
            before,
            after: { status: after.status },
          }, tx);
          const res = await this.getByIdIn(tx, id);
          await store(tx, res);
          return res;
        }),
    );
  }

  /** OFFICE_MANAGER rejects with a reason shown in rejectionReason. */
  async reject(
    id: string,
    reason: string,
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'users.reject', id, reason, actorId },
      async ({ store }) => {
        if (!reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'سبب الرفض مطلوب', [
            { path: 'reason' },
          ]);
        }
        return this.prisma.$transaction(async (tx) => {
          const user = await tx.user.findUnique({ where: { id } });
          if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
          if (user.status !== 'PENDING') {
            throw new DomainError('INVALID_TRANSITION', 'الرفض متاحة للطلبات المعلّقة فقط');
          }
          const before = { status: user.status };
          const after = await tx.user.update({
            where: { id },
            data: { status: 'REJECTED', rejectionReason: reason },
          });
          await this.audit(actorId, actorRole, 'User', id, 'user.rejected', before, {
            status: after.status,
            reason,
          }, tx);
          await this.emit(EVENTS.userRejected, { userId: id, reason }, tx);
          const res = await this.getByIdIn(tx, id);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /**
   * USR-5: the ONLY recovery path in v1 (no SMS, no /auth/forgot).
   * Written reason mandatory + audit + invalidate old tokens immediately.
   */
  async resetPassword(
    id: string,
    input: { password: string; reason: string },
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'users.resetPassword', id, reason: input.reason, actorId },
      async ({ store }) => {
        if (!input.reason?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'السبب مطلوب لإعادة التعيين', [
            { path: 'reason' },
          ]);
        }
        if (!input.password || input.password.length < 8) {
          throw new DomainError(
            'VALIDATION_ERROR',
            'كلمة المرور يجب أن تكون 8 أحرف على الأقل',
            [{ path: 'password' }],
          );
        }
        const passwordHash = await hashPassword(input.password);
        return this.prisma.$transaction(async (tx) => {
          const user = await tx.user.findUnique({ where: { id } });
          if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
          const before = { tokenVersion: user.tokenVersion };
          const updated = await tx.user.update({
            where: { id },
            data: {
              passwordHash,
              tokenVersion: { increment: 1 }, // invalidates old tokens immediately
            },
          });
          await this.audit(actorId, actorRole, 'User', id, 'user.password-reset', before, {
            tokenVersion: updated.tokenVersion,
            reason: input.reason,
          }, tx);
          await this.emit(EVENTS.passwordReset, { userId: id, reason: input.reason }, tx);
          const res = {
            userId: id,
            resetAt: new Date().toISOString(),
            message: 'أُعيد تعيين كلمة المرور',
          };
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** OWNER / OFFICE_MANAGER freeze or unfreeze (USR-3). */
  async setStatus(
    id: string,
    input: { status: string; reason?: string },
    actorId: string,
    actorRole: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'users.setStatus', id, ...input, actorId },
      async ({ store }) => {
        if (!['FROZEN', 'ACTIVE', 'REJECTED'].includes(input.status)) {
          throw new DomainError('VALIDATION_ERROR', 'حالة غير صالحة', [
            { path: 'status' },
          ]);
        }
        return this.prisma.$transaction(async (tx) => {
          const user = await tx.user.findUnique({ where: { id } });
          if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
          const before = { status: user.status };
          const after = await tx.user.update({
            where: { id },
            data: {
              status: input.status as never,
              ...(input.status === 'ACTIVE' ? { rejectionReason: null } : {}),
            },
          });
          await this.audit(actorId, actorRole, 'User', id, 'user.status-changed', before, {
            status: after.status,
            reason: input.reason ?? null,
          }, tx);
          if (input.status === 'FROZEN') {
            await this.emit(EVENTS.userFrozen, {
              userId: id,
              actorId,
              reason: input.reason,
              before,
              after: { status: after.status },
            }, tx);
          }
          const res = await this.getByIdIn(tx, id);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  /** GET /users/:id/activity — last operations from audit. */
  async activity(id: string, viewerRole?: string): Promise<Record<string, unknown>[]> {
    if (viewerRole === 'FINANCE_MANAGER') {
      const target = await this.prisma.user.findUnique({ where: { id }, select: { role: true } });
      if (!target) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
      if (!(FIELD_ROLES as readonly string[]).includes(target.role)) {
        throw new DomainError('FORBIDDEN', 'لا تملك صلاحية عرض هذا الحساب');
      }
    }
    const rows = await this.prisma.auditEntry.findMany({
      where: { entityId: id },
      orderBy: { at: 'desc' },
      take: 50,
    });
    return rows as unknown as Record<string, unknown>[];
  }

  private async requireUser(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
    return user;
  }

  private async audit(
    actorId: string,
    actorRole: string,
    entityType: string,
    entityId: string,
    action: string,
    before: unknown,
    after: unknown,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.auditEntry.create({
      data: {
        actorId,
        actorRole,
        entityType,
        entityId,
        action,
        before: before as never,
        after: after as never,
      },
    });
  }

  /** Writes the OutboxEvent in the same transaction as the state change. */
  private async emit(
    type: string,
    payload: Record<string, unknown>,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.outboxEvent.create({
      data: { eventType: type, payload: payload as never },
    });
  }
}
