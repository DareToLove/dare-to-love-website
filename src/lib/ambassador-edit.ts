import { normalizeEmail } from "./member-key";

/**
 * Editing one ambassador's row: what the write actually is.
 *
 * The assignment is keyed on (session, email), so no single write edits an
 * ambassador in place: correcting a name and correcting an address are two
 * different writes, and telling them apart is the whole job here.
 *
 * A rename is one upsert: `addAmbassador` already does
 * `ON DUPLICATE KEY UPDATE name`, so writing the same address again keeps the
 * row - including the Supabase account linked to it - and changes only the
 * name. A move has to delete the old row and insert the new one, which is
 * destructive, so this decides it in a pure function that the tests can cover
 * rather than inside an action that needs a database to run.
 *
 * The one case worth refusing is a move onto an address already on the same
 * court: the insert would upsert onto that person's row and the delete would
 * then remove this one, so two ambassadors would go in and one would come out,
 * silently, through a button labelled Save.
 */

export interface AmbassadorEdit {
  /** The address the row is keyed on now. */
  oldEmail: string;
  /** The address typed into the form. */
  newEmail: string;
  /**
   * The name typed into the form. It never decides anything - any name is
   * allowed, including none, exactly as it is when an ambassador is first
   * assigned - but it travels with the edit so a caller passes one object.
   */
  name: string;
  /** Every address already assigned to this court, this row's included. */
  assigned: string[];
}

export type AmbassadorEditPlan =
  /** Same address: one upsert, nothing deleted. */
  | { kind: "rename" }
  /** New address: delete the old row, insert the new one. */
  | { kind: "move" }
  /** Write nothing and say why. */
  | { kind: "refused"; reason: string };

/**
 * The same shape the registration form accepts, so an address staff may type
 * for an ambassador is one a player could have typed for themselves. Anything
 * stricter would start arguing with real addresses.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function planAmbassadorEdit({
  oldEmail,
  newEmail,
  assigned,
}: AmbassadorEdit): AmbassadorEditPlan {
  const next = normalizeEmail(newEmail);

  // Checked before anything else: an emptied field is the one input that would
  // otherwise turn Save into Remove.
  if (!next) return { kind: "refused", reason: "Enter an email address." };
  if (!EMAIL.test(next)) {
    return { kind: "refused", reason: `${next} is not a valid email address.` };
  }

  // Normalized on both sides, so a change of case or a stray space is the same
  // address and not a move that deletes the row it meant to keep.
  if (next === normalizeEmail(oldEmail)) return { kind: "rename" };

  if (assigned.some((email) => normalizeEmail(email) === next)) {
    return {
      kind: "refused",
      reason: `${next} is already assigned to this court. Remove that entry first.`,
    };
  }

  return { kind: "move" };
}
