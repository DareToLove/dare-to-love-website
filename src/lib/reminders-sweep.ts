import "server-only";
import { claimReminder, getReminderCandidates, unclaimReminder } from "@/lib/queries/reminders";
import { getRegistrationById, sessionSummaryFor } from "@/lib/queries/registrations";
import { sendEmail } from "@/lib/email/send";
import { paymentReminderHtml } from "@/lib/email/templates";
import { inSendWindow, shouldRemind } from "@/lib/reminders";

export interface ReminderSweepResult {
  found: number;
  sent: number;
  skipped: string[];
  /** Set when the sweep bailed before looking at anyone. */
  skippedReason?: string;
}

/**
 * Send the one unpaid-registration nudge to everyone currently due one.
 *
 * Lives here rather than in the route because the Vercel Hobby plan allows two
 * cron jobs, so the birthday job runs this sweep as well as its own work. The
 * route remains for manual triggering.
 */
export async function runPaymentReminderSweep(now: Date = new Date()): Promise<ReminderSweepResult> {
  if (!inSendWindow(now)) {
    return { found: 0, sent: 0, skipped: [], skippedReason: "outside send window" };
  }

  const candidates = (await getReminderCandidates()).filter((c) => shouldRemind(c, now));

  let sent = 0;
  const skipped: string[] = [];

  for (const candidate of candidates) {
    try {
      // Claim before sending, so an overlapping run finds it taken.
      if (!(await claimReminder(candidate.id))) {
        skipped.push(`${candidate.id}: already claimed`);
        continue;
      }
      const reg = await getRegistrationById(candidate.id);
      const summary = reg ? await sessionSummaryFor(reg) : null;
      if (!reg || !summary) {
        // The claim was stamped a moment ago and no email went out. Leaving it
        // set would spend this registration's one and only nudge on nothing, so
        // it goes back for the next run the same way a send failure does.
        await unclaimReminder(candidate.id).catch(() => {});
        skipped.push(`${candidate.id}: registration or session missing`);
        continue;
      }
      await sendEmail(
        reg.email,
        `Still want your spot? (${reg.etransfer_ref})`,
        paymentReminderHtml(reg, summary)
      );
      sent++;
    } catch (error) {
      // One bad address must not cost the rest their reminder. Release the
      // claim so the next run can try again.
      console.error("payment reminder failed", candidate.id, String(error));
      await unclaimReminder(candidate.id).catch(() => {});
      skipped.push(`${candidate.id}: ${String(error)}`);
    }
  }

  return { found: candidates.length, sent, skipped };
}
