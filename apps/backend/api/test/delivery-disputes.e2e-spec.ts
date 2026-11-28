import { DomainError } from '../src/shared/domain/domain-error';
import {
  createApprovedDeal,
  createTestApp,
  resetDb,
  seedBase,
  type TestContext,
} from './test-utils';

async function expectCode(code: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
    throw new Error(`expected ${code} but the call succeeded`);
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

describe('Delivery & disputes (real PostgreSQL)', () => {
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

  it('posts a balanced ledger and brokerage once on the happy path', async () => {
    const { dealId } = await createApprovedDeal(ctx);
    const { crusher, office } = ctx.fixture;

    const preview = await ctx.delivery.preview(dealId, 25_100, crusher);
    expect(preview.expectedWeightKg).toBe(25_000n);
    expect(preview.loadedWeightKg).toBeNull();
    expect(preview.receivedWeightKg).toBe(25_100n);
    expect(preview.toleranceKg).toBe(125n);
    expect(preview.withinTolerance).toBe(true);
    expect(preview.wouldOpenDispute).toBe(false);
    expect(preview.estimatedHoldCents).toBe(0n);
    expect(preview.accountingWeightKg).toBe(25_100n);
    expect(await ctx.prisma.ledgerEntry.count()).toBe(0);

    await ctx.delivery.load(dealId, { loadedWeightKg: 25_200 }, office);
    await ctx.delivery.receive(dealId, { receivedWeightKg: 25_100 }, crusher);

    const detail = await ctx.delivery.get(dealId, crusher);
    expect(detail.differenceKg).toBe(-100n);
    expect(detail.withinTolerance).toBe(true);
    expect(detail.autoConfirmAt).toBeInstanceOf(Date);

    const result = await ctx.delivery.confirm(dealId, {}, crusher);
    expect(result.status).toBe('DELIVERED');
    expect(result.amountCents).toBe(2_510_000n);
    expect((await ctx.prisma.deal.findUnique({ where: { id: dealId } }))?.status).toBe(
      'DELIVERED',
    );

    const commission = await ctx.prisma.commission.findFirst({
      where: { reference: `DEAL-${dealId}`, type: 'BROKERAGE' },
    });
    expect(commission?.amountCents).toBe(50_200n);
    const entries = await ctx.prisma.ledgerEntry.findMany();
    expect(entries).toHaveLength(2);
    const amounts = entries.map((e) => e.amountCents).sort((a, b) => Number(a - b));
    expect(amounts).toEqual([50_200n, 2_459_800n]);

    await expectCode('INVALID_TRANSITION', () =>
      ctx.delivery.confirm(dealId, {}, crusher),
    );
    expect(await ctx.prisma.ledgerEntry.count()).toBe(2);
  });

  it('opens a dispute from weight.mismatch, holds only the contested amount and posts a correction', async () => {
    const { dealId, shipmentId } = await createApprovedDeal(ctx);
    const { crusher, office } = ctx.fixture;

    await ctx.delivery.load(dealId, { loadedWeightKg: 25_200 }, office);
    await ctx.delivery.receive(dealId, { receivedWeightKg: 24_900 }, crusher);

    expect((await ctx.prisma.deal.findUnique({ where: { id: dealId } }))?.status).toBe(
      'IN_DISPUTE',
    );
    await expectCode('AMOUNT_HELD_FOR_DISPUTE', () =>
      ctx.delivery.confirm(dealId, {}, crusher),
    );

    await ctx.publisher.tick();
    const dispute = await ctx.prisma.dispute.findFirst({ where: { dealId } });
    expect(dispute).not.toBeNull();
    expect(dispute?.status).toBe('OPEN');
    expect(dispute?.heldCents).toBe(2_490_000n);
    expect(dispute?.holdEntryId).not.toBeNull();
    expect(
      await ctx.prisma.ledgerEntry.findFirst({
        where: { reference: `DISPUTE-${dealId}#dispute-hold-${dealId}` },
      }),
    ).not.toBeNull();

    const reviewed = await ctx.disputes.review(
      dispute!.id,
      { decision: 'DEDUCT', deductCents: 100_000, note: 'فارق الوزن' },
      office,
    );
    expect(reviewed.status).toBe('RESOLVED');
    expect(reviewed.deductedCents).toBe(100_000n);
    expect(reviewed.correctionEntryId).not.toBeNull();
    expect((await ctx.prisma.deal.findUnique({ where: { id: dealId } }))?.status).toBe(
      'IN_TRANSIT',
    );
    expect((await ctx.prisma.shipment.findUnique({ where: { id: shipmentId } }))?.status).toBe(
      'IN_TRANSIT',
    );

    expect(await ctx.delivery.autoConfirmDue(new Date(Date.now() + 60_000))).toBe(1);
    expect((await ctx.prisma.deal.findUnique({ where: { id: dealId } }))?.status).toBe(
      'DELIVERED',
    );
    const net = await ctx.prisma.ledgerEntry.findFirst({
      where: { reference: `DELIVERY-${dealId}#delivery-${dealId}` },
    });
    // 2,490,000 gross - 49,800 brokerage - 100,000 deduction
    expect(net?.amountCents).toBe(2_340_200n);

    await ctx.publisher.tick();
    const commission = await ctx.prisma.commission.findFirst({
      where: { reference: `DEAL-${dealId}`, type: 'BROKERAGE' },
    });
    expect(commission?.amountCents).toBe(49_800n);
    // Replaying the outbox must not open a second dispute (processedEventId).
    expect(await ctx.prisma.dispute.count({ where: { dealId } })).toBe(1);
  });

  it('enforces evidence, the 24h window and owner-approved reopening', async () => {
    const { dealId } = await createApprovedDeal(ctx);
    const { crusher, office } = ctx.fixture;
    const media = await ctx.prisma.mediaAsset.create({
      data: { url: '/uploads/evidence.jpg', ownerId: crusher.id },
    });

    await expectCode('EVIDENCE_REQUIRED', () =>
      ctx.disputes.open({ dealId, description: 'وزن غير صحيح', evidenceIds: [] }, crusher),
    );

    await ctx.prisma.delivery.create({
      data: {
        dealId,
        status: 'IN_TRANSIT',
        loadedWeightKg: 25_000n,
        arrivedAt: new Date(Date.now() - 48 * 3_600_000),
      },
    });
    await expectCode('DISPUTE_WINDOW_CLOSED', () =>
      ctx.disputes.open(
        { dealId, description: 'وزن غير صحيح', evidenceIds: [media.id] },
        crusher,
      ),
    );

    const dispute = await ctx.prisma.dispute.create({
      data: {
        dealId,
        openedBy: crusher.id,
        description: 'نزاع بعد انقضاء المهلة',
        evidenceIds: [media.id],
        windowClosesAt: new Date(Date.now() - 3_600_000),
      },
    });
    await expectCode('DISPUTE_REOPEN_NOT_ALLOWED', () =>
      ctx.disputes.reopenWindow(
        dispute.id,
        { reason: 'تأخر اكتشاف الفرق', ownerApproved: false },
        office,
      ),
    );
    const reopened = await ctx.disputes.reopenWindow(
      dispute.id,
      { reason: 'تأخر اكتشاف الفرق', ownerApproved: true },
      office,
    );
    expect(reopened.status).toBe('UNDER_REVIEW');
    expect(reopened.windowReopenedAt).toBeInstanceOf(Date);
    expect((reopened.windowClosesAt as Date).getTime()).toBeGreaterThan(Date.now());

    await ctx.prisma.dispute.update({
      where: { id: dispute.id },
      data: { status: 'RESOLVED' },
    });
    await expectCode('INVALID_TRANSITION', () =>
      ctx.disputes.reopenWindow(
        dispute.id,
        { reason: 'محاولة ثانية' },
        ctx.fixture.owner,
      ),
    );
  });
});
