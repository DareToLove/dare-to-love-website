// ─── SIDELINED 2026-08-19 ───────────────────────────────────────────────────
// Part of the "Lock It In!" 2027 camp promotion, which ended Saturday,
// August 15 2026 at 11:00 am. Its only consumer, /lock-it-in, now returns
// notFound(); see the notice at the top of app/(public)/lock-it-in/page.tsx for
// how to bring the whole thing back. Kept as-is, with its tests still running,
// so the countdown clock survives intact until then.
// ────────────────────────────────────────────────────────────────────────────

"use client";

import { countdownParts, isLockInOpen, type Countdown } from "@/lib/camp-2027";
import { useNow } from "@/lib/useNow";

const pad = (n: number) => String(n).padStart(2, "0");

const UNITS: { key: keyof Countdown; label: string }[] = [
  { key: "hours", label: "hours" },
  { key: "minutes", label: "min" },
  { key: "seconds", label: "sec" },
];

/**
 * Ticker on the 48-hour camp special.
 *
 * The page is rendered on the server, which knows the deadline but not the
 * visitor's clock, so the first paint is the deadline in words and the digits
 * only appear once the browser has a real `now`. That also keeps the window
 * from flipping to "closed" in a cached HTML response - the client re-checks
 * every second and swaps the banner the moment 11:00 am passes, even for
 * someone who left the tab open overnight.
 */
export function LockInCountdown({ deadlineLabel }: { deadlineLabel: string }) {
  const now = useNow(1000);

  if (!now) {
    return (
      <p className="font-display text-2xl uppercase leading-tight sm:text-3xl">
        Ends {deadlineLabel}
      </p>
    );
  }

  if (!isLockInOpen(now)) {
    return (
      <div>
        <p className="font-display text-2xl uppercase leading-tight sm:text-3xl">
          The 48-hour special has ended
        </p>
        <p className="mt-2 text-lg">
          It closed {deadlineLabel}. The regular 2027 rates below now apply. Messages are answered
          the week of August 17, 2026.
        </p>
      </div>
    );
  }

  const parts = countdownParts(now);
  return (
    <div>
      <p className="eyebrow">Time left to lock in</p>
      <div className="mt-2 flex items-end gap-3" aria-hidden="true">
        {UNITS.map(({ key, label }) => (
          <div key={key} className="text-center">
            <span className="block rounded-xl border-2 border-ink bg-white px-3 py-2 font-display text-4xl tabular-nums leading-none sm:text-5xl">
              {pad(parts[key])}
            </span>
            <span className="mt-1 block text-sm font-bold uppercase tracking-wide">{label}</span>
          </div>
        ))}
      </div>
      {/* The boxed digits read as three loose numbers to a screen reader. Not a
          live region on purpose - announcing it once a second is unusable. */}
      <p className="sr-only">
        {parts.hours} hours, {parts.minutes} minutes and {parts.seconds} seconds left. The special
        ends {deadlineLabel}.
      </p>
      <p className="mt-3 text-lg font-bold">Ends {deadlineLabel}</p>
    </div>
  );
}
