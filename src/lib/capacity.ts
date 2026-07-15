export interface CapacityInput {
  /** session.capacity ?? location.default_capacity */
  capacity: number;
  /** paid + pending season/session registrations covering the date */
  seasonLikeCount: number;
  /** dropin registrations that picked this date */
  dropinCountForDate: number;
}

export function spotsLeft(i: CapacityInput): number {
  return Math.max(0, i.capacity - i.seasonLikeCount - i.dropinCountForDate);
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
    let seasonLikeCount = 0;
    for (const w of windows) {
      if ((!w.start || w.start <= d.play_date) && (!w.end || w.end >= d.play_date)) seasonLikeCount++;
    }
    out.set(
      d.id,
      spotsLeft({ capacity, seasonLikeCount, dropinCountForDate: dropinByDate.get(d.id) ?? 0 })
    );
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
