/** Routes whose content or URL carries private account/payment information. */
export function isClaritySensitivePath(pathname: string): boolean {
  return (
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname === "/auth/email-link" ||
    pathname === "/register/confirmed" ||
    pathname.startsWith("/register/confirmed/")
  );
}
