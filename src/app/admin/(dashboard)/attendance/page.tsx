import Link from "next/link";
import { q } from "@/lib/db/mysql";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { PrintButton } from "@/components/admin/PrintButton";
import { QrPanel } from "@/components/QrPanel";
import { checkinTokenFor } from "@/lib/queries/checkin";
import { qrSvg } from "@/lib/qr";
import { publicSiteOrigin } from "@/lib/site-url";
import { WEEKDAY_LABELS } from "@/lib/calendar-grid";

export const dynamic = "force-dynamic";

/**
 * Who turned up, by court and by night, as the board reads it.
 *
 * Ambassadors and the door QR write dtl_attendance; this is the first place it
 * is read back in one piece. Present, away and unmarked are three columns
 * rather than two: a night with thirty registered and nobody marked is not a
 * night thirty people missed, and collapsing it into "absent" would say so.
 * Walk-ins - scans from people with no booking - are their own count, since
 * they are the ones the club may still be owed a drop-in from.
 */
interface NightRow {
  session_id: string;
  session_date_id: string;
  play_date: string;
  location_name: string;
  program_name: string;
  present: number;
  absent: number;
  walkins: number;
}

interface PersonRow {
  name: string;
  email: string;
  kind: "booking" | "walkin";
  present: number;
  marked_by: string;
  marked_at: string;
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; date?: string }>;
}) {
  const { session, date } = await searchParams;
  const today = todayToronto();

  const nights = await q<NightRow>(
    `SELECT CAST(s.id AS CHAR) AS session_id, CAST(d.id AS CHAR) AS session_date_id,
            DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date,
            l.name AS location_name, p.name AS program_name,
            SUM(a.registrationId IS NOT NULL AND a.present = 1) AS present,
            SUM(a.registrationId IS NOT NULL AND a.present = 0) AS absent,
            SUM(a.registrationId IS NULL) AS walkins
       FROM dtl_attendance a
       JOIN dtl_session_dates d ON d.id = a.sessionDateId
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE (? = '' OR CAST(s.id AS CHAR) = ?)
      GROUP BY s.id, d.id, d.playDate, l.name, p.name
      ORDER BY d.playDate DESC, l.name`,
    [session ?? "", session ?? ""]
  );

  const courts = [...new Map(nights.map((n) => [n.session_id, n])).values()].sort((a, b) =>
    a.location_name.localeCompare(b.location_name)
  );

  const selected = date ? nights.find((n) => n.session_date_id === date) ?? null : null;
  const people = selected
    ? await q<PersonRow>(
        `SELECT COALESCE(CONCAT(r.firstName, ' ', r.lastName), a.walkinName) AS name,
                COALESCE(r.email, a.walkinEmail) AS email,
                IF(a.registrationId IS NULL, 'walkin', 'booking') AS kind,
                a.present, a.markedBy AS marked_by,
                DATE_FORMAT(a.markedAt, '%Y-%m-%d %H:%i') AS marked_at
           FROM dtl_attendance a
           LEFT JOIN dtl_registrations r ON r.id = a.registrationId
          WHERE a.sessionDateId = ?
          ORDER BY kind, a.present DESC, name`,
        [selected.session_date_id]
      )
    : [];

  // The door posters. One per court for the whole season: the token is minted
  // once per session and never rotated, so a printed QR keeps working.
  const doors = await Promise.all(
    (
      await q<{ session_id: string; location_name: string; program_name: string; weekday: number }>(
        `SELECT CAST(s.id AS CHAR) AS session_id, l.name AS location_name,
                p.name AS program_name, s.weekday
           FROM dtl_sessions s
           JOIN dtl_locations l ON l.id = s.locationId
           JOIN dtl_programs p ON p.id = s.programId
          WHERE s.seasonEnd >= ?
          ORDER BY l.name, s.weekday`,
        [today]
      )
    ).map(async (d) => {
      const url = `${publicSiteOrigin()}/attend/${d.session_id}?k=${await checkinTokenFor(d.session_id)}`;
      return { ...d, url, svg: await qrSvg(url) };
    })
  );

  return (
    <div className="max-w-3xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl uppercase">Attendance</h1>
        <div className="no-print flex gap-3">
          <a
            href={`/admin/attendance/export${session ? `?session=${session}` : ""}`}
            className="inline-flex min-h-12 items-center border-2 border-ink px-5 text-lg font-bold hover:bg-court"
          >
            Export CSV
          </a>
          <PrintButton />
        </div>
      </div>
      <p className="mb-8 hidden text-lg print:block">
        DARE to LOVE Sports Club · Attendance report · {formatDateLong(today)}
      </p>

      {courts.length > 1 && (
        <p className="no-print mb-6 flex flex-wrap gap-2 text-lg">
          <Link href="/admin/attendance" className={`underline ${!session ? "font-bold" : ""}`}>
            All courts
          </Link>
          {courts.map((c) => (
            <Link
              key={c.session_id}
              href={`/admin/attendance?session=${c.session_id}`}
              className={`underline ${session === c.session_id ? "font-bold" : ""}`}
            >
              {c.location_name}
            </Link>
          ))}
        </p>
      )}

      {nights.length === 0 ? (
        <p className="text-lg">
          Nobody has been marked yet. Ambassadors mark players on their court page, and the
          attendance QR code there lets players mark themselves.
        </p>
      ) : (
        <table className="w-full text-lg tabular-nums">
          <thead>
            <tr className="border-b-2 border-ink text-left">
              <th className="py-2">Night</th>
              <th className="py-2">Court</th>
              <th className="py-2 text-right">Here</th>
              <th className="py-2 text-right">Away</th>
              <th className="py-2 text-right">Walk-ins</th>
            </tr>
          </thead>
          <tbody>
            {nights.map((n) => (
              <tr key={n.session_date_id} className="border-b border-ink/15">
                <td className="py-2">
                  <Link
                    href={`/admin/attendance?${session ? `session=${session}&` : ""}date=${n.session_date_id}`}
                    className="underline"
                  >
                    {formatDateLong(n.play_date)}
                  </Link>
                </td>
                <td className="py-2">
                  {n.location_name} <span className="text-ink/70">{n.program_name}</span>
                </td>
                <td className="py-2 text-right">{n.present}</td>
                <td className="py-2 text-right">{n.absent}</td>
                <td className="py-2 text-right">{n.walkins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selected && (
        <section className="mt-12">
          <h2 className="mb-4 text-2xl font-bold">
            {selected.location_name} · {formatDateLong(selected.play_date)}
          </h2>
          <table className="w-full text-lg">
            <thead>
              <tr className="border-b-2 border-ink text-left">
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Status</th>
                <th className="py-2">Marked</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={`${p.kind}-${p.email}`} className="border-b border-ink/15">
                  <td className="py-2">
                    {p.name}
                    {p.kind === "walkin" && (
                      <span className="rounded-full ml-2 border-2 border-ink px-1 text-sm font-bold uppercase">Walk-in</span>
                    )}
                  </td>
                  <td className="py-2">{p.email}</td>
                  <td className="py-2">{p.present ? "Here" : "Away"}</td>
                  {/* "self" is the door QR; anything else is a staff or ambassador id. */}
                  <td className="py-2 text-ink/70">
                    {p.marked_by === "self" ? "Scanned in" : "By staff"} · {p.marked_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="no-print mt-12">
        <h2 className="mb-2 text-2xl font-bold">Door QR codes</h2>
        <p className="mb-4 text-lg">
          One per court, good for the whole season. Print it for the gym door; players scan it to
          mark themselves here.
        </p>
        {doors.map((d) => (
          <QrPanel
            key={d.session_id}
            svg={d.svg}
            title={`${d.location_name} attendance`}
            url={d.url}
            summary={`${d.location_name} · ${WEEKDAY_LABELS[d.weekday]} · ${d.program_name}`}
          />
        ))}
      </section>
    </div>
  );
}
