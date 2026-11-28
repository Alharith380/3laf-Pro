import { randomUUID } from 'crypto';
import { FarmerService } from '../src/features/farmer';
import {
  createTestApp,
  resetDb,
  seedBase,
  type TestCaller,
  type TestContext,
} from './test-utils';

/**
 * Business notification rules that cut across features:
 *  1. a trader's new shipment is announced to every active operational role
 *     except MILK_COLLECTOR / INVESTOR / FINANCE_MANAGER;
 *  2. a farmer's credit purchase gives their milk collector the full debt
 *     disclosure (individual debts, total, guarantee headroom and balance).
 */
describe('Cross-role notification rules (real PostgreSQL)', () => {
  let ctx: TestContext;

  const makeUser = async (role: string): Promise<TestCaller> => {
    const user = await ctx.prisma.user.create({
      data: {
        fullName: `${role} ${randomUUID().slice(0, 6)}`,
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        passwordHash: 'test-hash',
        role: role as never,
        status: 'ACTIVE',
      },
    });
    return { id: user.id, role };
  };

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

  it('announces a trader shipment to all active roles except collector, investor and finance', async () => {
    const { materialId, gradeId, trader } = ctx.fixture;
    const watchers: Record<string, string> = {};
    for (const role of [
      'OWNER', 'OFFICE_MANAGER', 'TRADER', 'CRUSHER', 'FARMER',
      'MILK_COLLECTOR', 'INVESTOR', 'FINANCE_MANAGER',
    ]) {
      watchers[role] = (await makeUser(role)).id;
    }

    await ctx.shipments.create(
      {
        materialId,
        gradeId,
        expectedWeightKg: 20_000,
        plateNumber: `NOTIF-${randomUUID().slice(0, 6)}`,
      },
      trader,
    );
    await ctx.publisher.tick();

    for (const role of ['OWNER', 'OFFICE_MANAGER', 'TRADER', 'CRUSHER', 'FARMER']) {
      const notes = await ctx.prisma.notification.findMany({
        where: { userId: watchers[role], type: 'SHIPMENT_LISTED' as never },
      });
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.some((note) => note.title.includes('شحنة جديدة أضافها تاجر'))).toBe(true);
    }
    for (const role of ['MILK_COLLECTOR', 'INVESTOR', 'FINANCE_MANAGER']) {
      const notes = await ctx.prisma.notification.findMany({
        where: { userId: watchers[role], type: 'SHIPMENT_LISTED' as never },
      });
      expect(notes).toHaveLength(0);
    }
  });

  it('books the farmer’s credit purchase as a debt and tells the collector the itemised debts', async () => {
    const { materialId, gradeId, trader, office } = ctx.fixture;
    const collector = await makeUser('MILK_COLLECTOR');
    const farmerUser = await makeUser('FARMER');
    const outsider = await makeUser('INVESTOR');

    const farmer = await ctx.prisma.farmer.create({
      data: { userId: farmerUser.id, collectorId: collector.id },
    });
    await ctx.prisma.guarantee.create({
      data: {
        collectorId: collector.id,
        capCents: 10_000_000n,
        usedCents: 0n,
        status: 'ACTIVE' as never,
        signedAt: new Date(),
      },
    });
    const oldDebt = await ctx.prisma.debt.create({
      data: {
        farmerId: farmer.id,
        originRef: 'DIN-TEST-1',
        amountCents: 12_345n,
        paidCents: 2_000n,
        status: 'OPEN' as never,
      },
    });
    const oldDebtOutstandingCents = oldDebt.amountCents - oldDebt.paidCents;

    const created = await ctx.shipments.create(
      {
        materialId,
        gradeId,
        expectedWeightKg: 25_000,
        plateNumber: `FRM-${randomUUID().slice(0, 6)}`,
      },
      trader,
    );
    const shipmentId = String(created.id);
    await ctx.shipments.review(shipmentId, { decision: 'APPROVE' }, office);
    await ctx.shipments.listForSale(shipmentId, trader);

    const idempotencyKey = `idem-${randomUUID()}`;
    const booked = await ctx.deals.book(
      { shipmentId, paymentTerms: 'CREDIT' },
      farmerUser,
      idempotencyKey,
    );
    const dealId = String(booked.dealId);
    // Fixture price: 100,000 cents/ton × 25,000 kg / 1000 = 2,500,000 cents.
    const purchaseDebtCents = (100_000n * 25_000n) / 1_000n;
    const originRef = `DEAL-${dealId}`;
    await ctx.publisher.tick();

    const purchaseDebt = await ctx.prisma.debt.findFirst({
      where: { originRef },
    });
    expect(purchaseDebt).not.toBeNull();
    expect(purchaseDebt).toMatchObject({
      farmerId: farmer.id,
      amountCents: purchaseDebtCents,
      paidCents: 0n,
      status: 'OPEN',
    });

    const account = await ctx.app.get(FarmerService).account(farmer.id);
    expect(account.debtCents).toBe(oldDebtOutstandingCents + purchaseDebtCents);
    expect(account.balanceCents).toBe(0n);

    const collectorNotes = await ctx.prisma.notification.findMany({
      where: { userId: collector.id },
    });
    const disclosure = collectorNotes.find((note) =>
      note.title.includes('شراء فلاح بالأجل'),
    );
    expect(disclosure).toBeDefined();
    expect(disclosure!.type).toBe('DEAL_BOOKED');
    expect(disclosure!.message).toContain('DIN-TEST-1');
    expect(disclosure!.message).toContain('103.45');
    // The Debt row created by this booking is itemised in the same disclosure.
    expect(disclosure!.message).toContain(originRef);
    expect(disclosure!.message).toContain('25,000.00');
    expect(disclosure!.message).toContain('25,103.45');
    expect(disclosure!.message).toContain('ديونه المسجلة');
    // Guarantee cap 100,000.00 with 25,000.00 consumed by this purchase.
    expect(disclosure!.message).toContain('100,000.00');
    expect(disclosure!.message).toContain('75,000.00');

    const outsiderNotes = await ctx.prisma.notification.findMany({
      where: { userId: outsider.id },
    });
    expect(
      outsiderNotes.some((note) => note.title.includes('شراء فلاح بالأجل')),
    ).toBe(false);

    // Replaying the same Idempotency-Key must not create a second debt/notice.
    const notesBeforeReplay = await ctx.prisma.notification.count({
      where: { userId: collector.id },
    });
    const replayed = await ctx.deals.book(
      { shipmentId, paymentTerms: 'CREDIT' },
      farmerUser,
      idempotencyKey,
    );
    expect(replayed.dealId).toBe(dealId);
    await ctx.publisher.tick();
    expect(await ctx.prisma.debt.count({ where: { farmerId: farmer.id } })).toBe(2);
    expect(
      await ctx.prisma.notification.count({ where: { userId: collector.id } }),
    ).toBe(notesBeforeReplay);
  });
});
