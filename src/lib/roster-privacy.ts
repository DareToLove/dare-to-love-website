/**
 * How much of a player's name other players get to see.
 *
 * The club asked for a "who else is coming" list on the session page, for the
 * social reason that people turn up to a night where they know somebody. The
 * roster that already exists is the coach's roster, and it carries email
 * addresses, phone numbers, emergency contacts, allergies and medical notes.
 * None of that can go anywhere near a page a member can open, so nothing here
 * takes a `RosterPlayer`: the player-facing query selects two columns and this
 * module turns them into one string.
 *
 * The promise on /privacy is that information is not shared "outside the club".
 * That is the boundary this feature has to respect, and it is why the list is
 * shown to signed-in members only and never to an anonymous visitor - the
 * registration page itself is public.
 */

/**
 * "Jane Doe" as other members see her: first name and last initial.
 *
 * A full surname is what makes a name findable - it is the difference between
 * "somebody called Jane is playing Tuesday" and a stranger being able to look
 * a player up. The initial keeps the list useful for telling two Janes apart,
 * which is the only reason it is there at all.
 */
export function publicPlayerName(firstName: string, lastName: string): string {
  const first = collapse(firstName);
  const last = collapse(lastName);
  if (!first) return last ? initialOf(last) : "A player";
  const initial = last ? initialOf(last) : "";
  return initial ? `${first} ${initial}` : first;
}

function collapse(s: string): string {
  return (s ?? "").trim().replace(/\s+/g, " ");
}

/**
 * The initial of a surname, with a full stop.
 *
 * Takes the first *letter*, not the first character, so a name written with a
 * leading quote or hyphen does not come out as "Jane '." - and the whole first
 * grapheme, so an accented or non-Latin initial survives. A double-barrelled
 * surname yields the first part's initial, which is what people write.
 */
function initialOf(last: string): string {
  const letter = Array.from(last).find((ch) => /\p{L}/u.test(ch));
  return letter ? `${letter.toLocaleUpperCase()}.` : "";
}

/** One person on a player-facing attendee list. Deliberately nothing else. */
export interface PublicAttendee {
  /** "Jane D." - already reduced; there is no full name to leak from here. */
  name: string;
}

export interface AttendeeRowLike {
  first_name: string;
  last_name: string;
  /** 1 when this member has asked not to appear. */
  hidden: number | boolean;
}

/**
 * The list as a member should see it, plus how many chose not to appear.
 *
 * Hidden players are counted, not erased. A night showing "6 playing" with four
 * names is honest about both things: the person deciding whether to come knows
 * how busy it is, and the person who opted out is not named. Dropping them from
 * the count entirely would make the opt-out visible as a discrepancy against
 * the spots-left number the same page already shows.
 */
export function publicAttendees(rows: readonly AttendeeRowLike[]): {
  shown: PublicAttendee[];
  hiddenCount: number;
  total: number;
} {
  const shown: PublicAttendee[] = [];
  let hiddenCount = 0;

  for (const r of rows) {
    if (r.hidden) hiddenCount++;
    else shown.push({ name: publicPlayerName(r.first_name, r.last_name) });
  }

  // Sorted by what is displayed, not by surname: sorting on data the viewer
  // cannot see would order the list by the very thing being withheld.
  shown.sort((a, b) => a.name.localeCompare(b.name));
  return { shown, hiddenCount, total: rows.length };
}

/** "4 playing", "1 playing", "Nobody booked yet" - the line above the names. */
export function attendeeCountLabel(total: number): string {
  if (total === 0) return "Nobody booked yet";
  return `${total} playing`;
}

/**
 * The note under a list where somebody has opted out, or null.
 *
 * Written so it reads as ordinary rather than as an accusation: opting out is a
 * normal thing to do, and the sentence should not make the people who did it
 * sound like they are hiding.
 */
export function hiddenNote(hiddenCount: number): string | null {
  if (hiddenCount < 1) return null;
  return hiddenCount === 1
    ? "1 more player is booked but prefers not to be listed."
    : `${hiddenCount} more players are booked but prefer not to be listed.`;
}
