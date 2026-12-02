import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { basename, join } from 'path';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { config } from '../../shared/infrastructure/config';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

const ADMIN_ROLES = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const LOCAL_UPLOAD_PREFIX = '/uploads/';
const MAX_URL_LENGTH = 2_048;
const MAX_FILE_NAME_LENGTH = 120;

function invalid(message: string, path: string): DomainError {
  return new DomainError('VALIDATION_ERROR', message, [{ path }]);
}

/** Accepts https URLs, http in development only, and internal /uploads/ paths. */
function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (!url || url.length > MAX_URL_LENGTH) {
    throw invalid('رابط الصورة غير صالح', 'url');
  }
  if (url.startsWith(LOCAL_UPLOAD_PREFIX)) {
    const rest = url.slice(LOCAL_UPLOAD_PREFIX.length);
    if (!rest || rest.includes('..') || /[\\?#\s]/.test(rest)) {
      throw invalid('رابط الصورة غير صالح', 'url');
    }
    return url;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw invalid('رابط الصورة غير صالح', 'url');
  }
  const allowed =
    parsed.protocol === 'https:' ||
    (!config.isProduction && parsed.protocol === 'http:');
  if (!allowed || parsed.username || parsed.password) {
    throw invalid('يجب أن يكون رابط الصورة https', 'url');
  }
  return parsed.toString();
}

/** Decodes base64 within the configured byte budget and rejects unsafe input. */
function decodeBase64(content: string, maxBytes: number): Buffer {
  const normalized = content
    .replace(/^data:[^,]*;base64,/i, '')
    .replace(/\s+/g, '');
  if (!normalized || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw invalid('محتوى الصورة غير صالح', 'contentBase64');
  }
  const estimated = Math.floor((normalized.length * 3) / 4);
  if (estimated > maxBytes) {
    throw invalid(
      `حجم الصورة يتجاوز الحد الأقصى (${maxBytes} بايت)`,
      'contentBase64',
    );
  }
  const buffer = Buffer.from(normalized, 'base64');
  if (buffer.length === 0) {
    throw invalid('محتوى الصورة فارغ', 'contentBase64');
  }
  if (buffer.length > maxBytes) {
    throw invalid(
      `حجم الصورة يتجاوز الحد الأقصى (${maxBytes} بايت)`,
      'contentBase64',
    );
  }
  return buffer;
}

function safeFileName(name: string | undefined): string {
  const cleaned = basename((name ?? '').trim())
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, MAX_FILE_NAME_LENGTH);
  return cleaned || 'image';
}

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
      {
        action: 'media.upload',
        ownerId,
        url: input.url?.trim() ?? null,
        fileName: input.fileName ?? null,
        contentHash: input.contentBase64
          ? createHash('sha256').update(input.contentBase64).digest('hex')
          : null,
      },
      async ({ store }) => {
        let url = input.url?.trim();
        if (url) {
          url = normalizeUrl(url);
        } else {
          if (!input.contentBase64) {
            throw new DomainError('VALIDATION_ERROR', 'يلزم رابط صورة أو محتوى الصورة', [
              { path: 'url' },
              { path: 'contentBase64' },
            ]);
          }
          const maxBytes = config.mediaMaxUploadBytes;
          const buffer = decodeBase64(input.contentBase64, maxBytes);
          const id = randomUUID();
          const safeName = safeFileName(input.fileName);
          const dir = join(process.cwd(), config.mediaLocalDir);
          if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, `${id}-${safeName}`), buffer);
          url = `${LOCAL_UPLOAD_PREFIX}${id}-${safeName}`;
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
      throw new DomainError('NOT_FOUND', 'الصورة غير موجودة');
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
