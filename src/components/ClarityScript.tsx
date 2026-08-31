"use client";

import Script from "next/script";
import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { isAnalyticsSensitivePath } from "@/lib/analytics";

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

/**
 * Microsoft Clarity: click and scroll heatmaps, session replay, and rage-click
 * detection for the public site.
 *
 * Deliberately scoped to the public layout, never the admin or partner portal -
 * those pages show members' names, phone numbers, and payment status, and none
 * of that belongs in a replay.
 *
 * Off unless NEXT_PUBLIC_CLARITY_PROJECT_ID is set, and off outside production,
 * so local clicking around never pollutes the real data.
 *
 * Fields people type are masked: Clarity masks input values by default, and the
 * registration and partner forms carry data-clarity-mask as a second line of
 * defence. Anything that changes those forms should keep that attribute.
 */
export function ClarityScript() {
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
  const pathname = usePathname();
  const sensitive = isAnalyticsSensitivePath(pathname);

  useLayoutEffect(() => {
    if (sensitive && typeof window.clarity === "function") {
      // Microsoft documents this call as clearing Clarity cookies, ending the
      // current session, and preventing further tracking. It covers a client
      // navigation from a tracked public page into a private route.
      window.clarity("consent", false);
    }
  }, [sensitive]);

  if (!projectId || process.env.NODE_ENV !== "production" || sensitive) return null;

  return (
    <Script id="ms-clarity" strategy="afterInteractive">
      {`(function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
      })(window, document, "clarity", "script", ${JSON.stringify(projectId)});`}
    </Script>
  );
}
