import request from 'supertest';
import { createTestApp, resetDb, seedBase, TestContext, tokenFor, bearer } from './test-utils';

describe('Payment checkout + invoices (smoke)', () => {
  let ctx: TestContext;
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    process.env.STRIPE_SECRET_KEY = prevStripeKey;
    process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
    await ctx.app.close();
  });
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seedBase(ctx);
    process.env.STRIPE_SECRET_KEY = '';
    process.env.STRIPE_WEBHOOK_SECRET = '';
  });

  it('rejects checkout without Idempotency-Key', async () => {
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/payments/checkout')
      .set('Authorization', bearer(token))
      .send({ shipmentId: 'shp_x' })
      .expect(422);
    expect(res.body.success).toBe(false);
  });

  it('returns 503 when Stripe is not configured', async () => {
    // create a listed shipment to pass pre-checks
    const { materialId, gradeId, trader, crusher, office } = ctx.fixture;
    const shipment = await ctx.shipments.create(
      { materialId, gradeId, expectedWeightKg: 1000, plateNumber: 'SMOKE-1', deliveryZone: 'z' },
      trader,
    );
    await ctx.shipments.review(String(shipment.id), { decision: 'APPROVE' }, office);
    await ctx.shipments.listForSale(String(shipment.id), trader);

    const token = await tokenFor(ctx, crusher);
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/payments/checkout')
      .set('Authorization', bearer(token))
      .set('Idempotency-Key', 'smoke-1')
      .send({ shipmentId: shipment.id })
      .expect(503);
    expect(res.body.error.code).toBe('PAYMENT_GATEWAY_UNAVAILABLE');
  });

  it('rejects webhook with bad signature', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/payments/checkout/webhook')
      .set('stripe-signature', 'bad')
      .set('Content-Type', 'application/json')
      .send({ id: 'evt_test', type: 'checkout.session.completed' })
      .expect(401);
    expect(res.body.success).toBe(false);
  });

  it('lists invoices (empty) for authenticated user', async () => {
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/invoices')
      .set('Authorization', bearer(token))
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([]);
  });
});
