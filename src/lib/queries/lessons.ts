import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import { lessonOption, type LessonRequestInput } from "@/lib/lessons";

/**
 * Lessons: the database half of src/lib/lessons.ts.
 *
 * Prices live in that file, not in a table - they are quoted on the site and a
 * second copy in the database is a number waiting to disagree with the first.
 * What is stored here is the request, and what was quoted on the day it was
 * made, so a later price change never rewrites what somebody was told.
 */

/** The club's optional deadline on the free bundler lesson. */
export const BUNDLER_LESSON_EXPIRY_SETTING = "bundler_lesson_expires_at";

export async function getSetting(name: string): Promise<string | null> {
  const row = await one<{ value: string }>(`SELECT value FROM dtl_settings WHERE name = ?`, [name]);
  const value = row?.value?.trim();
  return value ? value : null;
}

export async function setSetting(name: string, value: string | null): Promise<void> {
  await exec(
    `INSERT INTO dtl_settings (name, value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE value = VALUES(value)`,
    [name, value ?? ""]
  );
}

/** The deadline on the free bundler lesson, or null for "never expires". */
export function bundlerLessonExpiry(): Promise<string | null> {
  return getSetting(BUNDLER_LESSON_EXPIRY_SETTING);
}

export interface BundlerLessonRow {
  claimed_at: string;
}

/** Whether this bundler has taken their free lesson, and when. */
export async function bundlerLessonFor(email: string): Promise<BundlerLessonRow | null> {
  return one<BundlerLessonRow>(
    `SELECT DATE_FORMAT(claimedAt, '%Y-%m-%d') AS claimed_at
       FROM dtl_bundler_lessons WHERE email = ?`,
    [normalizeEmail(email)]
  );
}

/**
 * Whether this address holds a season or session booking anywhere.
 *
 * That is what makes somebody a bundler, and the free lesson is theirs. Asked
 * of the database rather than of the form: "I am a bundler" is not a claim the
 * browser gets to make.
 */
export async function hasSeasonBooking(email: string): Promise<boolean> {
  const row = await one<{ id: string }>(
    `SELECT CAST(r.id AS CHAR) AS id
       FROM dtl_registrations r
       JOIN dtl_price_options p ON p.id = r.priceOptionId
      WHERE r.email = ? AND p.kind IN ('season','session') AND r.status <> 'cancelled'
      LIMIT 1`,
    [normalizeEmail(email)]
  );
  return row !== null;
}

export interface LessonRequestRow {
  id: string;
  option_id: string;
  /** The coach they asked for, by name, or null for "any". */
  coach_name: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  notes: string | null;
  quoted_cents: number;
  status: "new" | "booked" | "closed";
  staff_note: string;
  created_at: string;
}

const REQUEST_COLS = `CAST(r.id AS CHAR) AS id, r.optionId AS option_id, c.name AS coach_name,
  r.firstName AS first_name, r.lastName AS last_name, r.email, r.phone, r.notes,
  r.quotedCents AS quoted_cents, r.status, r.staffNote AS staff_note,
  DATE_FORMAT(r.createdAt, '%Y-%m-%d %H:%i') AS created_at`;
const REQUEST_FROM = `FROM dtl_lesson_requests r LEFT JOIN dtl_coaches c ON c.id = r.coachId`;

export async function lessonRequests(status?: "new" | "booked" | "closed"): Promise<LessonRequestRow[]> {
  if (status) {
    return q<LessonRequestRow>(
      `SELECT ${REQUEST_COLS} ${REQUEST_FROM} WHERE r.status = ? ORDER BY r.createdAt DESC`,
      [status]
    );
  }
  return q<LessonRequestRow>(
    `SELECT ${REQUEST_COLS} ${REQUEST_FROM} ORDER BY r.createdAt DESC LIMIT 300`
  );
}

/**
 * Records a lesson request, and the free lesson claim when that is what it is.
 *
 * The claim is a row of its own keyed on email, so the second attempt fails on
 * the unique key rather than on a boolean somebody forgot to check. A duplicate
 * is reported back as `alreadyClaimed` rather than thrown: the player asked for
 * something reasonable and the honest answer is "you have already had it".
 */
export async function createLessonRequest(
  input: LessonRequestInput,
  {
    claimBundlerLesson = false,
    claimIntroLesson = false,
  }: { claimBundlerLesson?: boolean; claimIntroLesson?: boolean } = {}
): Promise<{ id: string; alreadyClaimed: boolean; coachName: string | null }> {
  const option = lessonOption(input.optionId);
  const email = normalizeEmail(input.email);

  // A coach id typed into the form that is not a listed coach is dropped, not
  // stored: the request still goes through as "any coach".
  const coach = input.coachId
    ? await one<{ id: number; name: string }>(
        `SELECT id, name FROM dtl_coaches WHERE id = ? AND listed = 1`,
        [input.coachId]
      )
    : null;
  const coachName = coach?.name ?? null;

  const result = await exec(
    `INSERT INTO dtl_lesson_requests
       (optionId, coachId, firstName, lastName, email, phone, notes, quotedCents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.optionId,
      coach?.id ?? null,
      input.firstName,
      input.lastName,
      email,
      input.phone,
      input.notes || null,
      option?.priceCents ?? 0,
    ]
  );
  const id = String(result.insertId);

  // INSERT IGNORE rather than a check-then-insert: two submissions a second
  // apart would both pass a check, and only one may hold the claim. The two
  // gifts have their own tables, so a bundler can still take an intro lesson.
  // Two statements rather than one with the table name interpolated:
  // sql-tables.test.ts reads table names out of the SQL text, and a name
  // built at runtime is exactly what it cannot check.
  if (claimBundlerLesson) {
    const claim = await exec(
      `INSERT IGNORE INTO dtl_bundler_lessons (email, requestId, claimedAt) VALUES (?, ?, CURDATE())`,
      [email, id]
    );
    return { id, alreadyClaimed: claim.affectedRows === 0, coachName };
  }
  if (claimIntroLesson) {
    const claim = await exec(
      `INSERT IGNORE INTO dtl_intro_lessons (email, requestId, claimedAt) VALUES (?, ?, CURDATE())`,
      [email, id]
    );
    return { id, alreadyClaimed: claim.affectedRows === 0, coachName };
  }
  return { id, alreadyClaimed: false, coachName };
}

/** Whether this address has had its free intro lesson. */
export async function introLessonTaken(email: string): Promise<boolean> {
  const row = await one<{ found: number }>(
    `SELECT 1 AS found FROM dtl_intro_lessons WHERE email = ?`,
    [normalizeEmail(email)]
  );
  return row !== null;
}

export async function setLessonRequestStatus(
  id: string,
  status: "new" | "booked" | "closed",
  staffNote: string
): Promise<void> {
  await exec(`UPDATE dtl_lesson_requests SET status = ?, staffNote = ? WHERE id = ?`, [
    status,
    staffNote,
    id,
  ]);
}
