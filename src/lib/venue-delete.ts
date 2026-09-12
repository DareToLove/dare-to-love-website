/**
 * The phrase that has to be typed before a venue is deleted, and whether what
 * was typed is it.
 *
 * Deleting a venue is not cancelling a night. A cancelled night stays on the
 * calendar, keeps its roster and tells players the game is off; a deleted venue
 * takes the location, the season, the prices and every play date with it and
 * leaves nothing to look at. So the confirmation is a phrase rather than an
 * "Are you sure?": a modal with one button is dismissed by muscle memory, and
 * `delete St. Marcellinus` cannot be typed by accident.
 *
 * Matching is case-insensitive and forgiving about spacing, deliberately. The
 * point of the phrase is that the person read the venue name off the screen and
 * meant this one - not that they reproduced its capitals. Punishing a missed
 * capital in a name like "St. Marcellinus Secondary School" would only teach
 * staff to paste it, which is the habit this is trying to prevent.
 *
 * Both halves are checked on the server too: the browser hides the button, and
 * the button is not the guard.
 */

/** What the dialog asks for, and what the error message quotes back. */
export function venueDeletePhrase(venueName: string): string {
  return `delete ${venueName.trim().replace(/\s+/g, " ")}`;
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function confirmsVenueDelete(typed: string, venueName: string): boolean {
  // An unnamed venue would make the phrase a bare "delete", which anybody could
  // type without having read anything. Nothing to confirm against, so no.
  if (!venueName.trim()) return false;
  return normalize(typed) === normalize(venueDeletePhrase(venueName));
}
