import "server-only";
import type { ResultSetHeader } from "mysql2/promise";
import { q, one, exec, withTransaction } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { normalizeEmail } from "@/lib/member-key";
import {
  codesEarnedBy,
  mintFor,
  newGiftCode,
  type Promotion,
  type PromotionInput,
} from "@/lib/promotions";
import type { PriceKind } from "@/lib/db/types";
import type { GiftCode } from "@/lib/email/templates";

/**
 * Code promotions: the database half of src/lib/promotions.ts.
 *
 * Every rule about who qualifies and what a code is worth lives in that file
 * and is tested without a database. This one only fetches and writes.
 */

const PROMO_COLS = `CAST(id AS CHAR) AS id, name, triggerKind AS trigger_kind,
  codesPerBuyer AS codes_per_buyer, freeNights AS free_nights,
  usesPerCode AS uses_per_code, newPlayersOnly AS new_players_only,
  DATE_FORMAT(codesExpireAt, '%Y-%m-%d') AS codes_expire_at,
  DATE_FORMAT(startsAt, '%Y-%m-%d') AS starts_at,
  DATE_FORMAT(endsAt, '%Y-%m-%d') AS ends_at, active`;

/** MySQL hands TINYINT(1) back as 0/1; the rest of the app wants booleans. */
function toPromotion(row: Promotion): Promotion {
  return {
    ...row,
    active: Boolean(row.active),
    new_players_only: Boolean(row.new_players_only),
  };
}

export interface PromotionListRow extends Promotion {
  /** How many codes this promotion has minted so far. */
  codes_minted: number;
  /** How many of those have been redeemed. */
  codes_redeemed: number;
}

export async function listPromotions(): Promise<PromotionListRow[]> {
  const rows = await q<PromotionListRow>(
    `SELECT ${PROMO_COLS},
            (SELECT COUNT(*) FROM dtl_promo_grants g WHERE g.promotionId = p.id) AS codes_minted,
            (SELECT COUNT(*)
               FROM dtl_promo_grants g
               JOIN dtl_dropin_code_redemptions r ON r.codeId = g.codeId
              WHERE g.promotionId = p.id) AS codes_redeemed
       FROM dtl_code_promotions p
      ORDER BY active DESC, createdAt DESC`
  );
  return rows.map(toPromotion) as PromotionListRow[];
}

/**
 * The promotion a purchase of this kind would earn codes from, if any.
 *
 * Newest wins when more than one is live for the same kind. Two overlapping
 * promotions on the bundle is a mistake rather than a feature, and quietly
 * choosing the older one would be the surprising half of it.
 */
export async function livePromotionFor(kind: PriceKind, today: string): Promise<Promotion | null> {
  const row = await one<Promotion>(
    `SELECT ${PROMO_COLS}
       FROM dtl_code_promotions p
      WHERE active = 1
        AND triggerKind = ?
        AND (startsAt IS NULL OR startsAt <= ?)
        AND (endsAt IS NULL OR endsAt >= ?)
        AND (codesExpireAt IS NULL OR codesExpireAt >= ?)
      ORDER BY createdAt DESC
      LIMIT 1`,
    [kind, today, today, today]
  );
  return row ? toPromotion(row) : null;
}

/**
 * Every promotion running today, newest first.
 *
 * `livePromotionFor` answers "does this purchase earn codes", one kind at a
 * time, which is the question the payment path asks. A page showing what is on
 * offer asks the other one - what is running at all - and asking it once beats
 * a query per package.
 */
export async function listLivePromotions(today: string): Promise<Promotion[]> {
  const rows = await q<Promotion>(
    `SELECT ${PROMO_COLS}
       FROM dtl_code_promotions p
      WHERE active = 1
        AND (startsAt IS NULL OR startsAt <= ?)
        AND (endsAt IS NULL OR endsAt >= ?)
        AND (codesExpireAt IS NULL OR codesExpireAt >= ?)
      ORDER BY createdAt DESC`,
    [today, today, today]
  );
  return rows.map(toPromotion);
}

/**
 * What kind of thing a registration bought.
 *
 * The registration row stores the price option it chose, not the kind - so this
 * is the one hop between "somebody paid" and "did they buy a bundle".
 */
export async function purchasedKindFor(priceOptionId: string): Promise<PriceKind | null> {
  const row = await one<{ kind: PriceKind }>(
    `SELECT kind FROM dtl_price_options WHERE id = ?`,
    [priceOptionId]
  );
  return row?.kind ?? null;
}

export async function createPromotion(input: PromotionInput): Promise<void> {
  await exec(
    `INSERT INTO dtl_code_promotions
       (name, triggerKind, codesPerBuyer, freeNights, usesPerCode, newPlayersOnly,
        codesExpireAt, startsAt, endsAt)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      input.name.trim(),
      input.triggerKind,
      input.codesPerBuyer,
      input.freeNights,
      input.usesPerCode,
      input.newPlayersOnly ? 1 : 0,
      input.codesExpireAt,
      input.startsAt,
      input.endsAt,
    ]
  );
}

export async function setPromotionActive(id: string, active: boolean): Promise<void> {
  await exec(`UPDATE dtl_code_promotions SET active = ? WHERE id = ?`, [active ? 1 : 0, id]);
}

/**
 * Mint the codes a paid registration has earned, and record who they belong to.
 *
 * Called from markRegistrationPaid(), which is the single place a booking
 * becomes paid - Stripe's webhook, the confirmation page reconciling the same
 * checkout, and a staff member pressing "Mark paid" all route through it. The
 * lookup plus unique key on dtl_promo_grants make concurrent calls idempotent.
 *
 * Returns the codes minted, empty when nothing was earned.
 *
 * **Never throws.** A promotion is a bonus on top of a booking that is already
 * paid for. Failing here must not fail the webhook merely to change a payment
 * that succeeded. Transient database failures are retried here, while the
 * payment transition is still known to belong to the live campaign.
 */
export async function grantPromoCodes({
  registrationId,
  email,
  purchasedKind,
  today,
}: {
  registrationId: string;
  email: string;
  purchasedKind: PriceKind;
  today: string;
}): Promise<{ code: string }[]> {
  let lastError: unknown = null;

  // Retry the whole idempotent grant, not just an individual INSERT. This
  // covers a dropped connection before or during the transaction without ever
  // leaving a code behind: withTransaction rolls every partial attempt back.
  for (let grantAttempt = 0; grantAttempt < 3; grantAttempt++) {
    let promotionId: string | null = null;
    try {
    const promo = await livePromotionFor(purchasedKind, today);
    const count = codesEarnedBy(promo, purchasedKind, today);
    if (!promo || count < 1) return [];
    promotionId = promo.id;

    const address = normalizeEmail(email);
    const already = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_promo_grants
        WHERE registrationId = ? AND promotionId = ?`,
      [registrationId, promo.id]
    );
    if ((already?.c ?? 0) > 0) return [];

      return await withTransaction(async (conn) => {
      const minted: { code: string }[] = [];

      for (const [index, spec] of mintFor(promo, count).entries()) {
        let inserted: { code: string; id: string } | null = null;

        // Retry only a collision on the random code string. The ownership row
        // is written in the same transaction, so any other failure rolls the
        // code back instead of leaving an active, unowned gift in the table.
        for (let attempt = 0; attempt < 3 && !inserted; attempt++) {
          const code = newGiftCode();
          try {
            const [res] = await conn.query<ResultSetHeader>(
              `INSERT INTO dtl_dropin_codes
                 (code, freeNights, usesRemaining, totalUses, expiresAt, note, newPlayersOnly)
               VALUES (?,?,?,?,?,?,?)`,
              [code, spec.freeNights, spec.uses, spec.uses, spec.expiresAt, spec.note,
               spec.newPlayersOnly ? 1 : 0]
            );
            inserted = { code, id: String(res.insertId) };
          } catch (error) {
            if (hasMysqlErrorCode(error, "ER_DUP_ENTRY")) continue;
            throw error;
          }
        }

        if (!inserted) throw new Error("Could not generate a unique gift code after 3 attempts");

        await conn.query<ResultSetHeader>(
          `INSERT INTO dtl_promo_grants (promotionId, registrationId, codeId, email, seq)
           VALUES (?,?,?,?,?)`,
          [promo.id, registrationId, inserted.id, address, index + 1]
        );
        minted.push({ code: inserted.code });
      }

      return minted;
      });
    } catch (error) {
      // A concurrent payment callback may have completed the same grant while
      // this transaction was waiting. Its unique key is the idempotency
      // boundary; the losing transaction has rolled back every code it tried.
      if (promotionId && hasMysqlErrorCode(error, "ER_DUP_ENTRY")) {
        const existing = await one<{ c: number }>(
          `SELECT COUNT(*) AS c FROM dtl_promo_grants
            WHERE registrationId = ? AND promotionId = ?`,
          [registrationId, promotionId]
        ).catch(() => null);
        if ((existing?.c ?? 0) > 0) return [];
      }
      lastError = error;
    }
  }

  console.error("promo codes not granted", registrationId, String(lastError));
  return [];
}

/**
 * The codes one registration earned, for its confirmation email.
 *
 * Keyed on the registration rather than the address, because the email is about
 * this purchase: a household that buys two bundles gets each set in its own
 * confirmation instead of both lists twice.
 */
export async function codesForRegistration(registrationId: string): Promise<GiftCode[]> {
  const rows = await q<{
    code: string;
    free_nights: number;
    expires_at: string | null;
    new_players_only: number;
  }>(
    `SELECT d.code, d.freeNights AS free_nights,
            DATE_FORMAT(d.expiresAt, '%Y-%m-%d') AS expires_at,
            d.newPlayersOnly AS new_players_only
       FROM dtl_promo_grants g
       JOIN dtl_dropin_codes d ON d.id = g.codeId
      WHERE g.registrationId = ?
      ORDER BY g.seq`,
    [registrationId]
  );
  return rows.map((r) => ({
    code: r.code,
    freeNights: r.free_nights,
    expiresAt: r.expires_at,
    newPlayersOnly: Boolean(r.new_players_only),
  }));
}

export interface GrantedCode {
  code: string;
  free_nights: number;
  uses_remaining: number;
  total_uses: number;
  expires_at: string | null;
  new_players_only: boolean;
  active: boolean;
  promotion: string;
}

/**
 * The codes this address has been given to hand out, newest first.
 *
 * Keyed on email like everything else the club calls a member. Read defensively
 * by its callers: a member must be able to see their bookings whether or not
 * this answers.
 */
export async function codesGrantedTo(email: string): Promise<GrantedCode[]> {
  const rows = await q<GrantedCode>(
    `SELECT c.code, c.freeNights AS free_nights, c.usesRemaining AS uses_remaining,
            c.totalUses AS total_uses,
            DATE_FORMAT(c.expiresAt, '%Y-%m-%d') AS expires_at,
            c.newPlayersOnly AS new_players_only, c.active,
            p.name AS promotion
       FROM dtl_promo_grants g
       JOIN dtl_dropin_codes c ON c.id = g.codeId
       JOIN dtl_code_promotions p ON p.id = g.promotionId
      WHERE g.email = ?
      ORDER BY g.createdAt DESC, g.seq ASC`,
    [normalizeEmail(email)]
  );
  return rows.map((r) => ({
    ...r,
    active: Boolean(r.active),
    new_players_only: Boolean(r.new_players_only),
  }));
}
