import "server-only";
import { getSupabaseAdmin } from "@/lib/db/server";
import { spotsLeft } from "@/lib/capacity";
import { todayToronto } from "@/lib/dates";

export interface SessionCardData {
  sessionId: string;
  locationName: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  dayLabel: string;
  timeLabel: string;
  priceFromCents: number;
  spotsLeftNext: number;
  nextDate: string | null;
}

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${ampm}` : `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

/**
 * Sessions for a program with live capacity at their next available date.
 */
export async function getSessionsByProgram(slug: string): Promise<SessionCardData[]> {
  const today = todayToronto();
  let supabaseAdmin;
  try {
    supabaseAdmin = getSupabaseAdmin();
  } catch (e) {
    // Not configured yet (pre-launch build/dev without keys): show empty list.
    console.warn(String(e));
    return [];
  }

  const { data: sessions, error } = await supabaseAdmin
    .from("sessions")
    .select("*, locations(*), programs!inner(slug), price_options(*)")
    .eq("programs.slug", slug)
    .eq("active", true);
  if (error) throw error;
  if (!sessions?.length) return [];

  const sessionIds = sessions.map((s) => s.id);

  const { data: nextDates, error: dErr } = await supabaseAdmin
    .from("session_dates")
    .select("id, session_id, play_date, status")
    .in("session_id", sessionIds)
    .gte("play_date", today)
    .eq("status", "available")
    .order("play_date");
  if (dErr) throw dErr;

  const { data: regs, error: rErr } = await supabaseAdmin
    .from("registrations")
    .select("id, session_id, status, price_options(kind, window_start, window_end), registration_dates(session_date_id)")
    .in("session_id", sessionIds)
    .neq("status", "cancelled");
  if (rErr) throw rErr;

  return sessions.map((s) => {
    const next = nextDates?.find((d) => d.session_id === s.id) ?? null;
    const capacity = s.capacity ?? s.locations.default_capacity;
    let left = 0;
    if (next) {
      const sessionRegs = (regs ?? []).filter((r) => r.session_id === s.id);
      const seasonLikeCount = sessionRegs.filter((r) => {
        const po = r.price_options as unknown as { kind: string; window_start: string | null; window_end: string | null };
        if (po.kind === "dropin") return false;
        const startsOk = !po.window_start || po.window_start <= next.play_date;
        const endsOk = !po.window_end || po.window_end >= next.play_date;
        return startsOk && endsOk;
      }).length;
      const dropinCountForDate = sessionRegs.filter((r) => {
        const po = r.price_options as unknown as { kind: string };
        return (
          po.kind === "dropin" &&
          (r.registration_dates as { session_date_id: string }[]).some(
            (rd) => rd.session_date_id === next.id
          )
        );
      }).length;
      left = spotsLeft({ capacity, seasonLikeCount, dropinCountForDate });
    }

    const prices = (s.price_options as { amount_cents: number }[]) ?? [];
    const priceFrom = prices.length ? Math.min(...prices.map((p) => p.amount_cents)) : 0;

    return {
      sessionId: s.id,
      locationName: s.locations.name,
      address: s.locations.address,
      city: s.locations.city,
      lat: s.locations.lat,
      lng: s.locations.lng,
      dayLabel: DAY_LABELS[s.weekday],
      timeLabel: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
      priceFromCents: priceFrom,
      spotsLeftNext: left,
      nextDate: next?.play_date ?? null,
    };
  });
}
