"use client";

import { useLayoutEffect } from "react";

/**
 * Supabase's legacy magic-link response can put access tokens in the fragment.
 * This app deliberately uses server-managed, httpOnly sessions instead, so
 * discard the provider's fragment and raw error query before either can linger
 * in browser history.
 */
export function ClearAuthFragment() {
  useLayoutEffect(() => {
    if (window.location.hash || window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  return null;
}
