/**
 * Who may see the registration form for a private group's location.
 *
 * Some locations are taken over wholesale by one group. The only way to say so
 * used to be marking the session `full`, which reads correctly to the public and
 * wrongly to the group: `full` does not know who is asking, so the people who
 * arranged the court could not register for it either.
 *
 * A gate answers "who is asking" in three layers, and an ambassador turns on as
 * many as their group needs:
 *
 * 1. **The link.** A 64-character token in the URL. Always required once a
 *    session is gated, and for most groups it is the whole story - a seniors-
 *    first club shares a link in a group chat and that is what it will do here.
 * 2. **A signed-in player account.** Off by default.
 * 3. **An allow list of addresses.** Off by default.
 *
 * Pure on purpose, and it holds no database or request types, so all three
 * layers are covered by unit tests instead of by clicking through a browser.
 * The queries live in src/lib/queries/session-access.ts.
 */

/** The parts of a session's access row this decision needs. */
export interface GateAccess {
  token: string;
  require_sign_in: boolean;
  require_allowlist: boolean;
  /** The club has opened this court's spare nights to public drop-ins. */
  allow_dropins: boolean;
}

export interface GateInput {
  /** Null when the session is public - there is no access row for it. */
  access: GateAccess | null;
  /** The token the visitor presented, from the link or from the cookie. */
  presented: string | null;
  signedIn: boolean;
  /**
   * Whether the visitor's address is on this session's allow list, or null when
   * no address is known yet because they are not signed in.
   */
  emailAllowed: boolean | null;
}

export type GateVerdict =
  /** Show the registration form. */
  | "open"
  /** They have no link, or the wrong one. */
  | "needs_token"
  /** The link is right, but this group also wants an account. */
  | "needs_signin"
  /** Signed in, and this address is not one of the group's. */
  | "not_allowed";

export function gateVerdict({
  access,
  presented,
  signedIn,
  emailAllowed,
}: GateInput): GateVerdict {
  if (!access) return "open";

  // An empty stored token would otherwise match an empty query string and open
  // the gate to everybody. A row written wrong should fail shut.
  if (!access.token || !presented || !tokensMatch(presented, access.token)) {
    return "needs_token";
  }

  // The link is checked first so that somebody without one is told about the
  // link, rather than sent off to create an account that still would not let
  // them in.
  if (access.require_sign_in && !signedIn) return "needs_signin";

  // `null` means no address is known yet, which is the ordinary state for a
  // visitor the group did not ask to sign in. The address that matters is the
  // one they type into the form, so the page renders and the submit action does
  // the enforcing - see assertGateAllows in src/lib/queries/session-access.ts.
  // Refusing here instead would lock out every group whose ambassador wanted an
  // allow list without an account requirement.
  if (access.require_allowlist && emailAllowed === false) return "not_allowed";

  return "open";
}

/**
 * Whether a visitor the gate turned away may still buy single nights.
 *
 * A gated court is full to the public, and stays so for season packages: the
 * group holds the court. Drop-ins are different money on different nights,
 * and when the club switches them on, somebody without the link gets the form
 * with only the drop-in package on it. Only the no-link case: a group's own
 * member who failed the sign-in or allow-list check is told about that, not
 * quietly downgraded to a drop-in.
 */
export function dropinsOpenToPublic(access: GateAccess | null, verdict: GateVerdict): boolean {
  return verdict === "needs_token" && Boolean(access?.allow_dropins);
}

/**
 * A token of exactly the shape the database stores: 64 lowercase hex
 * characters, as `LOWER(HEX(RANDOM_BYTES(32)))` produces.
 *
 * Checked before anything reaches a query, so a query string full of junk is
 * discarded at the edge rather than becoming a database round trip that an
 * anonymous visitor can ask for as often as they like.
 */
export function isGateToken(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/**
 * Compares two tokens without returning early on the first difference.
 *
 * Guessing a 64-hex-character secret over HTTP is not a realistic attack, so
 * this is not load-bearing; it costs one loop and removes the question.
 */
function tokensMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
