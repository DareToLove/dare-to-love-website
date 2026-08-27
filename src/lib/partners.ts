/**
 * What the public Partners page shows, decided outside the component.
 *
 * The page has two very different sources. Approved vendors come out of
 * `dtl_vendors`, where a business typed its own details into the partner
 * portal. Named sponsors - the ones the club negotiated by hand and owes us
 * artwork for - do not live in any table and are listed here.
 */

/**
 * A sponsor the club named to us directly, whose logo we are still waiting on.
 *
 * TODO(club): drop the artwork into `public/images/partners/` and set `logo` to
 * its path (and `href` if they want the tile to link out). Nothing else needs
 * touching - a slot with no logo is not rendered, so the page is correct both
 * before and after each file arrives, and the two below can land on different
 * days without an interim state that looks broken.
 *
 * Logos are drawn on a white tile at a fixed height, so a transparent PNG or an
 * SVG works best; anything with its own background will read as a box.
 */
export interface NamedSponsor {
  /** Used as the image's alt text, so it must be the business's real name. */
  name: string;
  /** Path under `public/`, or null while the club still owes us the file. */
  logo: string | null;
  /** Where the tile links, if anywhere. */
  href: string | null;
}

/**
 * The sponsors the club has told us about but not yet sent logos for.
 *
 * Deliberately not seeded into `dtl_vendors`: these businesses never applied
 * through the portal, have no sign-in, and must not appear in the partner
 * portal's own lists or in the admin approval queue as though they had.
 */
export const NAMED_SPONSORS: NamedSponsor[] = [
  { name: "FCPC", logo: null, href: null },
  { name: "Domino's Pizza Empire", logo: null, href: null },
];

/**
 * Only the sponsors we can actually draw. A name with no artwork is left off
 * rather than rendered as a text placeholder - a sponsor tile that says
 * "logo coming" reads as an unfinished website, not as a thank-you.
 */
export function sponsorsWithLogos(list: readonly NamedSponsor[] = NAMED_SPONSORS): NamedSponsor[] {
  return list.filter((s) => Boolean(s.logo && s.logo.trim()));
}

/**
 * A partner's website as an href we are willing to put in a public page.
 *
 * Vendors type this themselves, and rows predating the portal's validation (or
 * entered by staff) can hold anything at all - a bare `example.com`, or a
 * `javascript:` URL that would run in a visitor's browser on click. Returns
 * null for anything that is not plain http(s), so the link is dropped rather
 * than rendered dangerously.
 */
export function partnerWebsiteHref(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  // A bare domain is what most people type; assume https rather than losing it.
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.toString();
}

/** How a partner's website reads as link text: the host, without the `www.`. */
export function partnerWebsiteLabel(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}
