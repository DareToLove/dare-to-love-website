/**
 * What a sanction on a member means.
 *
 * Staff notes already cover "worth knowing about this person". A sanction is
 * the narrower thing the system itself acts on: a warning staff see, or a ban
 * that stops a public booking before it is taken.
 *
 * The rules live here, away from the database, because who gets stopped from
 * booking is the part that has to be right and the part worth testing.
 */

export type SanctionLevel = "warning" | "banned";

export const SANCTION_LEVELS: { value: SanctionLevel; label: string; help: string }[] = [
  {
    value: "warning",
    label: "Warning",
    help: "Staff see it on the member and on the night's roster. They book exactly as before.",
  },
  {
    value: "banned",
    label: "Banned",
    help: "Public registration is refused and they are asked to contact the club. Staff can still book them in by hand.",
  },
];

/** One sanction, as the table stores it. */
export interface Sanction {
  id: string;
  member_email: string;
  /** The normalised name, or "" for everyone booking on that address. */
  member_name: string;
  level: SanctionLevel;
  reason: string;
  author_email: string | null;
  created_at: string;
  /** Null while it stands. */
  lifted_at: string | null;
  lifted_by: string | null;
}

/** Whether a sanction is currently in force. */
export function isActive(sanction: Sanction): boolean {
  return sanction.lifted_at === null;
}

/**
 * The sanction that decides things for one person, or null.
 *
 * A ban outranks a warning whatever their dates: the question being asked is
 * "may this person book", and one active ban answers it however many warnings
 * sit beside it. Between two of the same level the newest wins, because it is
 * the one whose reason is current.
 */
export function activeSanction(sanctions: readonly Sanction[]): Sanction | null {
  const live = sanctions.filter(isActive);
  if (live.length === 0) return null;
  const banned = live.filter((s) => s.level === "banned");
  const pool = banned.length > 0 ? banned : live;
  return [...pool].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}

/**
 * Whether a public registration should be refused, and what to say.
 *
 * Null means it goes ahead. The message deliberately does not repeat the
 * reason: staff wrote that for themselves, it is often about somebody else's
 * behaviour, and a booking form is the wrong place to have that conversation.
 * It points at a person instead.
 *
 * Staff-entered bookings pass `staffEntry: true` and are never refused. The
 * club must always be able to put somebody on a court deliberately - lifting a
 * ban to take one booking, then remembering to put it back, is how a ban ends
 * up quietly not applying to anyone.
 */
export function registrationBlock(
  sanctions: readonly Sanction[],
  { staffEntry = false }: { staffEntry?: boolean } = {}
): string | null {
  if (staffEntry) return null;
  const active = activeSanction(sanctions);
  if (!active || active.level !== "banned") return null;
  return (
    "We cannot take this booking online. Please contact the club at " +
    "daretolovesportsclub@yahoo.com and we will sort it out with you."
  );
}

/** Why a sanction cannot be saved, for the person typing it. Null when it is good. */
export function sanctionInputError(level: string, reason: string): string | null {
  if (!SANCTION_LEVELS.some((l) => l.value === level)) return "Choose a warning or a ban.";
  const trimmed = reason.trim();
  // A reason is required, and not as paperwork: a sanction with no reason is
  // one nobody can review, lift fairly, or defend when it is questioned.
  if (!trimmed) return "Say why. A sanction with no reason cannot be reviewed later.";
  if (trimmed.length < 10) return "Give a little more detail - at least a sentence.";
  if (trimmed.length > 2000) return "Keep the reason under 2000 characters.";
  return null;
}
