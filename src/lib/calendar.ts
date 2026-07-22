/** Pure calendar helpers for the drop-in date picker. UI lives in DateCalendar. */

export interface CalDay {
  /** null = padding cell before the 1st, or a day with no session that month */
  date: string | null;
  day: number | null;
}

export interface CalMonth {
  key: string; // YYYY-MM
  label: string; // "September 2026"
  year: number;
  month: number; // 0-based
  /** session dates in this month, keyed by day-of-month */
  dates: Map<number, string>;
}

/** Group ISO play-dates (YYYY-MM-DD) into chronologically ordered months. */
export function groupByMonth(isoDates: string[]): CalMonth[] {
  const groups = new Map<string, CalMonth>();
  for (const iso of isoDates) {
    const d = new Date(iso + "T00:00:00");
    const key = iso.slice(0, 7);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        label: d.toLocaleDateString("en-CA", { month: "long", year: "numeric" }),
        year: d.getFullYear(),
        month: d.getMonth(),
        dates: new Map(),
      };
      groups.set(key, g);
    }
    g.dates.set(d.getDate(), iso);
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Weekday index (0=Sun) the month starts on and how many days it has —
 * everything the grid needs to place leading pads and day cells.
 */
export function monthGrid(year: number, month: number): { firstWeekday: number; daysInMonth: number } {
  return {
    firstWeekday: new Date(year, month, 1).getDay(),
    daysInMonth: new Date(year, month + 1, 0).getDate(),
  };
}
