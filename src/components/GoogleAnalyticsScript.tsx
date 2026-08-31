"use client";

import Script from "next/script";
import { useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isAnalyticsSensitivePath } from "@/lib/analytics";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Google Analytics 4, on the public site only.
 *
 * Written against gtag.js directly rather than @next/third-parties so the same
 * guardrails the heatmap recorder already follows apply here too, in code that
 * can be read beside it: off unless NEXT_PUBLIC_GA_ID is set, off outside
 * production so local clicking never pollutes the property, and off on the
 * account, sign-in and confirmation routes, whose URLs carry a registration id
 * and whose contents are somebody's payment status.
 *
 * That last one takes two mechanisms, because a script tag cannot be recalled
 * once it has run:
 *
 *  1. Nothing is rendered on a sensitive route, so a visitor who lands
 *     directly on one never loads gtag.js at all.
 *  2. For a visitor who arrives from a public page - where the tag is already
 *     loaded and React removing the <script> element does not unload it -
 *     `window["ga-disable-<id>"]` is set, which is Google's own documented
 *     kill switch and suppresses every hit, ours and theirs.
 *
 * Page views are sent by hand with `send_page_view: false`, because App Router
 * navigations do not reload the document: the automatic view would fire once
 * for a whole visit. The manual events are the only ones this code controls.
 *
 * ONE PROPERTY SETTING GOES WITH THIS FILE. In GA4, Admin -> Data Streams ->
 * Enhanced measurement, turn OFF "Page changes based on browser history
 * events". It is on by default, it is a server-side setting no snippet can
 * override, and while it is on gtag fires its own view on every route change -
 * which both double-counts every page and can beat the kill switch above to a
 * sensitive URL by a few milliseconds. With it off, the only page views that
 * exist are the ones sent below, and the privacy policy's promise holds
 * exactly.
 */
export function GoogleAnalyticsScript() {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sensitive = isAnalyticsSensitivePath(pathname);
  const enabled = Boolean(gaId) && process.env.NODE_ENV === "production";

  // Layout effect, not effect: this has to be set before the browser paints
  // the new route, so a hit queued during the navigation is suppressed rather
  // than sent and regretted.
  useLayoutEffect(() => {
    if (!enabled || !gaId) return;
    (window as unknown as Record<string, boolean>)[`ga-disable-${gaId}`] = sensitive;
  }, [enabled, gaId, sensitive]);

  useLayoutEffect(() => {
    if (!enabled || sensitive) return;
    const query = searchParams.toString();
    // Queued through dataLayer rather than called through window.gtag: on the
    // first render the tag has not executed yet, and a call to a function that
    // is not there yet is a page view quietly lost. gtag.js drains whatever is
    // already in dataLayer when it loads.
    window.dataLayer = window.dataLayer ?? [];
    window.dataLayer.push([
      "event",
      "page_view",
      { page_path: query ? `${pathname}?${query}` : pathname },
    ]);
  }, [enabled, sensitive, pathname, searchParams]);

  if (!enabled || sensitive) return null;

  return (
    <>
      <Script
        id="ga-tag"
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
      />
      <Script id="ga-config" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', ${JSON.stringify(gaId)}, { send_page_view: false, anonymize_ip: true });`}
      </Script>
    </>
  );
}
