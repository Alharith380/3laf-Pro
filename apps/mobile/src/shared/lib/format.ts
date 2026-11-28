export function formatMoney(cents: number | string): string {
  const n = typeof cents === 'string' ? Number(cents) : cents;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format((Number.isFinite(n) ? n : 0) / 100);
}

export function formatWeight(kg: number): string {
  if (kg >= 1000) {
    const tons = kg / 1000;
    return `${new Intl.NumberFormat('ar-SY', { maximumFractionDigits: 2 }).format(tons)} طن`;
  }
  return `${new Intl.NumberFormat('ar-SY', { maximumFractionDigits: 0 }).format(kg)} كغ`;
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SY', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
