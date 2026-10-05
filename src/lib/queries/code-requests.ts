import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { prefixedCode } from "@/lib/dropin-code";
import { addDays, formatDateLong, todayToronto } from "@/lib/dates";
import { CODE_REQUEST_DAYS, describeCodeRequest, type CodeRequestKind } from "@/lib/code-requests";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { adminCodeRequestHtml, codeGrantedHtml } from "@/lib/email/templates";

export interface CodeRequestRow {
  id: string;
  session_id: string;
  location_name: string;
  requested_by: string;
  player_name: string;
  player_email: string;
  kind: CodeRequestKind;
  quantity: number;
  reason: string;
  status: "pending" | "approved" | "declined";
  code: string | null;
  decided_by: string | null;
  created_at: string;
}

const COLS = `CAST(cr.id AS CHAR) AS id, CAST(cr.sessionId AS CHAR) AS session_id, l.name AS location_name,
  cr.requestedBy AS requested_by, cr.playerName AS player_name, cr.playerEmail AS player_email,
  cr.kind, cr.quantity, cr.reason, cr.status, cr.code, cr.decidedBy AS decided_by,
  cr.createdAt AS created_at`;
const FROM = `FROM dtl_code_requests cr
  JOIN dtl_sessions s ON s.id = cr.sessionId
  JOIN dtl_locations l ON l.id = s.locationId`;

export async function createCodeRequest(r: {
  sessionId: string;
  requestedBy: string;
  playerName: string;
  playerEmail: string;
  kind: CodeRequestKind;
  quantity: number;
  reason: string;
}): Promise<void> {
  await exec(
    `INSERT INTO dtl_code_requests (sessionId, requestedBy, playerName, playerEmail, kind, quantity, reason)
     VALUES (?,?,?,?,?,?,?)`,
    [r.sessionId, r.requestedBy, r.playerName, r.playerEmail, r.kind, r.quantity, r.reason]
  );
  const notify = adminNotifyEmail();
  if (notify)
    await sendEmail(
      notify,
      `Code request from ${r.requestedBy}`,
      adminCodeRequestHtml({ ambassador: r.requestedBy, ...r, worth: describeCodeRequest(r.kind, r.quantity) })
    );
}

export async function listCodeRequests(): Promise<CodeRequestRow[]> {
  return q<CodeRequestRow>(
    `SELECT ${COLS} ${FROM} ORDER BY cr.status <> 'pending', cr.createdAt DESC LIMIT 200`
  );
}

/** What one ambassador has asked for on one court, newest first. */
export async function codeRequestsForSession(sessionId: string): Promise<CodeRequestRow[]> {
  return q<CodeRequestRow>(`SELECT ${COLS} ${FROM} WHERE cr.sessionId = ? ORDER BY cr.createdAt DESC LIMIT 20`, [
    sessionId,
  ]);
}

/**
 * Mints the code and emails the player. Claimed first, by moving the row off
 * 'pending', so a double-click cannot mint two codes.
 */
export async function approveCodeRequest(id: string, staffEmail: string): Promise<void> {
  const claimed = await exec(
    `UPDATE dtl_code_requests SET status = 'approved', decidedBy = ?, decidedAt = NOW()
      WHERE id = ? AND status = 'pending'`,
    [staffEmail, id]
  );
  if (claimed.affectedRows === 0) return;
  const r = await one<CodeRequestRow>(`SELECT ${COLS} ${FROM} WHERE cr.id = ?`, [id]);
  if (!r) return;

  const expiresAt = addDays(todayToronto(), CODE_REQUEST_DAYS);
  const note = `Ambassador request #${r.id} (${r.requested_by}): ${r.reason}`.slice(0, 255);
  let code = "";
  for (let attempt = 0; attempt < 3 && !code; attempt++) {
    const candidate = prefixedCode(r.kind === "free_nights" ? "AMB" : "AMBOFF");
    try {
      if (r.kind === "free_nights") {
        // One code, one use per night, bound to the player's address - the
        // club's multi-night pass recipe.
        await exec(
          `INSERT INTO dtl_dropin_codes
             (code, freeNights, usesRemaining, totalUses, expiresAt, note, newPlayersOnly, issuedToEmail)
           VALUES (?, 1, ?, ?, ?, ?, 0, ?)`,
          [candidate, r.quantity, r.quantity, expiresAt, note, r.player_email]
        );
      } else {
        await exec(
          `INSERT INTO dtl_promo_codes
             (code, kind, value, expiresAt, usesRemaining, totalUses, programId, minSpendCents, note)
           VALUES (?, 'amount', ?, ?, 1, 1, NULL, 0, ?)`,
          [candidate, r.quantity, expiresAt, note]
        );
      }
      code = candidate;
    } catch (e) {
      if (!hasMysqlErrorCode(e, "ER_DUP_ENTRY")) throw e;
    }
  }
  if (!code) throw new Error(`could not mint a code for request ${id}`);
  await exec(`UPDATE dtl_code_requests SET code = ? WHERE id = ?`, [code, id]);
  await sendEmail(
    r.player_email,
    "A code from DARE to LOVE Sports Club",
    codeGrantedHtml({
      firstName: r.player_name.split(" ")[0],
      code,
      worth: describeCodeRequest(r.kind, r.quantity),
      expiresLabel: formatDateLong(expiresAt),
    })
  );
}

export async function declineCodeRequest(id: string, staffEmail: string): Promise<void> {
  await exec(
    `UPDATE dtl_code_requests SET status = 'declined', decidedBy = ?, decidedAt = NOW()
      WHERE id = ? AND status = 'pending'`,
    [staffEmail, id]
  );
}
