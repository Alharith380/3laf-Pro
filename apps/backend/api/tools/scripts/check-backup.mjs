import { execFileSync } from 'child_process';
import { existsSync } from 'fs';

const file = process.argv[2] ?? process.env.BACKUP_PATH;
if (!file || !existsSync(file)) {
  throw new Error(
    `Backup file not found: ${file ?? '(none)'}. Usage: node check-backup.mjs <path>`,
  );
}

let listing;
try {
  listing = execFileSync('pg_restore', ['--list', file], { encoding: 'utf8' });
} catch {
  throw new Error(`Not a readable pg_dump custom archive: ${file}`);
}

const required = [
  'User',
  'LedgerEntry',
  'OutboxEvent',
  'Settlement',
  'Payment',
  'Deal',
  'Shipment',
  'MediaAsset',
  'IdempotencyRecord',
];
const missing = required.filter(
  (table) =>
    !new RegExp(
      `^;.*\\bTABLE(?: DATA)? public (?:"${table}"|${table})(?:\\s|$)`,
      'm',
    ).test(listing),
);
if (missing.length > 0) {
  throw new Error(
    `Backup is missing required tables: ${missing.join(', ')}`,
  );
}

const entries = listing.split(/\r?\n/).filter((line) => line.startsWith(';')).length;
console.log(
  `Backup archive OK: ${file} (${entries} entries, ${required.length} core tables present)`,
);
console.log(
  'This checks the archive only; still rehearse a full restore into a scratch database.',
);
