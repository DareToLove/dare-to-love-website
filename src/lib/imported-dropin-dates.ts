const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export interface ImportableSessionDate {
  id: string;
  play_date: string;
}

function utcDay(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
}

/**
 * Maps month/day selections from an older form export onto the corresponding
 * weekly dates in the seeded season. The closest scheduled play date is used
 * because the weekday shifts when development data is rolled into a new year.
 */
export function mapImportedDropinDateIds(
  values: string[],
  sessionDates: ImportableSessionDate[],
  seasonStart: string,
  seasonEnd: string
): string[] {
  const years: number[] = [];
  const firstYear = Number(seasonStart.slice(0, 4));
  const lastYear = Number(seasonEnd.slice(0, 4));
  for (let year = firstYear; year <= lastYear; year++) years.push(year);

  const selected = new Set<string>();
  const pattern = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+(\d{1,2})\b/gi;

  for (const value of values) {
    for (const match of value.matchAll(pattern)) {
      const month = MONTHS[match[1].toLowerCase()];
      const day = Number(match[2]);
      const target = years
        .map((year) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
        .find((iso) => iso >= seasonStart && iso <= seasonEnd);
      if (!target) continue;

      const nearest = sessionDates.reduce<ImportableSessionDate | null>((best, date) => {
        if (!best) return date;
        return Math.abs(utcDay(date.play_date) - utcDay(target)) <
          Math.abs(utcDay(best.play_date) - utcDay(target))
          ? date
          : best;
      }, null);
      if (nearest && Math.abs(utcDay(nearest.play_date) - utcDay(target)) <= 3) {
        selected.add(nearest.id);
      }
    }
  }

  return [...selected];
}
