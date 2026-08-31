/**
 * Routes whose content or URL carries private account/payment information.
 *
 * Every analytics tracker on the public site is held to this one list - the
 * heatmap recorder and Google Analytics both consult it - so a page added here
 * is hidden from all of them at once, and none of them can quietly disagree
 * about what counts as private.
 */
export function isAnalyticsSensitivePath(pathname: string): boolean {
  return (
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname === "/auth/email-link" ||
    pathname === "/register/confirmed" ||
    pathname.startsWith("/register/confirmed/")
  );
}
