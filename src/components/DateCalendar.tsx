"use client";

import { useMemo, useState } from "react";
import { formatDateLong } from "@/lib/dates";
import { groupByMonth, monthGrid } from "@/lib/calendar";
import type { DateTile } from "./RegistrationForm";

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/**
 * Single-month calendar picker for drop-in nights, with arrows to move
 * between months. Only session dates are interactive; other days render
 * muted so the week shape reads like a familiar wall calendar. Selected
 * nights are recapped below with the game time so players know exactly
 * what they're locking in.
 */
export function DateCalendar({
  dates,
  selectedIds,
  onToggle,
  timeLabel,
}: {
  dates: DateTile[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  timeLabel: string;
}) {
  const byDate = useMemo(() => new Map(dates.map((t) => [t.date, t])), [dates]);
  const months = useMemo(() => groupByMonth(dates.map((d) => d.date)), [dates]);
  // Open on the first month that still has a night to book.
  const [monthIdx, setMonthIdx] = useState(() => {
    const i = months.findIndex((m) =>
      [...m.dates.values()].some((iso) => byDate.get(iso)?.available)
    );
    return i === -1 ? 0 : i;
  });
  const m = months[monthIdx];
  if (!m) return null;

  const { firstWeekday, daysInMonth } = monthGrid(m.year, m.month);
  const selectedTiles = dates
    .filter((d) => selectedIds.includes(d.id))
    .sort((a, b) => a.date.localeCompare(b.date));

  const arrowCls =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-white text-2xl font-bold hover:bg-court disabled:border-ink/30 disabled:text-ink/30 disabled:hover:bg-white";

  return (
    <div className="max-w-md">
      <div className="mb-2 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMonthIdx((i) => i - 1)}
          disabled={monthIdx === 0}
          aria-label="Previous month"
          className={arrowCls}
        >
          ‹
        </button>
        <p aria-live="polite" className="text-lg font-bold">{m.label}</p>
        <button
          type="button"
          onClick={() => setMonthIdx((i) => i + 1)}
          disabled={monthIdx === months.length - 1}
          aria-label="Next month"
          className={arrowCls}
        >
          ›
        </button>
      </div>

      <div role="group" aria-label={m.label} className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((w) => (
          <span key={w} aria-hidden="true" className="text-sm font-bold text-ink/70">
            {w}
          </span>
        ))}
        {Array.from({ length: firstWeekday }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const iso = m.dates.get(day);
          const tile = iso ? byDate.get(iso) : undefined;
          if (!tile) {
            return (
              <span key={day} className="flex min-h-11 items-center justify-center text-base text-ink/30">
                {day}
              </span>
            );
          }
          const selected = selectedIds.includes(tile.id);
          const label =
            `${formatDateLong(tile.date)}, ${tile.timeLabel ?? timeLabel}` +
            (tile.dinkAndDash ? ", Dink & Dash tournament night" : "") +
            (!tile.available
              ? tile.unavailableReason === "cancelled"
                ? `, cancelled${tile.cancelReason ? ` - ${tile.cancelReason}` : ""}`
                : ", full"
              : tile.spotsLeft <= 5
                ? `, ${tile.spotsLeft} spots left`
                : "");
          return (
            <button
              key={day}
              type="button"
              disabled={!tile.available}
              aria-pressed={selected}
              aria-label={label}
              title={label}
              onClick={() => onToggle(tile.id)}
              className={`flex min-h-11 flex-col items-center justify-center rounded-md border-2 text-base font-bold leading-tight ${
                !tile.available
                  ? "border-ink/30 text-ink/40 line-through"
                  : selected
                    ? "border-brand bg-brand text-white"
                    : "border-ink bg-white hover:bg-court"
              }`}
            >
              {day}
              {/* Never the only signal: the day's aria-label and the recap
                  below both name the tournament in words. */}
              {tile.dinkAndDash && (
                <span
                  aria-hidden="true"
                  className={`mt-0.5 inline-block h-1.5 w-1.5 rounded-full ${
                    selected ? "bg-white" : "bg-sun"
                  }`}
                />
              )}
              {tile.available && tile.spotsLeft <= 5 && (
                <span className="text-[0.6875rem] font-normal">{tile.spotsLeft} left</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-base">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-5 w-5 rounded-md border-2 border-ink bg-white" /> Available
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-5 w-5 rounded-md border-2 border-brand bg-brand" /> Selected
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-5 w-5 rounded-md border-2 border-ink/30" /> Full or cancelled
        </span>
        {dates.some((d) => d.dinkAndDash) && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-sun" /> Dink &amp; Dash night
          </span>
        )}
      </div>

      {selectedTiles.length > 0 && (
        <div className="mt-5" aria-live="polite">
          <p className="text-lg font-bold">You&rsquo;re locking in:</p>
          <ul className="mt-2 space-y-2">
            {selectedTiles.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onToggle(t.id)}
                  title="Tap to remove"
                  className="flex w-full items-center justify-between gap-3 rounded-md border-2 border-ink bg-brand-tint px-4 py-2 text-left text-lg hover:bg-court"
                >
                  <span>
                    <strong>{formatDateLong(t.date)}</strong> · {t.timeLabel ?? timeLabel}
                    {t.dinkAndDash && (
                      <span className="rounded-full ml-2 whitespace-nowrap border-2 border-ink bg-sun px-2 py-0.5 text-base font-bold">
                        Dink &amp; Dash
                      </span>
                    )}
                  </span>
                  <span aria-hidden="true" className="text-xl font-bold">×</span>
                  <span className="sr-only">Remove {formatDateLong(t.date)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
