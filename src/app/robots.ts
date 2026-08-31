import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * What crawlers may read, and where the sitemap is.
 *
 * Deliberately short. The staff dashboard, the partner portal, the ambassador
 * pages, member accounts and registration receipts are all kept out of search
 * results by `X-Robots-Tag: noindex, nofollow` in next.config.ts, and the
 * comment there explains why that is the right tool: robots.txt is a public
 * file, so a Disallow line for /admin is an advertisement for /admin. Listing
 * them here would undo that on purpose, so this file must not grow those lines
 * back.
 *
 * /api is listed because there is nothing there for a crawler to read and no
 * secret in the path - the routes are named in the client bundle anyway.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
