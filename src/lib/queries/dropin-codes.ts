import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { q, one, exec, withTransaction } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { describeCodeError, normalizeCode } from "@/lib/dropin-code";
import type { DropinCode } from "@/lib/db/types";

const CODE_COLS = `CAST(id AS CHAR) AS id, code, kind, freeNights AS free_nights,
  usesRemaining AS uses_remaining, totalUses AS total_uses,
  DATE_FORMAT(expiresAt, '%Y-%m-%d') AS expires_at,
  issuedToEmail AS issued_to_email, note, active, createdAt AS created_at`;

export async function findDropinCode(raw: string): Promise<DropinCode | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  const row = await one<DropinCode>(
    `SELECT ${CODE_COLS} FROM dtl_dropin_codes WHERE code = ?`,
    [code]
  );
  // MySQL hands TINYINT(1) back as 0/1.
  return row ? { ...row, active: Boolean(row.active) } : null;
}

export type ResolvedCode =
  | { ok: true; code: DropinCode }
  | { ok: false; error: string };

/**
 * Loads a code and applies every "can this be used" rule in one place.
 * `email` is the registrant's address, or null when it isn't known yet.
 */
export async function resolveDropinCode(
  raw: string,
  today: string,
  email: string | null = null
): Promise<ResolvedCode> {
  const code = await findDropinCode(raw);
  const error = describeCodeError(code, today, email);
  if (error || !code) return { ok: false, error: error ?? "We don't recognize that code." };
  return { ok: true, code };
}

/**
 * Takes one use off a code, atomically. False means someone else took the last
 * use between the check and here - the caller must not hand out the discount.
 */
export async function reserveCodeUse(codeId: string): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining - 1
      WHERE id = ? AND usesRemaining > 0 AND active = 1`,
    [codeId]
  );
  return res.affectedRows > 0;
}

/** Puts a reserved use back after the registration it was reserved for failed. */
export async function releaseCodeUse(codeId: string): Promise<void> {
  await exec(
    `UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining + 1 WHERE id = ?`,
    [codeId]
  );
}

export async function recordRedemption(
  codeId: string,
  registrationId: string,
  nightsFree: number
): Promise<void> {
  await exec(
    `INSERT INTO dtl_dropin_code_redemptions (codeId, registrationId, nightsFree)
     VALUES (?,?,?)`,
    [codeId, registrationId, nightsFree]
  );
}

/**
 * Hands a code use back when the booking it paid for is cancelled - otherwise a
 * one-use birthday code dies with a registration the player never went through
 * with. Safe to call for any registration: no redemption means no work.
 */
export async function releaseRedemptionForRegistration(registrationId: string): Promise<void> {
  try {
    await withTransaction(async (conn) => {
      type RedemptionRow = RowDataPacket & { id: string; code_id: string };
      const [rows] = await conn.query<RedemptionRow[]>(
        `SELECT CAST(id AS CHAR) AS id, CAST(codeId AS CHAR) AS code_id
           FROM dtl_dropin_code_redemptions
          WHERE registrationId = ?
          FOR UPDATE`,
        [registrationId]
      );
      const row = rows[0];
      if (!row) return;

      // These two statements must commit together. If restoring the use fails,
      // rollback restores the redemption row so a later cleanup can retry.
      const [deleted] = await conn.query<ResultSetHeader>(
        `DELETE FROM dtl_dropin_code_redemptions WHERE id = ?`,
        [row.id]
      );
      if (deleted.affectedRows > 0) {
        await conn.query(
          `UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining + 1 WHERE id = ?`,
          [row.code_id]
        );
      }
    });
  } catch (error) {
    // Older deployments can predate this optional redemption table. With no
    // table there cannot be a reserved use to restore, so cancellation remains
    // safe without turning unrelated cleanup into a failure.
    if (hasMysqlErrorCode(error, "ER_NO_SUCH_TABLE")) return;
    throw error;
  }
}

export interface CodeListRow extends DropinCode {
  redemptions: number;
}

export async function listDropinCodes(): Promise<CodeListRow[]> {
  const rows = await q<CodeListRow>(
    `SELECT CAST(c.id AS CHAR) AS id, c.code, c.freeNights AS free_nights,
            c.kind, c.usesRemaining AS uses_remaining, c.totalUses AS total_uses,
            DATE_FORMAT(c.expiresAt, '%Y-%m-%d') AS expires_at,
            c.issuedToEmail AS issued_to_email, c.note, c.active, c.createdAt AS created_at,
            (SELECT COUNT(*) FROM dtl_dropin_code_redemptions r WHERE r.codeId = c.id) AS redemptions
       FROM dtl_dropin_codes c
      ORDER BY c.active DESC, c.createdAt DESC`
  );
  return rows.map((r) => ({ ...r, active: Boolean(r.active) }));
}

/** The code applied to a registration, for the confirmation email. */
export async function getRedemptionForRegistration(
  registrationId: string
): Promise<{ code: string; nights_free: number } | null> {
  return one<{ code: string; nights_free: number }>(
    `SELECT c.code, r.nightsFree AS nights_free
       FROM dtl_dropin_code_redemptions r
       JOIN dtl_dropin_codes c ON c.id = r.codeId
      WHERE r.registrationId = ?`,
    [registrationId]
  );
}
