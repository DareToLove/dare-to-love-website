import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import type { AttendeeRowLike } from "@/lib/roster-privacy";

/**
 * Who else is booked on a night, for players rather than for coaches.
 *
 * **This is a separate query from `getRosterForSessionDate` on purpose, and it
 * must stay separate.** The coach's roster selects email, phone, emergency
 * contact, allergies and medical notes, because a coach on the side of a gym
 * needs them. Reusing it here and picking fields off the result would put all
 * of that one careless spread away from a public page. So the player-facing
 * path selects two name columns and a flag, and there is nothing sensitive in
 * the result to leak.
 *
 * The date-matching rule is the same one `computeSpotsByDate` uses - drop-ins
 * by the nights they picked, season and session holders by whether their
 * window covers the date, and `status <> 'cancelled'` throughout. It has to be:
 * a list of names that disagreed with the spots-left number on the same page
 * would just look broken.
 */

interface AttendeeReg {
  first_name: string;
  last_name: string;
  kind: string;
  window_start: string | null;
  window_end: string | null;
  date_ids: string | null;
  hidden: number;
}

export interface AttendeeRow extends AttendeeRowLike {
  first_name: string;
  last_name: string;
  hidden: number;
}

/**
 * Attendees for every given date of one session, keyed by session date id.
 *
 * One query for the session and the matching done here, rather than a query per
 * night: a page showing the next several nights would otherwise fire a query
 * per tile.
 */
export async function getAttendeesByDate(
  sessionId: string,
  dates: { id: string; play_date: string }[]
): Promise<Map<string, AttendeeRow[]>> {
  const out = new Map<string, AttendeeRow[]>();
  for (const d of dates) out.set(d.id, []);
  if (dates.length === 0) return out;

  const regs = await q<AttendeeReg>(
    `SELECT r.firstName AS first_name, r.lastName AS last_name,
            po.kind, po.windowStart AS window_start, po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids,
            -- LEFT JOIN + IS NOT NULL rather than a subquery: one pass, and the
            -- flag is the only thing this query knows about the member beyond
            -- their name.
            (o.email IS NOT NULL) AS hidden
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       LEFT JOIN dtl_roster_optouts o ON o.email = r.email
      WHERE r.sessionId = ? AND r.status <> 'cancelled'
      -- Grouped on o.email rather than on the derived 'hidden' column, which
      -- ONLY_FULL_GROUP_BY will not accept.
      GROUP BY r.id, po.kind, po.windowStart, po.windowEnd, o.email`,
    [sessionId]
  );

  for (const r of regs) {
    const row: AttendeeRow = {
      first_name: r.first_name,
      last_name: r.last_name,
      hidden: Number(r.hidden) ? 1 : 0,
    };
    if (r.kind === "dropin") {
      const ids = r.date_ids ? r.date_ids.split(",") : [];
      for (const id of ids) out.get(id)?.push(row);
    } else {
      for (const d of dates) {
        const startsOk = !r.window_start || r.window_start <= d.play_date;
        const endsOk = !r.window_end || r.window_end >= d.play_date;
        if (startsOk && endsOk) out.get(d.id)!.push(row);
      }
    }
  }

  return out;
}

/* ------------------------------------------------------------------------- *
 * The opt-out
 * ------------------------------------------------------------------------- */

/** Whether this address has asked to be kept off player-facing lists. */
export async function isHiddenFromRosters(email: string): Promise<boolean> {
  const row = await one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM dtl_roster_optouts WHERE email = ?`,
    [normalizeEmail(email)]
  );
  return (row?.c ?? 0) > 0;
}

/**
 * Sets the preference. A row means "do not list me"; opting back in deletes it,
 * so nothing keeps a history of somebody changing their mind.
 *
 * The insert ignores a duplicate rather than failing: a member double-clicking
 * "hide me" should end up hidden, not looking at an error.
 */
export async function setHiddenFromRosters(email: string, hidden: boolean): Promise<void> {
  const key = normalizeEmail(email);
  if (hidden) {
    await exec(`INSERT IGNORE INTO dtl_roster_optouts (email) VALUES (?)`, [key]);
  } else {
    await exec(`DELETE FROM dtl_roster_optouts WHERE email = ?`, [key]);
  }
}
