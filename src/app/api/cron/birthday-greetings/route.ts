import { NextRequest, NextResponse } from "next/server";
import {
  claimBirthdaySend,
  createBirthdayCode,
  getTodaysBirthdayPeople,
  unclaimBirthdaySend,
} from "@/lib/queries/birthdays";
import { sendEmail } from "@/lib/email/send";
import { birthdayHtml } from "@/lib/email/templates";
import { addDays, formatDateLong, todayToronto } from "@/lib/dates";
import { runPaymentReminderSweep } from "@/lib/reminders-sweep";

/** How long a birthday code stays good for. */
const CODE_VALID_DAYS = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const today = todayToronto();
  const year = Number(today.slice(0, 4));
  const expiresAt = addDays(today, CODE_VALID_DAYS);

  const people = await getTodaysBirthdayPeople(today);
  let sent = 0;
  const skipped: string[] = [];

  for (const person of people) {
    try {
      // Claim first: a second run today then finds the slot taken and sends
      // nothing, so nobody gets two cards or two codes.
      if (!(await claimBirthdaySend(person.email, year))) {
        skipped.push(`${person.email}: already greeted this year`);
        continue;
      }
      const code = await createBirthdayCode(person.email, year, expiresAt);
      if (!code) {
        // No code means no greeting worth sending; let tomorrow retry.
        await unclaimBirthdaySend(person.email, year);
        skipped.push(`${person.email}: could not generate a code`);
        continue;
      }
      await sendEmail(
        person.email,
        `Happy birthday, ${person.first_name}! Here's a free drop-in night`,
        birthdayHtml(person.first_name, code.code, formatDateLong(expiresAt))
      );
      sent++;
    } catch (error) {
      // One bad address must not cost everyone else their birthday email, and a
      // person whose greeting blew up gets another go tomorrow.
      console.error("birthday greeting failed", person.email, String(error));
      await unclaimBirthdaySend(person.email, year).catch(() => {});
      skipped.push(`${person.email}: ${String(error)}`);
    }
  }

  // The unpaid-registration nudge rides along here because the Hobby plan
  // allows two cron jobs and this one runs inside the club's send window. It
  // must never take the birthday greetings down with it.
  let reminders: unknown = null;
  try {
    reminders = await runPaymentReminderSweep();
  } catch (error) {
    console.error("payment reminder sweep failed", String(error));
    reminders = { error: String(error) };
  }

  return NextResponse.json({ date: today, found: people.length, sent, skipped, reminders });
}
