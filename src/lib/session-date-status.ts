/**
 * What a night's status means.
 *
 * Three states, and the difference between the last two is the whole point:
 *
 * - `available` - open, taking bookings.
 * - `full`      - the game is on and everyone booked still plays. It is simply
 *                 not selling any more spots.
 * - `cancelled` - the game is off. Nobody plays.
 *
 * Almost every reader used to ask "is this available?", which was the same
 * question as "is this happening?" while `cancelled` was the only alternative.
 * It is not the same question any more: a full night still needs a roster
 * printed, a coach assigned, and a head count on the calendar.
 */
export type SessionDateStatus = "available" | "cancelled" | "full";

/** Can somebody book a spot on this night? */
export function isBookable(status: string): boolean {
  return status === "available";
}

/**
 * Is this night going ahead? True for a full night - the players who already
 * registered still turn up, so it keeps its roster and its coach.
 */
export function isHappening(status: string): boolean {
  return status !== "cancelled";
}

/** Short label for admin views. */
export function statusLabel(status: string): string {
  if (status === "cancelled") return "Cancelled";
  if (status === "full") return "Full";
  return "Open";
}

/**
 * Nights a bulk "mark full" should touch, given a scope.
 *
 * Cancelled nights are never swept up: a cancelled game is a stronger statement
 * than a full one, and quietly turning it back into a night that looks like it
 * is going ahead would tell players the opposite of what staff told them. Past
 * nights are left alone too - closing bookings on a night already played is
 * noise in the calendar and changes nothing.
 */
export function datesInScope<T extends { id: string; play_date: string; status: string }>(
  dates: T[],
  scope: { from?: string | null; to?: string | null },
  today: string
): T[] {
  return dates.filter((date) => {
    if (date.status === "cancelled") return false;
    if (date.play_date < today) return false;
    if (scope.from && date.play_date < scope.from) return false;
    if (scope.to && date.play_date > scope.to) return false;
    return true;
  });
}
