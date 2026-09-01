import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { newConfirmationToken } from "@/lib/confirmation-token";
import type { NightSub, SubInput } from "@/lib/night-sub";

/**
 * Subs on a night: the database half of src/lib/night-sub.ts.
 *
 * A sub covers a seat that is already sold and already counted, so nothing here
 * touches dtl_registrations, capacity, or money. See 0038_night_subs.sql for
 * why that is the whole design.
 */

const COLS = `CAST(id AS CHAR) AS id, CAST(registrationId AS CHAR) AS registration_id,
  CAST(sessionDateId AS CHAR) AS session_date_id, token,
  firstName AS first_name, lastName AS last_name, email, phone,
  DATE_FORMAT(dob, '%Y-%m-%d') AS dob, skillLevel AS skill_level,
  emergencyName AS emergency_name, emergencyPhone AS emergency_phone,
  emergencyRelationship AS emergency_relationship,
  allergies, medicalNotes AS medical_notes,
  filledAt AS filled_at, cancelledAt AS cancelled_at, createdAt AS created_at`;

/**
 * What a seat is, for deciding whether it may be handed to a sub: what the
 * booking bought, and whether the night is still ahead and still on.
 *
 * Returns null when the registration does not belong to that night's session,
 * which is the case a form-posted pair of ids has to be checked for.
 */
export async function seatForSub(
  registrationId: string,
  sessionDateId: string
): Promise<{ kind: string; play_date: string; night_status: string } | null> {
  return (
    (await one<{ kind: string; play_date: string; night_status: string }>(
      `SELECT po.kind, DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date,
              d.status AS night_status
         FROM dtl_registrations r
         JOIN dtl_price_options po ON po.id = r.priceOptionId
         JOIN dtl_session_dates d ON d.id = ? AND d.sessionId = r.sessionId
        WHERE r.id = ? AND r.status <> 'cancelled'`,
      [sessionDateId, registrationId]
    )) ?? null
  );
}

/**
 * The night a sub was invited to, and the seat they are covering, for the page
 * they land on. Null when the token names nothing.
 */
export async function subNight(token: string): Promise<{
  kind: string;
  play_date: string;
  night_status: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  location_address: string;
  bought_by: string;
  bundler_email: string;
} | null> {
  return (
    (await one<{
      kind: string;
      play_date: string;
      night_status: string;
      start_time: string | null;
      end_time: string | null;
      location: string;
      location_address: string;
      bought_by: string;
      bundler_email: string;
    }>(
      `SELECT po.kind, DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date, d.status AS night_status,
              COALESCE(d.startTime, s.startTime) AS start_time,
              COALESCE(d.endTime, s.endTime) AS end_time,
              l.name AS location, l.address AS location_address,
              CONCAT(r.firstName, ' ', r.lastName) AS bought_by,
              r.email AS bundler_email
         FROM dtl_night_subs ns
         JOIN dtl_session_dates d ON d.id = ns.sessionDateId
         JOIN dtl_sessions s ON s.id = d.sessionId
         JOIN dtl_locations l ON l.id = s.locationId
         JOIN dtl_registrations r ON r.id = ns.registrationId
         JOIN dtl_price_options po ON po.id = r.priceOptionId
        WHERE ns.token = ?`,
      [token]
    )) ?? null
  );
}

/**
 * Makes the invitation and returns its token.
 *
 * A new row every time rather than an upsert on the seat: appointing a second
 * sub has to stop the first link working, and a fresh token is what does that.
 * The old row stays, because a sub who was appointed and then replaced is still
 * something the club may be asked about.
 */
export async function createSubInvite(
  registrationId: string,
  sessionDateId: string
): Promise<string> {
  const token = newConfirmationToken();
  await exec(
    `INSERT INTO dtl_night_subs (registrationId, sessionDateId, token) VALUES (?,?,?)`,
    [registrationId, sessionDateId, token]
  );
  return token;
}

/** One invitation, by the token in its link. */
export async function subByToken(token: string): Promise<NightSub | null> {
  return (await one<NightSub>(`SELECT ${COLS} FROM dtl_night_subs WHERE token = ?`, [token])) ?? null;
}

/** Every invitation ever made for one seat on one night, newest decided by activeSub. */
export async function subsForSeat(
  registrationId: string,
  sessionDateId: string
): Promise<NightSub[]> {
  return q<NightSub>(
    `SELECT ${COLS} FROM dtl_night_subs
      WHERE registrationId = ? AND sessionDateId = ? ORDER BY createdAt DESC`,
    [registrationId, sessionDateId]
  );
}

/** Every invitation on one night, for the list and the coach's roster. */
export async function subsForNight(sessionDateId: string): Promise<NightSub[]> {
  return q<NightSub>(
    `SELECT ${COLS} FROM dtl_night_subs WHERE sessionDateId = ? ORDER BY createdAt DESC`,
    [sessionDateId]
  );
}

/** Every invitation across a set of nights, keyed by `registrationId|sessionDateId`. */
export async function subsForRegistrations(
  registrationIds: readonly string[]
): Promise<Map<string, NightSub[]>> {
  const out = new Map<string, NightSub[]>();
  if (registrationIds.length === 0) return out;
  const rows = await q<NightSub>(
    `SELECT ${COLS} FROM dtl_night_subs
      WHERE registrationId IN (${registrationIds.map(() => "?").join(",")})
      ORDER BY createdAt DESC`,
    [...registrationIds]
  );
  for (const row of rows) {
    const key = `${row.registration_id}|${row.session_date_id}`;
    out.set(key, [...(out.get(key) ?? []), row]);
  }
  return out;
}

/**
 * Records what the sub told us, which is the moment the seat is covered.
 *
 * Guarded on the invitation still being unfilled and uncancelled, so a link
 * forwarded to two people cannot be answered twice - the second submit changes
 * no row and the caller is told nobody took the seat from them.
 */
export async function fillSub(token: string, input: SubInput): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_night_subs
        SET firstName = ?, lastName = ?, email = ?, phone = ?, dob = ?, skillLevel = ?,
            emergencyName = ?, emergencyPhone = ?, emergencyRelationship = ?,
            allergies = ?, medicalNotes = ?,
            waiverAcceptedAt = UTC_TIMESTAMP(), filledAt = UTC_TIMESTAMP()
      WHERE token = ? AND filledAt IS NULL AND cancelledAt IS NULL`,
    [
      input.firstName.trim(),
      input.lastName.trim(),
      normalizeEmail(input.email),
      input.phone.trim(),
      input.dob || null,
      input.skillLevel.trim(),
      input.emergencyName.trim(),
      input.emergencyPhone.trim(),
      input.emergencyRelationship.trim(),
      input.allergies.trim() || null,
      input.medicalNotes.trim() || null,
      token,
    ]
  );
  return res.affectedRows > 0;
}

/** Takes a sub back off the seat. The row stays; the link stops working. */
export async function cancelSub(id: string): Promise<void> {
  await exec(
    `UPDATE dtl_night_subs SET cancelledAt = UTC_TIMESTAMP()
      WHERE id = ? AND cancelledAt IS NULL`,
    [id]
  );
}
