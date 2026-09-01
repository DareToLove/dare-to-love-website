import "server-only";
import { q, one, exec, withTransaction } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { groupQuote, rosterFrom, type GroupBookingInput } from "@/lib/group-booking";

/**
 * Group bookings: the database half of src/lib/group-booking.ts.
 *
 * The quote is worked out from the roster that is actually stored, in the same
 * transaction that stores it, so the price on the row is the price of the group
 * on the row. Quoting from what the browser sent would let a group of four ask
 * for the twenty-four rate.
 */

export interface GroupBookingRow {
  id: string;
  session_id: string;
  organiser_first_name: string;
  organiser_last_name: string;
  organiser_email: string;
  organiser_phone: string;
  people: number;
  regular_cents: number;
  saving_per_person_cents: number;
  per_person_cents: number;
  notes: string | null;
  status: "new" | "confirmed" | "cancelled";
  created_at: string;
  location_name: string;
  play_weekday: number;
}

const BOOKING_COLS = `CAST(b.id AS CHAR) AS id, CAST(b.sessionId AS CHAR) AS session_id,
  b.organiserFirstName AS organiser_first_name, b.organiserLastName AS organiser_last_name,
  b.organiserEmail AS organiser_email, b.organiserPhone AS organiser_phone,
  b.people, b.regularCents AS regular_cents, b.savingPerPersonCents AS saving_per_person_cents,
  b.perPersonCents AS per_person_cents, b.notes, b.status,
  DATE_FORMAT(b.createdAt, '%Y-%m-%d %H:%i') AS created_at,
  l.name AS location_name, s.weekday AS play_weekday`;

export async function groupBookings(): Promise<GroupBookingRow[]> {
  return q<GroupBookingRow>(
    `SELECT ${BOOKING_COLS}
       FROM dtl_group_bookings b
       JOIN dtl_sessions s ON s.id = b.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      ORDER BY b.createdAt DESC LIMIT 200`
  );
}

export async function groupBookingById(id: string): Promise<GroupBookingRow | null> {
  return one<GroupBookingRow>(
    `SELECT ${BOOKING_COLS}
       FROM dtl_group_bookings b
       JOIN dtl_sessions s ON s.id = b.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE b.id = ?`,
    [id]
  );
}

export interface GroupMemberRow {
  id: string;
  booking_id: string;
  first_name: string;
  last_name: string;
  email: string;
  registration_id: string | null;
}

export async function groupMembers(bookingId: string): Promise<GroupMemberRow[]> {
  return q<GroupMemberRow>(
    `SELECT CAST(id AS CHAR) AS id, CAST(bookingId AS CHAR) AS booking_id,
            firstName AS first_name, lastName AS last_name, email,
            CAST(registrationId AS CHAR) AS registration_id
       FROM dtl_group_members WHERE bookingId = ? ORDER BY id`,
    [bookingId]
  );
}

/** Every roster, keyed by booking, for the admin list. */
export async function membersForBookings(bookingIds: readonly string[]): Promise<GroupMemberRow[]> {
  if (bookingIds.length === 0) return [];
  const placeholders = bookingIds.map(() => "?").join(",");
  return q<GroupMemberRow>(
    `SELECT CAST(id AS CHAR) AS id, CAST(bookingId AS CHAR) AS booking_id,
            firstName AS first_name, lastName AS last_name, email,
            CAST(registrationId AS CHAR) AS registration_id
       FROM dtl_group_members WHERE bookingId IN (${placeholders}) ORDER BY bookingId, id`,
    [...bookingIds]
  );
}

/**
 * Stores a group booking and its roster together.
 *
 * In one transaction because a booking without its roster is a price with
 * nobody attached, and the club would have to phone the organiser to find out
 * who they meant.
 */
export async function createGroupBooking(input: GroupBookingInput & { notes: string }) {
  const roster = rosterFrom(input.members);
  const quote = groupQuote(roster.length);

  return withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO dtl_group_bookings
         (sessionId, organiserFirstName, organiserLastName, organiserEmail, organiserPhone,
          people, regularCents, savingPerPersonCents, perPersonCents, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.sessionId,
        input.organiserFirstName,
        input.organiserLastName,
        normalizeEmail(input.organiserEmail),
        input.organiserPhone,
        quote.people,
        quote.regularCents,
        quote.savingPerPersonCents,
        quote.perPersonCents,
        input.notes || null,
      ]
    );
    const bookingId = (result as { insertId: number }).insertId;

    if (roster.length > 0) {
      await conn.query(
        `INSERT INTO dtl_group_members (bookingId, firstName, lastName, email) VALUES ${roster
          .map(() => "(?, ?, ?, ?)")
          .join(", ")}`,
        roster.flatMap((member) => [bookingId, member.firstName, member.lastName, member.email])
      );
    }

    return { id: String(bookingId), quote };
  });
}

export async function setGroupBookingStatus(
  id: string,
  status: "new" | "confirmed" | "cancelled"
): Promise<void> {
  await exec(`UPDATE dtl_group_bookings SET status = ? WHERE id = ?`, [status, id]);
}
