import "server-only";
import { q } from "@/lib/db/mysql";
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
  const dateRows = await q<{
    id: string;
    session_id: string;
    play_date: string;
    start_time: string;
    end_time: string;
    capacity: number | null;
    loc_name: string;
    loc_default_capacity: number;
  }>(
    `SELECT CAST(d.id AS CHAR) AS id, CAST(d.sessionId AS CHAR) AS session_id,
            d.playDate AS play_date, s.startTime AS start_time, s.endTime AS end_time,
            s.capacity, l.name AS loc_name, l.defaultCapacity AS loc_default_capacity
       FROM dtl_session_dates d
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE d.playDate = ? AND d.status = 'available'`,
    [date]
  );
  if (!dateRows.length) return [];

  const out: LocationRoster[] = [];
  for (const d of dateRows) {
    const regs = await q<{
      first_name: string;
      last_name: string;
      skill_level: string;
      status: string;
      payment_method: string;
      phone: string;
      age_bracket: string;
      kind: string;
      window_start: string | null;
      window_end: string | null;
      date_ids: string | null;
    }>(
      `SELECT r.firstName AS first_name, r.lastName AS last_name, r.skillLevel AS skill_level,
              r.status, r.paymentMethod AS payment_method, r.phone, r.ageBracket AS age_bracket,
              po.kind, po.windowStart AS window_start, po.windowEnd AS window_end,
              GROUP_CONCAT(rd.sessionDateId) AS date_ids
         FROM dtl_registrations r
         JOIN dtl_price_options po ON po.id = r.priceOptionId
         LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
        WHERE r.sessionId = ? AND r.status <> 'cancelled'
        GROUP BY r.id, po.kind, po.windowStart, po.windowEnd`,
      [d.session_id]
    );

    const players: RosterPlayer[] = regs
      .filter((r) => {
        if (r.kind === "dropin") {
          const ids = r.date_ids ? r.date_ids.split(",") : [];
          return ids.includes(d.id);
        }
        const startsOk = !r.window_start || r.window_start <= d.play_date;
        const endsOk = !r.window_end || r.window_end >= d.play_date;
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

    const coaches = await q<{ name: string }>(
      `SELECT c.name FROM dtl_coach_assignments ca
         JOIN dtl_coaches c ON c.id = ca.coachId
        WHERE ca.sessionDateId = ?`,
      [d.id]
    );

    out.push({
      sessionId: d.session_id,
      locationName: d.loc_name,
      timeLabel: `${formatTime(d.start_time)}–${formatTime(d.end_time)}`,
      coachNames: coaches.map((c) => c.name),
      capacity: d.capacity ?? d.loc_default_capacity,
      players,
    });
  }
  return out.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));
}
