import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import type { MemberNote, MemberNoteKind } from "@/lib/db/types";
import { normalizeEmail, normalizeName } from "@/lib/member-key";
import {
  membershipPolicy,
  qualifyingStatuses,
  toQualifyingMembers,
  type QualifyingMember,
  type QualifyingRow,
} from "@/lib/membership-qualification";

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
        AND (pd.allergies IS NOT NULL OR pd.medicalNotes IS NOT NULL)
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
      ${PERSON_WHERE}
      GROUP BY r.id, l.name, po.label, po.kind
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

/* ------------------------------------------------------------------------- *
 * Free PKLball+ membership: who qualifies
 * ------------------------------------------------------------------------- */

export type { QualifyingMember } from "@/lib/membership-qualification";

/**
 * Everyone who has earned the free PKLball+ membership the club advertises.
 *
 * DTL cannot grant the membership - `dtl_memberships` carries our prefix but
 * belongs to PKLball+, and AGENTS.md is explicit that DTL never writes it. This
 * is the other half: PKLball+ pulls a contract rather than inventing SQL
 * against our tables, so the qualifying rule is written once, here, instead of
 * twice in two repos where it would drift.
 *
 * The rule itself, and the three club decisions behind it, live in
 * src/lib/membership-qualification.ts. Two of the three have a settled default;
 * the season window is genuinely open, which is why
 * `DTL_MEMBERSHIP_SEASON_START` and `DTL_MEMBERSHIP_SEASON_END` exist.
 *
 * Grouped on the address alone, not the address plus the name. A household
 * books on one address and the membership is one membership: PKLball+ has one
 * account per mailbox, so a per-person split here would have nothing to land
 * on over there.
 *
 * `since` is a plain `YYYY-MM-DD`, matched against when the member first
 * qualified, for an incremental pull. It will not pick up a member whose
 * `still_active` changed after that date - a periodic full pull does that, and
 * at this size it is cheap.
 *
 * Email is the join key, with the limitation both handoff documents name:
 * somebody who books here as `jdoe@work.ca` and joined PKLball+ as
 * `Jane.Doe@gmail.com` is two people to this system, and their membership will
 * not follow them.
 */
export async function qualifyingMembers(since?: string): Promise<QualifyingMember[]> {
  const policy = membershipPolicy();
  const statuses = qualifyingStatuses(policy);
  // Placeholders rather than interpolated values, even though these come from a
  // closed union: the query stays parameterized whatever the list becomes.
  const inList = statuses.map(() => "?").join(",");

  // `first_paid_at` counts only qualifying registrations, so a member whose
  // first booking was cancelled is dated from the one that actually earned the
  // membership. A row where it comes back NULL never qualified at all - they
  // have cancellations and nothing else - and the HAVING drops them.
  //
  // KNOWN LIMITATION, and it is the schema's, not this query's.
  // `dtl_registrations.status` is one column with no history and there is no
  // `paidAt`: cancelling a paid booking overwrites 'paid' with 'cancelled', and
  // afterwards nothing here can tell that row apart from a booking that was
  // abandoned before any money moved. So "was ever paid" is not a question this
  // database can answer, and the HAVING above deliberately answers the one it
  // can: is there a qualifying registration *now*.
  //
  // The consequence is that `still_active` is computed honestly and always
  // comes back true today - a member with no qualifying registration left is
  // not on the list at all. That is decision 1 winning over decision 2 where
  // they collide, which is the safe way round: listing somebody whose only
  // booking was abandoned would hand a membership to an abandoned checkout.
  // "Granted once and kept" is preserved end to end anyway, because PKLball+
  // never revokes by default (`DTL_MEMBERSHIP_REVOKE_ON_CANCEL=false` there
  // too) - a member who drops off this list keeps the membership they were
  // already given.
  //
  // Making `still_active` ever report false would need DTL to record payment
  // history - a `paidAt` column, or a status-change row. That is a migration on
  // the database shared with PKLball+ and nobody has asked for it. The field
  // stays in the contract, computed rather than hardcoded, so the day that
  // history exists this query starts telling the truth without a rewrite.
  const params: unknown[] = [
    ...statuses,
    ...statuses,
    policy.seasonStart,
    policy.seasonEnd,
    ...statuses,
  ];
  let having = `HAVING first_paid_at IS NOT NULL`;
  if (since) {
    having += ` AND first_paid_at >= ?`;
    params.push(since);
  }

  const rows = await q<QualifyingRow>(
    `SELECT LOWER(TRIM(r.email)) AS email,
            ${latest("CONCAT(r.firstName, ' ', r.lastName)")} AS name,
            MIN(CASE WHEN r.status IN (${inList}) THEN r.createdAt END) AS first_paid_at,
            CAST(SUM(CASE WHEN r.status IN (${inList}) THEN 1 ELSE 0 END) AS SIGNED)
              AS active_count
       FROM dtl_registrations r
      WHERE r.email LIKE '%@%.%'
        AND r.createdAt >= ?
        -- Inclusive of the closing day. Comparing <= against the date itself
        -- compares against midnight, and would silently drop everything
        -- booked on the last day of the season.
        AND r.createdAt < DATE_ADD(?, INTERVAL 1 DAY)
        AND (r.status IN (${inList}) OR r.status = 'cancelled')
      GROUP BY LOWER(TRIM(r.email))
      ${having}
      ORDER BY first_paid_at`,
    params
  );

  // The two decisions that are not expressible as a WHERE clause - dropping a
  // fully cancelled member when revocation is on, and refusing an address that
  // is not one - are applied by a pure, tested function.
  return toQualifyingMembers(rows, policy);
}
