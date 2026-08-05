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
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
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
