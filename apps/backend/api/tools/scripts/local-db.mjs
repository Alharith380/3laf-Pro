/**
 * Local PostgreSQL for development/tests when Docker is not available.
 *   node tools/scripts/local-db.mjs            → starts (or reuses) the cluster
 *   node tools/scripts/local-db.mjs --stop     → stops it
 *
 * Data lives in api/.local-db (git-ignored). The server listens on PGPORT
 * (default 5432) with user/password postgres/postgres.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dataDir = resolve(process.cwd(), '.local-db');
const port = Number(process.env.PGPORT ?? 5432);
const databases = ['feed_grain', 'feed_grain_test'];

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: () => undefined,
  onError: (message) => console.error('[pg]', String(message)),
});

if (process.argv.includes('--stop')) {
  await pg.stop();
  console.log(`postgres stopped on port ${port}`);
  process.exit(0);
}

if (!existsSync(join(dataDir, 'PG_VERSION'))) {
  await pg.initialise();
}
await pg.start();
for (const name of databases) {
  try {
    await pg.createDatabase(name);
  } catch {
    // database already exists — expected on a persistent local cluster
  }
}
console.log(`postgres ready on port ${port} (${databases.join(', ')})`);

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
setInterval(() => undefined, 60_000).unref();
