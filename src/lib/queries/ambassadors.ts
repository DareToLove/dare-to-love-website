import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";

/**
 * Who runs which location.
 *
 * An ambassador is the person who arranges a court for a private group - the
 * club's own word for the role. They are assigned per session, not per night,
 * which is what separates them from a coach: a coach is booked for an evening,
 * an ambassador holds the location for the season.
 *
 * Identity lives in Supabase (`profiles.role = 'ambassador'`) and the
 * assignment lives here in MySQL, the same split vendors use. Nothing about
 * this role is added to a table PKLball+ reads.
 *
 * **Every write an ambassador makes must go through `isAmbassadorFor` first.**
 * They can mark a member's booking paid, and an ambassador able to do that on
 * somebody else's session is the one real hole in this feature. There is no
 * second check further down: this is it.
 */

/**
 * The club's own ambassador account, named on every court (2026-10-07). New
 * venues get it in `createVenue`; existing ones were backfilled by 0056. It can
 * mark bookings paid anywhere, so guard its password like an admin's.
 */
export const HOUSE_AMBASSADOR = { email: "admin@ambassador.ca", name: "DTL Admin" } as const;

export interface AmbassadorAssignment {
  id: string;
  session_id: string;
  email: string;
  name: string;
  /**
   * What this person is on this court - "Court captain", "Group organiser",
   * "School contact". Kept apart from `name` so a list can print both, and
   * empty whenever nobody has been given one, which is most of them.
   *
   * Per assignment rather than per person: somebody can be the captain of one
   * court and simply a helper on another.
   */
  title: string;
  user_id: string | null;
  created_at: string;
}

interface RawAssignment {
  id: number;
  session_id: number;
  email: string;
  name: string;
  title: string;
  user_id: string | null;
  created_at: string;
}

const SELECT_ASSIGNMENT = `SELECT id, sessionId AS session_id, email, name, title,
                                  supabaseUserId AS user_id, createdAt AS created_at
                             FROM dtl_session_ambassadors`;

function toAssignment(raw: RawAssignment): AmbassadorAssignment {
  return {
    id: String(raw.id),
    session_id: String(raw.session_id),
    email: raw.email,
    name: raw.name,
    title: raw.title,
    user_id: raw.user_id,
    created_at: raw.created_at,
  };
}

/**
 * Attaches a Supabase account to the assignments already waiting on its address.
 *
 * Called on every ambassador sign-in. Staff name an ambassador by email before
 * that person has ever made an account - it is the only order the club can work
 * in - so the account and the assignment meet here, the first time they sign in.
 *
 * Only fills rows that have no account yet. An assignment already claimed by a
 * different user id is left alone: two accounts on one address is a mistake to
 * look at, not one to resolve silently in favour of whoever signed in last.
 */
export async function linkAmbassadorAccount(userId: string, email: string): Promise<void> {
  await exec(
    `UPDATE dtl_session_ambassadors SET supabaseUserId = ?
      WHERE email = ? AND supabaseUserId IS NULL`,
    [userId, normalizeEmail(email)]
  );
}

/** Whether this account may act on this session. The only authorization check. */
export async function isAmbassadorFor(userId: string, sessionId: string): Promise<boolean> {
  const row = await one<{ found: number }>(
    `SELECT 1 AS found FROM dtl_session_ambassadors
      WHERE supabaseUserId = ? AND sessionId = ? LIMIT 1`,
    [userId, sessionId]
  );
  return row !== null;
}

export interface AmbassadorSession {
  session_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  season_start: string;
  season_end: string;
  status: string;
  location_name: string;
  location_address: string;
  program_name: string;
  program_slug: string;
  /** The cap the night list quotes: "max. 20 players". */
  capacity: number;
  /** The group's name, from the gate. Empty when this session has no gate. */
  gate_label: string;
  /** Null when the session is not gated - the ambassador has no link to share. */
  gate_token: string | null;
}

/** The locations this account runs, soonest weekday first. */
export async function getAmbassadorSessions(userId: string): Promise<AmbassadorSession[]> {
  return q<AmbassadorSession>(
    `SELECT CAST(s.id AS CHAR) AS session_id, s.weekday, s.startTime AS start_time, s.endTime AS end_time,
            s.seasonStart AS season_start, s.seasonEnd AS season_end, s.status,
            l.name AS location_name, l.address AS location_address,
            COALESCE(s.capacity, l.defaultCapacity) AS capacity,
            p.name AS program_name, p.slug AS program_slug,
            COALESCE(a.label, '') AS gate_label, a.token AS gate_token
       FROM dtl_session_ambassadors amb
       JOIN dtl_sessions s ON s.id = amb.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
       LEFT JOIN dtl_session_access a ON a.sessionId = s.id
      WHERE amb.supabaseUserId = ?
      ORDER BY s.weekday, s.startTime`,
    [userId]
  );
}

/** Everyone assigned to one session, for the admin page and the ambassador's own. */
export async function getAmbassadorsForSession(
  sessionId: string
): Promise<AmbassadorAssignment[]> {
  const rows = await q<RawAssignment>(
    `${SELECT_ASSIGNMENT} WHERE sessionId = ? ORDER BY name, email`,
    [sessionId]
  );
  return rows.map(toAssignment);
}

/** Every assignment, for the admin list. */
export async function getAllAmbassadors(): Promise<AmbassadorAssignment[]> {
  const rows = await q<RawAssignment>(`${SELECT_ASSIGNMENT} ORDER BY createdAt DESC`);
  return rows.map(toAssignment);
}

/**
 * Names an ambassador for a session.
 *
 * Idempotent on (session, address): naming the same person twice updates the
 * name and title they are listed under rather than failing, because the second
 * attempt is almost always somebody fixing a typo in the first.
 *
 * This does not create their account. An administrator makes that separately,
 * with `profiles.role = 'ambassador'`; the two meet at their first sign-in.
 */
export async function addAmbassador(
  sessionId: string,
  { email, name, title = "" }: { email: string; name: string; title?: string }
): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  await exec(
    `INSERT INTO dtl_session_ambassadors (sessionId, email, name, title) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), title = VALUES(title)`,
    [sessionId, normalized, name.trim().slice(0, 200), title.trim().slice(0, 120)]
  );
}

export async function removeAmbassador(sessionId: string, email: string): Promise<void> {
  await exec(`DELETE FROM dtl_session_ambassadors WHERE sessionId = ? AND email = ?`, [
    sessionId,
    normalizeEmail(email),
  ]);
}
