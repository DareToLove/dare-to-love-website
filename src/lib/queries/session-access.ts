import "server-only";
import { randomBytes } from "node:crypto";
import { q, one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import {
  dropinsOpenToPublic,
  gateVerdict,
  type GateAccess,
  type GateVerdict,
} from "@/lib/session-gate";

/**
 * Reading and writing the gate on a private group's session.
 *
 * The decision itself is pure and lives in src/lib/session-gate.ts; this file
 * only fetches what that decision needs and writes what an ambassador changes.
 *
 * Every function here treats "no row" as "this session is public". That is the
 * state every session was in before gating existed, so nothing needed a
 * backfill and nothing here may report a missing row as an error.
 */

export interface SessionAccessRow extends GateAccess {
  id: string;
  session_id: string;
  label: string;
  /**
   * Whether the public finder may sell drop-ins on this court. Off by default:
   * a gated court is one whose ambassador decides who plays, and the card
   * otherwise offers "Join drop-in list" to a page that turns the visitor away.
   */
  allow_dropins: boolean;
  created_at: string;
}

interface RawAccess {
  id: number;
  session_id: number;
  token: string;
  require_sign_in: number;
  require_allowlist: number;
  label: string;
  allow_dropins: number;
  created_at: string;
}

function toRow(raw: RawAccess): SessionAccessRow {
  return {
    id: String(raw.id),
    session_id: String(raw.session_id),
    token: raw.token,
    // MySQL hands TINYINT(1) back as 0/1.
    require_sign_in: Boolean(raw.require_sign_in),
    require_allowlist: Boolean(raw.require_allowlist),
    label: raw.label,
    allow_dropins: Boolean(raw.allow_dropins),
    created_at: raw.created_at,
  };
}

const SELECT_ACCESS = `SELECT id, sessionId AS session_id, token,
                              requireSignIn AS require_sign_in,
                              requireAllowlist AS require_allowlist,
                              label, allowDropins AS allow_dropins, createdAt AS created_at
                         FROM dtl_session_access`;

/** The gate on one session, or null when it is public. */
export async function getSessionAccess(sessionId: string): Promise<SessionAccessRow | null> {
  const raw = await one<RawAccess>(`${SELECT_ACCESS} WHERE sessionId = ?`, [sessionId]);
  return raw ? toRow(raw) : null;
}

/** Every gated session, for the admin list. */
export async function getAllSessionAccess(): Promise<SessionAccessRow[]> {
  const rows = await q<RawAccess>(`${SELECT_ACCESS} ORDER BY createdAt DESC`);
  return rows.map(toRow);
}

/** Whether one address is on a session's allow list. */
export async function isEmailAllowed(sessionId: string, email: string): Promise<boolean> {
  const row = await one<{ found: number }>(
    `SELECT 1 AS found FROM dtl_session_allowlist WHERE sessionId = ? AND email = ? LIMIT 1`,
    [sessionId, normalizeEmail(email)]
  );
  return row !== null;
}

export async function getAllowlist(sessionId: string): Promise<string[]> {
  const rows = await q<{ email: string }>(
    `SELECT email FROM dtl_session_allowlist WHERE sessionId = ? ORDER BY email`,
    [sessionId]
  );
  return rows.map((r) => r.email);
}

/**
 * The verdict for somebody looking at the registration page.
 *
 * `email` is whatever address we already know - a signed-in player's - and null
 * when we know none. It is deliberately not the address typed into the form:
 * that one is checked at submit time by `assertGateAllows`, because a page
 * render is a hint and the action is the enforcement.
 */
export async function verdictForVisitor(
  sessionId: string,
  { presented, email }: { presented: string | null; email: string | null }
): Promise<{ verdict: GateVerdict; access: SessionAccessRow | null }> {
  const access = await getSessionAccess(sessionId);
  if (!access) return { verdict: "open", access: null };

  const emailAllowed =
    access.require_allowlist && email ? await isEmailAllowed(sessionId, email) : null;

  return {
    verdict: gateVerdict({ access, presented, signedIn: Boolean(email), emailAllowed }),
    access,
  };
}

/**
 * The check the registration action must run before writing a row.
 *
 * `allowed` is whether this booking may proceed. A public session always
 * passes. A gated one needs the token, and needs the *submitted* address to be
 * on the allow list when the group asked for one - which is the only moment
 * that address is known, and therefore the only place the allow list can
 * actually be enforced.
 *
 * `gated` is returned alongside because the caller needs it for a second
 * decision and should not pay for a second query: a gated session is marked
 * `full` on purpose, and that closure must not apply to somebody holding the
 * group's link.
 *
 * `require_sign_in` is not re-checked here: it is enforced on the page that
 * produced this submission, and a signed-in session is not something the form
 * carries. It is a UI gate, not a second secret - the token is what stands
 * between a stranger and this session.
 */
export async function assertGateAllows(
  sessionId: string,
  { presented, email, priceKind }: { presented: string | null; email: string; priceKind: string }
): Promise<{ allowed: boolean; gated: boolean }> {
  const access = await getSessionAccess(sessionId);
  if (!access) return { allowed: true, gated: false };

  const verdict = gateVerdict({
    access,
    presented,
    signedIn: true,
    emailAllowed: access.require_allowlist ? await isEmailAllowed(sessionId, email) : null,
  });
  // The public may buy a night, never a season, at a court the club opened to drop-ins.
  const dropin = priceKind === "dropin" && dropinsOpenToPublic(access, verdict);
  return { allowed: verdict === "open" || dropin, gated: true };
}

/** 64 lowercase hex characters, the shape `isGateToken` accepts. */
export function newGateToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Opens a gate on a session, or returns the one already there.
 *
 * Idempotent because two staff members opening the same gate should not produce
 * two tokens, one of which is quietly already in a group chat.
 */
export async function openGate(sessionId: string, label: string): Promise<SessionAccessRow> {
  const existing = await getSessionAccess(sessionId);
  if (existing) return existing;

  await exec(
    `INSERT INTO dtl_session_access (sessionId, token, label) VALUES (?, ?, ?)`,
    [sessionId, newGateToken(), label.trim().slice(0, 200)]
  );
  const created = await getSessionAccess(sessionId);
  if (!created) throw new Error(`gate for session ${sessionId} vanished after insert`);
  return created;
}

/**
 * Issues a new token, which is what revoking a link means: every copy of the
 * old one stops working at once, including the copy that was forwarded.
 */
export async function rotateGateToken(sessionId: string): Promise<string> {
  const token = newGateToken();
  await exec(`UPDATE dtl_session_access SET token = ? WHERE sessionId = ?`, [token, sessionId]);
  return token;
}

export async function setGateLabel(sessionId: string, label: string): Promise<void> {
  await exec(`UPDATE dtl_session_access SET label = ? WHERE sessionId = ?`, [
    label.trim().slice(0, 200),
    sessionId,
  ]);
}

export async function setGateRequirements(
  sessionId: string,
  { requireSignIn, requireAllowlist }: { requireSignIn: boolean; requireAllowlist: boolean }
): Promise<void> {
  await exec(
    `UPDATE dtl_session_access SET requireSignIn = ?, requireAllowlist = ? WHERE sessionId = ?`,
    [requireSignIn ? 1 : 0, requireAllowlist ? 1 : 0, sessionId]
  );
}

/** Staff only - see setGateOptions in the admin actions. An ambassador cannot open their own court to the public. */
export async function setGateDropins(sessionId: string, allow: boolean): Promise<void> {
  await exec(`UPDATE dtl_session_access SET allowDropins = ? WHERE sessionId = ?`, [
    allow ? 1 : 0,
    sessionId,
  ]);
}

/** Makes the session public again. The allow list goes with it. */
export async function closeGate(sessionId: string): Promise<void> {
  await exec(`DELETE FROM dtl_session_allowlist WHERE sessionId = ?`, [sessionId]);
  await exec(`DELETE FROM dtl_session_access WHERE sessionId = ?`, [sessionId]);
}

/** Adds one address. Already-present addresses are left alone, not duplicated. */
export async function addToAllowlist(sessionId: string, email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  await exec(
    `INSERT IGNORE INTO dtl_session_allowlist (sessionId, email) VALUES (?, ?)`,
    [sessionId, normalized]
  );
}

export async function removeFromAllowlist(sessionId: string, email: string): Promise<void> {
  await exec(`DELETE FROM dtl_session_allowlist WHERE sessionId = ? AND email = ?`, [
    sessionId,
    normalizeEmail(email),
  ]);
}
