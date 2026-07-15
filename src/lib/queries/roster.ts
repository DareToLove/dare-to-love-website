import "server-only";
import { getSupabaseAdmin } from "@/lib/db/server";
import { formatTime } from "@/lib/queries/locations";
import type { PaymentMethod, RegistrationStatus } from "@/lib/db/types";

export interface RosterPlayer {
  name: string;
  skill: string;
  status: RegistrationStatus;
  method: PaymentMethod;
  phone: string;
  ageBracket: string;
}

export interface LocationRoster {
  sessionId: string;
  locationName: string;
  timeLabel: string;
  coachNames: string[];
  capacity: number;
  players: RosterPlayer[];
}

/** Rosters for every location playing on the given date (YYYY-MM-DD). */
export async function getRosterForDate(date: string): Promise<LocationRoster[]> {
  const db = getSupabaseAdmin();

  const { data: dateRows, error } = await db
    .from("session_dates")
    .select("id, session_id, play_date, sessions(*, locations(*))")
    .eq("play_date", date)
    .eq("status", "available");
  if (error) throw error;
  if (!dateRows?.length) return [];

  const out: LocationRoster[] = [];
  for (const d of dateRows) {
    const session = d.sessions as unknown as {
      id: string;
      weekday: number;
      start_time: string;
      end_time: string;
      capacity: number | null;
      locations: { name: string; default_capacity: number };
    };

    const { data: regs } = await db
      .from("registrations")
      .select(
        "first_name, last_name, skill_level, status, payment_method, phone, age_bracket, price_options(kind, window_start, window_end), registration_dates(session_date_id)"
      )
      .eq("session_id", d.session_id)
      .neq("status", "cancelled");

    const players: RosterPlayer[] = (regs ?? [])
      .filter((r) => {
        const po = r.price_options as unknown as {
          kind: string;
          window_start: string | null;
          window_end: string | null;
        };
        if (po.kind === "dropin") {
          return (r.registration_dates as { session_date_id: string }[]).some(
            (rd) => rd.session_date_id === d.id
          );
        }
        const startsOk = !po.window_start || po.window_start <= d.play_date;
        const endsOk = !po.window_end || po.window_end >= d.play_date;
        return startsOk && endsOk;
      })
      .map((r) => ({
        name: `${r.first_name} ${r.last_name}`,
        skill: r.skill_level,
        status: r.status as RegistrationStatus,
        method: r.payment_method as PaymentMethod,
        phone: r.phone,
        ageBracket: r.age_bracket,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const { data: coaches } = await db
      .from("coach_assignments")
      .select("coaches(name)")
      .eq("session_date_id", d.id);

    out.push({
      sessionId: d.session_id,
      locationName: session.locations.name,
      timeLabel: `${formatTime(session.start_time)}–${formatTime(session.end_time)}`,
      coachNames: (coaches ?? []).map(
        (c) => (c.coaches as unknown as { name: string }).name
      ),
      capacity: session.capacity ?? session.locations.default_capacity,
      players,
    });
  }
  return out.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));
}
