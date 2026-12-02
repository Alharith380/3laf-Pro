# Production Readiness

Operational checklist for running the API with real money and real users.

## Required environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Random secret, at least 32 characters |
| `STRIPE_SECRET_KEY` | Stripe server key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `VEHICLE_CHECK_URL` | External vehicle-verification endpoint |
| `VEHICLE_CHECK_TOKEN` | Bearer token for the vehicle-verification provider (when required) |
| `CORS_ORIGINS` | Comma-separated trusted frontend origins |
| `TRUST_PROXY` | Reverse-proxy hop count (for example `1`) |
| `MEDIA_LOCAL_DIR` | Writable directory for locally stored uploads (default `./uploads`) |
| `MEDIA_MAX_UPLOAD_BYTES` | Maximum decoded size per upload (default 5 MiB) |
| `MEDIA_DRIVER` | `local` (default) or `s3` |
| `S3_BUCKET` | Bucket for uploads when `MEDIA_DRIVER=s3` |
| `S3_REGION` | Bucket region (or use `S3_ENDPOINT` for MinIO/R2) |
| `S3_ENDPOINT` | Custom S3-compatible endpoint |
| `S3_FORCE_PATH_STYLE` | `true` for MinIO-style path addressing |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Optional static credentials; omit to use the instance role |
| `S3_PUBLIC_BASE_URL` | Public CDN or bucket URL used in stored media links |
| `PORT` | HTTP port |
| `NODE_ENV` | Must be `production` |

`assertProductionConfig()` stops the process at startup when a production
setting is missing or weak. It never logs secret values.

## Transport and access

- Terminate TLS at the edge and forward plain HTTP only inside the private network.
- Set `TRUST_PROXY` to the real hop count so rate limiting sees client IPs.
- Keep `CORS_ORIGINS` limited to the real web and portal origins.
- `helmet` is enabled, `x-powered-by` is disabled, and every response carries
  `X-Request-Id`.
- Login is limited to 10 requests per minute per client; all routes share a
  300 requests per minute ceiling. These counters live in process memory; use a
  shared store (for example Redis) when running more than one instance.
- New passwords must be at least 8 characters. Existing passwords are never
  rejected at login, and passwords are excluded from idempotency hashes.

## Database

- Apply migrations with `npm run prisma:deploy` before starting the new build.
- Run `npm run db:backup` on a schedule and store dumps outside the host.
- Check every dump before relying on it: `npm run db:check-backup <dump>` reads
  the archive and confirms the core tables are present.
- Rehearse recovery with `CONFIRM_RESTORE=yes npm run db:restore <dump>` against
  an empty scratch database, never against production. Verify `health/ready`
  and a few row counts, then drop the scratch database.
- The ledger is append-only at the database level; never bypass `postEntry`.
- Financial writes run inside `unitOfWork.run()` with the outbox event in the
  same transaction.

## Payments

- Stripe webhooks are verified against the raw body and the webhook secret.
- A webhook retry cannot double-book: `CheckoutSession` is locked with
  `FOR UPDATE` and finalization is skipped when the session is not `PENDING`.
- Amount mismatches are rejected before any booking.

## Vehicle checks

- In production `VEHICLE_CHECK_URL` is required. When the provider is missing or
  unreachable, the check fails closed with `UNAVAILABLE`; it never falls back to
  the local stub, which only runs in development and tests.
- Provider errors and invalid response payloads are also treated as `UNAVAILABLE`,
  so a shipment is never marked `VERIFIED` without a real provider answer.

## Scheduled jobs

- Settlement schedule, delivery auto-confirm and shipment expiry run on every
  API instance, but each run takes a PostgreSQL advisory lock, so only one
  instance executes it at a time.
- The outbox publisher claims each event with `FOR UPDATE SKIP LOCKED` and only
  marks it published after all handlers succeed, so concurrent instances cannot
  publish the same event twice.

## Media

- Uploads are capped by `MEDIA_MAX_UPLOAD_BYTES` before and after base64
  decoding, and `fileName` is reduced to a safe basename.
- Stored URLs must be `https` (plain `http` is accepted only outside production)
  or an internal `/uploads/` path; `javascript:`, `data:`, `file:` and other
  schemes are rejected.
- With `MEDIA_DRIVER=local`, files are written under `MEDIA_LOCAL_DIR` and served
  by the API at `/uploads/<key>` with an immutable one-year cache. Local storage
  is for development or a single instance with a persistent volume; use
  `MEDIA_DRIVER=s3` for multi-instance or durable storage.
- When the API sits behind a path-filtering proxy, forward `/uploads/*` to the
  API as well as `/api/*`; otherwise locally stored media links will not load.
- With `MEDIA_DRIVER=s3`, `assertProductionConfig()` requires `S3_BUCKET`, a
  region or endpoint, and `S3_PUBLIC_BASE_URL`. Credentials are optional and
  fall back to the instance role when omitted.
- S3 uploads set `ContentType` from the file extension and an immutable
  one-year `Cache-Control`; a storage failure returns `MEDIA_STORAGE_UNAVAILABLE`
  (`503`) instead of storing a broken link.
- Uploads are private to their owner in the API; other users receive `NOT_FOUND`.
  Object keys contain a random id, but the bucket or CDN must still be protected
  separately (for example signed CDN access) when evidence must stay confidential.

## Health

- `GET /api/v1/health` is liveness and always returns `{ "status": "ok" }`.
- `GET /api/v1/health/ready` pings PostgreSQL and returns `503` when it fails.

## Monitoring

Alert on:

- HTTP 5xx rate and p95 latency.
- `PAYMENT_GATEWAY_UNAVAILABLE` and webhook verification failures.
- Outbox backlog: `OutboxEvent` rows with `publishedAt` null, especially the age
  of the oldest row, `attempts > 0`, and non-null `lastError`.
- Database connections, disk, and backup age.
- Ledger `UNBALANCED_ENTRY` or `IDEMPOTENCY_CONFLICT` spikes.

## Deploy and rollback

1. Build and run tests in CI.
2. Apply migrations.
3. Start the new instance and wait for `health/ready`.
4. Shift traffic.
5. Rollback by redeploying the previous image; migrations are additive.

## Go-live checklist

- [ ] Strong `JWT_SECRET` and Stripe keys loaded from a secret manager.
- [ ] `VEHICLE_CHECK_URL` (and token if needed) points at the production provider.
- [ ] `CORS_ORIGINS` and `TRUST_PROXY` set for the real topology.
- [ ] `MEDIA_LOCAL_DIR` is writable and persisted, or `MEDIA_DRIVER=s3` with bucket and CDN set.
- [ ] TLS enforced at the edge.
- [ ] Database backups scheduled and one restore rehearsed.
- [ ] Monitoring and alerts enabled for the signals above.
- [ ] `health/ready` wired into the load balancer.
- [ ] Database disk encryption enabled by the provider.

## Boundary

Encryption at rest is provided by the managed PostgreSQL/disk layer. The API
does not implement field-level encryption; add it only if a specific data class
requires it.
