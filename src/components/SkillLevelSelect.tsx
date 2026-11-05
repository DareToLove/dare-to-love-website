"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { SKILL_LEVELS } from "@/lib/db/types";
import { SKILL_LEVEL_DEFINITIONS } from "@/lib/skill-levels";

/**
 * Skill level picker that explains the levels while you are choosing one.
 *
 * A native <select> can only show its labels, so "Novice (3.0 - 3.25)" had to be
 * decoded from a separate collapsed panel further down the page - and picking
 * the wrong band is the club's most common complaint. Here the level under the
 * cursor, or under the arrow keys, writes its description into a panel pinned to
 * the bottom of the list.
 *
 * Hover cannot be the only way in: a good share of players register on a phone,
 * which has no hover at all. The same state drives keyboard focus, and once a
 * level is chosen its description stays visible under the closed field, so the
 * touch path ends up somewhere useful too.
 *
 * Focus stays on the trigger the whole time and the active option is announced
 * through aria-activedescendant - the standard combobox arrangement, and the one
 * that lets the mouse and the keyboard share a single "active" idea.
 */
export function SkillLevelSelect({
  value,
  onChange,
  inputCls,
  options = SKILL_LEVELS,
}: {
  value: string;
  onChange: (level: string) => void;
  inputCls: string;
  /** The levels this night takes - see skillLevelsForBand(). Every level by default. */
  options?: readonly (typeof SKILL_LEVELS)[number][];
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selectedIndex = options.indexOf(value as (typeof SKILL_LEVELS)[number]);

  // A click anywhere else is a dismissal. Focus never leaves the trigger while
  // the list is open, so a blur handler alone would not catch it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function openList() {
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function choose(i: number) {
    onChange(options[i]);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(i + 1, options.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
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

  const activeDescription = SKILL_LEVEL_DEFINITIONS[options[active]];

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        id="skillLevel"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="skill-level-list"
        aria-activedescendant={open ? `skill-level-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`${inputCls} flex items-center justify-between gap-2 text-left`}
      >
        <span className={value ? "" : "text-ink/70"}>{value || "Choose…"}</span>
        <Icon name="chevron" className={`h-5 w-5 shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        // Two columns from sm up, with the description beside the list and its
        // top flush against the list's: underneath, it sits below the fold of a
        // six-row list and the player never sees the thing they are hovering
        // for. On a phone there is no room to the side, so it stacks under the
        // list instead and the page simply grows.
        <div className="mt-2 rounded-xl border-2 border-ink bg-white sm:absolute sm:z-20 sm:flex sm:w-[38rem] sm:max-w-[85vw] sm:items-start">
          <ul
            id="skill-level-list"
            role="listbox"
            aria-label="Skill level"
            className="sm:w-1/2 sm:shrink-0 sm:border-r-2 sm:border-ink"
          >
            {options.map((level, i) => (
              <li
                key={level}
                id={`skill-level-${i}`}
                role="option"
                aria-selected={level === value}
                // Keeps focus on the trigger, so the click does not close the
                // list by blurring it before onClick ever runs.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(i)}
                className={`min-h-12 cursor-pointer px-4 py-3 text-lg ${
                  i === active ? "bg-court" : ""
                } ${level === value ? "font-bold" : ""}`}
              >
                {level}
              </li>
            ))}
          </ul>
          <div aria-live="polite" className="border-t-2 border-ink sm:w-1/2 sm:border-t-0">
            <div className="bg-brand-tint px-4 py-3 text-lg">
              <p className="font-bold">{options[active]}</p>
              <p className="text-ink/80">{activeDescription}</p>
            </div>
            <p className="border-t-2 border-ink px-4 py-3 text-base text-ink/70">
              Not sure? Pick the lower one - it is easier to move up than to spend a night
              outmatched.
            </p>
          </div>
        </div>
      )}

      {/* The touch path: a phone never hovers, so what was chosen has to keep
          explaining itself after the list closes. */}
      {!open && value && (
        <p className="mt-2 text-base text-ink/70">{SKILL_LEVEL_DEFINITIONS[value as (typeof SKILL_LEVELS)[number]]}</p>
      )}
    </div>
  );
}
