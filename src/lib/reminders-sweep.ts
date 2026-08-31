import "server-only";
import {
  claimReminder,
  expireStaleEtransferRegistrations,
  getCancelledRegistrationsWithReservedCodes,
  getReminderCandidates,
  unclaimReminder,
} from "@/lib/queries/reminders";
import { getRegistrationById, sessionSummaryFor } from "@/lib/queries/registrations";
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import { runStripePendingSweep, type StripeSweepResult } from "@/lib/queries/stripe-sweep";
import { sendEmail } from "@/lib/email/send";
import { paymentReminderHtml } from "@/lib/email/templates";
import { inSendWindow, shouldRemind } from "@/lib/reminders";

export interface ReminderSweepResult {
  found: number;
  sent: number;
  expired: string[];
  skipped: string[];
  /** Set when the sweep bailed before looking at anyone. */
  skippedReason?: string;
  /**
   * What happened to abandoned card bookings. Separate from `expired`, which
   * has always meant unpaid e-transfers, so the two are not confused in the
   * cron log.
   */
  stripe: StripeSweepResult;
}

/**
 * Send the one unpaid-registration nudge to everyone currently due one.
 *
 * Lives here rather than in the route because the Vercel Hobby plan allows two
 * cron jobs, so the birthday job runs this sweep as well as its own work. The
 * route remains for manual triggering.
 */
export async function runPaymentReminderSweep(now: Date = new Date()): Promise<ReminderSweepResult> {
  const skipped: string[] = [];
  const expired = await expireStaleEtransferRegistrations();

  /**
   * Card bookings started and never finished.
   *
   * Runs before the code cleanup below, so anything this cancels has its
   * reserved drop-in and promo uses handed back in the same pass rather than a
   * day later. Until this existed, an abandoned card checkout held its code
   * uses for good whenever Stripe's expiry webhook did not arrive - which for a
   * bundler campaign handing out hundreds of five-use codes is a promotion that
   * quietly stops working.
   */
  const stripe = await runStripePendingSweep();
  const codeCleanup = await getCancelledRegistrationsWithReservedCodes();
  for (const registrationId of codeCleanup) {
    try {
      await releaseRedemptionForRegistration(registrationId);
      await releasePromoForRegistration(registrationId);
    } catch (error) {
      console.error("expired registration code release failed", registrationId, String(error));
      skipped.push(`${registrationId}: code release failed: ${String(error)}`);
    }
  }

  if (!inSendWindow(now)) {
    return { found: 0, sent: 0, expired, skipped, stripe, skippedReason: "outside send window" };
  }

  const candidates = (await getReminderCandidates()).filter((c) => shouldRemind(c, now));

  let sent = 0;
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

  return { found: candidates.length, sent, expired, skipped, stripe };
}
