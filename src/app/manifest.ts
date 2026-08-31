import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/seo";

/**
 * The web app manifest, which is what makes an "Add to Home Screen" shortcut
 * carry the club's mark and name instead of a screenshot and a URL. The theme
 * colour is --night from globals.css, the same navy as the site header, so the
 * phone's status bar matches the page rather than flashing white.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "DARE to LOVE",
    description:
      "Community sports for adults 50+ and families in Peel Region: pickleball, basketball and summer camps since 1999.",
    start_url: "/",
    display: "standalone",
    background_color: "#fffdf4",
    theme_color: "#131a30",
    icons: [
      { src: "/icon.png", sizes: "300x300", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
