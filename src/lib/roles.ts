/**
 * The three kinds of account this site signs in, and where each of them
 * belongs.
 *
 * These live apart from src/lib/auth.ts, which is `server-only` and cannot be
 * imported by a test, so that the routing decisions themselves stay pure and
 * covered. auth.ts re-exports them, so callers still import the role and its
 * paths from the one place they always did.
 *
 * `player` is the newest of the three and the only public one: staff and
 * partner accounts are created for people by an administrator, whereas a player
 * account is created lazily the first time somebody signs in for themselves.
 */
export const ROLES = ["admin", "vendor", "player"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/**
 * Each role signs in on its own page. `/vendor/login` and `/account/login` are
 * linked publicly; `/admin/login` is reachable only by typing the URL, so never
 * send a vendor or a player there - they would land on a page they are not
 * allowed to use, and learn where staff sign in on the way.
 */
export function loginPathFor(role: Role): string {
  if (role === "vendor") return "/vendor/login";
  if (role === "player") return "/account/login";
  return "/admin/login";
}

/** Where a signed-in user belongs once their password is settled. */
export function homePathFor(role: Role): string {
  if (role === "vendor") return "/vendor";
  if (role === "player") return "/account";
  return "/admin";
}
