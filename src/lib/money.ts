export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** Always to the cent, e.g. "$10.00" - for receipts, fees and code terms. */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
