import { PrismaService } from '../../database/prisma.service';

/**
 * Runs `work` only when this instance wins a PostgreSQL advisory lock, so a
 * scheduled job cannot run twice when the API is deployed on several instances.
 * The lock is transaction-scoped and is released when `work` finishes.
 */
export async function runExclusive(
  prisma: PrismaService,
  name: string,
  work: () => Promise<unknown>,
): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(
          hashtext('feed-grain'),
          hashtext(${name})
        ) AS locked`;
      if (!rows[0]?.locked) return false;
      await work();
      return true;
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}
