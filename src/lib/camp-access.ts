// ─── SIDELINED 2026-08-19 ───────────────────────────────────────────────────
// Part of the "Lock It In!" 2027 camp promotion, which ended Saturday,
// August 15 2026 at 11:00 am. Its only consumer, /lock-it-in, now returns
// notFound(); see the notice at the top of app/(public)/lock-it-in/page.tsx for
// how to bring the whole thing back. Kept as-is, with its tests still running,
// so the access-code gate survives intact until then.
// ────────────────────────────────────────────────────────────────────────────

/**
 * Access code on the 2027 camp lock-in page.
 *
 * The offer is for returning St. Raymond families, so the page is unlisted and
 * asks for a code before showing rates. This is a doorway, not a security
 * boundary - nothing behind it is private or personal, and the code travels in
 * a link families forward to each other. Anything that actually needs
 * protecting must not be put on this page.
 */

/** The code baked in when `CAMP_LOCK_IN_CODE` is unset, so the link can never
 * go dead mid-promotion because an environment variable was missed. */
export const DEFAULT_LOCK_IN_CODE = "DTL2027";

type AccessCodeInput = string | readonly string[] | undefined | null;

/** Case and whitespace are not what the code is testing for. */
export function normalizeAccessCode(input: AccessCodeInput): string {
  // Repeated query parameters arrive from Next.js as an array. Treat them as
  // invalid instead of selecting one value or attempting to call trim on it.
  return typeof input === "string" ? input.trim().toUpperCase() : "";
}

export function isValidAccessCode(
  input: AccessCodeInput,
  expected: string
): boolean {
  const want = normalizeAccessCode(expected);
  if (!want) return false;
  return normalizeAccessCode(input) === want;
}

/**
 * The code this deployment accepts. `Partial` on purpose: the only thing
 * read here is one variable, and demanding a whole ProcessEnv makes a caller
 * that passes just that variable a type error.
 */
export function lockInCode(env: Partial<NodeJS.ProcessEnv> = process.env): string {
  return normalizeAccessCode(env.CAMP_LOCK_IN_CODE) || DEFAULT_LOCK_IN_CODE;
}
