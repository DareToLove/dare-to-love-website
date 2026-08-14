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

/** Case and whitespace are not what the code is testing for. */
export function normalizeAccessCode(input: string | undefined | null): string {
  return (input ?? "").trim().toUpperCase();
}

export function isValidAccessCode(
  input: string | undefined | null,
  expected: string
): boolean {
  const want = normalizeAccessCode(expected);
  if (!want) return false;
  return normalizeAccessCode(input) === want;
}

/** The code this deployment accepts. */
export function lockInCode(env: NodeJS.ProcessEnv = process.env): string {
  return normalizeAccessCode(env.CAMP_LOCK_IN_CODE) || DEFAULT_LOCK_IN_CODE;
}
