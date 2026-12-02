import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { DomainError } from '../../shared/domain/domain-error';

export interface MediaStorage {
  put(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<string>;
}

export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE');

const CONTENT_TYPES: Record<string, string> = {
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function contentTypeFor(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return 'application/octet-stream';
  return CONTENT_TYPES[fileName.slice(dot).toLowerCase()] ?? 'application/octet-stream';
}

/** Stores uploads on local disk and serves them from the /uploads path. */
export class LocalMediaStorage implements MediaStorage {
  constructor(private readonly directory: string) {}

  async put(input: {
    key: string;
    body: Buffer;
    contentType?: string;
  }): Promise<string> {
    const dir = resolve(this.directory);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, input.key), input.body);
    return `/uploads/${input.key}`;
  }
}

export interface S3MediaStorageOptions {
  bucket: string;
  publicBaseUrl: string;
  region?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
}

interface S3Sender {
  send(command: PutObjectCommand): Promise<unknown>;
}

/** Stores uploads in an S3-compatible bucket and returns the public URL. */
export class S3MediaStorage implements MediaStorage {
  private readonly client: S3Sender;
  private readonly bucket: string;
  private readonly baseUrl: string;

  constructor(options: S3MediaStorageOptions, client?: S3Sender) {
    if (!options.bucket || !options.publicBaseUrl) {
      throw new Error('S3 media storage requires a bucket and a public base URL');
    }
    this.bucket = options.bucket;
    this.baseUrl = options.publicBaseUrl.replace(/\/+$/, '');
    this.client =
      client ??
      new S3Client({
        region: options.region || 'us-east-1',
        endpoint: options.endpoint || undefined,
        forcePathStyle: options.forcePathStyle,
        credentials:
          options.accessKeyId && options.secretAccessKey
            ? {
                accessKeyId: options.accessKeyId,
                secretAccessKey: options.secretAccessKey,
              }
            : undefined,
      });
  }

  async put(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<string> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    } catch {
      throw new DomainError(
        'MEDIA_STORAGE_UNAVAILABLE',
        'تعذر تخزين الصورة، حاول لاحقاً',
      );
    }
    return `${this.baseUrl}/${input.key}`;
  }
}
