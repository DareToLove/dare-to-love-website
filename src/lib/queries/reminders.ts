import "server-only";
import { q, exec } from "@/lib/db/mysql";
import { PENDING_ETRANSFER_EXPIRE_AFTER_HOURS, type ReminderCandidate } from "@/lib/reminders";

/**
 * Unpaid e-transfer registrations old enough to nudge and not nudged yet.
 *
 * The window is bounded on both ends in SQL as well as in `shouldRemind`, so a
 * cron that has not run for a month does not wake up and mail a hundred people
 * at once about registrations they long since forgot.
 */
export async function getReminderCandidates(): Promise<ReminderCandidate[]> {
  return q<ReminderCandidate>(
    `SELECT CAST(id AS CHAR) AS id, status, paymentMethod AS payment_method,
            createdAt AS created_at, reminderSentAt AS reminder_sent_at
       FROM dtl_registrations
      WHERE status = 'pending_payment'
        AND paymentMethod = 'etransfer'
        AND reminderSentAt IS NULL
        AND createdAt >= UTC_TIMESTAMP() - INTERVAL ? HOUR
      ORDER BY createdAt`,
    [PENDING_ETRANSFER_EXPIRE_AFTER_HOURS]
  );
}

/**
 * Cancels stale public e-transfer holds and returns only rows this invocation
 * actually changed. The guarded update prevents a race with staff marking a
 * transfer paid after the initial candidate query.
 */
export async function expireStaleEtransferRegistrations(): Promise<string[]> {
  // Same rule as shouldExpirePendingEtransfer: the clock runs from the later
  // of createdAt and reminderSentAt, which a staff restore also stamps.
  const stale = `status = 'pending_payment'
        AND paymentMethod = 'etransfer'
        AND createdAt <= UTC_TIMESTAMP() - INTERVAL ? HOUR
        AND (reminderSentAt IS NULL OR reminderSentAt <= UTC_TIMESTAMP() - INTERVAL ? HOUR)`;
  const hours = PENDING_ETRANSFER_EXPIRE_AFTER_HOURS;
  const candidates = await q<{ id: string }>(
    `SELECT CAST(id AS CHAR) AS id FROM dtl_registrations WHERE ${stale} ORDER BY createdAt`,
    [hours, hours]
  );

  const expired: string[] = [];
  for (const candidate of candidates) {
    const result = await exec(
      `UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ? AND ${stale}`,
      [candidate.id, hours, hours]
    );
    if (result.affectedRows > 0) expired.push(candidate.id);
  }
  return expired;
}

/**
 * Cancelled registrations whose reserved discount/code use still needs to be
 * restored. This makes cleanup retryable after a transient database failure,
 * including cancellations performed by staff or Stripe.
 */
export async function getCancelledRegistrationsWithReservedCodes(): Promise<string[]> {
  const tableRows = await q<{ table_name: string }>(
    `SELECT TABLE_NAME AS table_name
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('dtl_dropin_code_redemptions', 'dtl_promo_redemptions')`
  );
  const tables = new Set(tableRows.map((row) => row.table_name));
  const hasDropin = tables.has("dtl_dropin_code_redemptions");
  const hasPromo = tables.has("dtl_promo_redemptions");
  if (!hasDropin && !hasPromo) return [];

  // Identifiers are selected only from the two hard-coded names above; no
  // request or database value is interpolated into the SQL.
  const joins = [
    hasDropin
      ? "LEFT JOIN dtl_dropin_code_redemptions d ON d.registrationId = r.id"
      : "",
    hasPromo
      ? "LEFT JOIN dtl_promo_redemptions p ON p.registrationId = r.id AND p.releasedAt IS NULL"
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  const hasReservedUse = [hasDropin ? "d.id IS NOT NULL" : "", hasPromo ? "p.id IS NOT NULL" : ""]
    .filter(Boolean)
    .join(" OR ");
  const rows = await q<{ id: string }>(
    `SELECT CAST(r.id AS CHAR) AS id
       FROM dtl_registrations r
       ${joins}
      WHERE r.status = 'cancelled'
        AND (${hasReservedUse})
      GROUP BY r.id
      ORDER BY MIN(r.createdAt)
      LIMIT 100`
  );
  return rows.map((row) => row.id);
}

/**
 * Stamps the row before the email goes out. Returns false when another run
 * already claimed it - the same guard the birthday cron uses, so two overlapping
 * invocations cannot both mail the same person.
 */
export async function claimReminder(registrationId: string): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_registrations SET reminderSentAt = NOW()
      WHERE id = ? AND reminderSentAt IS NULL AND status = 'pending_payment'`,
    [registrationId]
  );
  return res.affectedRows > 0;
}

/** Hands the slot back when the send failed, so the next run can retry. */
export async function unclaimReminder(registrationId: string): Promise<void> {
  await exec(`UPDATE dtl_registrations SET reminderSentAt = NULL WHERE id = ?`, [
    registrationId,
  ]);
}
