import { randomUUID } from 'crypto';
import { AuthService } from '../src/features/auth';
import { hashPassword } from '../src/shared/infrastructure/crypto';
import { DomainError } from '../src/shared/domain/domain-error';
import { createTestApp, resetDb, type TestContext } from './test-utils';

describe('Security edges (Sprint 9.3, real PostgreSQL)', () => {
  let ctx: TestContext;
  let auth: AuthService;

  beforeAll(async () => {
    ctx = await createTestApp();
    auth = ctx.app.get(AuthService);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
  });

  it('locks after five failed logins and masks payout accounts', async () => {
    const phone = `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`;
    const user = await ctx.prisma.user.create({
      data: {
        fullName: 'مستخدم اختبار',
        phone,
        passwordHash: await hashPassword('Secret#123'),
        role: 'TRADER',
        status: 'ACTIVE',
        payoutAccount: 'SY1234567890123456',
      },
    });

    for (let i = 0; i < 4; i += 1) {
      await expect(auth.login({ phone, password: 'wrong' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    }
    await expect(auth.login({ phone, password: 'wrong' })).rejects.toMatchObject({
      code: 'ACCOUNT_FROZEN',
    });
    await expect(auth.login({ phone, password: 'Secret#123' })).rejects.toMatchObject({
      code: 'ACCOUNT_FROZEN',
    });

    const me = await auth.me(user.id);
    expect(me.payoutAccount).toBe('************3456');
    expect(me.payoutAccount).not.toContain('SY123456789012');
  });
});
