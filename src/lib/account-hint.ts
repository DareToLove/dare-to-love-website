/**
 * A crumb that lets the header say "My Account" instead of "Login".
 *
 * The session cookie itself is httpOnly on purpose (see getSupabaseServer):
 * nothing in this app reads Supabase from the browser, so the session is kept
 * out of reach of any script that ever lands on the page. That is worth more
 * than a nav label, and it is not being given up here.
 *
 * Reading the session on the server instead would work, but the header sits in
 * the public layout, so every page that renders it would become dynamic. Nine
 * public pages are prerendered today, including the home page, and turning
 * those into per-request renders to change one word is a bad trade.
 *
 * So this cookie carries one bit and nothing else: somebody signed in on this
 * browser. It holds no identity, no email and no token, it is never trusted for
 * access - /account is behind requireRole either way - and the worst it can do
 * when stale is send somebody to a sign-in page they were going to see anyway.
 */

export const ACCOUNT_HINT_COOKIE = "dtl_account";

/** A month. Long enough to outlive the session refresh, short enough to lapse. */
export const ACCOUNT_HINT_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/**
 * Whether a browser's cookie string carries the hint.
 *
 * Parsed rather than pattern-matched across the whole string: `dtl_account=1`
 * must not be found inside some other cookie's value.
 */
export function hasAccountHint(cookieString: string | null | undefined): boolean {
  return String(cookieString ?? "")
    .split(";")
    .map((part) => part.trim())
    .some((part) => part === `${ACCOUNT_HINT_COOKIE}=1`);
}

export interface AccountLink {
  href: string;
  label: string;
}

/** What the header's account button should say and where it should go. */
export function accountLink(signedIn: boolean): AccountLink {
  return signedIn
    ? { href: "/account", label: "My Account" }
    : { href: "/account/login", label: "Login" };
}
