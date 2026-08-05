import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { describePromoError, normalizeCode, type PromoCode } from "@/lib/promo-code";

const PROMO_COLS = `CAST(id AS CHAR) AS id, code, kind, value,
  DATE_FORMAT(expiresAt, '%Y-%m-%d') AS expires_at,
  usesRemaining AS uses_remaining, totalUses AS total_uses,
  CAST(programId AS CHAR) AS program_id, minSpendCents AS min_spend_cents,
  note, active, createdAt AS created_at`;

export async function findPromoCode(raw: string): Promise<PromoCode | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  const row = await one<PromoCode>(
    `SELECT ${PROMO_COLS} FROM dtl_promo_codes WHERE code = ?`,
    [code]
  );
  // MySQL hands TINYINT(1) back as 0/1.
  return row ? { ...row, active: Boolean(row.active) } : null;
}

export type ResolvedPromo = { ok: true; promo: PromoCode } | { ok: false; error: string };

/** Loads a promo code and applies every "can this be used" rule in one place. */
export async function resolvePromoCode(
  raw: string,
  today: string,
  subtotalCents: number,
  programId: string | null = null
): Promise<ResolvedPromo> {
  const promo = await findPromoCode(raw);
  const error = describePromoError(promo, today, subtotalCents, programId);
  if (error || !promo) return { ok: false, error: error ?? "We don't recognize that code." };
  return { ok: true, promo };
}

/**
 * Takes one use off, atomically. False means someone else took the last use
 * between the check and here - the caller must not hand out the discount.
 */
export async function reservePromoUse(promoId: string): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_promo_codes SET usesRemaining = usesRemaining - 1
      WHERE id = ? AND usesRemaining > 0 AND active = 1`,
    [promoId]
  );
  return res.affectedRows > 0;
}

/** Puts a reserved use back after the registration it was reserved for failed. */
export async function releasePromoUse(promoId: string): Promise<void> {
  await exec(
    `UPDATE dtl_promo_codes SET usesRemaining = usesRemaining + 1 WHERE id = ?`,
    [promoId]
  );
}

export async function recordPromoRedemption(
  promoId: string,
  registrationId: string,
  discountCents: number
): Promise<void> {
  await exec(
    `INSERT INTO dtl_promo_redemptions (promoId, registrationId, discountCents)
     VALUES (?,?,?)`,
    [promoId, registrationId, discountCents]
  );
}

/**
 * Hands a use back when the booking it discounted is cancelled. Safe to call for
 * any registration: no redemption means no work.
 */
export async function releasePromoForRegistration(registrationId: string): Promise<void> {
  const row = await one<{ id: string; promo_id: string }>(
    `SELECT CAST(id AS CHAR) AS id, CAST(promoId AS CHAR) AS promo_id
       FROM dtl_promo_redemptions WHERE registrationId = ?`,
    [registrationId]
  );
  if (!row) return;
  // Delete first: if the release below fails, a retry can still find the row.
  const deleted = await exec(`DELETE FROM dtl_promo_redemptions WHERE id = ?`, [row.id]);
  if (deleted.affectedRows > 0) await releasePromoUse(row.promo_id);
}

export interface PromoListRow extends PromoCode {
  redemptions: number;
  program_name: string | null;
  created_at: string;
}

export async function listPromoCodes(): Promise<PromoListRow[]> {
  const rows = await q<PromoListRow>(
    `SELECT CAST(c.id AS CHAR) AS id, c.code, c.kind, c.value,
            DATE_FORMAT(c.expiresAt, '%Y-%m-%d') AS expires_at,
            c.usesRemaining AS uses_remaining, c.totalUses AS total_uses,
            CAST(c.programId AS CHAR) AS program_id, c.minSpendCents AS min_spend_cents,
            c.note, c.active, c.createdAt AS created_at,
            p.name AS program_name,
            (SELECT COUNT(*) FROM dtl_promo_redemptions r WHERE r.promoId = c.id) AS redemptions
       FROM dtl_promo_codes c
       LEFT JOIN dtl_programs p ON p.id = c.programId
      ORDER BY c.active DESC, c.createdAt DESC`
  );
  return rows.map((r) => ({ ...r, active: Boolean(r.active) }));
}

export async function createPromoCode(input: {
  code: string;
  kind: "percent" | "amount";
  value: number;
  expiresAt: string | null;
  totalUses: number;
  programId: string | null;
  minSpendCents: number;
  note: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const code = normalizeCode(input.code);
  if (!code) return { ok: false, error: "Please enter a code." };
  if (await findPromoCode(code)) return { ok: false, error: "That code already exists." };
  await exec(
    `INSERT INTO dtl_promo_codes
       (code, kind, value, expiresAt, usesRemaining, totalUses, programId, minSpendCents, note)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      code,
      input.kind,
      input.value,
      input.expiresAt,
      input.totalUses,
      input.totalUses,
      input.programId,
      input.minSpendCents,
      input.note,
    ]
  );
  return { ok: true };
}

/** Staff kill switch. Existing redemptions are untouched. */
export async function setPromoActive(promoId: string, active: boolean): Promise<void> {
  await exec(`UPDATE dtl_promo_codes SET active = ? WHERE id = ?`, [active ? 1 : 0, promoId]);
}
