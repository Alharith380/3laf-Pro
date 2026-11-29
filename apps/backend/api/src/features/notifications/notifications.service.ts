import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { skipOf, pageOf } from '../../shared/application/pagination';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}

/**
 * In-app notifications (B2 · Sprint 2, ticket 2.2).
 * Shape fixed by contract: {id,type,title,message,isRead,createdAt}.
 * Internal-only in v1 (no SMS / WhatsApp).
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(
    userId: string,
    query: { unread?: string; page?: number; limit?: number },
  ): Promise<{ data: NotificationDto[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    const where = {
      userId,
      ...(query.unread === 'true' ? { isRead: false } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { data: rows, meta: buildMeta(page.page, page.limit, total) };
  }

  async markRead(
    userId: string,
    id: string,
    idempotencyKey?: string,
  ): Promise<NotificationDto> {
    return this.idempotency.run<NotificationDto>(
      idempotencyKey,
      { action: 'notifications.markRead', userId, id },
      async ({ store }) => {
        const row = await this.prisma.notification.findFirst({
          where: { id, userId },
        });
        if (!row) {
          const res: NotificationDto = {
            id,
            type: 'USER_APPROVED',
            title: '',
            message: '',
            isRead: true,
            createdAt: new Date(),
          };
          await this.prisma.$transaction(async (tx) => {
            await store(tx, res);
          });
          return res;
        }
        return this.prisma.$transaction(async (tx) => {
          const updated = await tx.notification.update({
            where: { id },
            data: { isRead: true },
          });
          await store(tx, updated);
          return updated;
        });
      },
    );
  }

  async markAllRead(
    userId: string,
    idempotencyKey?: string,
  ): Promise<{ updated: number }> {
    return this.idempotency.run<{ updated: number }>(
      idempotencyKey,
      { action: 'notifications.markAllRead', userId },
      async ({ store }) => {
        return this.prisma.$transaction(async (tx) => {
          const res = await tx.notification.updateMany({
            where: { userId, isRead: false },
            data: { isRead: true },
          });
          const out = { updated: res.count };
          await store(tx, out);
          return out;
        });
      },
    );
  }

  /** Used by event handlers to fan out a notification. */
  async push(input: {
    userId: string;
    type: string;
    title: string;
    message: string;
  }): Promise<void> {
    await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type as never,
        title: input.title,
        message: input.message,
      },
    });
  }
}
