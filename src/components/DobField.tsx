"use client";

import { useState } from "react";
import { MONTH_NAMES, dobEntryError } from "@/lib/dob";

const pad = (n: number) => String(n).padStart(2, "0");

/** Today in the browser's timezone, YYYY-MM-DD. */
function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
}

/**
 * Birth date as a named month plus a typed day and year.
 *
 * Not a native date input: its picker opens on today, so reaching 1958 means
 * scrolling back through six decades. Not three dropdowns either, which is what
 * this used to be - a 97-option year list opens as a wheel on a phone, and a
 * <select> cannot be autofilled from a saved profile. Typed boxes carrying
 * `autocomplete="bday-*"` can, which for most people turns the field into no
 * work at all. The month stays a list because a named month is unambiguous
 * where "03/04" is not.
 *
 * Deliberately no auto-advance between boxes: it steals the caret mid-correction
 * and breaks backspace, and every design system that has tested it says so.
 *
 * Emits YYYY-MM-DD once all three make a real date, and "" until then.
 */
export function DobField({
  value,
  onChange,
  labelCls,
  inputCls,
}: {
  value: string;
  onChange: (dob: string) => void;
  labelCls: string;
  inputCls: string;
}) {
  const [year, setYear] = useState(() => value.slice(0, 4));
  const [month, setMonth] = useState(() => value.slice(5, 7));
  const [day, setDay] = useState(() => value.slice(8, 10));
  // Errors wait for the player to leave the field. Flagging "use 4 digits" at
  // the "19" of 1962 is nagging, not help.
  const [showError, setShowError] = useState(false);

  const today = localToday();

  function emit(m: string, d: string, y: string) {
    setMonth(m);
    setDay(d);
    setYear(y);
    // The day is left exactly as typed even when the month cannot hold it: the
    // message below explains it, where silently blanking the box reads as the
    // form eating what was entered.
    const complete = m && d && y && !dobEntryError(m, d, y, today);
    onChange(complete ? `${y}-${m}-${pad(Number(d))}` : "");
  }

  const digits = (s: string, max: number) => s.replace(/\D/g, "").slice(0, max);

  const error = showError ? dobEntryError(month, day, year, today) : null;
  const subLabelCls = "mt-1 block text-base text-ink/70";

  return (
    <fieldset
      className="sm:col-span-2"
      // One blur handler for the group: moving between the three boxes is still
      // "in the field", so the error only appears once focus has truly left.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShowError(true);
      }}
    >
      <legend className={labelCls}>Date of birth</legend>
      <p className="mb-2 text-base text-ink/70">For example, March 4 1962.</p>
      <div className="grid grid-cols-[1.6fr_0.7fr_1fr] gap-2">
        <div>
          <select
            id="dob-month"
            className={`${inputCls} min-w-0`}
            value={month}
            autoComplete="bday-month"
            aria-describedby="dob-message"
            onChange={(e) => emit(e.target.value, day, year)}
          >
            <option value="">Month</option>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={pad(i + 1)}>
                {name}
              </option>
            ))}
          </select>
          <label htmlFor="dob-month" className={subLabelCls}>Month</label>
        </div>
        <div>
          <input
            id="dob-day"
            className={`${inputCls} min-w-0`}
            value={day}
            inputMode="numeric"
            maxLength={2}
            autoComplete="bday-day"
            aria-describedby="dob-message"
            onChange={(e) => emit(month, digits(e.target.value, 2), year)}
          />
          <label htmlFor="dob-day" className={subLabelCls}>Day</label>
        </div>
        <div>
          <input
            id="dob-year"
            className={`${inputCls} min-w-0`}
            value={year}
            inputMode="numeric"
            maxLength={4}
            autoComplete="bday-year"
            aria-describedby="dob-message"
            onChange={(e) => emit(month, day, digits(e.target.value, 4))}
          />
          <label htmlFor="dob-year" className={subLabelCls}>Year</label>
        </div>
      </div>
      {/* aria-live rather than role="alert": the Next route announcer is also an
          alert, and an e2e getByRole("alert") would match both. */}
      <p
        id="dob-message"
        aria-live="polite"
        className={`mt-2 text-base ${error ? "font-bold text-brand" : "text-ink/70"}`}
      >
        {error ?? "We use this for your age group, and to wish you a happy birthday."}
      </p>
    </fieldset>
  );
}
