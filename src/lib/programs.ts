/**
 * How a program is shown in staff views.
 *
 * The admin calendar lists a night by its venue, and the club runs pickleball
 * and basketball out of the same schools - so two identical "St. Francis
 * Xavier" chips on one square were being read as a duplicate-row bug rather
 * than as two different sports. The colour and the short label are what tell
 * them apart at a glance.
 *
 * Classes are written out in full rather than composed at runtime: Tailwind v4
 * scans source text, and a class built from a variable never reaches the
 * stylesheet.
 */
export interface ProgramChip {
  /** Full program name, for titles and tooltips. */
  label: string;
  /** Fits inside a calendar square beside the venue name. */
  short: string;
  /** Border + text colour for the chip. */
  classes: string;
}

/**
 * Each program owns a colour of its own rather than borrowing one from the
 * brand palette: brand red already means "cancelled" on this grid, and a chip
 * that shares a colour with a status reads as that status.
 */
const CHIPS: Record<string, ProgramChip> = {
  pickleball: {
    label: "Pickleball",
    short: "PB",
    classes: "border-program-pickleball text-program-pickleball",
  },
  basketball: {
    label: "Basketball",
    short: "BB",
    classes: "border-program-basketball text-program-basketball",
  },
  badminton: {
    label: "Badminton",
    short: "BAD",
    classes: "border-program-badminton text-program-badminton",
  },
  "summer-camp": {
    label: "Summer Camp",
    short: "CAMP",
    classes: "border-program-camp text-program-camp",
  },
};

/** Falls back to the slug itself so a new program still renders something true. */
export function programChip(slug: string, name?: string): ProgramChip {
  const known = CHIPS[slug];
  if (known) return known;
  const label = name?.trim() || slug;
  return {
    label,
    short: label.slice(0, 4).toUpperCase(),
    classes: "border-ink text-ink",
  };
}

/** Every known program, for a calendar legend. */
export const PROGRAM_CHIPS = Object.entries(CHIPS).map(([slug, chip]) => ({ slug, ...chip }));

/**
 * The "what to bring" line on a confirmation, by sport.
 *
 * It said "a paddle if you have one" to everybody, and a basketball parent
 * read that as somebody else's email. The club lends paddles and racquets;
 * it does not lend basketballs, and the gym has those anyway.
 */
export function whatToBring(programSlug: string): string {
  switch (programSlug) {
    case "pickleball":
      return "indoor court shoes, water, and a paddle if you have one (we have loaners).";
    case "badminton":
      return "indoor court shoes, water, and a racquet if you have one (we have loaners).";
    default:
      return "indoor court shoes and water.";
  }
}

/** PKLball+ lists the club's pickleball courts and nothing else. */
export function onSisterSite(programSlug: string): boolean {
  return programSlug === "pickleball";
}

/**
 * Youth programs, where the contact details are a parent's unless the player
 * is 17+ (Mary, 2026-10-16). Basketball only: that is the youth program she
 * asked about.
 */
export function asksParentContact(programSlug: string): boolean {
  return programSlug === "basketball";
}
