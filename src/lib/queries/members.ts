import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import type { MemberNote, MemberNoteKind } from "@/lib/db/types";

/**
 * A member is a person who has registered, identified by email - the club has
 * no accounts, and the same address comes back season after season.
 */
export interface MemberSummary {
  email: string;
  name: string;
  phone: string;
  dob: string | null;
  age_bracket: string;
  skill_level: string;
  registrations: number;
  cancelled: number;
  paid_cents: number;
  owing_cents: number;
  first_registered: string;
  last_registered: string;
  locations: string;
  notes: number;
  issues: number;
}

// The newest registration supplies the details we show: people change phones
// and skill levels, and the latest thing they typed is the one to trust.
const SEP = "~|~";
const latest = (col: string) =>
  `SUBSTRING_INDEX(GROUP_CONCAT(${col} ORDER BY r.createdAt DESC SEPARATOR '${SEP}'), '${SEP}', 1)`;

const SUMMARY_SELECT = `SELECT r.email,
        ${latest("CONCAT(r.firstName, ' ', r.lastName)")} AS name,
        ${latest("r.phone")} AS phone,
        ${latest("DATE_FORMAT(r.dob, '%Y-%m-%d')")} AS dob,
        ${latest("r.ageBracket")} AS age_bracket,
        ${latest("r.skillLevel")} AS skill_level,
        -- Cancelled bookings still count as history: a member whose every
        -- booking was cancelled must stay reachable, notes and all.
        CAST(SUM(CASE WHEN r.status <> 'cancelled' THEN 1 ELSE 0 END) AS SIGNED) AS registrations,
        CAST(SUM(CASE WHEN r.status = 'cancelled' THEN 1 ELSE 0 END) AS SIGNED) AS cancelled,
        -- SUM() comes back as DECIMAL, which the driver hands over as a string;
        -- formatMoney needs a number.
        CAST(SUM(CASE WHEN r.status = 'paid' THEN r.amountCents ELSE 0 END) AS SIGNED) AS paid_cents,
        CAST(SUM(CASE WHEN r.status = 'pending_payment' THEN r.amountCents ELSE 0 END) AS SIGNED) AS owing_cents,
        MIN(r.createdAt) AS first_registered,
        MAX(r.createdAt) AS last_registered,
        GROUP_CONCAT(DISTINCT l.name ORDER BY l.name SEPARATOR ', ') AS locations,
        (SELECT COUNT(*) FROM dtl_member_notes n WHERE n.memberEmail = r.email) AS notes,
        (SELECT COUNT(*) FROM dtl_member_notes n
          WHERE n.memberEmail = r.email AND n.kind = 'issue') AS issues
   FROM dtl_registrations r
   JOIN dtl_sessions s ON s.id = r.sessionId
   JOIN dtl_locations l ON l.id = s.locationId`;

export async function listMembers(search?: string | null): Promise<MemberSummary[]> {
  const params: unknown[] = [];
  // Some imported rows carry a CSV footer instead of an address; they are not
  // people and must not sit at the top of the member list.
  let where = `WHERE r.email LIKE '%@%.%'`;
  if (search) {
    where += ` AND (r.firstName LIKE ? OR r.lastName LIKE ? OR r.email LIKE ? OR r.phone LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  return q<MemberSummary>(
    `${SUMMARY_SELECT} ${where} GROUP BY r.email ORDER BY last_registered DESC`,
    params
  );
}

export async function getMember(email: string): Promise<MemberSummary | null> {
  const rows = await q<MemberSummary>(
    `${SUMMARY_SELECT} WHERE r.email = ? GROUP BY r.email`,
    [email]
  );
  return rows[0] ?? null;
}

export interface MemberRegistration {
  id: string;
  location: string;
  package_label: string;
  kind: string;
  amount_cents: number;
  status: string;
  payment_method: string;
  etransfer_ref: string | null;
  created_at: string;
  /** Comma-separated play dates for drop-ins, empty otherwise. */
  dates: string | null;
}

/** Everything this member has ever booked, cancellations included. */
export async function getMemberRegistrations(email: string): Promise<MemberRegistration[]> {
  return q<MemberRegistration>(
    `SELECT CAST(r.id AS CHAR) AS id, l.name AS location, po.label AS package_label, po.kind,
            r.amountCents AS amount_cents, r.status, r.paymentMethod AS payment_method,
            r.etransferRef AS etransfer_ref, r.createdAt AS created_at,
            GROUP_CONCAT(DATE_FORMAT(d.playDate, '%Y-%m-%d') ORDER BY d.playDate) AS dates
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       LEFT JOIN dtl_session_dates d ON d.id = rd.sessionDateId
      WHERE r.email = ?
      GROUP BY r.id, l.name, po.label, po.kind
      ORDER BY r.createdAt DESC`,
    [email]
  );
}

export async function getMemberNotes(email: string): Promise<MemberNote[]> {
  return q<MemberNote>(
    `SELECT CAST(id AS CHAR) AS id, memberEmail AS member_email, kind, body,
            authorEmail AS author_email, createdAt AS created_at
       FROM dtl_member_notes WHERE memberEmail = ? ORDER BY createdAt DESC`,
    [email]
  );
}

export async function addMemberNote(
  email: string,
  kind: MemberNoteKind,
  body: string,
  authorEmail: string | null
): Promise<void> {
  await exec(
    `INSERT INTO dtl_member_notes (memberEmail, kind, body, authorEmail) VALUES (?,?,?,?)`,
    [email, kind, body, authorEmail]
  );
}

export async function deleteMemberNote(id: string): Promise<void> {
  await exec(`DELETE FROM dtl_member_notes WHERE id = ?`, [id]);
}

/** Whether an email belongs to anyone who has registered. */
export async function memberExists(email: string): Promise<boolean> {
  const row = await one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM dtl_registrations WHERE email = ?`,
    [email]
  );
  return (row?.c ?? 0) > 0;
}
