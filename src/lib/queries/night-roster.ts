import "server-only";
import { isPaddleChoice, paddleNote } from "@/lib/paddle";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { bookingCoversNight, type BookingCoverage } from "@/lib/booking-dates";
import { activeSub, subNameForList, type NightSub } from "@/lib/night-sub";
import { subsForNight, subsForRegistrations } from "@/lib/queries/night-subs";
import type { RsvpResponse } from "@/lib/db/types";

/**
 * One night, and who is actually going to be at it.
 *
 * Two facts, kept apart on purpose. The RSVP is what a player said beforehand;
 * the attendance mark is what an ambassador saw on the night. The difference
 * between them is the no-show, which is the half the club wants and the half a
 * single column would lose.
 *
 * **This is not the coach's roster.** `getRosterForSessionDate` selects email,
 * phone, emergency contact, allergies and medical notes, because somebody
 * standing at the side of a gym may need them. An ambassador is a volunteer
 * organising their own group, so this query selects names and payment state and
 * nothing else - there is no contact detail in the result to leak.
 */

export interface SessionNight {
  id: string;
  play_date: string;
  status: string;
  /** Why it was called off, when it was. Empty for a night that is on. */
  cancel_reason: string;
  /** Per-occurrence override; null means the session's weekly time applies. */
  start_time: string | null;
  end_time: string | null;
}

/**
 * The playing nights of one session, oldest first.
 *
 * Cancelled nights are kept rather than filtered out: an ambassador looking at
 * the season needs to see the night that is not happening, or they will keep
 * asking why it is missing.
 */
export async function getSessionNights(
  sessionId: string,
  { from }: { from?: string } = {}
): Promise<SessionNight[]> {
  return q<SessionNight>(
    `SELECT CAST(id AS CHAR) AS id, DATE_FORMAT(playDate, '%Y-%m-%d') AS play_date,
            status, COALESCE(cancelReason, '') AS cancel_reason,
            startTime AS start_time, endTime AS end_time
       FROM dtl_session_dates
      WHERE sessionId = ? AND (? IS NULL OR playDate >= ?)
      ORDER BY playDate`,
    [sessionId, from ?? null, from ?? null]
  );
}

export interface NightRosterEntry {
  registration_id: string;
  first_name: string;
  last_name: string;
  /**
   * What they bought. A season or session package is a bundler holding a seat
   * for the whole window; 'dropin' is one night. The night list prints the two
   * as separate blocks, so it needs the distinction the roster used to drop.
   */
  kind: "season" | "session" | "dropin";
  /** When the booking was taken - the order each block of the list is written in. */
  created_at: string;
  /** 'pending_payment' | 'paid' - cancelled bookings never reach here. */
  status: string;
  payment_method: string;
  /** What the player said: 'in', 'out', or null for no answer yet. */
  rsvp: RsvpResponse | null;
  /**
   * What the ambassador marked: true present, false absent, null nobody marked
   * them. Null is not an absence and must never be rendered as one.
   */
  present: boolean | null;
  /**
   * The sub covering this seat, when the bundler found one and they filled the
   * form. Null otherwise - including for an invitation nobody took up, which
   * leaves the seat blank on the list, as it should.
   */
  sub_name: string | null;
  /** What the ambassador has to do about a paddle, or null. See src/lib/paddle.ts. */
  paddle: string | null;
}

interface RawEntry extends BookingCoverage {
  registration_id: number;
  first_name: string;
  last_name: string;
  created_at: string;
  status: string;
  payment_method: string;
  rsvp: RsvpResponse | null;
  present: number | null;
  paddle_choice: string | null;
  paddle_rental_cents: number | null;
}

/**
 * Everyone whose booking covers one night, with what they said and what they did.
 *
 * The coverage rule is shared (src/lib/booking-dates.ts) rather than written
 * again here: a season holder is booked for every night inside their window and
 * names none of them, and a roster that disagreed with the spots-left number on
 * the same evening would just look broken.
 */
export async function getNightRoster(
  sessionId: string,
  night: { id: string; play_date: string }
): Promise<NightRosterEntry[]> {
  const [rows, subs] = await Promise.all([
    q<RawEntry>(
    `SELECT r.id AS registration_id, r.firstName AS first_name, r.lastName AS last_name,
            r.status, r.paymentMethod AS payment_method, r.createdAt AS created_at,
            po.kind, po.windowStart AS window_start, po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids,
            rsvp.response AS rsvp, mark.present AS present,
            pp.choice AS paddle_choice, pp.rentalCents AS paddle_rental_cents
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       LEFT JOIN dtl_registration_paddles pp ON pp.registrationId = r.id
       LEFT JOIN dtl_night_rsvps rsvp
              ON rsvp.registrationId = r.id AND rsvp.sessionDateId = ?
       LEFT JOIN dtl_attendance mark
              ON mark.registrationId = r.id AND mark.sessionDateId = ?
      WHERE r.sessionId = ? AND r.status <> 'cancelled'
      GROUP BY r.id, po.kind, po.windowStart, po.windowEnd, rsvp.response, mark.present,
               pp.choice, pp.rentalCents`,
      [night.id, night.id, sessionId]
    ),
    subsForNight(night.id),
  ]);

  // Subs are keyed on the seat they cover, so a seat with no sub simply finds
  // nothing here and reads as the bundler's own name.
  const subsBySeat = new Map<string, typeof subs>();
  for (const s of subs) {
    subsBySeat.set(s.registration_id, [...(subsBySeat.get(s.registration_id) ?? []), s]);
  }

  return rows
    .filter((row) => bookingCoversNight(row, night))
    .map((row) => ({
      registration_id: String(row.registration_id),
      first_name: row.first_name,
      last_name: row.last_name,
      kind: row.kind === "dropin" ? "dropin" : row.kind === "session" ? "session" : "season",
      created_at: String(row.created_at),
      status: row.status,
      payment_method: row.payment_method,
      rsvp: row.rsvp,
      // MySQL hands TINYINT(1) back as 0/1, and a missing row back as null.
      present: row.present === null ? null : Boolean(row.present),
      sub_name: subNameForList(subsBySeat.get(String(row.registration_id)) ?? []),
      paddle: isPaddleChoice(row.paddle_choice)
        ? paddleNote(row.paddle_choice, row.paddle_rental_cents ?? 0)
        : null,
    }));
}

/**
 * What a drop-in costs on this session, in cents, or null when it does not sell
 * drop-ins. The night list quotes it in the line asking for an e-transfer.
 */
export async function dropInPriceCents(sessionId: string): Promise<number | null> {
  const row = await one<{ amount_cents: number }>(
    `SELECT amountCents AS amount_cents
       FROM dtl_price_options
      WHERE sessionId = ? AND kind = 'dropin' AND dinkAndDash = 0
      ORDER BY amountCents
      LIMIT 1`,
    [sessionId]
  );
  return row?.amount_cents ?? null;
}

export interface PlayerNight {
  registration_id: string;
  /** Who the booking is for - a household books several people on one address. */
  name: string;
  session_date_id: string;
  play_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  rsvp: RsvpResponse | null;
  /** Bundlers may hand their seat to a sub; a drop-in has no seat to hand on. */
  kind: "season" | "session" | "dropin";
  /** The sub they appointed for this night, filled in or still just a link. */
  sub: NightSub | null;
}

interface RawPlayerNight extends BookingCoverage {
  registration_id: string;
  name: string;
  session_date_id: string;
  play_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  rsvp: RsvpResponse | null;
}

/**
 * The nights ahead of one member, across everybody booked on their address.
 *
 * Cancelled nights are left out: there is nothing to answer about an evening
 * that is not happening, and offering the choice would just look like the club
 * had forgotten it cancelled.
 *
 * The coverage filter runs here rather than in SQL because a season holder's
 * nights are implied by a window and a drop-in's are listed in a join table,
 * and expressing both in one WHERE clause is how the two paths drift apart.
 */
export async function getUpcomingNightsForEmail(
  email: string,
  { from, limit = 12 }: { from: string; limit?: number }
): Promise<PlayerNight[]> {
  const rows = await q<RawPlayerNight>(
    `SELECT CAST(r.id AS CHAR) AS registration_id,
            CONCAT(r.firstName, ' ', r.lastName) AS name,
            CAST(d.id AS CHAR) AS session_date_id,
            DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date,
            COALESCE(d.startTime, s.startTime) AS start_time,
            COALESCE(d.endTime, s.endTime) AS end_time,
            l.name AS location,
            po.kind, po.windowStart AS window_start, po.windowEnd AS window_end,
            (SELECT GROUP_CONCAT(rd.sessionDateId)
               FROM dtl_registration_dates rd
              WHERE rd.registrationId = r.id) AS date_ids,
            rsvp.response AS rsvp
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       JOIN dtl_session_dates d
              ON d.sessionId = s.id AND d.playDate >= ? AND d.status <> 'cancelled'
       LEFT JOIN dtl_night_rsvps rsvp
              ON rsvp.registrationId = r.id AND rsvp.sessionDateId = d.id
      WHERE r.email = ? AND r.status <> 'cancelled'
      ORDER BY d.playDate, l.name`,
    [from, normalizeEmail(email)]
  );

  const nights = rows
    .filter((row) =>
      bookingCoversNight(row, { id: row.session_date_id, play_date: row.play_date })
    )
    .slice(0, limit);

  // One query for every seat on screen rather than one per night: a season
  // holder shows a dozen nights here, and each of them is the same booking.
  const subs = await subsForRegistrations([
    ...new Set(nights.map((n) => n.registration_id)),
  ]);

  return nights.map(({ kind, window_start, window_end, date_ids, ...night }) => {
    void window_start;
    void window_end;
    void date_ids;
    return {
      ...night,
      kind: kind === "dropin" ? ("dropin" as const) : kind === "session" ? ("session" as const) : ("season" as const),
      sub: activeSub(subs.get(`${night.registration_id}|${night.session_date_id}`) ?? []),
    };
  });
}

/**
 * Whether one registration may answer for one night.
 *
 * Guards both write paths below. A registration that does not cover the night,
 * or belongs to another session, has no business holding an RSVP against it -
 * and both ids arrive from a form, so neither can be trusted on its own.
 */
export async function registrationCoversNight(
  registrationId: string,
  sessionDateId: string
): Promise<boolean> {
  const row = await one<RawEntry & { play_date: string }>(
    `SELECT r.id AS registration_id, po.kind,
            po.windowStart AS window_start, po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids,
            DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       JOIN dtl_session_dates d ON d.id = ? AND d.sessionId = r.sessionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
      WHERE r.id = ? AND r.status <> 'cancelled'
      GROUP BY r.id, po.kind, po.windowStart, po.windowEnd, d.playDate`,
    [sessionDateId, registrationId]
  );
  if (!row) return false;
  return bookingCoversNight(row, { id: sessionDateId, play_date: row.play_date });
}

/** The address a booking was made on, for checking a player owns it. */
export async function emailForRegistration(registrationId: string): Promise<string | null> {
  const row = await one<{ email: string }>(
    `SELECT email FROM dtl_registrations WHERE id = ?`,
    [registrationId]
  );
  return row ? normalizeEmail(row.email) : null;
}

/**
 * Records "I am coming" or "I cannot make it" for one night.
 *
 * Upserted, because changing your mind is the normal case and should leave one
 * row saying the current answer rather than a history nobody reads.
 */
export async function setRsvp(
  registrationId: string,
  sessionDateId: string,
  response: RsvpResponse
): Promise<void> {
  await exec(
    `INSERT INTO dtl_night_rsvps (sessionDateId, registrationId, response) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE response = VALUES(response)`,
    [sessionDateId, registrationId, response]
  );
}

/** Withdraws an answer entirely, back to "has not said". */
export async function clearRsvp(registrationId: string, sessionDateId: string): Promise<void> {
  await exec(`DELETE FROM dtl_night_rsvps WHERE sessionDateId = ? AND registrationId = ?`, [
    sessionDateId,
    registrationId,
  ]);
}

/**
 * Marks somebody present or absent on a night.
 *
 * `markedBy` is the Supabase user id of whoever ticked it. Both ambassadors and
 * staff write here, and when a night is disputed afterwards the first question
 * is who recorded it - so it is stored rather than inferred from the role.
 */
export async function setAttendance(
  registrationId: string,
  sessionDateId: string,
  present: boolean,
  markedBy: string
): Promise<void> {
  await exec(
    `INSERT INTO dtl_attendance (sessionDateId, registrationId, present, markedBy)
          VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE present = VALUES(present), markedBy = VALUES(markedBy)`,
    [sessionDateId, registrationId, present ? 1 : 0, markedBy]
  );
}

/** Undoes a mark, back to "nobody looked". */
export async function clearAttendance(
  registrationId: string,
  sessionDateId: string
): Promise<void> {
  await exec(`DELETE FROM dtl_attendance WHERE sessionDateId = ? AND registrationId = ?`, [
    sessionDateId,
    registrationId,
  ]);
}
