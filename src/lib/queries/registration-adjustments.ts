import "server-only";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { withTransaction } from "@/lib/db/mysql";
import { refundTotalCents, validateRefund } from "@/lib/registration-refund";
import { todayToronto } from "@/lib/dates";

type Booking = RowDataPacket & {
  status: string; amountCents: number; paymentMethod: string;
  deletedAt: string | null; refundedAt: string | null;
};

// The registration lock serializes double clicks. Return code uses in the same
// transaction as cancellation so a failure cannot leave a half-applied refund.
async function releaseCodes(conn: PoolConnection, id: string) {
  const [promos] = await conn.query<(RowDataPacket & { id: number; promoId: number })[]>(
    `SELECT id, promoId FROM dtl_promo_redemptions
      WHERE registrationId = ? AND releasedAt IS NULL FOR UPDATE`, [id],
  );
  for (const promo of promos) {
    // Stamped, not deleted, so the record of the code used survives (0054).
    await conn.query(`UPDATE dtl_promo_redemptions SET releasedAt = UTC_TIMESTAMP() WHERE id = ?`, [promo.id]);
    await conn.query(`UPDATE dtl_promo_codes SET usesRemaining = usesRemaining + 1 WHERE id = ?`, [promo.promoId]);
  }
  const [codes] = await conn.query<(RowDataPacket & { id: number; codeId: number })[]>(
    `SELECT id, codeId FROM dtl_dropin_code_redemptions WHERE registrationId = ? FOR UPDATE`, [id],
  );
  for (const code of codes) {
    await conn.query(`DELETE FROM dtl_dropin_code_redemptions WHERE id = ?`, [code.id]);
    await conn.query(`UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining + 1 WHERE id = ?`, [code.codeId]);
  }
}

export type RegistrationAdjustment =
  | { kind: "delete" | "undelete" }
  | { kind: "refund"; amount: string; givenOn: string; reference: string };

export async function adjustRegistration(id: string, adjustment: RegistrationAdjustment, actorEmail: string) {
  return withTransaction(async (conn): Promise<{ ok: boolean; error?: string }> => {
    const [rows] = await conn.query<Booking[]>(
      `SELECT status, amountCents, paymentMethod, deletedAt, refundedAt
         FROM dtl_registrations WHERE id = ? FOR UPDATE`, [id],
    );
    const row = rows[0];
    if (!row) return { ok: false, error: "Registration not found." };
    if (adjustment.kind === "undelete") {
      if (!row.deletedAt) return { ok: false, error: "This registration is not deleted." };
      // Recover history only. Restoring a seat is a separate, explicit action.
      await conn.query(`UPDATE dtl_registrations SET deletedAt = NULL WHERE id = ?`, [id]);
      return { ok: true };
    }
    if (row.deletedAt) return { ok: false, error: "This registration is already deleted." };
    if (adjustment.kind === "refund") {
      if (row.refundedAt) return { ok: false, error: "A refund is already recorded for this registration." };
      if (row.status !== "paid" && row.status !== "cancelled")
        return { ok: false, error: "Only a paid or cancelled booking can have a refund recorded." };
      const valid = validateRefund(adjustment.amount, adjustment.givenOn, adjustment.reference,
        refundTotalCents(row.amountCents, row.paymentMethod), todayToronto());
      if (!valid.ok) return valid;
      await conn.query(
        `UPDATE dtl_registrations SET status = 'cancelled', refundedAt = UTC_TIMESTAMP(),
          refundGivenOn = ?, refundAmountCents = ?, refundReference = ?, refundRecordedBy = ?
          WHERE id = ?`,
        [adjustment.givenOn, valid.cents, adjustment.reference.trim(), actorEmail, id],
      );
    } else {
      await conn.query(
        `UPDATE dtl_registrations SET status = 'cancelled', deletedAt = UTC_TIMESTAMP() WHERE id = ?`, [id],
      );
    }
    await releaseCodes(conn, id);
    return { ok: true };
  });
}
