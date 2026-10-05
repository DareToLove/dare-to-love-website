import "server-only";
import { exec } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { prefixedCode } from "@/lib/dropin-code";
import { COURTESY_PROMO_CENTS } from "@/lib/cancellation-notice";

/**
 * The two codes a drop-in or packager gets when their night is cancelled: one
 * free night, bound to their email so it cannot be passed on, and $5 off their
 * next registration. Both expire together.
 */
export async function mintCourtesyCodes(
  email: string,
  expiresAt: string,
  note: string
): Promise<{ rebook: string; promo: string }> {
  const rebook = await insertUnique((code) =>
    exec(
      `INSERT INTO dtl_dropin_codes
         (code, freeNights, usesRemaining, totalUses, expiresAt, note, newPlayersOnly, issuedToEmail)
       VALUES (?, 1, 1, 1, ?, ?, 0, ?)`,
      [code, expiresAt, note, email.trim().toLowerCase()]
    ), "REBOOK");
  const promo = await insertUnique((code) =>
    exec(
      `INSERT INTO dtl_promo_codes
         (code, kind, value, expiresAt, usesRemaining, totalUses, programId, minSpendCents, note)
       VALUES (?, 'amount', ?, ?, 1, 1, NULL, 0, ?)`,
      [code, COURTESY_PROMO_CENTS, expiresAt, `${note} - ${email}`]
    ), "THANKS");
  return { rebook, promo };
}

async function insertUnique(insert: (code: string) => Promise<unknown>, prefix: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = prefixedCode(prefix);
    try {
      await insert(code);
      return code;
    } catch (e) {
      if (!hasMysqlErrorCode(e, "ER_DUP_ENTRY")) throw e;
    }
  }
  throw new Error(`could not mint a unique ${prefix} code`);
}
