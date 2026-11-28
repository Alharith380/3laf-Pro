import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Tx, UnitOfWork } from '../shared/application/ports/unit-of-work';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs fn inside a real DB transaction. Every financial operation and its
   * OutboxEvent are written atomically in the same tx (SPRINTS rule #1).
   */
  async run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (client) => fn(client as unknown as Tx),
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}

/** Narrow a Tx back to a Prisma transaction client for typed use. */
export const asPrisma = (tx: Tx): Prisma.TransactionClient =>
  tx as unknown as Prisma.TransactionClient;
