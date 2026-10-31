/**
 * The four kinds of account this site signs in, and where each of them
 * belongs.
 *
 * These live apart from src/lib/auth.ts, which is `server-only` and cannot be
 * imported by a test, so that the routing decisions themselves stay pure and
 * covered. auth.ts re-exports them, so callers still import the role and its
 * paths from the one place they always did.
 *
 * `player` is the only public one: staff, partner and ambassador accounts are
 * created for people by an administrator, whereas a player account is created
 * lazily the first time somebody signs in for themselves.
 *
 * `ambassador` is the person who arranges a court for a private group. They
 * hold real power over one session - they can mark a member's booking paid - so
 * they are made by an administrator like staff, and which sessions they run is
 * checked on every write (src/lib/queries/ambassadors.ts).
 */
export const ROLES = ["admin", "vendor", "player", "ambassador"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/**
 * Each role signs in on its own page. `/vendor/login` and `/account/login` are
 * linked publicly; `/admin/login` is reachable only by typing the URL, so never
 * send a vendor, a player or an ambassador there - they would land on a page
 * they are not allowed to use, and learn where staff sign in on the way.
 *
 * `/ambassador/login` is unlisted too, but for a duller reason: it is only ever
 * reached from the link an administrator sends the person, and putting it in
 * the site navigation would ask every member what an ambassador is.
 */
export function loginPathFor(role: Role): string {
  if (role === "vendor") return "/vendor/login";
  if (role === "player") return "/account/login";
  if (role === "ambassador") return "/ambassador/login";
  return "/admin/login";
}

/**
 * Whether an account of role `actual` may use the pages built for `wanted`.
 *
 * Supabase holds one account per address, and making somebody an ambassador
 * promotes their member account in place, so an ambassador is still a member
 * too (DTL admin, 2026-10-29: ambassadors locked out of /account/login). The
 * member pages hold nothing but the account's own bookings, so letting an
 * ambassador in grants nothing new. Never the other way round, and never for
 * staff or partners.
 */
export function canActAs(actual: Role, wanted: Role): boolean {
  return actual === wanted || (wanted === "player" && actual === "ambassador");
}

/** Where a signed-in user belongs once their password is settled. */
export function homePathFor(role: Role): string {
  if (role === "vendor") return "/vendor";
  if (role === "player") return "/account";
  if (role === "ambassador") return "/ambassador";
  return "/admin";
}
