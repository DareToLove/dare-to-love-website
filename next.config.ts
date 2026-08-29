import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Release checks use a separate output directory so they cannot corrupt, or
  // be corrupted by, a developer who already has `next dev` running.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    // Hero photography is served at quality 90. Next only honours qualities
    // listed here; anything else falls back to 75 and logs a warning.
    qualities: [75, 90],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // includeSubDomains, because the club's own subdomains are all served
          // by Vercel over HTTPS. Deliberately not "preload": that ships the
          // domain in a list baked into browsers and is slow and awkward to
          // undo, which is the wrong trade for a site this size.
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self), browsing-topics=()",
          },
        ],
      },
      {
        // Staff, partner, player and ambassador areas. The auth check in
        // requireRole() is the actual control - this only keeps the pages out
        // of search results, which matters because /admin/login is unlisted
        // rather than secret. /account is here for the same reason: it is a
        // player's own booking history, and the sign-in door in front of it has
        // nothing to gain from being indexed. /ambassador carries a group's
        // sign-up link on its page, which is a secret worth keeping out of an
        // index even though the door in front of it is shut.
        //
        // A header rather than a robots.txt Disallow line: robots.txt is public,
        // so listing the paths there would advertise the very URLs it is asking
        // crawlers to skip.
        source: "/:prefix(admin|vendor|account|ambassador)/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // Receipt URLs contain a bearer token. Keep it out of referrers, shared
        // caches, search indexes and browser back/forward caches.
        source: "/register/confirmed/:token",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

export default nextConfig;
