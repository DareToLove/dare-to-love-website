import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { normalizeEmail } from "@/lib/member-key";
import type { Clinic, ClinicSignup } from "@/lib/clinic";

/**
 * Clinics: the database half of src/lib/clinic.ts.
 *
 * Every rule about the two lists, the fee and whether a clinic is open lives
 * in that file and is tested without a database. This one only fetches and
 * writes - with one exception worth naming: whether a player is registered for
 * the season at this location is a fact only the database knows, and it is the
 * fact the free list is built from, so `hasSeasonBookingAt` lives here.
 */

const CLINIC_COLS = `CAST(c.id AS CHAR) AS id, CAST(c.sessionDateId AS CHAR) AS session_date_id,
  c.title, CAST(c.coachId AS CHAR) AS coach_id, co.name AS coach_name, c.description, c.room,
  c.startTime AS start_time, c.endTime AS end_time, c.capacity, c.feeCents AS fee_cents,
  DATE_FORMAT(c.cancelledAt, '%Y-%m-%d %H:%i:%s') AS cancelled_at`;

const SIGNUP_COLS = `CAST(id AS CHAR) AS id, CAST(clinicId AS CHAR) AS clinic_id,
  CAST(registrationId AS CHAR) AS registration_id, firstName AS first_name, lastName AS last_name,
  email, phone, isFree AS is_free, amountCents AS amount_cents, status,
  DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i:%s') AS created_at`;

function toSignup(row: ClinicSignup): ClinicSignup {
  return { ...row, is_free: Boolean(row.is_free) };
}

/** The clinics on one night. */
export async function clinicsForNight(sessionDateId: string): Promise<Clinic[]> {
  return q<Clinic>(
    `SELECT ${CLINIC_COLS}
       FROM dtl_clinics c LEFT JOIN dtl_coaches co ON co.id = c.coachId
      WHERE c.sessionDateId = ? ORDER BY c.startTime, c.title`,
    [sessionDateId]
  );
}

/** The clinics on a set of nights, for a schedule that lists many. */
export async function clinicsForNights(sessionDateIds: readonly string[]): Promise<Clinic[]> {
  if (sessionDateIds.length === 0) return [];
  const placeholders = sessionDateIds.map(() => "?").join(",");
  return q<Clinic>(
    `SELECT ${CLINIC_COLS}
       FROM dtl_clinics c LEFT JOIN dtl_coaches co ON co.id = c.coachId
      WHERE c.sessionDateId IN (${placeholders}) AND c.cancelledAt IS NULL
      ORDER BY c.startTime, c.title`,
    [...sessionDateIds]
  );
}

export interface ClinicWithNight extends Clinic {
  play_date: string;
  night_status: string;
  night_start: string | null;
  night_end: string | null;
  location_id: string;
  location_name: string;
  location_address: string;
  session_id: string;
}

/** One clinic and the night it runs beside. */
export async function clinicById(clinicId: string): Promise<ClinicWithNight | null> {
  return one<ClinicWithNight>(
    `SELECT ${CLINIC_COLS},
            DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date, d.status AS night_status,
            COALESCE(d.startTime, s.startTime) AS night_start,
            COALESCE(d.endTime, s.endTime) AS night_end,
            CAST(s.id AS CHAR) AS session_id, CAST(l.id AS CHAR) AS location_id,
            l.name AS location_name, l.address AS location_address
       FROM dtl_clinics c
       LEFT JOIN dtl_coaches co ON co.id = c.coachId
       JOIN dtl_session_dates d ON d.id = c.sessionDateId
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE c.id = ?`,
    [clinicId]
  );
}

/** Everybody on one clinic's lists, oldest first, cancellations included. */
export async function signupsForClinic(clinicId: string): Promise<ClinicSignup[]> {
  const rows = await q<ClinicSignup>(
    `SELECT ${SIGNUP_COLS} FROM dtl_clinic_signups WHERE clinicId = ? ORDER BY createdAt`,
    [clinicId]
  );
  return rows.map(toSignup);
}

/**
 * Whether this email holds a season or session booking at this location.
 *
 * That is what makes a clinic free (Lillian, 2026-08-30), and it is checked
 * server-side against paid and pending bookings alike: somebody who has bought
 * their season and is settling by e-transfer is registered for the season.
 * Cancelled bookings do not count.
 */
export async function hasSeasonBookingAt(email: string, locationId: string): Promise<string | null> {
  const row = await one<{ id: string }>(
    `SELECT CAST(r.id AS CHAR) AS id
       FROM dtl_registrations r
       JOIN dtl_price_options p ON p.id = r.priceOptionId
       JOIN dtl_sessions s ON s.id = r.sessionId
      WHERE r.email = ? AND s.locationId = ?
        AND p.kind IN ('season','session') AND r.status <> 'cancelled'
      ORDER BY r.createdAt DESC LIMIT 1`,
    [normalizeEmail(email), locationId]
  );
  return row?.id ?? null;
}

export interface AddSignupInput {
  clinicId: string;
  registrationId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  isFree: boolean;
  amountCents: number;
}

/**
 * Puts one person on a clinic's list.
 *
 * A second submission of the same form is not an error the player should see:
 * the unique key on (clinic, email) catches it and the answer is "you are on
 * the list", which is true and is what they wanted.
 */
export async function addClinicSignup(
  input: AddSignupInput
): Promise<{ added: boolean; full: boolean }> {
  const email = normalizeEmail(input.email);
  try {
    // The cap is enforced inside the INSERT rather than read first and trusted:
    // two players submitting a second apart both read seven of eight and both
    // pass a check done in JavaScript, and the coach finds out in gym C. The
    // SELECT counts live sign-ups against the clinic's own capacity, and a
    // clinic with no cap matches unconditionally.
    const result = await exec(
      `INSERT INTO dtl_clinic_signups
         (clinicId, registrationId, firstName, lastName, email, phone, isFree, amountCents)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?
         FROM dtl_clinics c
        WHERE c.id = ?
          AND c.cancelledAt IS NULL
          AND (c.capacity IS NULL
               OR (SELECT COUNT(*) FROM dtl_clinic_signups g
                    WHERE g.clinicId = c.id AND g.status <> 'cancelled') < c.capacity)`,
      [
        input.clinicId,
        input.registrationId,
        input.firstName,
        input.lastName,
        email,
        input.phone,
        input.isFree ? 1 : 0,
        input.amountCents,
        input.clinicId,
      ]
    );
    // Nothing inserted means the SELECT matched nothing: the clinic filled up
    // (or was cancelled) between the page render and this write.
    if (result.affectedRows === 0) return { added: false, full: true };
    return { added: true, full: false };
  } catch (error) {
    if (hasMysqlErrorCode(error, "ER_DUP_ENTRY")) {
      // Already on the list, and possibly cancelled earlier. Put them back on
      // rather than leaving them staring at a form that will not take them -
      // and re-state what they pay, because somebody who has bought their
      // season since signing up as a drop-in is now on the free list and the
      // coach's sheet has to say so.
      await exec(
        `UPDATE dtl_clinic_signups
            SET status = 'reserved', isFree = ?, amountCents = ?, registrationId = ?
          WHERE clinicId = ? AND email = ?`,
        [input.isFree ? 1 : 0, input.amountCents, input.registrationId, input.clinicId, email]
      );
      return { added: false, full: false };
    }
    throw error;
  }
}

/** Takes somebody off a list. The row stays, so staff can see what happened. */
export async function cancelClinicSignup(signupId: string): Promise<void> {
  await exec(`UPDATE dtl_clinic_signups SET status = 'cancelled' WHERE id = ?`, [signupId]);
}

/** Marks a paid sign-up settled, the way a drop-in is marked at the door. */
export async function markClinicSignupPaid(signupId: string): Promise<void> {
  await exec(`UPDATE dtl_clinic_signups SET status = 'paid' WHERE id = ? AND status = 'reserved'`, [
    signupId,
  ]);
}

export interface SaveClinicInput {
  id?: string;
  sessionDateId: string;
  title: string;
  coachId: string | null;
  description: string;
  room: string;
  startTime: string | null;
  endTime: string | null;
  capacity: number | null;
  feeCents: number;
}

/** Creates or edits a clinic. */
export async function saveClinic(input: SaveClinicInput): Promise<string> {
  if (input.id) {
    await exec(
      `UPDATE dtl_clinics
          SET title = ?, coachId = ?, description = ?, room = ?, startTime = ?, endTime = ?,
              capacity = ?, feeCents = ?
        WHERE id = ?`,
      [
        input.title,
        input.coachId,
        input.description || null,
        input.room,
        input.startTime,
        input.endTime,
        input.capacity,
        input.feeCents,
        input.id,
      ]
    );
    return input.id;
  }
  const result = await exec(
    `INSERT INTO dtl_clinics
       (sessionDateId, title, coachId, description, room, startTime, endTime, capacity, feeCents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.sessionDateId,
      input.title,
      input.coachId,
      input.description || null,
      input.room,
      input.startTime,
      input.endTime,
      input.capacity,
      input.feeCents,
    ]
  );
  return String(result.insertId);
}

/** Calls a clinic off, or puts it back on. */
export async function setClinicCancelled(clinicId: string, cancelled: boolean): Promise<void> {
  await exec(
    `UPDATE dtl_clinics SET cancelledAt = ${cancelled ? "NOW()" : "NULL"} WHERE id = ?`,
    [clinicId]
  );
}

export interface ClinicNightOption {
  id: string;
  play_date: string;
  location_name: string;
  start_time: string;
}

/** The nights a clinic can be put on: upcoming, not cancelled, still running. */
export async function nightsForClinicPicker(fromDate: string): Promise<ClinicNightOption[]> {
  return q<ClinicNightOption>(
    `SELECT CAST(d.id AS CHAR) AS id, DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date,
            l.name AS location_name, COALESCE(d.startTime, s.startTime) AS start_time
       FROM dtl_session_dates d
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE d.playDate >= ? AND d.status <> 'cancelled' AND s.active = 1
      ORDER BY d.playDate, l.name
      LIMIT 200`,
    [fromDate]
  );
}

/** The coaches on file, for the clinic form's picker. */
export async function coachesForPicker(): Promise<{ id: string; name: string }[]> {
  return q<{ id: string; name: string }>(
    `SELECT CAST(id AS CHAR) AS id, name FROM dtl_coaches ORDER BY name`
  );
}

export interface AdminClinicRow extends ClinicWithNight {
  signup_count: number;
}

/** Every clinic from a date onwards, for the admin screen. */
export async function upcomingClinics(fromDate: string): Promise<AdminClinicRow[]> {
  return q<AdminClinicRow>(
    `SELECT ${CLINIC_COLS},
            DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date, d.status AS night_status,
            COALESCE(d.startTime, s.startTime) AS night_start,
            COALESCE(d.endTime, s.endTime) AS night_end,
            CAST(s.id AS CHAR) AS session_id, CAST(l.id AS CHAR) AS location_id,
            l.name AS location_name, l.address AS location_address,
            (SELECT COUNT(*) FROM dtl_clinic_signups g
              WHERE g.clinicId = c.id AND g.status <> 'cancelled') AS signup_count
       FROM dtl_clinics c
       LEFT JOIN dtl_coaches co ON co.id = c.coachId
       JOIN dtl_session_dates d ON d.id = c.sessionDateId
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE d.playDate >= ?
      ORDER BY d.playDate, c.startTime`,
    [fromDate]
  );
}
