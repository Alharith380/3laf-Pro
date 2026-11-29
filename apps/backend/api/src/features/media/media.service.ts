import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { basename, join } from 'path';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { config } from '../../shared/infrastructure/config';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN_ROLES = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

/**
 * Media (B1 · Sprint 3 ticket 3.1).
 * The stored URL is immutable after upload. The local adapter is the default;
 * an S3-compatible driver can be swapped in without changing the endpoint.
 */
@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async upload(
    input: { url?: string; fileName?: string; contentBase64?: string },
    ownerId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'media.upload', ownerId, url: input.url ?? null, fileName: input.fileName ?? null, contentBase64: input.contentBase64 ?? null },
      async ({ store }) => {
        let url = input.url?.trim();
        if (!url) {
          if (!input.contentBase64) {
            throw new DomainError('VALIDATION_ERROR', 'يلزم رابط صورة أو محتوى الصورة', [
              { path: 'url' },
              { path: 'contentBase64' },
            ]);
          }
          const buffer = Buffer.from(input.contentBase64, 'base64');
          if (buffer.length === 0) {
            throw new DomainError('VALIDATION_ERROR', 'محتوى الصورة فارغ', [
              { path: 'contentBase64' },
            ]);
          }
          const id = randomUUID();
          const safeName = basename(input.fileName ?? 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
          const dir = join(process.cwd(), config.mediaLocalDir);
          if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, `${id}-${safeName}`), buffer);
          url = `/uploads/${id}-${safeName}`;
        }

        return this.prisma.$transaction(async (tx) => {
          const asset = await tx.mediaAsset.create({
            data: { url, ownerId },
          });
          const res = this.view(asset);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  async get(id: string, callerId: string, callerRole: string): Promise<Record<string, unknown>> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new DomainError('NOT_FOUND', 'الصورة غير موجودة');
    if (!ADMIN_ROLES.includes(callerRole) && asset.ownerId !== callerId) {
      throw new DomainError('FORBIDDEN', 'لا صلاحية للاطلاع على هذه الصورة');
    }
    return this.view(asset);
  }

  async requireOwned(ids: string[], ownerId: string): Promise<string[]> {
    if (!ids.length) return [];
    const rows = await this.prisma.mediaAsset.findMany({
      where: { id: { in: ids } },
      select: { id: true, ownerId: true },
    });
    const found = new Map(rows.map((r) => [r.id, r.ownerId]));
    for (const id of ids) {
      if (!found.has(id)) throw new DomainError('NOT_FOUND', 'إحدى الصور غير موجودة');
      if (found.get(id) !== ownerId) {
        throw new DomainError('VALIDATION_ERROR', 'الصورة لا تخص المستخدم الحالي');
      }
    }
    return ids;
  }

  private view(a: { id: string; url: string; ownerId: string; createdAt: Date }) {
    return { id: a.id, url: a.url, createdAt: a.createdAt };
  }
}
