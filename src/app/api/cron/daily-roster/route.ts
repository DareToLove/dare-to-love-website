import { NextRequest, NextResponse } from "next/server";
import { getRosterForDate } from "@/lib/queries/roster";
import { purgeOldDrafts } from "@/lib/queries/application-drafts";
import { purgeExpiredHolds } from "@/lib/queries/holds";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { esc } from "@/lib/email/templates";
import { todayToronto, formatDateLong } from "@/lib/dates";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Unfinished applications hold contact details from people who never signed
  // up for anything, so they expire. Runs before any early return below, and
  // never takes the roster email down with it: the rosters are what coaches
  // depend on, the purge can wait for tomorrow's run.
  let purged: number | null = null;
  try {
    purged = await purgeOldDrafts();
  } catch (error) {
    console.error("draft purge failed", String(error));
  }

  // Expired seat holds already count for nothing - every capacity read filters
  // them out - so sweeping them is tidiness, not correctness, and can fail
  // quietly like the draft purge above.
  let holdsSwept: number | null = null;
  try {
    holdsSwept = await purgeExpiredHolds();
  } catch (error) {
    console.error("seat hold sweep failed", String(error));
  }

  const admin = adminNotifyEmail();
  if (!admin) return NextResponse.json({ purged, holdsSwept, skipped: "no ADMIN_NOTIFY_EMAIL" });

  const day = todayToronto();
  const rosters = await getRosterForDate(day);
  if (rosters.length === 0) return NextResponse.json({ purged, holdsSwept, skipped: "no locations today" });

  const sections = rosters
    .map((r) => {
      const rows = r.players
        .map(
          (p) =>
            `<tr><td style="padding:4px 8px;">${esc(p.name)}</td><td style="padding:4px 8px;">${esc(p.skill)}</td>` +
            `<td style="padding:4px 8px;">${p.status === "paid" ? "Paid" : `Pending (${p.method})`}</td>` +
            `<td style="padding:4px 8px;">${esc(p.phone)}</td></tr>`
        )
        .join("");
      return `
      <h2 style="margin-top:24px;">${r.locationName}, ${r.timeLabel}</h2>
      <p><strong>${r.players.length} / ${r.capacity}</strong> ·
      Coach: ${r.coachNames.length ? r.coachNames.join(", ") : "<strong>none assigned</strong>"}</p>
      ${
        r.players.length
          ? `<table border="1" cellspacing="0" style="border-collapse:collapse;font-size:16px;">
             <tr><th style="padding:4px 8px;">Player</th><th style="padding:4px 8px;">Skill</th>
             <th style="padding:4px 8px;">Paid</th><th style="padding:4px 8px;">Phone</th></tr>${rows}</table>`
          : "<p>No registrations.</p>"
      }`;
    })
    .join("");

  const html = `
  <div style="font-family: Arial, sans-serif; font-size: 18px; color: #141414;">
    <h1 style="color:#e22b2b;">Today's rosters: ${formatDateLong(day)}</h1>
    ${sections}
  </div>`;

  await sendEmail(admin, `Rosters for ${formatDateLong(day)}`, html);
  return NextResponse.json({ sent: true, locations: rosters.length, purged, holdsSwept });
}
