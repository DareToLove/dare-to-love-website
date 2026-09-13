import { NextRequest, NextResponse } from "next/server";
import { currentUser, requestActor } from "@/lib/auth";
import { csvRow } from "@/lib/csv";
import { q } from "@/lib/db/mysql";
import { recordSecurityEvent } from "@/lib/queries/security-events";

/**
 * The attendance report as a spreadsheet: one row per person per night, every
 * night on file, or one court's with `?session=`. Same shape as the on-screen
 * detail, so a row here reads the same as a row there.
 */
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || u.role !== "admin" || u.mustChangePassword)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const session = new URL(req.url).searchParams.get("session") ?? "";
  const rows = await q<Record<string, unknown>>(
    `SELECT DATE_FORMAT(d.playDate, '%Y-%m-%d') AS night, l.name AS court, p.name AS program,
            COALESCE(CONCAT(r.firstName, ' ', r.lastName), a.walkinName) AS name,
            COALESCE(r.email, a.walkinEmail) AS email,
            IF(a.registrationId IS NULL, 'walk-in', 'booking') AS kind,
            IF(a.present = 1, 'here', 'away') AS status,
            IF(a.markedBy = 'self', 'door QR', 'ambassador or staff') AS marked_by,
            DATE_FORMAT(a.markedAt, '%Y-%m-%d %H:%i') AS marked_at
       FROM dtl_attendance a
       JOIN dtl_session_dates d ON d.id = a.sessionDateId
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
       LEFT JOIN dtl_registrations r ON r.id = a.registrationId
      WHERE (? = '' OR CAST(s.id AS CHAR) = ?)
      ORDER BY d.playDate DESC, l.name, kind, status, name`,
    [session, session]
  );

  const header = ["night", "court", "program", "name", "email", "kind", "status", "marked_by", "marked_at"];
  const csv = [
    header.join(","),
    ...rows.map((r) => csvRow(header.map((h) => r[h]))),
  ].join("\r\n");

  // Names and emails leave the building here too, so it is logged like the
  // registration export.
  const actor = await requestActor();
  await recordSecurityEvent("export.attendance", {
    actorEmail: u.email,
    actorUserId: u.userId,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: [`${rows.length} rows`, session ? `session=${session}` : null].filter(Boolean).join(", "),
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=attendance.csv",
    },
  });
}
