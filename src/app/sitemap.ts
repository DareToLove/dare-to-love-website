import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * The public pages, by hand rather than by directory scan.
 *
 * Several routes under (public) exist as files but deliberately answer with
 * notFound() - summer camp, the Lock It In offer, the partner pages - each with
 * a comment at the top of the file saying why and how to bring it back. A
 * sitemap generated from the filesystem would list all of them and hand Google
 * a set of soft 404s, so the list is written out and a page joins it when it is
 * switched back on.
 *
 * Left out on purpose: /register/* (its content is a session's own page and it
 * changes with the season), /account and /auth (private, and noindex by header
 * in next.config.ts), and /thank-you (it only means anything to someone who
 * just sent the form, and carries its own noindex).
 */
const ROUTES: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/pickleball", changeFrequency: "weekly", priority: 0.9 },
  { path: "/pickleball/schedule", changeFrequency: "weekly", priority: 0.9 },
  { path: "/basketball", changeFrequency: "monthly", priority: 0.8 },
  { path: "/events", changeFrequency: "weekly", priority: 0.8 },
  { path: "/lessons", changeFrequency: "monthly", priority: 0.8 },
  { path: "/shop", changeFrequency: "weekly", priority: 0.5 },
  { path: "/coaches", changeFrequency: "weekly", priority: 0.7 },
  { path: "/free-drop-in", changeFrequency: "monthly", priority: 0.6 },
  { path: "/coaches/apply", changeFrequency: "yearly", priority: 0.4 },
  { path: "/group-booking", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
  { path: "/who-we-are", changeFrequency: "yearly", priority: 0.6 },
  { path: "/lead-the-way", changeFrequency: "yearly", priority: 0.5 },
  { path: "/volunteer", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.7 },
  { path: "/policies", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ROUTES.map((route) => ({
    url: new URL(route.path, SITE_URL).toString(),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
