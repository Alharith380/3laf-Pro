import { rmSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import {
  bearer,
  createTestApp,
  resetDb,
  seedBase,
  tokenFor,
  type TestContext,
} from './test-utils';
import { config } from '../src/shared/infrastructure/config';

const BASE = '/api/v1';

describe('Media upload hardening over HTTP (real PostgreSQL)', () => {
  let ctx: TestContext;
  let previousMax: string | undefined;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
    rmSync(join(process.cwd(), config.mediaLocalDir), {
      recursive: true,
      force: true,
    });
  });

  beforeEach(async () => {
    previousMax = process.env.MEDIA_MAX_UPLOAD_BYTES;
    delete process.env.MEDIA_MAX_UPLOAD_BYTES;
    await resetDb(ctx.prisma);
    await seedBase(ctx);
  });

  afterEach(() => {
    if (previousMax === undefined) {
      delete process.env.MEDIA_MAX_UPLOAD_BYTES;
    } else {
      process.env.MEDIA_MAX_UPLOAD_BYTES = previousMax;
    }
  });

  const upload = (token: string, body: Record<string, unknown>) =>
    http()
      .post(`${BASE}/media`)
      .set('Authorization', bearer(token))
      .send(body);

  it('rejects unsafe URL schemes and relative traversal', async () => {
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const unsafe = [
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'file:///etc/passwd',
      '/uploads/../secret.png',
      '/uploads/a b.png',
    ];

    for (const url of unsafe) {
      const res = await upload(token, { url }).expect(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('accepts an https URL and an internal upload path', async () => {
    const token = await tokenFor(ctx, ctx.fixture.crusher);

    const external = await upload(token, {
      url: 'https://cdn.example.com/evidence.png',
    }).expect(201);
    expect(external.body.data.url).toBe('https://cdn.example.com/evidence.png');

    const local = await upload(token, {
      url: '/uploads/abc-evidence.png',
    }).expect(201);
    expect(local.body.data.url).toBe('/uploads/abc-evidence.png');
  });

  it('rejects base64 content above MEDIA_MAX_UPLOAD_BYTES', async () => {
    process.env.MEDIA_MAX_UPLOAD_BYTES = '16';
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const contentBase64 = Buffer.alloc(17, 7).toString('base64');

    const res = await upload(token, { contentBase64 }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('stores a valid upload under a safe file name', async () => {
    process.env.MEDIA_MAX_UPLOAD_BYTES = '1024';
    const token = await tokenFor(ctx, ctx.fixture.crusher);

    const res = await upload(token, {
      contentBase64: Buffer.from('evidence-bytes').toString('base64'),
      fileName: '../../evil name.png',
    }).expect(201);

    expect(res.body.data.url).toMatch(
      /^\/uploads\/[0-9a-f-]+-evil_name\.png$/,
    );
  });

  it('serves locally stored uploads from /uploads', async () => {
    process.env.MEDIA_MAX_UPLOAD_BYTES = '1024';
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const bytes = Buffer.from('evidence-bytes');

    const res = await upload(token, {
      contentBase64: bytes.toString('base64'),
      fileName: 'photo.png',
    }).expect(201);
    const url = String(res.body.data.url);

    const file = await http().get(url).expect(200);
    expect(file.headers['content-type']).toContain('image/png');
    expect(file.headers['cache-control']).toContain('immutable');
    expect(file.body).toEqual(bytes);
  });

  it('accepts uploads above the default 100kb parser limit', async () => {
    process.env.MEDIA_MAX_UPLOAD_BYTES = String(256 * 1024);
    const token = await tokenFor(ctx, ctx.fixture.crusher);
    const contentBase64 = Buffer.alloc(140 * 1024, 3).toString('base64');
    expect(contentBase64.length).toBeGreaterThan(100 * 1024);

    const res = await upload(token, { contentBase64 }).expect(201);
    expect(res.body.data.url).toMatch(/^\/uploads\//);
  });

  it('hides assets from other users with NOT_FOUND', async () => {
    const ownerToken = await tokenFor(ctx, ctx.fixture.crusher);
    const otherToken = await tokenFor(ctx, ctx.fixture.trader);

    const created = await upload(ownerToken, {
      url: 'https://cdn.example.com/private.png',
    }).expect(201);
    const id = String(created.body.data.id);

    const denied = await http()
      .get(`${BASE}/media/${id}`)
      .set('Authorization', bearer(otherToken))
      .expect(404);
    expect(denied.body.error.code).toBe('NOT_FOUND');

    const own = await http()
      .get(`${BASE}/media/${id}`)
      .set('Authorization', bearer(ownerToken))
      .expect(200);
    expect(own.body.data.id).toBe(id);
  });
});
