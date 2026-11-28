import { spawn, type ChildProcess } from 'child_process';
import { join } from 'path';

const root = join(process.cwd(), '..');
const port = 4123;
const base = `http://127.0.0.1:${port}/api/v1`;

async function waitForMock(): Promise<void> {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('mock server did not start');
}

describe('Mock server conformance (reads openapi.yaml + golden fixture)', () => {
  let child: ChildProcess;

  beforeAll(async () => {
    child = spawn(process.execPath, [join(root, 'contracts', 'mock-server.mjs')], {
      cwd: root,
      env: { ...process.env, PORT: String(port) },
      stdio: 'ignore',
    });
    await waitForMock();
  });

  afterAll(() => {
    child?.kill();
  });

  it('returns golden fixtures with the contract envelope', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.ok).toBe(true);
    expect(res.headers.get('x-request-id')).toBeTruthy();
    expect(await res.json()).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('uses list meta for generated list responses', async () => {
    const res = await fetch(`${base}/payments`);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.meta).toEqual({ page: 1, limit: 20, total: 0 });
  });

  it('returns the documented error shape for unknown routes', async () => {
    const res = await fetch(`${base}/not-a-real-route`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.details).toEqual([]);
  });
});
