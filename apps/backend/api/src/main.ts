import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { AppModule } from './app.module';
import { serveLocalUploads } from './features/media/media-static';
import { assertProductionConfig, config } from './shared/infrastructure/config';
import { DomainError } from './shared/domain/domain-error';

/**
 * BigInt.prototype.toJSON — money/weight travel as integers in JSON.
 * Values beyond the JS safe integer are rejected with AMOUNT_TOO_LARGE
 * instead of silently losing precision (SPRINTS rule #5).
 */
interface BigIntWithToJSON extends BigInt {
  toJSON(): number | string;
}
const originalToJSON = (BigInt.prototype as BigIntWithToJSON).toJSON;
(BigInt.prototype as BigIntWithToJSON).toJSON = function toJSON(): number | string {
  const value = this as unknown as bigint;
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new DomainError(
      'AMOUNT_TOO_LARGE',
      'القيمة تتجاوز الحد الآمن للإرسال في JSON',
    );
  }
  return Number(value);
};
void originalToJSON;

async function bootstrap(): Promise<void> {
  assertProductionConfig();

  // rawBody keeps the exact bytes of every JSON request so the Stripe webhook
  // can verify its signature; other routes still receive a parsed body.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
    rawBody: true,
  });
  app.useBodyParser('json', { limit: config.requestBodyLimitBytes });

  const http = app.getHttpAdapter().getInstance();
  http.set('trust proxy', config.trustProxy);
  http.disable('x-powered-by');

  app.setGlobalPrefix(config.basePath);
  app.use(helmet());
  app.enableShutdownHooks();

  // Locally stored uploads are served from /uploads, outside the API prefix.
  serveLocalUploads(app);

  // X-Request-Id on every response (set before rate limits / filters).
  app.use((req: any, res: any, next: any) => {
    const id = req.headers['x-request-id'] ?? crypto.randomUUID();
    req.headers['x-request-id'] = id;
    res.setHeader('X-Request-Id', id);
    next();
  });

  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  // Sprint 9.3 — stricter throttle on the login route, same error envelope.
  app.use(
    `${config.basePath}/auth/login`,
    rateLimit({
      windowMs: 60_000,
      limit: 10,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'محاولات دخول كثيرة، حاول لاحقاً',
            details: [],
          },
        });
      },
    }),
  );
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) return callback(null, true);
      if (!config.isProduction || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  });

  await app.listen(config.port);
  // eslint-disable-next-line no-console
  console.log(
    `API listening on http://localhost:${config.port}${config.basePath} (${config.nodeEnv})`,
  );
}

void bootstrap();
