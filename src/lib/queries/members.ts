import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import type { MemberNote, MemberNoteKind } from "@/lib/db/types";
import { normalizeEmail, normalizeName } from "@/lib/member-key";

/**
 * A member is a person who has registered - the club has no accounts, so there
 * is no id to key on. A household books on one address: a parent enters their
 * own email for each of their kids, so the address alone is not the person. A
 * member is the address plus the name on the booking, and each of them keeps
 * their own history, totals and notes.
 *
 * Both halves are normalized (see src/lib/member-key.ts) so the same person
 * typing "Mike  Chen" one night and "mike chen" the next stays one member.
 */
export interface MemberSummary {
  email: string;
  /** Normalized name, the half of the identity the address does not give. */
  name_key: string;
  /** How they last spelled it, for showing. */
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

/**
 * The name half of the member key, computed the same way normalizeName() does
 * it in TypeScript: trimmed, lowercased, runs of whitespace collapsed. Both
 * sides must agree or a key that round-trips through a URL stops matching the
 * row it came from.
 *
 * The whitespace class is spelled POSIX rather than `\s`: a backslash in a
 * MySQL string literal is an escape, so `\s` reaches the regex engine as a
 * bare "s" and the pattern quietly deletes every s in the name.
 */
const NAME_KEY = `LOWER(TRIM(REGEXP_REPLACE(CONCAT(r.firstName, ' ', r.lastName), '[[:space:]]+', ' ')))`;

/**
 * Notes filed before notes knew about names carry memberName '', meaning "about
 * everyone at this address" - they stay visible on all of them rather than
 * being guessed onto one person and hidden from the rest.
 */
const noteCount = (extra: string) =>
  `MAX((SELECT COUNT(*) FROM dtl_member_notes n
         WHERE n.memberEmail = r.email
           AND (n.memberName = '' OR n.memberName = ${NAME_KEY})${extra}))`;

const SUMMARY_SELECT = `SELECT r.email,
        ${NAME_KEY} AS name_key,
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
        ${noteCount("")} AS notes,
        ${noteCount(" AND n.kind = 'issue'")} AS issues
   FROM dtl_registrations r
   JOIN dtl_sessions s ON s.id = r.sessionId
   JOIN dtl_locations l ON l.id = s.locationId`;

const GROUP_BY = `GROUP BY r.email, name_key`;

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
    `${SUMMARY_SELECT} ${where} ${GROUP_BY} ORDER BY last_registered DESC`,
    params
  );
}

/** Matches one person: the address, and the name on their bookings. */
const PERSON_WHERE = `WHERE r.email = ? AND ${NAME_KEY} = ?`;

export async function getMember(email: string, name: string): Promise<MemberSummary | null> {
  const rows = await q<MemberSummary>(`${SUMMARY_SELECT} ${PERSON_WHERE} ${GROUP_BY}`, [
    normalizeEmail(email),
    normalizeName(name),
  ]);
  return rows[0] ?? null;
}

export interface MemberHealth {
  allergies: string | null;
  medical_notes: string | null;
  /** When they declared it, so staff can see how old the answer is. */
  declared_at: string;
  /** The booking it came in on, for context. */
  location: string;
}

/**
 * The most recent health declaration this person made, or null if they have
 * never made one.
 *
 * Most recent rather than merged: an allergy someone dropped from their answer
 * in March was dropped on purpose, and carrying it forward would put words in
 * their mouth. Null means never asked or never answered - the caller must not
 * render it as "nothing to declare", because the club cannot tell those apart.
 *
 * Health data (0023_participant_medical.sql) is shown to staff and nowhere
 * else: never emailed, never exported, never read across the PKLball+ boundary.
 */
export async function getMemberHealth(
  email: string,
  name: string
): Promise<MemberHealth | null> {
  return one<MemberHealth>(
    `SELECT pd.allergies, pd.medicalNotes AS medical_notes,
            r.createdAt AS declared_at, l.name AS location
       FROM dtl_registrations r
       JOIN dtl_participant_details pd ON pd.registrationId = r.id
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      ${PERSON_WHERE}
      ORDER BY r.createdAt DESC
      LIMIT 1`,
    [normalizeEmail(email), normalizeName(name)]
  );
}

/**
 * The parent on this member's most recent youth booking, or null when they
 * gave their own contact details (Mary, 2026-10-16). The parent's email and
 * phone are that booking's own, which is why they come back with the name.
 */
export async function getMemberGuardian(
  email: string,
  name: string
): Promise<{ name: string; email: string; phone: string } | null> {
  return one<{ name: string; email: string; phone: string }>(
    `SELECT pd.guardianName AS name, r.email, r.phone
       FROM dtl_registrations r
       JOIN dtl_participant_details pd ON pd.registrationId = r.id
      ${PERSON_WHERE} AND pd.guardianName IS NOT NULL
      ORDER BY r.createdAt DESC
      LIMIT 1`,
    [normalizeEmail(email), normalizeName(name)]
  );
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

/** Everything this person has ever booked, cancellations included. */
export async function getMemberRegistrations(
  email: string,
  name: string
): Promise<MemberRegistration[]> {
  return q<MemberRegistration>(
    `SELECT CAST(r.id AS CHAR) AS id, l.name AS location,
            CONCAT(p.name, ' · ', COALESCE(r.packageLabel, po.label)) AS package_label, po.kind,
            r.amountCents AS amount_cents, r.status, r.paymentMethod AS payment_method,
            r.etransferRef AS etransfer_ref, r.createdAt AS created_at,
            GROUP_CONCAT(DATE_FORMAT(d.playDate, '%Y-%m-%d') ORDER BY d.playDate) AS dates
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       JOIN dtl_programs p ON p.id = s.programId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       LEFT JOIN dtl_session_dates d ON d.id = rd.sessionDateId
      ${PERSON_WHERE}
      GROUP BY r.id, l.name, p.name, r.packageLabel, po.label, po.kind
      ORDER BY r.createdAt DESC`,
    [normalizeEmail(email), normalizeName(name)]
  );
}

/**
 * This person's notes, plus the address-wide ones written before notes knew
 * about names.
 */
export async function getMemberNotes(email: string, name: string): Promise<MemberNote[]> {
  return q<MemberNote>(
    `SELECT CAST(id AS CHAR) AS id, memberEmail AS member_email, memberName AS member_name,
            kind, body, authorEmail AS author_email, createdAt AS created_at
       FROM dtl_member_notes
      WHERE memberEmail = ? AND (memberName = '' OR memberName = ?)
      ORDER BY createdAt DESC`,
    [normalizeEmail(email), normalizeName(name)]
  );
}

export async function addMemberNote(
  email: string,
  name: string,
  kind: MemberNoteKind,
  body: string,
  authorEmail: string | null
): Promise<void> {
  await exec(
    `INSERT INTO dtl_member_notes (memberEmail, memberName, kind, body, authorEmail)
     VALUES (?,?,?,?,?)`,
    [normalizeEmail(email), normalizeName(name), kind, body, authorEmail]
  );
}

export async function deleteMemberNote(id: string): Promise<void> {
  await exec(`DELETE FROM dtl_member_notes WHERE id = ?`, [id]);
}

/** Whether this person - address and name - has ever registered. */
export async function memberExists(email: string, name: string): Promise<boolean> {
  const row = await one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM dtl_registrations r ${PERSON_WHERE}`,
    [normalizeEmail(email), normalizeName(name)]
  );
  return (row?.c ?? 0) > 0;
}

export interface MemberDetailsInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD, or null to leave the birth date alone. */
  dob: string | null;
  ageBracket: string | null;
}

/**
 * Corrects what a person typed, on every booking they have.
 *
 * A typo in a birth date or an address is a typo on the person, not on one
 * night, so it is fixed everywhere at once. Notes and sanctions are keyed on
 * the same address and name, so they follow the person to the new key rather
 * than being orphaned on the old one.
 */
export async function updateMemberDetails(
  email: string,
  name: string,
  input: MemberDetailsInput
): Promise<void> {
  const oldEmail = normalizeEmail(email);
  const oldName = normalizeName(name);
  const newEmail = normalizeEmail(input.email);
  const newName = normalizeName(`${input.firstName} ${input.lastName}`);
  await exec(
    `UPDATE dtl_registrations r
        SET r.firstName = ?, r.lastName = ?, r.email = ?, r.phone = ?,
            r.dob = COALESCE(?, r.dob), r.ageBracket = COALESCE(?, r.ageBracket)
      ${PERSON_WHERE}`,
    [input.firstName.trim(), input.lastName.trim(), newEmail, input.phone.trim(),
     input.dob, input.ageBracket, oldEmail, oldName]
  );
  if (newEmail === oldEmail && newName === oldName) return;
  // Address-wide rows (memberName = '') stay address-wide.
  const rekey = [newEmail, newName, oldEmail, oldName];
  await exec(
    `UPDATE dtl_member_notes SET memberEmail = ?, memberName = IF(memberName = '', '', ?)
      WHERE memberEmail = ? AND (memberName = '' OR memberName = ?)`,
    rekey
  );
  await exec(
    `UPDATE dtl_member_sanctions SET memberEmail = ?, memberName = IF(memberName = '', '', ?)
      WHERE memberEmail = ? AND (memberName = '' OR memberName = ?)`,
    rekey
  );
}
