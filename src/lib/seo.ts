/**
 * The facts the search engines and social cards are told about the club, in
 * one place.
 *
 * Everything here is either verifiable from the club's own material or derived
 * from it. Nothing is invented: the club runs out of school gyms and has no
 * public street address, so the postal address carries city, region and country
 * only. A fabricated street on a LocalBusiness record is worse than an absent
 * one - Google reconciles it against Maps, and a mismatch costs the listing.
 */

import { CORE_KEYWORDS, keywordsFor } from "./seo-keywords";

/** The deployed origin. Mirrors the value the root layout uses for metadataBase. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://daretolovesports.ca";

export const SITE_NAME = "DARE to LOVE Sports Club";

/** The club's own inbox. Resend sends as notify@ and routes replies here. */
export const CLUB_EMAIL = "daretolovesportsclub@yahoo.com";

/** Receives text messages only - the club does not answer voice calls on it. */
export const CLUB_SMS = "416-712-9992";
export const CLUB_SMS_E164 = "+14167129992";

/**
 * What the club commits to in writing, chosen by the club rather than by this
 * file. It appears on the contact page, the thank-you page and beside the
 * contact form, so it lives here and is written once - three copies would
 * eventually promise three different things.
 */
export const RESPONSE_TIME = "1-2 business days";

/** Founded 1999, per the club's own copy on the home page and footer. */
export const FOUNDED_YEAR = "1999";

export const CITIES = ["Mississauga", "Brampton", "Bolton"] as const;

export const SOCIAL_URLS = [
  "https://www.facebook.com/daretolovesports/",
  "https://www.instagram.com/daretolovesportsclub/",
  "https://www.youtube.com/@DAREtoLOVESportsFaithOverFear",
] as const;

/** Absolute URL for a site-relative path. Social crawlers reject relative ones. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

export interface JsonLdNode {
  "@context"?: string;
  "@type": string;
  [key: string]: unknown;
}

/**
 * The club as a schema.org SportsClub - a LocalBusiness subtype, which is what
 * a community club actually is, and more specific than plain LocalBusiness
 * without giving up any of its properties.
 *
 * `telephone` is the club's text line. It is published because a person
 * searching wants a way to reach the club, and the page it appears beside says
 * plainly that the number takes text only.
 */
export function clubSchema(): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "SportsClub",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/logo.png"),
    image: absoluteUrl("/og/home.jpg"),
    description:
      "Community sports for adults 50+ and families in Peel Region: pickleball, basketball and summer camps, running since 1999.",
    foundingDate: FOUNDED_YEAR,
    email: CLUB_EMAIL,
    telephone: CLUB_SMS_E164,
    parentOrganization: { "@type": "Organization", name: "Corporate Sports Inc." },
    address: {
      "@type": "PostalAddress",
      addressLocality: "Mississauga",
      addressRegion: "ON",
      addressCountry: "CA",
    },
    areaServed: CITIES.map((city) => ({
      "@type": "City",
      name: city,
      containedInPlace: { "@type": "AdministrativeArea", name: "Peel Region, Ontario" },
    })),
    sport: ["Pickleball", "Basketball"],
    knowsAbout: [
      "Pickleball",
      "Indoor pickleball",
      "Drop-in pickleball",
      "Pickleball lessons",
      "Youth basketball",
      "Adult recreational sports",
      "Active living for adults 50+",
      "Summer camps",
    ],
    keywords: CORE_KEYWORDS.join(", "),
    sameAs: [...SOCIAL_URLS],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: CLUB_EMAIL,
      telephone: CLUB_SMS_E164,
      areaServed: "CA",
      availableLanguage: "English",
    },
  };
}

/**
 * One structured-data graph as the text that goes inside a script element.
 *
 * Every `<` becomes the six-character escape sequence that JSON.parse reads
 * back as `<`, so a value containing `</script>` cannot close the element it
 * is sitting in. Nothing reaching this function is visitor-supplied today; the
 * day a member's or venue's name lands in a graph, it will be, and the escape
 * has to already be here rather than be remembered then.
 *
 * The doubled backslash in the replacement is the whole point: written with
 * one, the literal *is* the character `<` and the call replaces `<` with
 * itself. A test guards it because the difference is invisible at a glance.
 */
export function serializeJsonLd(data: JsonLdNode | JsonLdNode[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export interface Crumb {
  name: string;
  /** Site-relative path. The last crumb is the current page. */
  href: string;
}

/**
 * BreadcrumbList for a trail that already starts at Home. Positions are
 * 1-based and every item needs an absolute URL, including the current page -
 * Google drops the whole list when one item is relative.
 */
export function breadcrumbSchema(crumbs: Crumb[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.href),
    })),
  };
}

export interface FaqEntry {
  question: string;
  answer: string;
}

/** FAQPage, for the question-and-answer pairs shown on the page it describes. */
export function faqSchema(entries: FaqEntry[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };
}

export interface PageMetaInput {
  title: string;
  description: string;
  /** Site-relative path, used as the canonical and the og:url. */
  path: string;
  /** Site-relative path to a 1200x630 image. Falls back to the club's card. */
  image?: string;
  imageAlt?: string;
  /** Phrases beyond the page's entry in PAGE_KEYWORDS (src/lib/seo-keywords.ts). */
  keywords?: string[];
}

/**
 * One page's title, description and social card.
 *
 * The title carries the club name so a shared link and a search result both
 * say whose page it is; the argument is the page's own part only, so no caller
 * has to repeat the suffix and none of them can drift from it.
 */
export function pageMetadata(input: PageMetaInput) {
  const title = `${input.title} | ${SITE_NAME}`;
  const image = input.image ?? "/og/home.jpg";
  const alt = input.imageAlt ?? SITE_NAME;
  return {
    title,
    description: input.description,
    keywords: keywordsFor(input.path, input.keywords),
    alternates: { canonical: input.path },
    openGraph: {
      type: "website" as const,
      siteName: SITE_NAME,
      title,
      description: input.description,
      url: input.path,
      images: [{ url: image, width: 1200, height: 630, alt }],
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description: input.description,
      images: [image],
    },
  };
}
