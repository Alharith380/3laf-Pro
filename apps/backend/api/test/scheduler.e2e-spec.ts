import { randomUUID } from 'crypto';
import {
  createTestApp,
  resetDb,
  seedBase,
  type TestContext,
} from './test-utils';
import { EVENTS } from '../src/shared/domain/constants';
import { runExclusive } from '../src/shared/infrastructure/advisory-lock';
import { EventBusImpl } from '../src/shared/infrastructure/event-bus.impl';
import { OutboxPublisher } from '../src/shared/infrastructure/outbox.publisher';
import { SettlementsService } from '../src/features/settlements';

describe('Scheduler safety on real PostgreSQL', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seedBase(ctx);
  });

  it('runs a job only while its advisory lock is free', async () => {
    const name = `job-lock-${randomUUID()}`;
    let markLocked!: () => void;
    const lockHeld = new Promise<void>((resolve) => {
      markLocked = resolve;
    });
    let releaseLock!: () => void;
    const released = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    const holder = ctx.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT pg_try_advisory_xact_lock(
            hashtext('feed-grain'),
            hashtext(${name})
          )`;
        markLocked();
        await released;
      },
      { timeout: 15_000 },
    );

    await lockHeld;
    const ran: string[] = [];
    const blocked = await runExclusive(ctx.prisma, name, async () => {
      ran.push('blocked');
    });
    expect(blocked).toBe(false);
    expect(ran).toEqual([]);

    releaseLock();
    await holder;

    const acquired = await runExclusive(ctx.prisma, name, async () => {
      ran.push('acquired');
    });
    expect(acquired).toBe(true);
    expect(ran).toEqual(['acquired']);
  });

  it('publishes an outbox event once when two workers poll together', async () => {
    const event = await ctx.prisma.outboxEvent.create({
      data: {
        eventType: `test.scheduler.${randomUUID()}`,
        payload: { ok: true } as never,
      },
    });
    const bus = ctx.app.get(EventBusImpl);
    const workerA = new OutboxPublisher(ctx.prisma, bus);
    const workerB = new OutboxPublisher(ctx.prisma, bus);

    const [a, b] = await Promise.all([workerA.tick(), workerB.tick()]);
    expect(a + b).toBe(1);

    const row = await ctx.prisma.outboxEvent.findUnique({
      where: { id: event.id },
    });
    expect(row?.publishedAt).not.toBeNull();
    expect(row?.attempts).toBe(0);
  });

  it('emits settlement.due once on a settlement day and not on other days', async () => {
    const settlements = ctx.app.get(SettlementsService);
    const settlement = await ctx.prisma.settlement.create({
      data: {
        partyId: ctx.fixture.trader.id,
        amountCents: 250_000n,
        dueDate: new Date('2026-12-07T09:00:00'),
        status: 'SCHEDULED',
      },
    });
    const monday = new Date('2026-12-07T10:00:00');
    const tuesday = new Date('2026-12-08T10:00:00');

    await settlements.runSchedule(monday);
    await settlements.runSchedule(monday);
    const dueEvents = await ctx.prisma.outboxEvent.findMany({
      where: { eventType: EVENTS.settlementDue },
    });
    expect(dueEvents).toHaveLength(1);
    expect(dueEvents[0].payload).toMatchObject({
      settlementId: settlement.id,
    });

    await settlements.runSchedule(tuesday);
    const afterTuesday = await ctx.prisma.outboxEvent.count({
      where: { eventType: EVENTS.settlementDue },
    });
    expect(afterTuesday).toBe(1);
  });
});
