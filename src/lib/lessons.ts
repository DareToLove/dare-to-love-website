/**
 * What a lesson costs, and who has already had their free one.
 *
 * The prices are Lillian's, from 2026-08-30, and they are written here exactly
 * as the club quotes them. One-to-one is an hour that is really two: a 45-60
 * minute lesson *plus* 45-60 minutes of play, which is why $75 is not the same
 * as an hour of court time. The group packages are six of those.
 *
 * | Format                     | Price       |
 * |----------------------------|-------------|
 * | One to one, per lesson     | $75         |
 * | Group of 4, drop-in lesson | $39 + tax   |
 * | Group of 4, 6 lessons      | $200 + tax  |
 * | Group of 6, 6 lessons      | $160 + tax  |
 * | Group of 8, 6 lessons      | $140 + tax  |
 * | Bundler group lesson       | Free        |
 *
 * Every price here is per person and pre-tax, like every other posted price on
 * this site; src/lib/tax.ts turns them into what somebody actually sends.
 *
 * The free bundler lesson is the part with a rule rather than a number. It can
 * be claimed once, and the club can put an expiry on it - or leave that blank,
 * in which case it never expires. Same shape as the promo expiry in the code
 * promotions, so there is one idea to learn rather than two.
 */

export type LessonFormat = "private" | "group-dropin" | "group-package" | "bundler-free" | "intro-free";

export interface LessonOption {
  /** Stable key, stored on a request row and safe to put in a URL. */
  id: string;
  format: LessonFormat;
  label: string;
  /** Per person, pre-tax, in cents. */
  priceCents: number;
  /** How many people the price assumes. Null for one-to-one. */
  groupSize: number | null;
  /** How many lessons are included. */
  lessons: number;
  /** What the player gets, in the club's words. */
  includes: string;
}

export const LESSON_OPTIONS: LessonOption[] = [
  {
    id: "private-hour",
    format: "private",
    label: "One to one, per lesson",
    priceCents: 7_500,
    groupSize: null,
    lessons: 1,
    includes: "45-60 minute lesson plus 45-60 minutes of play",
  },
  {
    id: "group4-dropin",
    format: "group-dropin",
    label: "Group of 4, single lesson",
    priceCents: 3_900,
    groupSize: 4,
    lessons: 1,
    includes: "One lesson, four players",
  },
  {
    id: "group4-6",
    format: "group-package",
    label: "Group of 4, six lessons",
    priceCents: 20_000,
    groupSize: 4,
    lessons: 6,
    includes: "6 x 1 hour lesson plus play, four players",
  },
  {
    id: "group6-6",
    format: "group-package",
    label: "Group of 6, six lessons",
    priceCents: 16_000,
    groupSize: 6,
    lessons: 6,
    includes: "6 x 1 hour lesson plus play, six players",
  },
  {
    id: "group8-6",
    format: "group-package",
    label: "Group of 8, six lessons",
    priceCents: 14_000,
    groupSize: 8,
    lessons: 6,
    includes: "6 x 1 hour lesson plus play, eight players",
  },
  {
    id: "bundler-free",
    format: "bundler-free",
    label: "Bundler group lesson",
    priceCents: 0,
    groupSize: null,
    lessons: 1,
    includes: "Date and location to be arranged",
  },
  // The coaches-page offer (2026-09-09): one free first lesson per player,
  // with the coach they picked. Claimed once per address, like the bundler
  // lesson, and arranged by phone like everything else here.
  {
    id: "intro-free",
    format: "intro-free",
    label: "Free intro lesson",
    priceCents: 0,
    groupSize: null,
    lessons: 1,
    includes: "Your first lesson with one of our coaches, on the club",
  },
];

export function lessonOption(id: string): LessonOption | null {
  return LESSON_OPTIONS.find((option) => option.id === id) ?? null;
}

/** The paid options, in the order the club quotes them. */
export const PAID_LESSON_OPTIONS = LESSON_OPTIONS.filter(
  (option) => option.format !== "bundler-free" && option.format !== "intro-free"
);

/**
 * What a package costs per lesson, for the comparison the page is for.
 *
 * A group of eight at $140 is $23.33 a lesson against $33.33 in a group of
 * four, and that difference is the reason to fill the group - but only if it
 * is on the page.
 */
export function perLessonCents(option: LessonOption): number {
  return Math.round(option.priceCents / Math.max(1, option.lessons));
}

/**
 * The single lesson every package is measured against.
 *
 * It is the only thing on the list anybody can buy one at a time, so it is the
 * only honest answer to "what would I pay otherwise". Deliberately looked up by
 * id rather than by taking the cheapest single lesson: if the club adds another
 * one-off rate later, which one anchors the packages is a decision for them and
 * should show up here as an edit, not as a number that silently changes.
 */
const ANCHOR_ID = "group4-dropin";

export interface LessonValue {
  /** Price of one lesson inside the package. */
  perLessonCents: number;
  /** What the same number of single lessons would cost, or null if not comparable. */
  anchorCents: number | null;
  /** Anchor minus price. Null when there is nothing to compare or nothing saved. */
  savingCents: number | null;
}

/**
 * What a lesson option is worth against buying single lessons.
 *
 * Only packages get a saving. A single lesson has nothing to compare with, and
 * one-to-one coaching is a different product rather than a cheaper or dearer
 * version of the same one - putting a "saving" on either would be inventing a
 * comparison the club does not make.
 *
 * A package that costs more than the singles it replaces returns no saving
 * rather than a negative one. That is not a hypothetical: the club sets these
 * prices by hand and a group package priced above six drop-ins is a typo the
 * page should stay quiet about, not advertise backwards.
 */
export function lessonValue(option: LessonOption): LessonValue {
  const perLesson = perLessonCents(option);
  const anchor = LESSON_OPTIONS.find((o) => o.id === ANCHOR_ID);
  if (!anchor || option.lessons <= 1 || option.format !== "group-package") {
    return { perLessonCents: perLesson, anchorCents: null, savingCents: null };
  }
  const anchorCents = anchor.priceCents * option.lessons;
  const saving = anchorCents - option.priceCents;
  return {
    perLessonCents: perLesson,
    anchorCents,
    savingCents: saving > 0 ? saving : null,
  };
}

export type BundlerLessonState =
  | { kind: "available"; expiresAt: string | null }
  | { kind: "claimed"; claimedAt: string }
  | { kind: "expired"; expiresAt: string };

export interface BundlerLessonRecord {
  /** YYYY-MM-DD, or null when they have not taken it. */
  claimed_at: string | null;
}

/**
 * Where a bundler stands on their free lesson.
 *
 * Claimed beats expired: somebody who took their lesson in March has taken it,
 * and telling them in June that it expired would be both wrong and insulting.
 *
 * @param expiresAt the club's setting, or null for "never expires"
 */
export function bundlerLessonState(
  record: BundlerLessonRecord | null,
  expiresAt: string | null,
  today: string
): BundlerLessonState {
  if (record?.claimed_at) return { kind: "claimed", claimedAt: record.claimed_at };
  if (expiresAt && expiresAt < today) return { kind: "expired", expiresAt };
  return { kind: "available", expiresAt };
}

/** One line for the player's own page, in the club's voice. */
export function bundlerLessonLine(state: BundlerLessonState): string {
  switch (state.kind) {
    case "claimed":
      return `You took your free bundler lesson on ${state.claimedAt}.`;
    case "expired":
      return `Your free bundler lesson expired on ${state.expiresAt}.`;
    default:
      return state.expiresAt
        ? `You have a free bundler lesson to claim. It is good until ${state.expiresAt}.`
        : "You have a free bundler lesson to claim. There is no deadline on it.";
  }
}

/** Whether the free lesson can still be booked. */
export function canClaimBundlerLesson(state: BundlerLessonState): boolean {
  return state.kind === "available";
}

export interface LessonRequestInput {
  optionId: string;
  /** The coach they picked on /coaches, or "" for whoever the club sends. */
  coachId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Free text: when they can play, who they want in their group. */
  notes: string;
  /** A PADDLE_OPTIONS id. */
  paddle: string;
}

/**
 * Asked on every lesson request (Lillian, 2026-09-28). Rental is paid with the
 * lesson, which is priced by phone anyway; "buy" only tells the club to send
 * what it has for sale, so both land in the notes the club is emailed.
 */
export const PADDLE_OPTIONS = [
  { id: "own", label: "I have my own paddle", note: "" },
  { id: "rent", label: "I don't have a paddle - rent me one for $5 for the night", note: "Paddle: wants to RENT one ($5 for the night)" },
  { id: "buy", label: "I'm interested in buying a paddle", note: "Paddle: interested in BUYING one - send what we have for sale" },
] as const;

/** The notes as stored and emailed: the paddle answer on its own first line. */
export function lessonNotesWithPaddle(input: LessonRequestInput): string {
  const line = PADDLE_OPTIONS.find((p) => p.id === input.paddle)?.note ?? "";
  return [line, input.notes].filter(Boolean).join("\n");
}

export interface LessonFormState {
  problems: string[];
  values: LessonRequestInput;
}

export const emptyLessonForm: LessonRequestInput = {
  optionId: "private-hour",
  coachId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  notes: "",
  paddle: "own",
};

/**
 * The blank form.
 *
 * Here rather than beside the action: a "use server" file may only export async
 * functions, and the form component needs this value on the client.
 */
export const initialLessonState: LessonFormState = { problems: [], values: emptyLessonForm };

/** Everything wrong with a lesson request, so it is fixed in one pass. */
export function validateLessonRequest(input: LessonRequestInput): string[] {
  const problems: string[] = [];
  if (!lessonOption(input.optionId)) problems.push("Choose which lesson you want.");
  if (!input.firstName.trim()) problems.push("Enter your first name.");
  if (!input.lastName.trim()) problems.push("Enter your last name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) {
    problems.push("Enter an email address we can reach you at.");
  }
  if (input.phone.replace(/\D/g, "").length < 10) {
    problems.push("Enter a phone number with area code.");
  }
  if (input.notes.length > 2000) problems.push("Keep the note under 2000 characters.");
  if (!PADDLE_OPTIONS.some((p) => p.id === input.paddle)) problems.push("Tell us whether you need a paddle.");
  return problems;
}

/**
 * An expiry the club typed, checked before it is stored.
 *
 * Blank is a real answer and means the lesson never expires, so an empty box
 * returns null rather than a problem.
 */
export function validateLessonExpiry(raw: string): { value: string | null } | { problem: string } {
  const value = raw.trim();
  if (!value) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { problem: "Enter the expiry as a date, or leave it blank." };
  return { value };
}
