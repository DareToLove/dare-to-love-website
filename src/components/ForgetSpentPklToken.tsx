"use client";

import { useEffect } from "react";

/**
 * Takes the spent `pklToken` off the address bar once the page has rendered.
 *
 * The token is worth exactly one exchange, and the server has already made it
 * by the time this runs. Leaving it on the URL means a refresh, a back-forward,
 * or a link the player forwards to themselves tries to spend it again - and the
 * second attempt is answered with "that PKLball+ link had already been used",
 * which is alarming, unfixable by the player, and untrue about anything they
 * did wrong.
 *
 * replaceState rather than a redirect: the details are already on the page, and
 * a redirect would throw them away to tidy a query string. Nothing else about
 * the URL is touched, so an ambassador link or a gate token still survives a
 * refresh.
 */
export function ForgetSpentPklToken() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("pklToken")) return;
    url.searchParams.delete("pklToken");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return null;
}
