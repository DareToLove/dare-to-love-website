"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A small "?" that explains the thing beside it.
 *
 * Opened by a tap or click rather than by hover: most of the club's players
 * are on a phone, where there is no hover, and a tip that vanishes as the
 * pointer drifts is hard going for the 50+ audience this site is written for.
 * Escape, a second tap, or a tap anywhere else closes it. The button is a full
 * 44px touch target even though the visible circle is small.
 *
 * The bubble lines up with the nearest box marked `relative`, not with the "?"
 * itself: the "?" can sit anywhere along a line of text, and a bubble hung off
 * it ran past the edge of the screen on a phone. Put `relative` on the box the
 * tip explains.
 */
export function InfoTip({
  label,
  children,
  side = "below",
}: {
  /** What the tip is about, read to screen readers as "About <label>". */
  label: string;
  children: ReactNode;
  /** Open upward inside a box that clips what overflows its bottom edge. */
  side?: "above" | "below";
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <span ref={ref} className="-my-3 inline-flex align-middle">
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-current font-nav text-sm font-bold normal-case"
        >
          ?
        </span>
      </button>
      {/* Always in the page, so aria-controls names something real. */}
      <span
        id={id}
        className={`absolute z-30 ${open ? "block" : "hidden"} left-4 w-72 max-w-[calc(100%-2rem)] rounded-xl border-2 border-ink bg-white p-4 text-left text-base font-normal normal-case tracking-normal text-ink shadow-lg ${side === "above" ? "bottom-full mb-1" : "top-full mt-1"}`}
      >
        {children}
      </span>
    </span>
  );
}
