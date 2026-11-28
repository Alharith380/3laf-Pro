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

describe('Full operational cycle over HTTP (real PostgreSQL)', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());
  let traderToken: string;
  let crusherToken: string;
  let officeToken: string;
  let ownerToken: string;
  let financeToken: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seedBase(ctx);
    [traderToken, crusherToken, officeToken, ownerToken, financeToken] =
      await Promise.all([
        tokenFor(ctx, ctx.fixture.trader),
        tokenFor(ctx, ctx.fixture.crusher),
        tokenFor(ctx, ctx.fixture.office),
        tokenFor(ctx, ctx.fixture.owner),
        tokenFor(ctx, {
          id: ctx.fixture.owner.id,
          role: 'FINANCE_MANAGER',
        }),
      ]);
  });

  it('runs shipment → deal → delivery → ledger → notifications → reports over HTTP', async () => {
    const { materialId, gradeId, trader, crusher, office, owner } = ctx.fixture;

    // 1) Trader registers a shipment; the local vehicle-check stub verifies it.
    const created = await http()
      .post(`${BASE}/shipments`)
      .set('Authorization', bearer(traderToken))
      .send({
        materialId,
        gradeId,
        expectedWeightKg: 25_000,
        plateNumber: `HTTP-${randomUUID().slice(0, 6)}`,
        deliveryZone: 'ريف دمشق',
      })
      .expect(201);
    const shipmentId = String(created.body.data.id);
    expect(created.body.data.status).toBe('REGISTERED');
    expect(created.body.data.verification.status).toBe('VERIFIED');

    // 2) Office reviews and lists it.
    await http()
      .post(`${BASE}/shipments/${shipmentId}/review`)
      .set('Authorization', bearer(officeToken))
      .send({ decision: 'APPROVE' })
      .expect(201);
    await http()
      .post(`${BASE}/shipments/${shipmentId}/list`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    // 3) Crusher books with an idempotency key; replay returns the same deal.
    const idempotencyKey = `book-${randomUUID()}`;
    const bookBody = { shipmentId, paymentTerms: 'CASH' };
    const booked = await http()
      .post(`${BASE}/deals/book`)
      .set('Authorization', bearer(crusherToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(bookBody)
      .expect(201);
    const dealId = String(booked.body.data.dealId);
    const replay = await http()
      .post(`${BASE}/deals/book`)
      .set('Authorization', bearer(crusherToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(bookBody)
      .expect(201);
    expect(replay.body.data.dealId).toBe(dealId);

    await http()
      .post(`${BASE}/deals/${dealId}/approve`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    // 4) Preview is read-only.
    const beforePreview = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    const preview = await http()
      .get(`${BASE}/delivery/${dealId}/preview?receivedWeightKg=25100`)
      .set('Authorization', bearer(crusherToken))
      .expect(200);
    expect(preview.body.data.withinTolerance).toBe(true);
    const afterPreview = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(afterPreview.body.meta.total).toBe(beforePreview.body.meta.total);

    // 5) Load → receive → confirm posts the balanced ledger + brokerage once.
    await http()
      .post(`${BASE}/delivery/${dealId}/load`)
      .set('Authorization', bearer(officeToken))
      .send({ loadedWeightKg: 25_100 })
      .expect(201);
    await http()
      .post(`${BASE}/delivery/${dealId}/receive`)
      .set('Authorization', bearer(crusherToken))
      .send({ receivedWeightKg: 25_080 })
      .expect(201);
    await http()
      .post(`${BASE}/delivery/${dealId}/confirm`)
      .set('Authorization', bearer(crusherToken))
      .send({ note: 'تسليم مكتمل' })
      .expect(201);

    const delivery = await http()
      .get(`${BASE}/delivery/${dealId}`)
      .set('Authorization', bearer(crusherToken))
      .expect(200);
    expect(delivery.body.data.status).toBe('DELIVERED');

    const ledger = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(Array.isArray(ledger.body.data)).toBe(true);
    expect(ledger.body.meta.total).toBeGreaterThanOrEqual(2);
    // Money is a JSON integer on the wire even though it is BigInt internally.
    expect(typeof ledger.body.data[0].amountCents).toBe('number');

    // 6) Drive the outbox and verify in-app notifications fan out.
    await ctx.publisher.tick();
    const notifications = await http()
      .get(`${BASE}/notifications?limit=50`)
      .set('Authorization', bearer(traderToken))
      .expect(200);
    const types = notifications.body.data.map((n: { type: string }) => n.type);
    expect(types).toEqual(
      expect.arrayContaining([
        'VEHICLE_VERIFIED',
        'SHIPMENT_REVIEWED',
        'SHIPMENT_LISTED',
        'DEAL_BOOKED',
        'DEAL_APPROVED',
        'AUTO_CONFIRMED',
      ]),
    );

    const statement = await http()
      .get(`${BASE}/deals/${dealId}/statement`)
      .set('Authorization', bearer(crusherToken))
      .expect(200);
    expect(statement.body.success).toBe(true);

    const report = await http()
      .get(`${BASE}/reports/statements`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(report.body.data).toEqual(
      expect.objectContaining({ name: 'statements' }),
    );

    const csv = await http()
      .get(`${BASE}/reports/statements/export`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['x-request-id']).toBeDefined();
    expect(csv.text.length).toBeGreaterThan(0);

    expect(trader.id).toBeDefined();
    expect(crusher.id).toBeDefined();
    expect(office.id).toBeDefined();
    expect(owner.id).toBeDefined();
  });

  it('enforces the shipment state machine and party roles over HTTP', async () => {
    const { materialId, gradeId } = ctx.fixture;
    const created = await http()
      .post(`${BASE}/shipments`)
      .set('Authorization', bearer(traderToken))
      .send({
        materialId,
        gradeId,
        expectedWeightKg: 12_000,
        plateNumber: ` STATE-${randomUUID().slice(0, 5)}`,
        deliveryZone: 'دمشق',
      })
      .expect(201);
    const shipmentId = String(created.body.data.id);

    // LISTED is not reachable from REGISTERED.
    await http()
      .post(`${BASE}/shipments/${shipmentId}/list`)
      .set('Authorization', bearer(officeToken))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.code).toBe('INVALID_TRANSITION');
      });

    await http()
      .post(`${BASE}/shipments/${shipmentId}/review`)
      .set('Authorization', bearer(officeToken))
      .send({ decision: 'APPROVE' })
      .expect(201);
    await http()
      .post(`${BASE}/shipments/${shipmentId}/list`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    // A trader cannot book; only CRUSHER/FARMER may.
    await http()
      .post(`${BASE}/deals/book`)
      .set('Authorization', bearer(traderToken))
      .send({ shipmentId, paymentTerms: 'CASH' })
      .expect(403)
      .expect(({ body }) => {
        expect(body.error.code).toBe('FORBIDDEN');
      });
  });

  it('runs the consignment intake → list → sale → settle cycle over HTTP', async () => {
    const { materialId, gradeId, crusher, office, owner } = ctx.fixture;
    const farmerUser = await ctx.prisma.user.create({
      data: {
        fullName: 'فلاح أمانة',
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        passwordHash: 'test-hash',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    const farmer = await ctx.prisma.farmer.create({
      data: { userId: farmerUser.id },
    });
    const farmerToken = await tokenFor(ctx, { id: farmerUser.id, role: 'FARMER' });

    const intake = await http()
      .post(`${BASE}/consignments`)
      .set('Authorization', bearer(farmerToken))
      .send({ materialId, gradeId, weightKg: 20_000 })
      .expect(201);
    const consignmentId = String(intake.body.data.id);
    expect(intake.body.data.advanceAllowed).toBe(false);

    const listed = await http()
      .post(`${BASE}/consignments/${consignmentId}/list`)
      .set('Authorization', bearer(officeToken))
      .expect(201);
    const shipmentId = String(listed.body.data.shipmentId);

    const booked = await http()
      .post(`${BASE}/deals/book`)
      .set('Authorization', bearer(crusherToken))
      .set('Idempotency-Key', `consignment-${randomUUID()}`)
      .send({ shipmentId, paymentTerms: 'CASH' })
      .expect(201);
    const dealId = String(booked.body.data.dealId);
    await http()
      .post(`${BASE}/deals/${dealId}/approve`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    const consignment = await http()
      .get(`${BASE}/consignments/${consignmentId}`)
      .set('Authorization', bearer(farmerToken))
      .expect(200);
    expect(consignment.body.data.status).toBe('SOLD');

    const settled = await http()
      .post(`${BASE}/consignments/${consignmentId}/settle`)
      .set('Authorization', bearer(financeToken))
      .expect(201);
    expect(settled.body.data).toEqual(
      expect.objectContaining({ status: 'SETTLED' }),
    );
    await http()
      .post(`${BASE}/consignments/${consignmentId}/settle`)
      .set('Authorization', bearer(financeToken))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('DUPLICATE_ENTRY');
      });

    expect(farmer.id).toBeDefined();
    expect(owner.id).toBeDefined();
  });
});
