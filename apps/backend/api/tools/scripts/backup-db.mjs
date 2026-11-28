import { execFileSync } from 'child_process';
import { mkdirSync } from 'fs';
import { dirname, join } from 'path';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = process.env.BACKUP_PATH ?? join(process.cwd(), 'backups', `feed_grain-${stamp}.dump`);
mkdirSync(dirname(out), { recursive: true });
execFileSync('pg_dump', ['--format=custom', '--no-owner', '--dbname', url, '--file', out], {
  stdio: 'inherit',
});
console.log(`Wrote backup: ${out}`);
