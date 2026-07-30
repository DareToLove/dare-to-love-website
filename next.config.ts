import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Hero photography is served at quality 90. Next only honours qualities
    // listed here; anything else falls back to 75 and logs a warning.
    qualities: [75, 90],
  },
};

export default nextConfig;
