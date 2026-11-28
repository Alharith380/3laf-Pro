import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const url = process.env.DATABASE_URL;
const file = process.argv[2] ?? process.env.BACKUP_PATH;
if (!url) throw new Error('DATABASE_URL is required');
if (!file || !existsSync(file)) {
  throw new Error(`Backup file not found: ${file ?? '(none)'}. Usage: node restore-db.mjs <path>`);
}
const confirmed = process.env.CONFIRM_RESTORE === 'yes';
if (!confirmed) {
  throw new Error('Refusing to restore without CONFIRM_RESTORE=yes (destructive operation)');
}
execFileSync('pg_restore', ['--clean', '--if-exists', '--no-owner', '--dbname', url, file], {
  stdio: 'inherit',
});
console.log(`Restored backup: ${file}`);
