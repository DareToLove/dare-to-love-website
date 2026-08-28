const PRODUCTION_SITE_ORIGIN = "https://daretolovesports.ca";
const LOCAL_SITE_ORIGIN = "http://localhost:3000";

/**
 * A safe public origin for links sent by third parties.
 *
 * Rejecting localhost in production prevents a forgotten example value from
 * putting unusable localhost links into real customer email. Paths, queries,
 * credentials, and fragments are intentionally discarded.
 */
export function publicSiteOrigin(
  configured: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
  environment: string | undefined = process.env.NODE_ENV
): string {
  const fallback = environment === "production" ? PRODUCTION_SITE_ORIGIN : LOCAL_SITE_ORIGIN;
  if (!configured?.trim()) return fallback;

  try {
    const url = new URL(configured.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return fallback;
    if (environment === "production") {
      const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1";
      if (loopback || url.protocol !== "https:") return PRODUCTION_SITE_ORIGIN;
    }
    return url.origin;
  } catch {
    return fallback;
  }
}

/** Supabase's fallback email-link destination; player sign-in itself uses a code. */
export function playerEmailLinkRedirectUrl(): string {
  return `${publicSiteOrigin()}/auth/email-link`;
}
