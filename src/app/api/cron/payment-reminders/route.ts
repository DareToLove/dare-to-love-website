import { NextRequest, NextResponse } from "next/server";
import {
  claimReminder,
  getReminderCandidates,
  unclaimReminder,
} from "@/lib/queries/reminders";
import { getRegistrationById, sessionSummaryFor } from "@/lib/queries/registrations";
import { sendEmail } from "@/lib/email/send";
import { paymentReminderHtml } from "@/lib/email/templates";
import { inSendWindow, shouldRemind } from "@/lib/reminders";

/**
 * One nudge for an e-transfer registration that never got paid.
 *
 * Scheduled hourly rather than daily so the note lands roughly a day after the
 * registration whatever time it was made, but it only actually sends inside the
 * club's waking hours - most runs do nothing.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const now = new Date();
  if (!inSendWindow(now)) {
    return NextResponse.json({ skipped: "outside send window", sent: 0 });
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

  return NextResponse.json({ found: candidates.length, sent, skipped });
}
