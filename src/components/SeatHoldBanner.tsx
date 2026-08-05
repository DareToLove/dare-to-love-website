"use client";

import { useEffect, useState } from "react";
import { describeHold, holdPhase, secondsLeft } from "@/lib/holds";

/**
 * The countdown on a held spot.
 *
 * A plain red line rather than a boxed banner: it is a reassurance, not an
 * error, and a bordered panel at the top of a form reads as something having
 * gone wrong. Red only because it has to be noticed once, in passing.
 */
export function SeatHoldBanner({
  expiresAtMs,
  onExpired,
  onRecheck,
  rechecking,
}: {
  expiresAtMs: number | null;
  onExpired: () => void;
  onRecheck: () => void;
  rechecking: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Stops at the expiry rather than ticking forever: an abandoned tab would
  // otherwise re-render the whole form once a second for as long as it is open.
  useEffect(() => {
    if (expiresAtMs === null || Date.now() >= expiresAtMs) return;
    const t = setInterval(() => {
      const tick = Date.now();
      setNow(tick);
      if (tick >= expiresAtMs) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [expiresAtMs]);

  const phase = holdPhase(expiresAtMs, now);

  // Tells the form once, on the tick it happens, rather than on every render.
  useEffect(() => {
    if (phase === "expired") onExpired();
  }, [phase, onExpired]);

  if (expiresAtMs === null || phase === "none") return null;

  const left = secondsLeft(expiresAtMs, now);

  return (
    <div>
      {/* polite, not assertive: this updates every second, and an assertive
          region would have a screen reader interrupt itself sixty times a
          minute. */}
      <p aria-live="polite" className="text-lg font-bold text-brand">
        {describeHold(phase, left)}
      </p>
      {phase === "expired" && (
        <button
          type="button"
          onClick={onRecheck}
          disabled={rechecking}
          className="mt-3 min-h-12 border-2 border-ink px-5 text-lg font-bold hover:bg-court disabled:border-ink/30 disabled:text-ink/30"
        >
          {rechecking ? "Checking…" : "Check if it's still free"}
        </button>
      )}
    </div>
  );
}
