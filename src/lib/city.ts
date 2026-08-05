import { CANADA_CITIES } from "./data/canada-cities";

/** Longest city name we will store - the column is VARCHAR(80). */
export const MAX_CITY_LENGTH = 80;

/**
 * Folds a place name down to something typing can match: accents flattened
 * (montreal finds Montréal), punctuation turned into spaces (st marys finds
 * St. Marys), case ignored.
 */
function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Provinces in the order a Peel club cares about them. */
const PROVINCE_RANK: Record<string, number> = { ON: 0 };

const INDEX = CANADA_CITIES.map(([name, province]) => {
  const folded = fold(name);
  return { name, province, folded, words: folded.split(" ") };
});

/**
 * City suggestions for what has been typed so far, best match first.
 *
 * Ranked in three bands - the whole name starts with the query, then any word in
 * it does (so "catharines" finds St. Catharines), then it merely contains the
 * query. Ontario sorts ahead of everywhere else inside a band, because the club
 * plays in Peel and almost every registrant is local; ties break alphabetically.
 *
 * Returns display strings, province included, because several names repeat
 * across the country - typing "milton" should offer both Miltons and let the
 * player say which one they mean.
 */
export function searchCities(query: string, limit = 8): string[] {
  const q = fold(query);
  if (!q) return [];

  const hits: { rank: number; province: number; name: string; label: string }[] = [];
  for (const c of INDEX) {
    let rank: number;
    if (c.folded.startsWith(q)) rank = 0;
    else if (c.words.some((w) => w.startsWith(q))) rank = 1;
    else if (c.folded.includes(q)) rank = 2;
    else continue;
    hits.push({
      rank,
      province: PROVINCE_RANK[c.province] ?? 1,
      name: c.name,
      label: `${c.name}, ${c.province}`,
    });
  }

  hits.sort(
    (a, b) =>
      a.rank - b.rank || a.province - b.province || a.name.localeCompare(b.name)
  );
  return hits.slice(0, limit).map((h) => h.label);
}

/**
 * Validation for the optional field: anything is acceptable - the suggestions
 * are a convenience, not a gate - but not an essay. Only the length is policed,
 * so a real place we happen not to list still gets stored as typed.
 */
export function validateCity(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (v.length > MAX_CITY_LENGTH) return "That city name is too long.";
  return null;
}
