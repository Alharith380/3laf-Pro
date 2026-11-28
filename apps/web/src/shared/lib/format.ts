export function formatMoneyCents(value: unknown, currency = "USD") {
  if (typeof value !== "number" && typeof value !== "string") return "—";
  const cents = Number(value);
  if (!Number.isSafeInteger(cents)) return "—";
  const dollars = cents / 100;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(dollars)} ${currency}`;
}

export function formatWeightKg(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return "—";
  const kg = Number(value);
  if (!Number.isSafeInteger(kg)) return "—";
  return kg >= 1000 ? `${(kg / 1000).toFixed(kg % 1000 === 0 ? 0 : 2)} طن` : `${kg} كغ`;
}
