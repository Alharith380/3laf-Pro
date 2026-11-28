import { randomUUID } from 'crypto';
import request from 'supertest';
import { SettlementsService } from '../src/features/settlements';
import { hashPassword } from '../src/shared/infrastructure/crypto';
import {
  bearer,
  createTestApp,
  resetDb,
  seedBase,
  tokenFor,
  type TestContext,
} from './test-utils';

const BASE = '/api/v1';

describe('Financial cycle over HTTP (real PostgreSQL)', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());
  let financeToken: string;
  let ownerToken: string;
  let traderToken: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seedBase(ctx);
    [financeToken, ownerToken, traderToken] = await Promise.all([
      tokenFor(ctx, { id: ctx.fixture.owner.id, role: 'FINANCE_MANAGER' }),
      tokenFor(ctx, ctx.fixture.owner),
      tokenFor(ctx, ctx.fixture.trader),
    ]);
  });

  it('records → reserves → confirms a payment and posts exactly one ledger entry', async () => {
    const reference = `PAY-${randomUUID()}`;
    const created = await http()
      .post(`${BASE}/payments`)
      .set('Authorization', bearer(financeToken))
      .send({
        partyId: ctx.fixture.crusher.id,
        amountCents: 5_000_000,
        paidAt: new Date().toISOString(),
        method: 'TRANSFER',
        reference,
      })
      .expect(201);
    const paymentId = String(created.body.data.id);
    expect(created.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        recordStatus: 'PENDING',
        reference,
      }),
    );

    await http()
      .post(`${BASE}/payments`)
      .set('Authorization', bearer(financeToken))
      .send({
        partyId: ctx.fixture.crusher.id,
        amountCents: 5_000_000,
        paidAt: new Date().toISOString(),
        method: 'TRANSFER',
        reference,
      })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('DUPLICATE_PAYMENT_REFERENCE');
      });

    const ledgerBefore = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);

    const pending = await http()
      .post(`${BASE}/payments/${paymentId}/result`)
      .set('Authorization', bearer(financeToken))
      .send({ status: 'PENDING', resultRef: `RES-${reference}` })
      .expect(201);
    expect(pending.body.data).toEqual(
      expect.objectContaining({ recordStatus: 'PENDING' }),
    );

    const ledgerAfterPending = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(ledgerAfterPending.body.meta.total).toBe(ledgerBefore.body.meta.total);

    // A second result for the same reference is rejected (one result per ref).
    await http()
      .post(`${BASE}/payments/${paymentId}/result`)
      .set('Authorization', bearer(financeToken))
      .send({ status: 'CONFIRMED', resultRef: `RES-${reference}-2` })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('DUPLICATE_PAYMENT_RESULT');
      });

    const confirmed = await http()
      .post(`${BASE}/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(financeToken))
      .expect(201);
    expect(confirmed.body.data.status).toBe('PAID');

    await http()
      .post(`${BASE}/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(financeToken))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('DUPLICATE_ENTRY');
      });

    const ledgerAfterConfirm = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(ledgerAfterConfirm.body.meta.total).toBe(
      ledgerBefore.body.meta.total + 1,
    );

    const list = await http()
      .get(`${BASE}/payments?partyId=${ctx.fixture.crusher.id}&status=PAID`)
      .set('Authorization', bearer(financeToken))
      .expect(200);
    expect(list.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: paymentId })]),
    );

    // `status` is PaymentStatus; `CONFIRMED` belongs to recordStatus.
    await http()
      .get(`${BASE}/payments?status=CONFIRMED`)
      .set('Authorization', bearer(financeToken))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.code).toBe('VALIDATION_ERROR');
      });

    await ctx.publisher.tick();
    const notifications = await http()
      .get(`${BASE}/notifications?limit=50`)
      .set('Authorization', bearer(traderToken))
      .expect(200);
    expect(Array.isArray(notifications.body.data)).toBe(true);
  });

  it('schedules, lists, approves and executes a settlement with a ledger entry', async () => {
    const settlement = await ctx.app.get(SettlementsService).schedule({
      partyId: ctx.fixture.crusher.id,
      amountCents: 5_000_000n,
      dueDate: new Date(Date.now() - 60_000),
    });
    const settlementId = String(settlement.id);

    const dues = await http()
      .get(`${BASE}/settlements/dues`)
      .set('Authorization', bearer(financeToken))
      .expect(200);
    expect(dues.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ partyId: ctx.fixture.crusher.id }),
      ]),
    );

    const ledgerBefore = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);

    const executed = await http()
      .post(`${BASE}/settlements/${settlementId}/execute`)
      .set('Authorization', bearer(financeToken))
      .expect(201);
    expect(executed.body.data).toEqual(
      expect.objectContaining({ status: 'EXECUTED' }),
    );

    await http()
      .post(`${BASE}/settlements/${settlementId}/execute`)
      .set('Authorization', bearer(financeToken))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('DUPLICATE_ENTRY');
      });

    const ledgerAfter = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(ledgerAfter.body.meta.total).toBe(ledgerBefore.body.meta.total + 1);

    const listed = await http()
      .get(`${BASE}/settlements?status=EXECUTED`)
      .set('Authorization', bearer(financeToken))
      .expect(200);
    expect(listed.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('defers settlement when the payout account was changed in the freeze window', async () => {
    const password = 'Str0ng#Pass';
    await ctx.prisma.user.update({
      where: { id: ctx.fixture.owner.id },
      data: { passwordHash: await hashPassword(password) },
    });

    await http()
      .post(`${BASE}/me/payout-account`)
      .set('Authorization', bearer(ownerToken))
      .send({ account: 'SY00XXXXXXXXXXXX9999', password })
      .expect(201);

    const settlement = await ctx.app.get(SettlementsService).schedule({
      partyId: ctx.fixture.owner.id,
      amountCents: 1_000_000n,
      dueDate: new Date(Date.now() - 60_000),
    });
    const settlementId = String(settlement.id);

    const ledgerBefore = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);

    const deferred = await http()
      .post(`${BASE}/settlements/${settlementId}/execute`)
      .set('Authorization', bearer(financeToken))
      .expect(201);
    expect(deferred.body.data).toEqual(
      expect.objectContaining({ status: 'DEFERRED' }),
    );

    const ledgerAfter = await http()
      .get(`${BASE}/ledger/entries`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(ledgerAfter.body.meta.total).toBe(ledgerBefore.body.meta.total);

    await http()
      .post(`${BASE}/settlements/${settlementId}/execute`)
      .set('Authorization', bearer(financeToken))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.code).toBe('PAYOUT_CHANGE_FROZEN');
      });

    await ctx.publisher.tick();
    const notifications = await http()
      .get(`${BASE}/notifications?unread=true`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(notifications.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'SETTLEMENT_DEFERRED' }),
      ]),
    );
  });
});
