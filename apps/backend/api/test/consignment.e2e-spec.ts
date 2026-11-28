import { randomUUID } from 'crypto';
import { ConsignmentService } from '../src/features/consignment';
import { DomainError } from '../src/shared/domain/domain-error';
import {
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

describe('Consignment listing & single sale (real PostgreSQL)', () => {
  let ctx: TestContext;
  let consignments: ConsignmentService;

  beforeAll(async () => {
    ctx = await createTestApp();
    consignments = ctx.app.get(ConsignmentService);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seedBase(ctx);
  });

  it('lists through the shipment machine and links exactly one deal', async () => {
    const { materialId, gradeId, office, crusher } = ctx.fixture;
    const farmerUser = await ctx.prisma.user.create({
      data: {
        fullName: `فلاح ${randomUUID().slice(0, 6)}`,
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        passwordHash: 'test-hash',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    const farmer = await ctx.prisma.farmer.create({
      data: { userId: farmerUser.id },
    });
    const intake = await consignments.intake(
      { farmerId: farmer.id, materialId, gradeId, weightKg: 20_000 },
      farmerUser.id,
    );
    const consignmentId = String(intake.id);

    const listed = await consignments.listForSale(consignmentId, office.id);
    expect(listed.status).toBe('LISTED');
    expect(listed.shipmentId).toBeTruthy();
    const shipment = await ctx.prisma.shipment.findUnique({
      where: { id: String(listed.shipmentId) },
    });
    expect(shipment?.status).toBe('LISTED');
    expect(shipment?.verification).toBe('OVERRIDE');
    expect(shipment?.expiresAt).toBeInstanceOf(Date);

    const booked = await ctx.deals.book(
      { shipmentId: String(listed.shipmentId), paymentTerms: 'CASH' },
      crusher,
      `idem-${randomUUID()}`,
    );

    const sold = await ctx.prisma.consignment.findUnique({ where: { id: consignmentId } });
    expect(sold?.status).toBe('SOLD');
    expect(sold?.soldAt).toBeInstanceOf(Date);
    const sale = await ctx.prisma.consignmentSale.findUnique({
      where: { consignmentId },
    });
    expect(sale?.dealId).toBe(booked.dealId);
    expect(sale?.amountCents).toBe(2_000_000n);
    expect(
      await ctx.prisma.outboxEvent.count({
        where: { eventType: 'consignment.sold' },
      }),
    ).toBe(1);

    // The same produce cannot be listed or booked a second time.
    await expectCode('INVALID_TRANSITION', () =>
      consignments.listForSale(consignmentId, office.id),
    );
    await expectCode('SHIPMENT_ALREADY_BOOKED', () =>
      ctx.deals.book(
        { shipmentId: String(listed.shipmentId), paymentTerms: 'CASH' },
        crusher,
        `idem-${randomUUID()}`,
      ),
    );
    expect(await ctx.prisma.consignmentSale.count()).toBe(1);
  });

  it('requires an approved price before listing', async () => {
    const { office } = ctx.fixture;
    const farmerUser = await ctx.prisma.user.create({
      data: {
        fullName: `فلاح ${randomUUID().slice(0, 6)}`,
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        passwordHash: 'test-hash',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    const farmer = await ctx.prisma.farmer.create({
      data: { userId: farmerUser.id },
    });
    const material = await ctx.prisma.material.create({
      data: { name: `ذرة-${randomUUID().slice(0, 6)}`, unit: 'TON' },
    });
    const grade = await ctx.prisma.materialGrade.create({
      data: { materialId: material.id, name: 'SECOND' },
    });
    const c = await ctx.prisma.consignment.create({
      data: {
        farmerId: farmer.id,
        materialId: material.id,
        gradeId: grade.id,
        weightKg: 10_000n,
        status: 'RECEIVED',
      },
    });

    await expectCode('PRICE_NOT_APPROVED', () =>
      consignments.listForSale(c.id, office.id),
    );
  });
});
