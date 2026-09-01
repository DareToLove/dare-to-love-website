/**
 * Where a registrant lives, coarser than a city.
 *
 * The form has asked for a city since the postal code question was dropped, and
 * that was right for a club whose every venue is in Peel. It is not enough for
 * the question Lillian is now asking of the data: how many players in Ontario,
 * how many outside it, how many outside Canada. "Milton" alone does not answer
 * it, and there are two Miltons.
 *
 * So a registration carries a region and a country of its own. Both default
 * from the city when the city was picked from the suggestion list - those come
 * back as "Milton, ON" - and both stay editable, because somebody typing a
 * hamlet the bundled list has never heard of must still be able to say where
 * they are.
 */

export interface RegionOption {
  code: string;
  label: string;
}

/** Canada, in the order a Peel club meets them. */
export const CANADIAN_REGIONS: RegionOption[] = [
  { code: "ON", label: "Ontario" },
  { code: "AB", label: "Alberta" },
  { code: "BC", label: "British Columbia" },
  { code: "MB", label: "Manitoba" },
  { code: "NB", label: "New Brunswick" },
  { code: "NL", label: "Newfoundland and Labrador" },
  { code: "NS", label: "Nova Scotia" },
  { code: "NT", label: "Northwest Territories" },
  { code: "NU", label: "Nunavut" },
  { code: "PE", label: "Prince Edward Island" },
  { code: "QC", label: "Quebec" },
  { code: "SK", label: "Saskatchewan" },
  { code: "YT", label: "Yukon" },
];

/** The countries the club expects, before "somewhere else". */
export const COUNTRIES = ["Canada", "United States"] as const;

export const DEFAULT_COUNTRY = "Canada";
export const DEFAULT_REGION = "ON";

const REGION_CODES = new Set(CANADIAN_REGIONS.map((region) => region.code));

/**
 * The province a city suggestion carries, e.g. "Milton, ON" -> "ON".
 *
 * Returns "" for anything typed by hand, which is the honest answer: the club
 * would rather store nothing than file a Nova Scotian under Peel because the
 * two towns share a name.
 */
export function regionFromCityLabel(city: string): string {
  const match = /,\s*([A-Za-z]{2})\s*$/.exec(String(city ?? ""));
  if (!match) return "";
  const code = match[1].toUpperCase();
  return REGION_CODES.has(code) ? code : "";
}

/** The city without its province suffix, for a line that already says it. */
export function cityWithoutRegion(city: string): string {
  return String(city ?? "").replace(/,\s*[A-Za-z]{2}\s*$/, "").trim();
}

/** A stored region code as a person reads it. Unknown codes pass through. */
export function regionLabel(code: string): string {
  const known = CANADIAN_REGIONS.find((region) => region.code === String(code ?? "").toUpperCase());
  return known ? known.label : String(code ?? "").trim();
}

/**
 * A submitted region, cleaned.
 *
 * Two-letter codes are upper-cased so ON and on are one segment rather than
 * two; anything longer is a region outside the picker and is kept as typed,
 * trimmed to what the column holds.
 */
export function normaliseRegion(raw: string): string {
  const value = String(raw ?? "").trim();
  if (value.length === 2) return value.toUpperCase();
  return value.slice(0, 80);
}

/** A submitted country, cleaned, with the club's default for a blank. */
export function normaliseCountry(raw: string): string {
  const value = String(raw ?? "").trim();
  if (!value) return DEFAULT_COUNTRY;
  const known = COUNTRIES.find((country) => country.toLowerCase() === value.toLowerCase());
  return known ?? value.slice(0, 80);
}

/**
 * What to store for a registration, given what the form sent.
 *
 * A region the player did not choose falls back to the one their city implies,
 * so the ordinary path - pick "Milton, ON" from the list, leave the rest alone -
 * files them correctly without another question to answer.
 */
export function placeFor(input: { city: string; region: string; country: string }): {
  region: string;
  country: string;
} {
  const region = normaliseRegion(input.region) || regionFromCityLabel(input.city);
  return { region, country: normaliseCountry(input.country) };
}
