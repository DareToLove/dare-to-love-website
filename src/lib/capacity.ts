export interface CapacityInput {
  /** session.capacity ?? location.default_capacity */
  capacity: number;
  /** paid + pending season/session registrations covering the date */
  seasonLikeCount: number;
  /** dropin registrations that picked this date */
  dropinCountForDate: number;
  /**
   * Unexpired seat holds on this date - spots claimed by people part-way
   * through the form. They occupy a spot exactly as a registration does, or the
   * hold would promise something the next page view could sell out from under.
   */
  heldCountForDate?: number;
}

export function spotsLeft(i: CapacityInput): number {
  return Math.max(
    0,
    i.capacity - i.seasonLikeCount - i.dropinCountForDate - (i.heldCountForDate ?? 0)
  );
}

export interface RegForCapacity {
  kind: string;
  window_start: string | null;
  window_end: string | null;
  /** session_date ids the registrant picked (dropin only, else empty) */
  dateIds: string[];
}

/**
 * Single pass over registrations, then O(1) dropin lookup + window scan per date.
 * Replaces the per-date nested .filter() pattern.
 */
export function computeSpotsByDate(
  capacity: number,
  regs: RegForCapacity[],
  dates: { id: string; play_date: string }[],
  /** Live seat holds per date id; absent means nobody is mid-booking. */
  heldByDate?: Map<string, number>
): Map<string, number> {
  const windows: { start: string | null; end: string | null }[] = [];
  const dropinByDate = new Map<string, number>();
  for (const r of regs) {
    if (r.kind === "dropin") {
      for (const id of r.dateIds) dropinByDate.set(id, (dropinByDate.get(id) ?? 0) + 1);
    } else {
      windows.push({ start: r.window_start, end: r.window_end });
    }
  }
  const out = new Map<string, number>();
  for (const d of dates) {
    let seasonLikeCount = 0;
    for (const w of windows) {
      if ((!w.start || w.start <= d.play_date) && (!w.end || w.end >= d.play_date)) seasonLikeCount++;
    }
    out.set(
      d.id,
      spotsLeft({
        capacity,
        seasonLikeCount,
        dropinCountForDate: dropinByDate.get(d.id) ?? 0,
        heldCountForDate: heldByDate?.get(d.id) ?? 0,
      })
    );
  }
  return out;
}

/**
 * How many people each date has on it - the head count staff want on the
 * calendar, as opposed to `computeSpotsByDate`'s answer to "can this still be
 * booked". Live seat holds are deliberately not counted: a stranger halfway
 * through the form is not somebody the club can expect at the gym.
 */
export function countRegistrationsByDate(
  regs: RegForCapacity[],
  dates: { id: string; play_date: string }[]
): Map<string, number> {
  const windows: { start: string | null; end: string | null }[] = [];
  const dropinByDate = new Map<string, number>();
  for (const r of regs) {
    if (r.kind === "dropin") {
      for (const id of r.dateIds) dropinByDate.set(id, (dropinByDate.get(id) ?? 0) + 1);
    } else {
      windows.push({ start: r.window_start, end: r.window_end });
    }
  }
  const out = new Map<string, number>();
  for (const d of dates) {
    let count = dropinByDate.get(d.id) ?? 0;
    for (const w of windows) {
      if ((!w.start || w.start <= d.play_date) && (!w.end || w.end >= d.play_date)) count++;
    }
    out.set(d.id, count);
  }
  return out;
}

/**
 * Maps a Supabase registrations join row (price_options + registration_dates)
 * to RegForCapacity. Centralizes the one unavoidable cast for the FK join,
 * which Supabase types as object-or-array depending on inference.
 */
export function regRowToCapacityInput(row: {
  price_options: unknown;
  registration_dates: unknown;
}): RegForCapacity {
  const po = (Array.isArray(row.price_options) ? row.price_options[0] : row.price_options) as {
    kind: string;
    window_start: string | null;
    window_end: string | null;
  };
  const rds = ((row.registration_dates ?? []) as { session_date_id: string }[]);
  return {
    kind: po.kind,
    window_start: po.window_start,
    window_end: po.window_end,
    dateIds: po.kind === "dropin" ? rds.map((r) => r.session_date_id) : [],
  };
}
