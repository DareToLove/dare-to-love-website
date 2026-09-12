import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { bookingCoversNight, type BookingCoverage } from "@/lib/booking-dates";
import { todayToronto } from "@/lib/dates";
import { isGateToken } from "@/lib/session-gate";
import { newGateToken } from "@/lib/queries/session-access";
import { setAttendance } from "@/lib/queries/night-roster";

/**
 * Players taking their own attendance.
 *
 * The ambassador page prints one QR per court. Scanning it opens /attend for
 * that court, which marks the scanner present on tonight's night. "Tonight" is
 * decided here, from Toronto's date, so a poster printed in September is still
 * right in May and nobody has to reprint it per night.
 *
 * The token is the only secret, as with the sign-up link. Without it, anyone who
 * could guess a session id could mark strangers present at a court they never
 * visited - harmless to the club's money, but it is attendance the board reads.
 */

/** The QR link for a session, made on first ask. Same idempotence as openGate. */
export async function checkinTokenFor(sessionId: string): Promise<string> {
  const row = await one<{ token: string }>(
    `SELECT token FROM dtl_checkin_links WHERE sessionId = ?`,
    [sessionId]
  );
  if (row) return row.token;
  await exec(`INSERT IGNORE INTO dtl_checkin_links (sessionId, token) VALUES (?, ?)`, [
    sessionId,
    newGateToken(),
  ]);
  const made = await one<{ token: string }>(
    `SELECT token FROM dtl_checkin_links WHERE sessionId = ?`,
    [sessionId]
  );
  if (!made) throw new Error(`check-in link for session ${sessionId} vanished after insert`);
  return made.token;
}

export interface CheckinCourt {
  session_id: string;
  location_name: string;
  program_name: string;
  /** Tonight's night, or null when this court does not play today. */
  night: { id: string; play_date: string; status: string } | null;
}

/** The court a scanned link belongs to, and whether there is a game tonight. */
export async function courtForCheckin(
  sessionId: string,
  token: string | null | undefined
): Promise<CheckinCourt | null> {
  if (!isGateToken(token)) return null;
  const court = await one<{ session_id: string; location_name: string; program_name: string }>(
    `SELECT CAST(s.id AS CHAR) AS session_id, l.name AS location_name, p.name AS program_name
       FROM dtl_checkin_links c
       JOIN dtl_sessions s ON s.id = c.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE c.sessionId = ? AND c.token = ?`,
    [sessionId, token]
  );
  if (!court) return null;
  const night = await one<{ id: string; play_date: string; status: string }>(
    `SELECT CAST(id AS CHAR) AS id, DATE_FORMAT(playDate, '%Y-%m-%d') AS play_date, status
       FROM dtl_session_dates WHERE sessionId = ? AND playDate = ?`,
    [sessionId, todayToronto()]
  );
  return { ...court, night };
}

interface RawBooking extends BookingCoverage {
  registration_id: string;
  first_name: string;
  last_name: string;
}

/**
 * The bookings on this address that cover tonight at this court. A household
 * books several people on one inbox, so this is a list: one scan marks them all.
 */
export async function bookingsForEmailOnNight(
  sessionId: string,
  email: string,
  night: { id: string; play_date: string }
): Promise<{ registration_id: string; name: string }[]> {
  const rows = await q<RawBooking>(
    `SELECT CAST(r.id AS CHAR) AS registration_id, r.firstName AS first_name,
            r.lastName AS last_name, po.kind,
            po.windowStart AS window_start, po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
      WHERE r.sessionId = ? AND LOWER(r.email) = ? AND r.status <> 'cancelled'
      GROUP BY r.id, r.firstName, r.lastName, po.kind, po.windowStart, po.windowEnd`,
    [sessionId, normalizeEmail(email)]
  );
  return rows
    .filter((row) => bookingCoversNight(row, night))
    .map((row) => ({
      registration_id: row.registration_id,
      name: `${row.first_name} ${row.last_name}`.trim(),
    }));
}

/**
 * Somebody at the door with no booking. Ambassadors arrange who plays at a
 * private court and plenty of those people never registered here, so their
 * scan is still attendance - kept on the night with a name and address instead
 * of a booking, and shown to the ambassador as a walk-in.
 */
export async function markWalkin(
  sessionDateId: string,
  name: string,
  email: string,
  markedBy: string
): Promise<void> {
  await exec(
    `INSERT INTO dtl_attendance (sessionDateId, registrationId, present, markedBy, walkinName, walkinEmail)
          VALUES (?, NULL, 1, ?, ?, ?)
       ON DUPLICATE KEY UPDATE present = 1, markedBy = VALUES(markedBy), walkinName = VALUES(walkinName)`,
    [sessionDateId, markedBy, name.trim().slice(0, 200), normalizeEmail(email)]
  );
}

export interface Walkin {
  name: string;
  email: string;
  marked_at: string;
}

/** The walk-ins on one night, in the order they scanned. */
export async function walkinsForNight(sessionDateId: string): Promise<Walkin[]> {
  return q<Walkin>(
    `SELECT walkinName AS name, walkinEmail AS email,
            DATE_FORMAT(markedAt, '%Y-%m-%d %H:%i:%s') AS marked_at
       FROM dtl_attendance
      WHERE sessionDateId = ? AND registrationId IS NULL
      ORDER BY markedAt`,
    [sessionDateId]
  );
}

/**
 * One scan, marked. An address with bookings at this court is marked on each
 * of them - a household on one inbox all arrived together. An address with
 * none is kept as a walk-in. Not exported from the server action file on
 * purpose: anything exported there is callable from any browser with any
 * arguments, and this one takes a night id.
 */
export async function markPresent(
  sessionId: string,
  night: { id: string; play_date: string },
  name: string,
  email: string,
  markedBy: string
): Promise<void> {
  const bookings = await bookingsForEmailOnNight(sessionId, email, night);
  if (bookings.length === 0) {
    await markWalkin(night.id, name, email, markedBy);
    return;
  }
  for (const b of bookings) await setAttendance(b.registration_id, night.id, true, markedBy);
}
