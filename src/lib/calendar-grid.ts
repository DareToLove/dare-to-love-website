/**
 * Month-grid maths for the admin calendar. Dates are plain YYYY-MM-DD strings
 * the whole way through - they are calendar days, not instants, so nothing here
 * touches local time and no date can shift across a timezone boundary.
 */

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-09" → "September 2026". */
export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  const name = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-CA", {
    month: "long",
    timeZone: "UTC",
  });
  return `${name} ${year}`;
}

/** The month a date belongs to: "2026-09-14" → "2026-09". */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Month keys either side, for the previous/next links. */
export function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Weeks of a month as a Sunday-first grid. Cells outside the month are null, so
 * a week always has seven entries and the columns line up under Sun–Sat.
 */
export function monthGrid(monthKey: string): (string | null)[][] {
  const [year, month] = monthKey.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${monthKey}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * The month to show: the requested one when it holds something, otherwise the
 * first month that does, so opening the calendar never lands on an empty grid.
 */
export function resolveMonth(
  requested: string | undefined,
  available: string[],
  /** YYYY-MM today. With none, the first month with anything in it. */
  current = ""
): string {
  if (requested && /^\d{4}-\d{2}$/.test(requested)) return requested;
  // Opens on this month, not September (Lillian, 2026-10-15); the arrows still
  // reach the earlier ones. Past the last scheduled month, show the last.
  return available.find((m) => m >= current) ?? available.at(-1) ?? "";
}
