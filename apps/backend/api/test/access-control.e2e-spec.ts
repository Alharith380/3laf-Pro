import { randomUUID } from 'crypto';
import request from 'supertest';
import {
  bearer,
  createTestApp,
  resetDb,
  seedBase,
  tokenFor,
  type TestContext,
} from './test-utils';

const BASE = '/api/v1';

type Role = 'TRADER' | 'CRUSHER' | 'FARMER' | 'MILK_COLLECTOR';

describe('Object-level access control over HTTP (real PostgreSQL)', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());

  let ownerToken: string;
  let traderA: { id: string; role: string };
  let traderB: { id: string; role: string };
  let crusherA: { id: string; role: string };
  let crusherB: { id: string; role: string };
  let farmerA: { id: string; role: string };
  let farmerB: { id: string; role: string };
  let collectorA: { id: string; role: string };
  let collectorB: { id: string; role: string };
  let tokens: Record<string, string>;
  let paymentId: string;
  let settlementId: string;
  let consignmentId: string;
  let guaranteeId: string;
  let farmerRowAId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const fixture = await seedBase(ctx);

    const makeUser = async (role: Role) => {
      const user = await ctx.prisma.user.create({
        data: {
          fullName: `${role} ${randomUUID().slice(0, 8)}`,
          phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
          passwordHash: 'test-hash',
          role: role as never,
          status: 'ACTIVE',
        },
      });
      return { id: user.id, role };
    };

    traderA = await makeUser('TRADER');
    traderB = await makeUser('TRADER');
    crusherA = await makeUser('CRUSHER');
    crusherB = await makeUser('CRUSHER');
    farmerA = await makeUser('FARMER');
    farmerB = await makeUser('FARMER');
    collectorA = await makeUser('MILK_COLLECTOR');
    collectorB = await makeUser('MILK_COLLECTOR');

    const farmerRowA = await ctx.prisma.farmer.create({
      data: { userId: farmerA.id, collectorId: collectorA.id },
    });
    farmerRowAId = farmerRowA.id;
    await ctx.prisma.farmer.create({
      data: { userId: farmerB.id, collectorId: collectorB.id },
    });

    const payment = await ctx.prisma.payment.create({
      data: {
        partyId: crusherA.id,
        amountCents: 500_000n,
        paidAt: new Date(),
        method: 'CASH',
        reference: `PAY-${randomUUID()}`,
        recordStatus: 'PENDING',
        status: 'UNPAID',
        createdBy: fixture.owner.id,
      },
    });
    paymentId = payment.id;

    const settlement = await ctx.prisma.settlement.create({
      data: {
        partyId: traderA.id,
        amountCents: 250_000n,
        dueDate: new Date(),
        status: 'SCHEDULED',
        createdBy: fixture.owner.id,
      },
    });
    settlementId = settlement.id;

    const consignment = await ctx.prisma.consignment.create({
      data: {
        farmerId: farmerRowA.id,
        materialId: fixture.materialId,
        gradeId: fixture.gradeId,
        weightKg: 1_000n,
        status: 'RECEIVED',
      },
    });
    consignmentId = consignment.id;

    const guarantee = await ctx.prisma.guarantee.create({
      data: {
        collectorId: collectorA.id,
        capCents: 1_000_000n,
        status: 'ACTIVE',
      },
    });
    guaranteeId = guarantee.id;

    await ctx.prisma.creditAccount.create({
      data: { crusherId: crusherA.id, limitCents: 1_000_000n },
    });

    tokens = {
      owner: await tokenFor(ctx, fixture.owner),
      traderA: await tokenFor(ctx, traderA),
      traderB: await tokenFor(ctx, traderB),
      crusherA: await tokenFor(ctx, crusherA),
      crusherB: await tokenFor(ctx, crusherB),
      farmerA: await tokenFor(ctx, farmerA),
      farmerB: await tokenFor(ctx, farmerB),
      collectorA: await tokenFor(ctx, collectorA),
      collectorB: await tokenFor(ctx, collectorB),
    };
  });

  const get = (path: string, token: string) =>
    http().get(`${BASE}${path}`).set('Authorization', bearer(token));

  const expectNotFound = async (path: string, token: string) => {
    await get(path, token)
      .expect(404)
      .expect(({ body }) => expect(body.error.code).toBe('NOT_FOUND'));
  };

  it('payment details are visible only to the paying party or administration', async () => {
    await get(`/payments/${paymentId}`, tokens.crusherA).expect(200);
    await get(`/payments/${paymentId}`, tokens.owner).expect(200);
    await expectNotFound(`/payments/${paymentId}`, tokens.crusherB);
    await expectNotFound(`/payments/${paymentId}`, tokens.traderA);
  });

  it('settlements and statements are visible only to the party or administration', async () => {
    await get(`/settlements/${settlementId}`, tokens.traderA).expect(200);
    await get(`/settlements/${settlementId}`, tokens.owner).expect(200);
    await expectNotFound(`/settlements/${settlementId}`, tokens.traderB);
    await expectNotFound(`/settlements/${settlementId}`, tokens.crusherA);

    await get(`/settlements/${settlementId}/statements`, tokens.traderA).expect(200);
    await get(`/settlements/${settlementId}/statements`, tokens.owner).expect(200);
    await expectNotFound(
      `/settlements/${settlementId}/statements`,
      tokens.traderB,
    );
  });

  it('consignments are listed and read only by their farmer or administration', async () => {
    const own = await get('/consignments', tokens.farmerA).expect(200);
    expect(own.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: consignmentId })]),
    );

    const other = await get('/consignments', tokens.farmerB).expect(200);
    expect(other.body.data).toEqual([]);

    await get(`/consignments/${consignmentId}`, tokens.farmerA).expect(200);
    await get(`/consignments/${consignmentId}`, tokens.owner).expect(200);
    await expectNotFound(`/consignments/${consignmentId}`, tokens.farmerB);
  });

  it('guarantees are listed and read only by their collector or administration', async () => {
    const own = await get('/guarantees', tokens.collectorA).expect(200);
    expect(own.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: guaranteeId })]),
    );

    const other = await get('/guarantees', tokens.collectorB).expect(200);
    expect(other.body.data).toEqual([]);

    await get(`/guarantees/${guaranteeId}`, tokens.collectorA).expect(200);
    await get(`/guarantees/${guaranteeId}`, tokens.owner).expect(200);
    await expectNotFound(`/guarantees/${guaranteeId}`, tokens.collectorB);
  });

  it('a farmer account is visible only to the farmer, their collector or administration', async () => {
    await get(`/farmers/${farmerRowAId}/account`, tokens.farmerA).expect(200);
    await get(`/farmers/${farmerRowAId}/account`, tokens.collectorA).expect(200);
    await get(`/farmers/${farmerRowAId}/account`, tokens.owner).expect(200);
    await expectNotFound(`/farmers/${farmerRowAId}/account`, tokens.farmerB);
    await expectNotFound(`/farmers/${farmerRowAId}/account`, tokens.collectorB);
  });

  it('a credit account is visible only to its crusher or administration', async () => {
    await get(`/credit/${crusherA.id}`, tokens.crusherA).expect(200);
    await get(`/credit/${crusherA.id}`, tokens.owner).expect(200);
    await expectNotFound(`/credit/${crusherA.id}`, tokens.crusherB);
  });
});
