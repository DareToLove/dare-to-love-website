/**
 * Whether the sticky mobile call to action belongs on a page.
 *
 * It is hidden wherever it would compete with the page's own primary action or
 * sit on top of one. A bar pinned over the bottom of a form is the classic way
 * to cover a submit button on a short phone screen, and this audience is the
 * least likely to work out that they need to scroll a fixed element out of the
 * way - so registration, the account pages and every form page opt out.
 */
export function showsStickyCta(pathname: string): boolean {
  const hidden = [
    "/register",
    "/account",
    "/auth",
    "/contact",
    "/thank-you",
    "/volunteer",
    "/partners/join",
    "/lock-it-in",
  ];
  return !hidden.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}
