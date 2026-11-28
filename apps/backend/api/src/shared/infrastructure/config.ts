import { readFileSync } from 'fs';
import { join } from 'path';

/** Minimal .env loader (no external dep): KEY=VALUE lines. */
function loadDotEnv(): void {
  try {
    const raw = readFileSync(join(__dirname, '..', '..', '..', '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i.exec(line);
      if (!m) continue;
      const key = m[1];
      let value = m[2];
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    /* .env is optional in production (real env vars win) */
  }
}

loadDotEnv();

export const config = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? '';
  },
  get jwtSecret() {
    return process.env.JWT_SECRET ?? 'dev-only-secret';
  },
  get jwtTtlSeconds() {
    return Number(process.env.JWT_TTL_SECONDS ?? 43_200);
  },
  get port() {
    return Number(process.env.PORT ?? 3000);
  },
  get nodeEnv() {
    return process.env.NODE_ENV ?? 'development';
  },
  get mediaDriver() {
    return process.env.MEDIA_DRIVER ?? 'local';
  },
  get mediaLocalDir() {
    return process.env.MEDIA_LOCAL_DIR ?? './uploads';
  },
  get vehicleCheckUrl() {
    return process.env.VEHICLE_CHECK_URL ?? '';
  },
  get vehicleCheckToken() {
    return process.env.VEHICLE_CHECK_TOKEN ?? '';
  },
  // Stripe (real gateway, test mode keys are fine). The webhook secret is
  // mandatory to accept Stripe callbacks — signatures are always verified.
  get stripeSecretKey() {
    return process.env.STRIPE_SECRET_KEY ?? '';
  },
  get stripeWebhookSecret() {
    return process.env.STRIPE_WEBHOOK_SECRET ?? '';
  },
  get stripeSuccessUrl() {
    return process.env.STRIPE_SUCCESS_URL ?? 'http://localhost:3100/portal/invoices';
  },
  get stripeCancelUrl() {
    return process.env.STRIPE_CANCEL_URL ?? 'http://localhost:3100/portal/market';
  },
  basePath: '/api/v1',
};
