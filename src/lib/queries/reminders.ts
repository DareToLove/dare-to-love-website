import "server-only";
import { q, exec } from "@/lib/db/mysql";
import { REMINDER_GIVE_UP_AFTER_HOURS, type ReminderCandidate } from "@/lib/reminders";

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
        AND createdAt >= NOW() - INTERVAL ? HOUR
      ORDER BY createdAt`,
    [REMINDER_GIVE_UP_AFTER_HOURS]
  );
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
