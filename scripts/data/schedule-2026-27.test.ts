/**
 * Guards on the hand-transcribed season schedule.
 *
 * This file is typed out from the club's master .docx, so its failure mode is a
 * transcription slip rather than a bug: a date read off the wrong row, a venue
 * entered twice. Nothing downstream notices - a play date on the wrong weekday
 * seeds happily and turns up as a Wednesday square on a Thursday court.
 *
 * The master itself is not always right either. The 2026-27 sheet wrote "May 5"
 * on four Thursday venues; May 5 2027 is a Wednesday, and the run of dates
 * around it (Apr 29, then May 13) makes Thursday May 6 the only reading.
 */
import { describe, it, expect } from "vitest";
import { SCHEDULE_2026_27 } from "./schedule-2026-27";

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Midday UTC so no timezone can push the date onto the day either side. */
const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

describe("SCHEDULE_2026_27", () => {
  it("puts every play date on the weekday its session runs", () => {
    const wrong = SCHEDULE_2026_27.flatMap((session) =>
      session.dates
        .filter((d) => weekdayOf(d.date) !== session.weekday)
        .map(
          (d) =>
            `${session.name} (${session.program}) runs ${DAY[session.weekday]} ` +
            `but has ${d.date}, a ${DAY[weekdayOf(d.date)]}`
        )
    );
    expect(wrong).toEqual([]);
  });

  it("never lists the same date twice for one session", () => {
    const duplicated = SCHEDULE_2026_27.flatMap((session) => {
      const seen = new Set<string>();
      return session.dates
        .filter((d) => (seen.has(d.date) ? true : (seen.add(d.date), false)))
        .map((d) => `${session.name} lists ${d.date} more than once`);
    });
    expect(duplicated).toEqual([]);
  });

  it("keeps each session's dates in ascending order", () => {
    const unordered = SCHEDULE_2026_27.filter((session) =>
      session.dates.some((d, i) => i > 0 && d.date <= session.dates[i - 1].date)
    ).map((session) => `${session.name} (${session.program}) has dates out of order`);
    expect(unordered).toEqual([]);
  });

  it("gives every session at least one playable night", () => {
    const empty = SCHEDULE_2026_27.filter((s) => s.dates.every((d) => d.cancelled)).map(
      (s) => `${s.name} (${s.program}) has no playable dates`
    );
    expect(empty).toEqual([]);
  });

  // A venue is identified downstream by program + name + address + weekday +
  // start time; scripts/add-missing-venues.ts uses that to decide what is
  // already in the database. Two rows sharing it would be indistinguishable.
  it("has no two sessions sharing program, name, address, weekday and start time", () => {
    const seen = new Set<string>();
    const clashes = SCHEDULE_2026_27.map(
      (s) => `${s.program}|${s.name}|${s.address}|${s.weekday}|${s.startTime}`
    ).filter((key) => (seen.has(key) ? true : (seen.add(key), false)));
    expect(clashes).toEqual([]);
  });
});
