import { NextRequest, NextResponse } from "next/server";
import { getRosterForDate } from "@/lib/queries/roster";
import { purgeOldDrafts } from "@/lib/queries/application-drafts";
import { purgeExpiredHolds } from "@/lib/queries/holds";
import { purgeStaleRateLimits } from "@/lib/queries/rate-limit";
import { purgeOldSecurityEvents } from "@/lib/queries/security-events";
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

  // Rate-limit counters outlive their window by nothing, and security events
  // name people, so both expire on a clock rather than accumulating. Like the
  // sweeps above, neither is allowed to take the roster email down with it: the
  // rosters are what coaches depend on tonight, a purge can wait a day.
  let limitsSwept: number | null = null;
  try {
    limitsSwept = await purgeStaleRateLimits();
  } catch (error) {
    console.error("rate limit sweep failed", String(error));
  }

  let eventsPurged: number | null = null;
  try {
    eventsPurged = await purgeOldSecurityEvents();
  } catch (error) {
    console.error("security event purge failed", String(error));
  }

  const admin = adminNotifyEmail();
  if (!admin) return NextResponse.json({ purged, holdsSwept, limitsSwept, eventsPurged, skipped: "no ADMIN_NOTIFY_EMAIL" });

  const day = todayToronto();
  const rosters = await getRosterForDate(day);
  if (rosters.length === 0) return NextResponse.json({ purged, holdsSwept, limitsSwept, eventsPurged, skipped: "no locations today" });

  const sections = rosters
    .map((r) => {
      const rows = r.players
        .map(
          (p) =>
            `<tr><td style="padding:4px 8px;">${esc(p.name)}${
              p.subFor ? `<br><span style="font-size:14px;">sub for ${esc(p.subFor)}</span>` : ""
            }</td><td style="padding:4px 8px;">${esc(p.skill)}</td>` +
            `<td style="padding:4px 8px;">${p.status === "paid" ? "Paid" : `Pending (${p.method})`}</td>` +
            `<td style="padding:4px 8px;">${esc(p.phone)}</td>` +
            // The whole reason the field is collected: the coach on site has the
            // roster open and nothing else to look it up in.
            `<td style="padding:4px 8px;">${
              p.emergencyContact
                ? esc(p.emergencyContact)
                : '<span style="color:#767676;">Not on file</span>'
            }</td></tr>`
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
             <th style="padding:4px 8px;">Paid</th><th style="padding:4px 8px;">Phone</th>
             <th style="padding:4px 8px;">In an emergency, call</th></tr>${rows}</table>`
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
  return NextResponse.json({ sent: true, locations: rosters.length, purged, holdsSwept, limitsSwept, eventsPurged });
}
