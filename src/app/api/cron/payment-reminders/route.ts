import { NextRequest, NextResponse } from "next/server";
import { runPaymentReminderSweep } from "@/lib/reminders-sweep";

/**
 * One nudge for an e-transfer registration that never got paid.
 *
 * No longer on its own schedule: the Hobby plan allows two cron jobs, so the
 * birthday job runs the same sweep. This route stays for manual runs.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { skippedReason, ...result } = await runPaymentReminderSweep();
  if (skippedReason) return NextResponse.json({ skipped: skippedReason, sent: 0 });
  return NextResponse.json(result);
}
