/**
 * The search phrases each public page is meant to be found by.
 *
 * Researched 2026-10 against what people in Peel Region actually type: the
 * high-intent shapes are "<sport> <city>", "<sport> near me", "drop-in
 * <sport>", "<sport> for seniors / 50+", "<sport> lessons", and "sports club /
 * recreation <city>". Competing listings for these (City of Mississauga's
 * drop-in pilot, Flower City Seniors Centre in Brampton, Elevation Athletics in
 * Bolton) all lead with the city name, so ours do too.
 *
 * Two rules keep this honest:
 * - Only sports, places and audiences the club really offers. Bolton is in the
 *   Town of Caledon, so "Caledon" is a fair phrase; Toronto, Oakville and the
 *   rest are not, because no court of ours is there and a searcher who lands
 *   here from them bounces - which costs ranking rather than buying it.
 * - The `<meta name="keywords">` tag these become is ignored by Google (since
 *   2009) and barely weighed by Bing. The phrases earn their keep in the page
 *   titles, descriptions and headings, and in the SportsClub schema's
 *   `keywords`/`knowsAbout`. Keep using them there in natural sentences; a list
 *   of phrases pasted into visible copy reads as keyword stuffing and Google
 *   demotes it.
 */

/** Where the club plays. Peel Region and Caledon cover the same courts as the three cities. */
export const SEARCH_PLACES = ["Mississauga", "Brampton", "Bolton", "Caledon", "Peel Region"] as const;

/** Every page carries these; they say what the club is and where. */
export const CORE_KEYWORDS = [
  "sports club Peel Region",
  "community sports club Mississauga",
  "community sports Brampton",
  "recreational sports Bolton",
  "non-profit sports club Ontario",
  "adult recreational sports",
  "sports for seniors 50+",
  "family sports programs",
  "pickleball",
  "basketball",
] as const;

/** "<sport> <place>" for every place the club plays, e.g. "pickleball Brampton". */
function inEveryPlace(sport: string): string[] {
  return SEARCH_PLACES.map((place) => `${sport} ${place}`);
}

/**
 * Per-page phrases, keyed by the page's path. A page not listed here gets the
 * core set only.
 */
export const PAGE_KEYWORDS: Record<string, readonly string[]> = {
  "/": [
    ...inEveryPlace("sports club"),
    "sports clubs near me",
    "recreational sports near me",
    "things to do for seniors Mississauga",
    "active living 50+ Peel Region",
    "pickleball and basketball club",
  ],
  "/pickleball": [
    ...inEveryPlace("pickleball"),
    "pickleball near me",
    "indoor pickleball",
    "drop-in pickleball",
    "pickleball drop in Mississauga",
    "pickleball drop in Brampton",
    "pickleball for beginners",
    "pickleball for seniors",
    "pickleball 50+",
    "pickleball courts near me",
    "pickleball club",
  ],
  "/pickleball/schedule": [
    "pickleball schedule",
    "pickleball drop-in times",
    "pickleball drop in schedule Mississauga",
    "pickleball drop in schedule Brampton",
    "indoor pickleball nights",
    "pickleball near me tonight",
  ],
  "/basketball": [
    ...inEveryPlace("youth basketball"),
    "basketball program grade 7",
    "high school basketball training",
    "basketball skills development",
    "basketball near me",
    "basketball club Peel Region",
    "teen basketball program",
  ],
  "/lessons": [
    ...inEveryPlace("pickleball lessons"),
    "pickleball lessons near me",
    "pickleball coaching",
    "private pickleball lessons",
    "group pickleball lessons",
    "learn to play pickleball",
    "beginner pickleball clinic",
  ],
  "/coaches": [
    "pickleball coach near me",
    "pickleball coach Mississauga",
    "pickleball coach Brampton",
    "pickleball instructor",
  ],
  "/coaches/apply": ["pickleball coaching jobs", "become a pickleball coach", "pickleball instructor Peel Region"],
  "/events": [
    "pickleball tournament Mississauga",
    "pickleball events Brampton",
    "sports events Peel Region",
    "community sports events",
    "New Year's Eve pickleball",
  ],
  "/free-drop-in": [
    "free pickleball",
    "free pickleball drop in",
    "try pickleball free",
    "free trial sports club",
    "pickleball for beginners near me",
  ],
  "/group-booking": [
    "pickleball group booking",
    "pickleball for groups",
    "group sports activity Mississauga",
    "private pickleball court Peel Region",
  ],
  "/faq": ["how to start pickleball", "pickleball registration", "drop-in sports questions"],
  "/who-we-are": [
    "non-profit sports club Peel Region",
    "community sports since 1999",
    "faith-based sports club Mississauga",
  ],
  "/lead-the-way": ["long-term athlete development", "youth sports development Peel Region"],
  "/volunteer": [
    "sports volunteer Mississauga",
    "volunteer coach Brampton",
    "volunteer opportunities Peel Region",
    "community volunteering seniors",
  ],
  "/contact": ["contact sports club Mississauga", "pickleball registration help"],
};

/**
 * The keywords for one page: its own phrases first (they matter most), then
 * the club-wide ones, case-insensitively de-duplicated.
 */
export function keywordsFor(path: string, extra: readonly string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const phrase of [...extra, ...(PAGE_KEYWORDS[path] ?? []), ...CORE_KEYWORDS]) {
    const key = phrase.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(phrase.trim());
  }
  return out;
}
