"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * The current time, refreshed every `periodMs`, as a client-only value.
 *
 * Returns null on the server and on the first client render, so nothing
 * time-dependent is baked into cached HTML and hydration cannot mismatch -
 * callers render a static fallback until they have a real clock. Backed by
 * `useSyncExternalStore` rather than an effect that calls `setState`, which is
 * both the supported way to read a changing external value and what
 * `react-hooks/set-state-in-effect` wants.
 */
export function useNow(periodMs: number): Date | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const id = setInterval(onChange, periodMs);
      return () => clearInterval(id);
    },
    [periodMs]
  );
  // The snapshot is the period index, not the timestamp: it has to compare
  // equal between notifications or React re-renders in a loop.
  const tick = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / periodMs),
    () => null
  );
  return tick === null ? null : new Date();
}
