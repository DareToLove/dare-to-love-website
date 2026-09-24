"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

/**
 * The Cloudflare Turnstile widget. Put it inside the <form>: it writes its
 * token into a hidden `cf-turnstile-response` input there, which
 * verifyHuman() in src/lib/turnstile.ts checks on the server.
 *
 * Rendered explicitly rather than by Cloudflare's page scan, because App Router
 * navigation never reloads the page and the scan only runs once. A token is
 * single-use, so a form that stays on screen after a failed submit must give
 * this a new `key` to get a fresh one.
 *
 * Renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set.
 */
export function Turnstile() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(() => typeof window !== "undefined" && !!window.turnstile);

  useEffect(() => {
    if (!siteKey || !loaded || !box.current || !window.turnstile) return;
    const id = window.turnstile.render(box.current, {
      sitekey: siteKey,
      "refresh-expired": "auto",
      size: "flexible",
    });
    return () => window.turnstile?.remove(id);
  }, [siteKey, loaded]);

  if (!siteKey) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setLoaded(true)}
      />
      <div ref={box} className="min-h-[65px]" />
    </>
  );
}
