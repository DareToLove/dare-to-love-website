/**
 * Booking a season for a group, as one act.
 *
 * From Lillian's list of 2026-08-30: a regular bundle runs up to $250 plus tax
 * per season, and a group booking takes money off that posted rate - $25 a head
 * at eight or more, $50 at sixteen, $75 at twenty-four. One organiser, a roster
 * of names, one price.
 *
 * Two rules are load-bearing and easy to get wrong:
 *
 *  - **The saving comes off the posted regular rate**, so the discount is
 *    always visible against the real price. A group rate quoted as a flat
 *    number hides how much was saved, and the club sells on the saving.
 *  - **The tier is decided by the number of people actually on the roster**,
 *    not by what the organiser typed when they started. A group that says
 *    twenty-four and brings sixteen pays the sixteen rate.
 */

/** The most a regular season bundle costs, pre-tax, in cents. */
export const REGULAR_SEASON_MAX_CENTS = 25_000;

export interface GroupTier {
  /** The smallest group that reaches this tier. */
  minPeople: number;
  /** Taken off each person's price, pre-tax, in cents. */
  savingCents: number;
  label: string;
}

/** Largest first, so the first match is the best one the group qualifies for. */
export const GROUP_TIERS: GroupTier[] = [
  { minPeople: 24, savingCents: 7_500, label: "24 or more" },
  { minPeople: 16, savingCents: 5_000, label: "16 or more" },
  { minPeople: 8, savingCents: 2_500, label: "8 or more" },
];

/** The tier a group of this size reaches, or null when it reaches none. */
export function tierFor(people: number): GroupTier | null {
  const count = Math.max(0, Math.trunc(Number(people) || 0));
  return GROUP_TIERS.find((tier) => count >= tier.minPeople) ?? null;
}

export interface GroupQuote {
  people: number;
  /** The posted rate this is discounted from, pre-tax. */
  regularCents: number;
  savingPerPersonCents: number;
  perPersonCents: number;
  /** Everybody's pre-tax total. */
  totalCents: number;
  tierLabel: string | null;
  /** How many more people it takes to reach the next tier, or null at the top. */
  peopleToNextTier: number | null;
}

/**
 * What a group of this size pays.
 *
 * The per-person price never goes below zero, however generous a future tier
 * is against a cheaper posted rate: a booking that owes the club money is not
 * a discount, it is a bug with a refund attached.
 */
export function groupQuote(people: number, regularCents = REGULAR_SEASON_MAX_CENTS): GroupQuote {
  const count = Math.max(0, Math.trunc(Number(people) || 0));
  const tier = tierFor(count);
  const savingPerPersonCents = Math.min(tier?.savingCents ?? 0, regularCents);
  const perPersonCents = Math.max(0, regularCents - savingPerPersonCents);

  const nextTier = [...GROUP_TIERS]
    .reverse()
    .find((candidate) => count < candidate.minPeople) ?? null;

  return {
    people: count,
    regularCents,
    savingPerPersonCents,
    perPersonCents,
    totalCents: perPersonCents * count,
    tierLabel: tier?.label ?? null,
    peopleToNextTier: nextTier ? nextTier.minPeople - count : null,
  };
}

/** What the whole group saves against the posted rate, pre-tax. */
export function groupSavingTotalCents(quote: GroupQuote): number {
  return quote.savingPerPersonCents * quote.people;
}

export interface GroupMemberInput {
  firstName: string;
  lastName: string;
  email: string;
}

export interface GroupBookingInput {
  organiserFirstName: string;
  organiserLastName: string;
  organiserEmail: string;
  organiserPhone: string;
  sessionId: string;
  members: GroupMemberInput[];
}

export interface GroupFormState {
  problems: string[];
  values: {
    organiserFirstName: string;
    organiserLastName: string;
    organiserEmail: string;
    organiserPhone: string;
    sessionId: string;
    notes: string;
    /** One name per line, "First Last, email" - how a roster is actually kept. */
    roster: string;
  };
}

/**
 * The blank form.
 *
 * Here rather than beside the action: a "use server" file may only export async
 * functions, and the form component needs this value on the client.
 */
export const initialGroupState: GroupFormState = {
  problems: [],
  values: {
    organiserFirstName: "",
    organiserLastName: "",
    organiserEmail: "",
    organiserPhone: "",
    sessionId: "",
    notes: "",
    roster: "",
  },
};

/** The smallest group worth booking as one. Below this, book individually. */
export const MIN_GROUP_PEOPLE = 2;

/** The most one organiser can put on one roster in a single go. */
export const MAX_GROUP_PEOPLE = 60;

/**
 * Everything wrong with a group booking, so the organiser fixes it in one pass.
 *
 * A member needs a name; an email is optional on purpose. An organiser bringing
 * sixteen people from their church group has their phone in their hand and
 * fourteen of those addresses on a piece of paper somewhere, and demanding all
 * of them is how the booking does not get made. The club emails the organiser.
 */
export function validateGroupBooking(input: GroupBookingInput): string[] {
  const problems: string[] = [];
  if (!input.organiserFirstName.trim()) problems.push("Enter the organiser's first name.");
  if (!input.organiserLastName.trim()) problems.push("Enter the organiser's last name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.organiserEmail.trim())) {
    problems.push("Enter an email address we can reach the organiser at.");
  }
  if (input.organiserPhone.replace(/\D/g, "").length < 10) {
    problems.push("Enter a phone number with area code.");
  }
  if (!input.sessionId.trim()) problems.push("Choose which night the group is playing.");

  const named = input.members.filter(
    (member) => member.firstName.trim() !== "" || member.lastName.trim() !== ""
  );
  if (named.length < MIN_GROUP_PEOPLE) {
    problems.push(`A group booking needs at least ${MIN_GROUP_PEOPLE} people on the roster.`);
  }
  if (named.length > MAX_GROUP_PEOPLE) {
    problems.push(`That is more than ${MAX_GROUP_PEOPLE} people. Split it into two bookings.`);
  }
  if (named.some((member) => !member.firstName.trim() || !member.lastName.trim())) {
    problems.push("Every person on the roster needs a first and last name.");
  }
  if (
    named.some(
      (member) => member.email.trim() !== "" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(member.email.trim())
    )
  ) {
    problems.push("One of the roster email addresses does not look right. Leave it blank if you do not have it.");
  }
  return problems;
}

/**
 * The roster, read from the box an organiser pasted it into.
 *
 * One person per line: "Sam Lee" or "Sam Lee, sam@example.com". Everything
 * after the first word is the surname, so "Ana Maria Ruiz" keeps her whole
 * name - the club would rather store a long surname than split somebody's name
 * wrongly and print it on a roster.
 */
export function parseRoster(raw: string): GroupMemberInput[] {
  return String(raw ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const [namePart, emailPart = ""] = line.split(",");
      const words = namePart.trim().split(/\s+/).filter(Boolean);
      return {
        firstName: words[0] ?? "",
        lastName: words.slice(1).join(" "),
        email: emailPart.trim(),
      };
    });
}

/** The roster, cleaned: blank rows dropped, names trimmed. */
export function rosterFrom(members: readonly GroupMemberInput[]): GroupMemberInput[] {
  return members
    .map((member) => ({
      firstName: member.firstName.trim(),
      lastName: member.lastName.trim(),
      email: member.email.trim().toLowerCase(),
    }))
    .filter((member) => member.firstName !== "" || member.lastName !== "");
}
