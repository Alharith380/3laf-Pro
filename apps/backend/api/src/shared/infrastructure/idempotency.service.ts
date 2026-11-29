import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../domain/domain-error';

type Db = Prisma.TransactionClient | PrismaClient;

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  hash(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  }

  async get(key: string): Promise<{ requestHash: string; responseJson: unknown } | null> {
    const row = await this.prisma.idempotencyRecord.findUnique({ where: { key } });
    if (!row) return null;
    return { requestHash: row.requestHash, responseJson: row.responseJson };
  }

  assertSame(existingHash: string, requestHash: string): void {
    if (existingHash !== requestHash) {
      throw new DomainError('IDEMPOTENCY_CONFLICT', 'نفس المفتاح بطلب مختلف');
    }
  }

  async store(
    db: Db,
    key: string,
    requestHash: string,
    response: unknown,
  ): Promise<void> {
    await db.idempotencyRecord.create({
      data: {
        key,
        requestHash,
        responseJson: response as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Runs a sensitive operation with idempotency. The operation receives a tx/db
   * and must store the idempotency record in the same transaction as its writes.
   */
  async run<T>(
    key: string | undefined,
    requestPayload: unknown,
    op: (ctx: { requestHash: string; store: (db: Db, response: T) => Promise<void> }) => Promise<T>,
    opts?: { required?: boolean; requiredMessage?: string },
  ): Promise<T> {
    if (!key?.trim()) {
      if (opts?.required) {
        throw new DomainError(
          'VALIDATION_ERROR',
          opts.requiredMessage ?? 'Idempotency-Key مطلوب',
          [{ path: 'Idempotency-Key' }],
        );
      }
      // No key provided: run without idempotency (backward compatible).
      return op({
        requestHash: '',
        store: async () => undefined,
      });
    }

    const requestHash = this.hash(requestPayload);
    const cached = await this.get(key);
    if (cached) {
      this.assertSame(cached.requestHash, requestHash);
      return cached.responseJson as T;
    }

    try {
      return await op({
        requestHash,
        store: (db, response) => this.store(db, key, requestHash, response),
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const winner = await this.get(key);
        if (winner) {
          this.assertSame(winner.requestHash, requestHash);
          return winner.responseJson as T;
        }
      }
      throw error;
    }
  }
}
