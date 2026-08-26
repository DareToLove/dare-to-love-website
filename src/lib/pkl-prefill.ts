import { splitName } from "./player-prefill";
import { signBody } from "./rewards";

/**
 * Drop-in pre-fill: a returning PKLball+ member arrives here with their details
 * already known.
 *
 * A member who drops in twice a month should not retype their name, phone and
 * emergency contact every time. PKLball+ built the other half of this and its
 * contract is `PKL-Court-Connect/docs/dtl-integration.md`; the wire format
 * below is that document, not an invention of ours.
 *
 * ## Why a token and not an address
 *
 * Email is never the credential. A form that looked a member up by email
 * address would let anybody type a stranger's address and read their details.
 * The member proves who they are to PKLball+ first, and we are handed a
 * single-use token, not an identity claim.
 *
 * ## The sequence
 *
 * 1. Our "register with PKLball+" button sends the player to
 *    `GET https://<pklball host>/api/dtl/start`, optionally with
 *    `?state=<opaque>` so we know which drop-in they came from.
 * 2. PKLball+ signs them in if it has to, mints a token and sends them back
 *    with `?pklToken=…`, or with `?dtl=unavailable|throttled|error`.
 * 3. **Our server** - never our browser code - exchanges the token at
 *    `POST /api/dtl/prefill`, signed with `PKL_WEBHOOK_SECRET`.
 * 4. PKLball+ answers `200 {"profile":{…}}` and marks the token spent.
 *
 * ## medicalNotes, and why it is dropped
 *
 * `medicalNotes` comes back over the wire. It is not put in the form.
 *
 * Two rules meet here and they disagree. PKLball+ offers the health note so a
 * DTL form can arrive filled in. The club's own rule, settled in
 * docs/superpowers/specs/2026-08-25-player-sign-in-design.md, is that health is
 * asked fresh at every booking and never shown back. The safer reading wins,
 * and it is the club's: a coach reading a declaration on the night has to be
 * reading what the player affirmed *for this booking*, not a note copied out of
 * another system on a date nobody on the court can see. A stale medical note is
 * worse than an empty one, because it is believed.
 *
 * So the field is parsed - refusing to parse it would make a well-formed
 * response look malformed - and then deliberately not mapped. The player is
 * asked the two health questions the way every other player is asked them.
 * prefillDefaultsFrom's test is the enforcement of that.
 *
 * ## memberId
 *
 * Returned, and deliberately not stored. Keeping it would mean a new column on
 * `dtl_registrations`, which is a migration on the database shared with
 * PKLball+, for a convenience nobody has asked for. Email stays the join key,
 * with the limitation the handoff documents name.
 */

/** The state parameter PKLball+ echoes back untouched, and drops if malformed. */
export const PKL_STATE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidPklState(state: string | null | undefined): boolean {
  return typeof state === "string" && PKL_STATE_PATTERN.test(state);
}

/** The path halves of the two documented endpoints, checked before we call them. */
const START_PATH = "/api/dtl/start";
const PREFILL_PATH = "/api/dtl/prefill";

function checkedEndpoint(raw: string | null | undefined, path: string): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // A misconfigured variable must not turn the club's own button into an open
  // redirect, or point our signed request at somebody else's server. Both the
  // scheme and the exact documented path are pinned.
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.pathname !== path) return null;
  return url;
}

/**
 * Where the "register with PKLball+" button points, or null when the
 * integration is not configured - in which case the button is not shown at all
 * rather than sending anybody to a dead link.
 *
 * Invalid state is dropped here rather than sent: PKLball+ would drop it
 * anyway, and a state that silently disappears mid-flow is harder to explain
 * than one that was never added.
 */
export function pklStartUrl(
  startUrl: string | null | undefined,
  state: string | null | undefined
): string | null {
  const url = checkedEndpoint(startUrl, START_PATH);
  if (!url) return null;
  if (isValidPklState(state)) url.searchParams.set("state", state as string);
  return url.toString();
}

/** The prefill endpoint, or null when it is unset or not the documented path. */
export function pklPrefillEndpoint(prefillUrl: string | null | undefined): string | null {
  return checkedEndpoint(prefillUrl, PREFILL_PATH)?.toString() ?? null;
}

export interface PrefillRequest {
  /** The exact bytes to send. The signature covers these, so do not re-serialise. */
  body: string;
  /** Hex HMAC-SHA256, for the `X-PKL-Signature` header. */
  signature: string;
}

/**
 * The signed exchange request.
 *
 * `requestedAt` is regenerated on every attempt because PKLball+ rejects a body
 * more than five minutes old. That is what makes a captured request useless
 * later, and it is why a retry has to re-serialise and re-sign rather than
 * resend a cached body.
 */
export function buildPrefillRequest(token: string, secret: string, now: Date): PrefillRequest {
  const body = JSON.stringify({ token, requestedAt: now.toISOString() });
  return { body, signature: signBody(body, secret) };
}

/**
 * Why a prefill did not happen. These are our names for the documented
 * statuses plus the three markers PKLball+ can send a player back with.
 */
export type PklFailure =
  | "bad_request" // 400: body was not JSON, or carried no token
  | "unsigned" // 401: unsigned, mis-signed, or outside the five-minute window
  | "expired" // 404: token unknown, expired, already spent, or account closed
  | "unavailable" // 503, or ?dtl=unavailable
  | "throttled" // ?dtl=throttled - five live tokens already
  | "error"; // 500, ?dtl=error, a network failure, or anything undocumented

/** The documented status table, with anything else treated as a plain error. */
export function statusToFailure(status: number): PklFailure {
  switch (status) {
    case 400:
      return "bad_request";
    case 401:
      return "unsigned";
    case 404:
      return "expired";
    case 503:
      return "unavailable";
    default:
      // 500 and everything undocumented. Retrying is safe - the token is only
      // spent on success - but the player is not asked to wait for that.
      return "error";
  }
}

/**
 * What the player is told.
 *
 * Every message names the one thing they can do, because in every one of these
 * cases they can do it: the form is right there and works signed out. None of
 * them mentions a status code, a token or a header - a player standing in a gym
 * doorway cannot act on any of that, and the club's audience skews 50+.
 *
 * 404 is the one failure with a cause the player owns, so it is the one that
 * says "start again".
 */
export function pklFailureMessage(failure: string | null | undefined): string | null {
  if (!failure) return null;
  switch (failure) {
    case "expired":
      return "That PKLball+ link had already been used, so we could not bring your details across. Start again from PKLball+, or just fill the form in below.";
    case "throttled":
      return "PKLball+ is busy sending your details. Give it a minute and try again, or fill the form in below - it takes about a minute.";
    case "unavailable":
      return "We cannot reach PKLball+ just now, so nothing has been filled in. Please type your details below - everything still works.";
    default:
      // 400, 401, 500, a network failure and anything undocumented all read the
      // same to a player, because the difference is ours to fix, not theirs.
      return "We could not bring your details across from PKLball+ this time. Please fill the form in below - nothing is lost.";
  }
}

/** The profile PKLball+ returns. Every field but memberId may be null. */
export interface PklProfile {
  memberId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  city: string | null;
  region: string | null;
  skillLevel: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  /** Parsed, then deliberately not used. See the note at the top of this file. */
  medicalNotes: string | null;
}

/** A string field, or null for anything missing or of the wrong type. */
function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Reads the `200 {"profile":{…}}` envelope.
 *
 * A field of the wrong type becomes null rather than being passed through: this
 * data crosses a trust boundary and lands in a form the player then submits, so
 * it is validated on arrival, not assumed.
 */
export function parsePrefillResponse(
  body: unknown
): { ok: true; profile: PklProfile } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "expected an object" };
  const envelope = body as Record<string, unknown>;
  const raw = envelope.profile;
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "no profile" };
  const p = raw as Record<string, unknown>;

  return {
    ok: true,
    profile: {
      memberId: str(p.memberId),
      name: str(p.name),
      email: str(p.email),
      phone: str(p.phone),
      dateOfBirth: str(p.dateOfBirth),
      city: str(p.city),
      region: str(p.region),
      skillLevel: str(p.skillLevel),
      emergencyContactName: str(p.emergencyContactName),
      emergencyContactPhone: str(p.emergencyContactPhone),
      medicalNotes: str(p.medicalNotes),
    },
  };
}

/** The registration form fields a returning PKLball+ member does not retype. */
export interface PklPrefillDefaults {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dob: string;
  skillLevel: string;
  city: string;
  emergencyName: string;
  emergencyPhone: string;
}

/**
 * The profile, as **editable defaults** for the registration form.
 *
 * Defaults, never fixed values: a phone number or an emergency contact may have
 * changed since the member last updated PKLball+, and the person who knows that
 * is standing in front of the form. Every field below is an ordinary input the
 * player can overwrite, and what they submit is what is stored.
 *
 * `region` fills the city box only when PKLball+ has no city - the club's form
 * asks for a city and a province is closer to an answer than a blank.
 * `memberId` and `medicalNotes` are not mapped; see the note at the top.
 */
export function prefillDefaultsFrom(profile: PklProfile): PklPrefillDefaults {
  const { firstName, lastName } = splitName(profile.name ?? "");
  return {
    firstName,
    lastName,
    // Lowercased and trimmed, because it is the join key everywhere else.
    email: (profile.email ?? "").toLowerCase(),
    phone: profile.phone ?? "",
    dob: profile.dateOfBirth ?? "",
    skillLevel: profile.skillLevel ?? "",
    city: profile.city ?? profile.region ?? "",
    emergencyName: profile.emergencyContactName ?? "",
    emergencyPhone: profile.emergencyContactPhone ?? "",
  };
}
