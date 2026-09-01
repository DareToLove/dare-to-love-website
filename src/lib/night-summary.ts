/**
 * What an ambassador needs to know about tonight, in numbers.
 *
 * The counts are deliberately not collapsed into one "expected" figure.
 * Somebody who said yes, somebody who said no and somebody who has not answered
 * are three different situations, and an organiser deciding how many courts to
 * set up needs to see the third one rather than have it quietly folded into
 * either of the others.
 */

export interface NightEntryLike {
  /** 'in', 'out', or null for no answer. */
  rsvp: "in" | "out" | null;
  /** true present, false absent, null nobody marked them. */
  present: boolean | null;
  status: string;
  /**
   * The sub covering this seat, when the bundler found one. A subbed seat is
   * somebody coming, not somebody out - appointing a sub sets the bundler's
   * RSVP to "out", and counting that as an empty spot would have an organiser
   * set out one court too few.
   */
  sub_name?: string | null;
}

export interface NightSummary {
  /** Everyone whose booking covers the night. */
  booked: number;
  said_in: number;
  said_out: number;
  no_answer: number;
  marked_present: number;
  marked_absent: number;
  not_marked: number;
  /** Seats a bundler handed to a sub. Already counted inside `said_in`. */
  subbed: number;
  /** Bookings still waiting on money, which is the ambassador's other job. */
  unpaid: number;
}

export function summariseNight(entries: readonly NightEntryLike[]): NightSummary {
  const summary: NightSummary = {
    booked: entries.length,
    said_in: 0,
    said_out: 0,
    no_answer: 0,
    marked_present: 0,
    marked_absent: 0,
    not_marked: 0,
    subbed: 0,
    unpaid: 0,
  };

  for (const entry of entries) {
    const subbed = Boolean((entry.sub_name ?? "").trim());
    if (subbed) summary.subbed++;

    if (subbed || entry.rsvp === "in") summary.said_in++;
    else if (entry.rsvp === "out") summary.said_out++;
    else summary.no_answer++;

    if (entry.present === true) summary.marked_present++;
    else if (entry.present === false) summary.marked_absent++;
    else summary.not_marked++;

    if (entry.status === "pending_payment") summary.unpaid++;
  }

  return summary;
}

/**
 * The line above the list, before the night has happened.
 *
 * Says what is known and what is not, in that order, because the unanswered
 * number is the one that changes what an organiser does about it.
 */
export function expectedLabel(summary: NightSummary): string {
  if (summary.booked === 0) return "Nobody booked for this night";

  const parts = [
    summary.subbed > 0
      ? `${summary.said_in} coming (${summary.subbed} on a sub)`
      : `${summary.said_in} coming`,
  ];
  if (summary.said_out > 0) parts.push(`${summary.said_out} out`);
  if (summary.no_answer > 0) parts.push(`${summary.no_answer} not answered`);
  return parts.join(", ");
}

/**
 * The line after the night, or null while nobody has marked anybody.
 *
 * Null rather than "0 turned up": before a single tick, those two statements
 * look identical on screen and mean opposite things.
 */
export function attendanceLabel(summary: NightSummary): string | null {
  if (summary.booked === 0) return null;
  if (summary.not_marked === summary.booked) return null;

  const parts = [`${summary.marked_present} turned up`];
  if (summary.marked_absent > 0) parts.push(`${summary.marked_absent} did not`);
  if (summary.not_marked > 0) parts.push(`${summary.not_marked} not marked`);
  return parts.join(", ");
}

/** "2 still to pay", or null when the money is all in. */
export function unpaidLabel(summary: NightSummary): string | null {
  if (summary.unpaid < 1) return null;
  return summary.unpaid === 1 ? "1 still to pay" : `${summary.unpaid} still to pay`;
}
