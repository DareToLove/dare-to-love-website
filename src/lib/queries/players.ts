import "server-only";
import { q } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { peopleOnEmail, type PastBooking, type Person } from "@/lib/player-prefill";

/**
 * What a signed-in player is allowed to see: the bookings taken on their own
 * address, and the people those bookings were for.
 *
 * Identity lives in Supabase; everything here lives in the shared Aiven MySQL
 * database, joined on the email address alone. That is the same join key the
 * rest of the integration uses, with the same known limitation - somebody who
 * books as `jdoe@work.ca` and signs in as `Jane.Doe@gmail.com` is two people to
 * this system.
 *
 * Both queries key on the address only, not the address plus the name. A
 * household books on one address and the household should see the household:
 * a parent who booked their child's night has to be able to find it.
 */

/**
 * Every person who has booked on this address, newest first.
 *
 * The emergency contact comes from `dtl_participant_details`, which since
 * migration 0023 also holds `allergies` and `medicalNotes`. **Neither is
 * selected here, and neither may ever be added.** Health declarations are asked
 * fresh at every booking and never shown back to a player - see the note at the
 * top of src/lib/player-prefill.ts for why safety, not privacy, is the reason.
 */
export async function getPeopleForEmail(email: string): Promise<Person[]> {
  const rows = await q<PastBooking>(
    `SELECT CONCAT(r.firstName, ' ', r.lastName) AS name,
            r.phone, DATE_FORMAT(r.dob, '%Y-%m-%d') AS dob,
            r.skillLevel AS skill_level, r.city,
            pd.emergencyName AS emergency_name,
            pd.emergencyPhone AS emergency_phone,
            pd.emergencyRelationship AS emergency_relationship,
            r.createdAt AS last_registered
       FROM dtl_registrations r
       LEFT JOIN dtl_participant_details pd ON pd.registrationId = r.id
      WHERE r.email = ?
      ORDER BY r.createdAt DESC
      LIMIT 200`,
    [normalizeEmail(email)]
  );
  // Grouping and name normalisation are pure and tested; the SQL only fetches.
  return peopleOnEmail(rows);
}

export interface PlayerBooking {
  id: string;
  /** Who the booking was for, as they spelled it. */
  name: string;
  location: string;
  program: string;
  package_label: string;
  kind: string;
  amount_cents: number;
  status: string;
  payment_method: string;
  /** Only worth showing while the club is still waiting on the money. */
  etransfer_ref: string | null;
  created_at: string;
  /** Comma-separated play dates for drop-ins, empty otherwise. */
  dates: string | null;
}

/**
 * Everything booked on this address, across everybody on it, newest first.
 *
 * Cancellations are included rather than hidden: a player who cannot see a
 * cancelled booking assumes it never existed and books it again.
 *
 * This is the same shape `getMemberRegistrations` returns for staff, keyed on
 * the address alone instead of address plus name, and with the program name
 * added because a player thinks in "pickleball on Tuesdays", not in packages.
 */
export async function getBookingsForEmail(email: string): Promise<PlayerBooking[]> {
  return q<PlayerBooking>(
    `SELECT CAST(r.id AS CHAR) AS id,
            CONCAT(r.firstName, ' ', r.lastName) AS name,
            l.name AS location, pr.name AS program,
            COALESCE(r.packageLabel, po.label) AS package_label, po.kind,
            r.amountCents AS amount_cents, r.status,
            r.paymentMethod AS payment_method,
            r.etransferRef AS etransfer_ref, r.createdAt AS created_at,
            GROUP_CONCAT(DATE_FORMAT(d.playDate, '%Y-%m-%d') ORDER BY d.playDate) AS dates
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs pr ON pr.id = s.programId
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       LEFT JOIN dtl_session_dates d ON d.id = rd.sessionDateId
      WHERE r.email = ?
      GROUP BY r.id, r.firstName, r.lastName, l.name, pr.name, r.packageLabel, po.label, po.kind
      ORDER BY r.createdAt DESC`,
    [normalizeEmail(email)]
  );
}
