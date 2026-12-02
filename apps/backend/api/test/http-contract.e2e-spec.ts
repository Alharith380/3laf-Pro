import { randomUUID } from 'crypto';
import request from 'supertest';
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

describe('HTTP contract & auth guards (real HTTP against real PostgreSQL)', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());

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

  it('exposes the public health route with the fixed envelope and X-Request-Id', async () => {
    const res = await http()
      .get(`${BASE}/health`)
      .set('X-Request-Id', 'frontend-smoke-001')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('frontend-smoke-001');
    expect(Object.keys(res.body).sort()).toEqual(['data', 'success']);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ status: 'ok' });
    expect(res.body).not.toHaveProperty('meta');
    expect(res.body).not.toHaveProperty('error');
  });

  it('reports database readiness', async () => {
    const res = await http().get(`${BASE}/health/ready`).expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ status: 'ok', database: 'up' });
  });

  it('echoes X-Request-Id on errors and returns the exact error shape', async () => {
    const res = await http()
      .get(`${BASE}/auth/me`)
      .set('X-Request-Id', 'frontend-error-002')
      .expect(401);

    expect(res.headers['x-request-id']).toBe('frontend-error-002');
    expect(Object.keys(res.body).sort()).toEqual(['error', 'success']);
    expect(res.body.success).toBe(false);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'details', 'message']);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body).not.toHaveProperty('meta');
    expect(res.body).not.toHaveProperty('requestId');
    expect(res.body).not.toHaveProperty('path');
  });

  it('rejects invalid bodies with a 422 validation envelope', async () => {
    const res = await http()
      .post(`${BASE}/auth/register`)
      .send({
        fullName: 'سائق تجريبي',
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        password: 'Str0ng#Pass',
        role: 'DRIVER', // not one of the four field roles
      })
      .expect(422);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'role' })]),
    );
  });

  it('enforces the role matrix on HTTP routes', async () => {
    const traderToken = await tokenFor(ctx, ctx.fixture.trader);
    const ownerToken = await tokenFor(ctx, ctx.fixture.owner);

    await http()
      .post(`${BASE}/users`)
      .set('Authorization', bearer(traderToken))
      .send({
        fullName: 'مستخدم جديد',
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        password: 'Str0ng#Pass',
        role: 'TRADER',
      })
      .expect(403)
      .expect(({ body }) => {
        expect(body.error.code).toBe('FORBIDDEN');
      });

    await http()
      .get(`${BASE}/materials`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
  });

  it('adds meta only to list responses', async () => {
    const traderToken = await tokenFor(ctx, ctx.fixture.trader);

    const list = await http()
      .get(`${BASE}/shipments?limit=1`)
      .set('Authorization', bearer(traderToken))
      .expect(200);
    expect(Array.isArray(list.body.data)).toBe(true);
    expect(list.body.meta).toEqual(
      expect.objectContaining({ page: 1, limit: 1, total: expect.any(Number) }),
    );

    const single = await http()
      .get(`${BASE}/auth/me`)
      .set('Authorization', bearer(traderToken))
      .expect(200);
    expect(single.body.success).toBe(true);
    expect(single.body).not.toHaveProperty('meta');
  });

  it('returns 422 instead of 500 for invalid enum query filters', async () => {
    const ownerToken = await tokenFor(ctx, ctx.fixture.owner);
    const paths = [
      `${BASE}/users?role=BOGUS`,
      `${BASE}/users?status=BOGUS`,
      `${BASE}/materials?status=BOGUS`,
      `${BASE}/shipments?status=BOGUS`,
      `${BASE}/deals?status=BOGUS`,
      `${BASE}/payments?status=BOGUS`,
      `${BASE}/settlements?status=BOGUS`,
      `${BASE}/consignments?status=BOGUS`,
    ];
    for (const path of paths) {
      await http()
        .get(path)
        .set('Authorization', bearer(ownerToken))
        .expect(422)
        .expect(({ body }) => {
          expect(body.error.code).toBe('VALIDATION_ERROR');
        });
    }
  });

  it('runs register → pending login → office approval → login → me over HTTP', async () => {
    const password = 'Str0ng#Pass';
    const phone = `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`;
    const officeToken = await tokenFor(ctx, ctx.fixture.office);

    const registered = await http()
      .post(`${BASE}/auth/register`)
      .send({
        fullName: 'تاجر جديد',
        phone,
        password,
        role: 'TRADER',
        companyName: 'شركة الاختبار',
      })
      .expect(201);
    expect(registered.body.success).toBe(true);
    expect(registered.body.data).toEqual(
      expect.objectContaining({ status: 'PENDING' }),
    );
    const userId = String(registered.body.data.userId);

    await http()
      .post(`${BASE}/auth/login`)
      .send({ phone, password })
      .expect(403)
      .expect(({ body }) => {
        expect(body.error.code).toBe('ACCOUNT_PENDING');
      });

    await http()
      .post(`${BASE}/users/${userId}/approve`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    const loggedIn = await http()
      .post(`${BASE}/auth/login`)
      .send({ phone, password })
      .expect(201);
    expect(loggedIn.body.data).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        user: expect.objectContaining({ id: userId, status: 'ACTIVE' }),
      }),
    );

    const me = await http()
      .get(`${BASE}/auth/me`)
      .set('Authorization', bearer(loggedIn.body.data.token))
      .expect(200);
    expect(me.body.data).toEqual(
      expect.objectContaining({ id: userId, role: 'TRADER', status: 'ACTIVE' }),
    );
    // Never leak a full payout account through /auth/me.
    if (me.body.data.payoutAccount) {
      expect(me.body.data.payoutAccount).toContain('*');
    }
  });

  it('locks the account after five failed HTTP login attempts', async () => {
    const password = 'Str0ng#Pass';
    const phone = `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`;
    const officeToken = await tokenFor(ctx, ctx.fixture.office);

    const registered = await http()
      .post(`${BASE}/auth/register`)
      .send({ fullName: 'تاجر القفل', phone, password, role: 'TRADER' })
      .expect(201);
    await http()
      .post(`${BASE}/users/${registered.body.data.userId}/approve`)
      .set('Authorization', bearer(officeToken))
      .expect(201);

    for (let attempt = 0; attempt < 5; attempt++) {
      await http()
        .post(`${BASE}/auth/login`)
        .send({ phone, password: 'Wr0ng#Pass' })
        .expect(attempt === 4 ? 403 : 401)
        .expect(({ body }) => {
          expect(body.error.code).toBe(
            attempt === 4 ? 'ACCOUNT_FROZEN' : 'UNAUTHORIZED',
          );
        });
    }

    await http()
      .post(`${BASE}/auth/login`)
      .send({ phone, password })
      .expect(403)
      .expect(({ body }) => {
        expect(body.error.code).toBe('ACCOUNT_FROZEN');
      });
  });

  it('requires a recent password before changing the payout account', async () => {
    const password = 'Str0ng#Pass';
    const owner = ctx.fixture.owner;
    await ctx.prisma.user.update({
      where: { id: owner.id },
      data: { passwordHash: await hashPassword(password) },
    });
    const ownerToken = await tokenFor(ctx, owner);

    await http()
      .post(`${BASE}/me/payout-account`)
      .set('Authorization', bearer(ownerToken))
      .send({ account: 'SY00XXXXXXXXXXXX1234', password: 'Wr0ng#Pass' })
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.code).toBe('PASSWORD_RECHECK_REQUIRED');
      });

    const ok = await http()
      .post(`${BASE}/me/payout-account`)
      .set('Authorization', bearer(ownerToken))
      .send({ account: 'SY00XXXXXXXXXXXX1234', password })
      .expect(201);
    expect(ok.body.data.payoutAccount).toBe('************1234');
    expect(ok.body.data.payoutAccount).not.toContain('SY00');
  });
});
