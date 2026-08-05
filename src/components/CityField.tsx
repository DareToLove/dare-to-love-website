"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { searchCities } from "@/lib/city";

/**
 * City with type-ahead suggestions.
 *
 * Replaces the postal code question: it answers the same "which areas should we
 * open courts in next" without asking anyone to type where they live to six
 * characters of precision.
 *
 * The suggestions never gate the answer - whatever is typed is what gets stored,
 * so a hamlet missing from the bundled list cannot cost the club a registration.
 * Suggestions carry their province because several Canadian names repeat, and
 * "Milton" alone would quietly file a Nova Scotian under Peel.
 */
export function CityField({
  value,
  onChange,
  labelCls,
  inputCls,
}: {
  value: string;
  onChange: (city: string) => void;
  labelCls: string;
  inputCls: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => searchCities(value), [value]);
  // A suggestion that repeats what is already typed is noise, not help.
  const suggestions = matches.length === 1 && matches[0] === value ? [] : matches;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function choose(i: number) {
    onChange(suggestions[i]);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || suggestions.length === 0) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(i + 1, suggestions.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(i - 1, -1));
        break;
      case "Enter":
        // Only steals the Enter key when a suggestion is actually highlighted,
        // so someone who typed their own answer can still submit the form.
        if (active >= 0) {
          e.preventDefault();
          choose(active);
        }
        break;
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  const listId = "city-suggestions";

  return (
    <div ref={wrapRef}>
      <label htmlFor="city" className={labelCls}>
        City <span className="font-normal text-ink/60">(optional)</span>
      </label>
      <input
        id="city"
        className={inputCls}
        value={value}
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `city-option-${active}` : undefined}
        autoComplete="address-level2"
        placeholder="Mississauga"
        aria-describedby="city-why"
        onChange={(e) => {
          onChange(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {open && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="City suggestions"
          className="mt-2 rounded-xl border-2 border-ink bg-white"
        >
          {suggestions.map((label, i) => (
            <li
              key={label}
              id={`city-option-${i}`}
              role="option"
              aria-selected={label === value}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={`min-h-12 cursor-pointer px-4 py-3 text-lg ${i === active ? "bg-court" : ""}`}
            >
              {label}
            </li>
          ))}
        </ul>
      )}
      <p id="city-why" className="mt-1 text-base text-ink/70">
        Helps us see which areas to open courts in next. We never ask for your street
        address.
      </p>
    </div>
  );
}
