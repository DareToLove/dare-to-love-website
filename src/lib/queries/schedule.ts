import "server-only";
import { q } from "@/lib/db/mysql";
import { formatTime } from "@/lib/queries/locations";
import type { NightStatus, ScheduleNight } from "@/lib/schedule";

/**
 * Every play date in a program's season, for the public schedule.
 *
 * This is the same data the admin calendar edits, read straight through: when
 * staff cancel a night at /admin/calendar the change is on this page the next
 * time it loads. There is no second copy of the schedule to keep in step, which
 * is the whole point - the club has been answering "is it on tonight?" by hand.
 */

interface NightRow {
  id: string;
  session_id: string;
  play_date: string;
  status: NightStatus;
  /** Per-occurrence override; null means the session's weekly time applies. */
  start_time: string | null;
  end_time: string | null;
  session_start: string;
  session_end: string;
  loc_name: string;
  loc_city: string;
}

export async function getProgramSchedule(slug: string): Promise<ScheduleNight[]> {
  let rows: NightRow[];
  try {
    rows = await q<NightRow>(
      `SELECT CAST(d.id AS CHAR) AS id, CAST(d.sessionId AS CHAR) AS session_id,
              d.playDate AS play_date, d.status,
              d.startTime AS start_time, d.endTime AS end_time,
              s.startTime AS session_start, s.endTime AS session_end,
              l.name AS loc_name, l.city AS loc_city
         FROM dtl_session_dates d
         JOIN dtl_sessions s ON s.id = d.sessionId
         JOIN dtl_locations l ON l.id = s.locationId
         JOIN dtl_programs p ON p.id = s.programId
        WHERE p.slug = ? AND s.active = 1
        ORDER BY d.playDate, l.name`,
      [slug],
    );
  } catch (e) {
    // Not configured yet (pre-launch build or dev without keys). An empty
    // schedule renders as "not published yet", which is honest; a thrown error
    // would take the public page down over a missing dev secret.
    console.warn(String(e));
    return [];
  }

  return rows.map((r) => ({
    sessionDateId: r.id,
    sessionId: r.session_id,
    playDate: r.play_date,
    status: r.status,
    locationName: r.loc_name,
    city: r.loc_city,
    // A night that was moved shows its own time, not the weekly one. Reading
    // the session time on a rescheduled night is how somebody arrives an hour
    // late to a court that has already been handed back to the school.
    timeLabel: `${formatTime(r.start_time ?? r.session_start)} - ${formatTime(
      r.end_time ?? r.session_end,
    )}`,
  }));
}
