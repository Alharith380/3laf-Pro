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

function listOf(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

const WEAK_SECRETS = new Set([
  'dev-only-secret',
  'change-me',
  'test-secret',
  'test-only-secret-change-me',
]);

export const config = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? '';
  },
  get jwtSecret() {
    return process.env.JWT_SECRET ?? (this.isProduction ? '' : 'dev-only-secret');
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
  get isProduction() {
    return this.nodeEnv === 'production';
  },
  get corsOrigins(): string[] {
    return listOf(process.env.CORS_ORIGINS);
  },
  get trustProxy(): boolean | number | string {
    const raw = process.env.TRUST_PROXY;
    if (raw === undefined || raw === '') return false;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    const hops = Number(raw);
    return Number.isInteger(hops) ? hops : raw;
  },
  get mediaDriver() {
    return process.env.MEDIA_DRIVER ?? 'local';
  },
  get mediaLocalDir() {
    return process.env.MEDIA_LOCAL_DIR ?? './uploads';
  },
  get s3Bucket() {
    return process.env.S3_BUCKET ?? '';
  },
  get s3Region() {
    return process.env.S3_REGION ?? '';
  },
  get s3Endpoint() {
    return process.env.S3_ENDPOINT ?? '';
  },
  get s3ForcePathStyle() {
    const raw = process.env.S3_FORCE_PATH_STYLE;
    if (raw === undefined || raw === '') return this.s3Endpoint !== '';
    return raw === 'true';
  },
  get s3AccessKeyId() {
    return process.env.S3_ACCESS_KEY_ID ?? '';
  },
  get s3SecretAccessKey() {
    return process.env.S3_SECRET_ACCESS_KEY ?? '';
  },
  get s3PublicBaseUrl() {
    return process.env.S3_PUBLIC_BASE_URL ?? '';
  },
  get mediaMaxUploadBytes() {
    return positiveInt(process.env.MEDIA_MAX_UPLOAD_BYTES, 5 * 1024 * 1024);
  },
  get requestBodyLimitBytes() {
    // Base64 expands bytes by 4/3; keep room for the JSON envelope.
    return Math.ceil((this.mediaMaxUploadBytes * 4) / 3) + 32 * 1024;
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

/** Fails fast on unsafe production settings instead of booting with defaults. */
export function assertProductionConfig(): void {
  if (!config.isProduction) return;
  const problems: string[] = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL is required');
  if (!config.jwtSecret || config.jwtSecret.length < 32 || WEAK_SECRETS.has(config.jwtSecret)) {
    problems.push('JWT_SECRET must be a random value with at least 32 characters');
  }
  if (!config.stripeWebhookSecret) problems.push('STRIPE_WEBHOOK_SECRET is required');
  if (!config.vehicleCheckUrl) {
    problems.push('VEHICLE_CHECK_URL is required so vehicle checks never fall back to a stub');
  }
  if (config.corsOrigins.length === 0) {
    problems.push('CORS_ORIGINS must list the trusted frontend origins');
  }
  if (config.mediaDriver !== 'local' && config.mediaDriver !== 's3') {
    problems.push('MEDIA_DRIVER must be local or s3');
  }
  if (config.mediaDriver === 's3') {
    if (!config.s3Bucket) problems.push('S3_BUCKET is required when MEDIA_DRIVER=s3');
    if (!config.s3Region && !config.s3Endpoint) {
      problems.push('S3_REGION or S3_ENDPOINT is required when MEDIA_DRIVER=s3');
    }
    if (!config.s3PublicBaseUrl) {
      problems.push('S3_PUBLIC_BASE_URL is required when MEDIA_DRIVER=s3');
    } else if (!config.s3PublicBaseUrl.startsWith('https://')) {
      problems.push('S3_PUBLIC_BASE_URL must use https');
    }
    if (!!config.s3AccessKeyId !== !!config.s3SecretAccessKey) {
      problems.push('S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together');
    }
  }
  if (problems.length > 0) {
    throw new Error(`Invalid production configuration:\n- ${problems.join('\n- ')}`);
  }
}
