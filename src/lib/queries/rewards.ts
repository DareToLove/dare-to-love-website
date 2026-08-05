import "server-only";
import { randomInt } from "crypto";
import { one, exec } from "@/lib/db/mysql";
import { REWARD_TERMS, type GrantRequest } from "@/lib/rewards";

// Same unambiguous alphabet as the other codes: no I, O, 0, 1, so a code read
// off a phone screen can't be mistyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newRewardCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `PKL-${s}`;
}

export interface GrantedReward {
  code: string;
  freeNights: number;
  expiresAt: string;
  /** True when this grant had already been recorded, so nothing new was minted. */
  alreadyGranted: boolean;
}

/** The reward already issued for this PKLball+ event, if any. */
export async function findGrantBySourceId(sourceId: string): Promise<GrantedReward | null> {
  const row = await one<{ code: string; free_nights: number; expires_at: string }>(
    `SELECT c.code, c.freeNights AS free_nights,
            DATE_FORMAT(c.expiresAt, '%Y-%m-%d') AS expires_at
       FROM dtl_reward_grants g
       JOIN dtl_dropin_codes c ON c.id = g.codeId
      WHERE g.sourceId = ?`,
    [sourceId]
  );
  if (!row) return null;
  return {
    code: row.code,
    freeNights: row.free_nights,
    expiresAt: row.expires_at,
    alreadyGranted: true,
  };
}

/**
 * Mints the code for a reward and records the grant.
 *
 * The grant row is written in the same breath as the code and carries a UNIQUE
 * constraint on `sourceId`, so two webhook deliveries racing each other end with
 * one code: the loser's insert fails and it re-reads the winner's.
 *
 * Codes are bound to the earner's address, so a reward forwarded to a friend is
 * refused at booking.
 */
export async function grantReward(
  req: GrantRequest,
  expiresAt: string
): Promise<GrantedReward> {
  const existing = await findGrantBySourceId(req.id);
  if (existing) return existing;

  const terms = REWARD_TERMS[req.reward];

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newRewardCode();
    const clash = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_dropin_codes WHERE code = ?`,
      [code]
    );
    if ((clash?.c ?? 0) > 0) continue;

    const res = await exec(
      `INSERT INTO dtl_dropin_codes
         (code, kind, freeNights, usesRemaining, totalUses, expiresAt, issuedToEmail, note)
       VALUES (?,?,?,?,?,?,?,?)`,
      [code, terms.kind, terms.freeNights, 1, 1, expiresAt, req.email, `PKLball+ ${req.reward}`]
    );
    const codeId = res.insertId;

    try {
      await exec(
        `INSERT INTO dtl_reward_grants (sourceId, reward, email, codeId, referrals)
         VALUES (?,?,?,?,?)`,
        [
          req.id,
          req.reward,
          req.email,
          codeId,
          req.referrals?.length ? JSON.stringify(req.referrals) : null,
        ]
      );
    } catch (e) {
      // Another delivery won the race on sourceId. Drop the code we just minted
      // and hand back theirs, so the player never sees two.
      await exec(`DELETE FROM dtl_dropin_codes WHERE id = ?`, [codeId]).catch(() => {});
      const winner = await findGrantBySourceId(req.id);
      if (winner) return winner;
      throw e;
    }

    return { code, freeNights: terms.freeNights, expiresAt, alreadyGranted: false };
  }

  throw new Error("could not generate an unused reward code");
}
