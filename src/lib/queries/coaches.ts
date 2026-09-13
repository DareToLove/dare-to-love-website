import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";

/**
 * The public coaches page and what feeds it.
 *
 * A coach is listed when staff say so (`listed`), which is separate from
 * existing at all: a coach the club has stopped booking keeps their row and
 * every night they were assigned, and simply drops off the page. Reviews are
 * pending until admin approves - a signed-in player writes one, the club
 * reads it before a stranger does.
 */

export interface ListedCoach {
  id: string;
  name: string;
  photo_url: string | null;
  bio: string;
  credentials: string;
  years_experience: number | null;
  levels: string;
  rate_individual_cents: number | null;
  rate_small_group_cents: number | null;
  rate_large_group_cents: number | null;
  availability: string;
  /** Average of approved ratings, to one decimal, or null with no reviews. */
  rating: number | null;
  review_count: number;
}

/** The fields a coach fills in about themselves, from either form. */
export interface CoachProfileInput {
  name: string;
  email: string;
  phone: string;
  photoUrl: string | null;
  bio: string;
  credentials: string;
  yearsExperience: number | null;
  levels: string;
  rateIndividualCents: number | null;
  rateSmallGroupCents: number | null;
  rateLargeGroupCents: number | null;
  availability: string;
}

/** Reads the profile fields off a form, trimming to the columns. Dollars become cents. */
export function coachProfileFromForm(formData: FormData): CoachProfileInput {
  const s = (key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
  const cents = (key: string) => {
    const raw = s(key, 20).replace(/[^0-9.]/g, "");
    if (!raw) return null;
    const n = Math.round(Number(raw) * 100);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const years = Number(s("yearsExperience", 3));
  return {
    name: s("name", 200),
    email: s("email", 320),
    phone: s("phone", 40),
    photoUrl: s("photoUrl", 2000) || null,
    bio: s("bio", 2000),
    credentials: s("credentials", 500),
    yearsExperience: Number.isInteger(years) && years > 0 && years < 100 ? years : null,
    levels: s("levels", 120),
    rateIndividualCents: cents("rateIndividual"),
    rateSmallGroupCents: cents("rateSmallGroup"),
    rateLargeGroupCents: cents("rateLargeGroup"),
    availability: s("availability", 1000),
  };
}

const PROFILE_COLS = `credentials, yearsExperience, levels, rateIndividualCents,
  rateSmallGroupCents, rateLargeGroupCents, availability`;

/** A coach signing themselves up. Unlisted until staff say otherwise. */
export async function applyAsCoach(input: CoachProfileInput): Promise<void> {
  await exec(
    `INSERT INTO dtl_coaches
       (name, email, phone, photoUrl, bio, listed, ${PROFILE_COLS}, appliedAt)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      input.name, input.email, input.phone, input.photoUrl, input.bio,
      input.credentials, input.yearsExperience, input.levels,
      input.rateIndividualCents, input.rateSmallGroupCents, input.rateLargeGroupCents,
      input.availability,
    ]
  );
}

/** Staff saving a profile, new or existing. */
export async function saveCoach(id: string | null, input: CoachProfileInput, listed: boolean): Promise<void> {
  const values = [
    input.name, input.email, input.phone, input.photoUrl, input.bio, listed ? 1 : 0,
    input.credentials, input.yearsExperience, input.levels,
    input.rateIndividualCents, input.rateSmallGroupCents, input.rateLargeGroupCents,
    input.availability,
  ];
  if (id) {
    await exec(
      `UPDATE dtl_coaches
          SET name = ?, email = ?, phone = ?, photoUrl = ?, bio = ?, listed = ?,
              credentials = ?, yearsExperience = ?, levels = ?, rateIndividualCents = ?,
              rateSmallGroupCents = ?, rateLargeGroupCents = ?, availability = ?
        WHERE id = ?`,
      [...values, id]
    );
  } else {
    await exec(
      `INSERT INTO dtl_coaches (name, email, phone, photoUrl, bio, listed, ${PROFILE_COLS})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values
    );
  }
}

export interface CoachReview {
  id: string;
  coach_id: string;
  rating: number;
  body: string;
  author_name: string;
  author_email: string;
  status: "pending" | "approved";
  created_at: string;
}

const SELECT_REVIEW = `SELECT CAST(id AS CHAR) AS id, CAST(coachId AS CHAR) AS coach_id, rating, body,
                              authorName AS author_name, authorEmail AS author_email, status,
                              DATE_FORMAT(createdAt, '%Y-%m-%d') AS created_at
                         FROM dtl_coach_reviews`;

/** The coaches on /coaches, best-rated first, then by name so a tie is stable. */
export async function listListedCoaches(): Promise<ListedCoach[]> {
  const rows = await q<Omit<ListedCoach, "rating"> & { rating: string | null }>(
    `SELECT CAST(c.id AS CHAR) AS id, c.name, c.photoUrl AS photo_url, c.bio,
            c.credentials, c.yearsExperience AS years_experience, c.levels,
            c.rateIndividualCents AS rate_individual_cents,
            c.rateSmallGroupCents AS rate_small_group_cents,
            c.rateLargeGroupCents AS rate_large_group_cents,
            c.availability,
            ROUND(AVG(r.rating), 1) AS rating, COUNT(r.id) AS review_count
       FROM dtl_coaches c
       LEFT JOIN dtl_coach_reviews r ON r.coachId = c.id AND r.status = 'approved'
      WHERE c.listed = 1
      GROUP BY c.id
      ORDER BY rating DESC, c.name`
  );
  // MySQL hands AVG back as a decimal string.
  return rows.map((r) => ({
    ...r,
    rating: r.rating === null ? null : Number(r.rating),
    review_count: Number(r.review_count),
  }));
}

/** Approved reviews for the public page, newest first, keyed by coach. */
export async function approvedReviewsByCoach(): Promise<Map<string, CoachReview[]>> {
  const rows = await q<CoachReview>(`${SELECT_REVIEW} WHERE status = 'approved' ORDER BY createdAt DESC`);
  const byCoach = new Map<string, CoachReview[]>();
  for (const r of rows) byCoach.set(r.coach_id, [...(byCoach.get(r.coach_id) ?? []), r]);
  return byCoach;
}

/** Everything waiting on admin, oldest first so the queue is worked in order. */
export async function pendingReviews(): Promise<(CoachReview & { coach_name: string })[]> {
  return q<CoachReview & { coach_name: string }>(
    `SELECT CAST(r.id AS CHAR) AS id, CAST(r.coachId AS CHAR) AS coach_id, r.rating, r.body,
            r.authorName AS author_name, r.authorEmail AS author_email, r.status,
            DATE_FORMAT(r.createdAt, '%Y-%m-%d') AS created_at, c.name AS coach_name
       FROM dtl_coach_reviews r
       JOIN dtl_coaches c ON c.id = r.coachId
      WHERE r.status = 'pending'
      ORDER BY r.createdAt`
  );
}

/**
 * One review per player per coach. A second submission replaces the first and
 * goes back to pending, so an edit is read again before it is shown again.
 */
export async function submitReview(input: {
  coachId: string;
  rating: number;
  body: string;
  authorName: string;
  authorEmail: string;
}): Promise<boolean> {
  const listed = await one<{ found: number }>(
    `SELECT 1 AS found FROM dtl_coaches WHERE id = ? AND listed = 1`,
    [input.coachId]
  );
  if (!listed) return false;
  await exec(
    `INSERT INTO dtl_coach_reviews (coachId, rating, body, authorName, authorEmail, status)
          VALUES (?, ?, ?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), body = VALUES(body),
                               authorName = VALUES(authorName), status = 'pending'`,
    [
      input.coachId,
      input.rating,
      input.body.trim().slice(0, 1000),
      input.authorName.trim().slice(0, 200),
      normalizeEmail(input.authorEmail),
    ]
  );
  return true;
}

export async function approveReview(id: string): Promise<void> {
  await exec(`UPDATE dtl_coach_reviews SET status = 'approved' WHERE id = ?`, [id]);
}

export async function deleteReview(id: string): Promise<void> {
  await exec(`DELETE FROM dtl_coach_reviews WHERE id = ?`, [id]);
}
