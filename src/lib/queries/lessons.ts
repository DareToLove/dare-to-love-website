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

const REQUEST_COLS = `CAST(id AS CHAR) AS id, optionId AS option_id, firstName AS first_name,
  lastName AS last_name, email, phone, notes, quotedCents AS quoted_cents, status,
  staffNote AS staff_note, DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i') AS created_at`;

export async function lessonRequests(status?: "new" | "booked" | "closed"): Promise<LessonRequestRow[]> {
  if (status) {
    return q<LessonRequestRow>(
      `SELECT ${REQUEST_COLS} FROM dtl_lesson_requests WHERE status = ? ORDER BY createdAt DESC`,
      [status]
    );
  }
  return q<LessonRequestRow>(
    `SELECT ${REQUEST_COLS} FROM dtl_lesson_requests ORDER BY createdAt DESC LIMIT 300`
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
  { claimBundlerLesson = false }: { claimBundlerLesson?: boolean } = {}
): Promise<{ id: string; alreadyClaimed: boolean }> {
  const option = lessonOption(input.optionId);
  const email = normalizeEmail(input.email);

  const result = await exec(
    `INSERT INTO dtl_lesson_requests
       (optionId, firstName, lastName, email, phone, notes, quotedCents)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.optionId,
      input.firstName,
      input.lastName,
      email,
      input.phone,
      input.notes || null,
      option?.priceCents ?? 0,
    ]
  );
  const id = String(result.insertId);

  if (!claimBundlerLesson) return { id, alreadyClaimed: false };

  // INSERT IGNORE rather than a check-then-insert: two submissions a second
  // apart would both pass a check, and only one may hold the claim.
  const claim = await exec(
    `INSERT IGNORE INTO dtl_bundler_lessons (email, requestId, claimedAt)
     VALUES (?, ?, CURDATE())`,
    [email, id]
  );
  return { id, alreadyClaimed: claim.affectedRows === 0 };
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
