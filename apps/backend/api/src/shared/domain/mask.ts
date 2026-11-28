/** Sprint 9.3 — never expose a full payout/bank account number in responses. */
export function maskAccount(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '****';
  return `${'*'.repeat(Math.min(trimmed.length - 4, 12))}${trimmed.slice(-4)}`;
}
