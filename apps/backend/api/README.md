# Feed Grain API — local setup & tests

## Database (no Docker required)

A small embedded PostgreSQL cluster is bundled as a dev dependency. It listens
on port `5432`, user/password `postgres` / `postgres`, and keeps its data in
`api/.local-db` (git-ignored).

```powershell
# from api/
npm install
npm run db:local          # leave this terminal running; creates feed_grain + feed_grain_test
npm run prisma:deploy     # applies all migrations to feed_grain
npm run db:seed           # dev seed data (admin password: Admin#1234)
```

For the test database, migrations are applied once with an explicit URL:

```powershell
$env:DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/feed_grain_test?schema=public"
npx prisma migrate deploy
Remove-Item Env:DATABASE_URL
```

Stop the local server with `npm run db:local:stop` when you are done.

## Tests & checks

```powershell
npm test                  # 33 unit tests (state machines, VOs, delivery preview)
npm run test:e2e          # real PostgreSQL: delivery, ledger, outbox → dispute, rules
npm run lint:arch         # feature-first architecture rules
npm run build
```

`test/setup-env.ts` points Jest at `feed_grain_test` and resets all tables
before each E2E test, so the suite is safe to re-run.
