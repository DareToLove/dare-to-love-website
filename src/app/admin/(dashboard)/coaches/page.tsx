import { q } from "@/lib/db/mysql";
import { upsertCoach, deleteCoach, toggleAssignment } from "./actions";
import { formatTime } from "@/lib/queries/locations";
import { todayToronto } from "@/lib/dates";
import type { Coach } from "@/lib/db/types";
import { isHappening } from "@/lib/session-date-status";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface SessionRow {
  id: string;
  weekday: number;
  start_time: string;
  location_name: string;
}

export default async function CoachesPage({
  searchParams,
}: {
  searchParams: Promise<{ coach?: string; session?: string }>;
}) {
  const { coach: coachId, session: sessionId } = await searchParams;

  const coaches = await q<Coach>(
    `SELECT CAST(id AS CHAR) AS id, name, email, phone FROM dtl_coaches ORDER BY name`
  );
  const sessions = await q<SessionRow>(
    `SELECT CAST(s.id AS CHAR) AS id, s.weekday, s.startTime AS start_time, l.name AS location_name
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.active = 1 ORDER BY s.weekday`
  );

  const selCoach = coaches.find((c) => c.id === coachId) ?? null;
  const selSession = sessions.find((s) => s.id === sessionId) ?? sessions[0] ?? null;

  let dates: { id: string; play_date: string; status: string; assigned: boolean }[] = [];
  if (selCoach && selSession) {
    const dateRows = await q<{ id: string; play_date: string; status: string }>(
      `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
         FROM dtl_session_dates
        WHERE sessionId = ? AND playDate >= ?
        ORDER BY playDate LIMIT 20`,
      [selSession.id, todayToronto()]
    );
    const assignments = await q<{ session_date_id: string }>(
      `SELECT CAST(sessionDateId AS CHAR) AS session_date_id
         FROM dtl_coach_assignments WHERE coachId = ?`,
      [selCoach.id]
    );
    const assignedIds = new Set(assignments.map((a) => a.session_date_id));
    dates = dateRows.map((d) => ({ ...d, assigned: assignedIds.has(d.id) }));
  }

  const inputCls = "min-h-12 border-2 border-ink px-3 text-lg";

  return (
    <div>
      <h1 className="font-display text-3xl uppercase mb-6">Coaches</h1>

      <h2 className="font-bold text-2xl mb-3">Add coach</h2>
      <form action={upsertCoach} className="flex flex-wrap gap-3 mb-10">
        <input name="name" placeholder="Name" required className={inputCls} />
        <input name="email" placeholder="Email" type="email" className={inputCls} />
        <input name="phone" placeholder="Phone" className={inputCls} />
        <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">Add</button>
      </form>

      <h2 className="font-bold text-2xl mb-3">Coach list</h2>
      <ul className="space-y-2 mb-10 max-w-2xl">
        {coaches.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 border-2 border-ink p-3 text-lg">
            <span>
              <strong>{c.name}</strong>
              {c.email && <span className="text-ink/70"> · {c.email}</span>}
              {c.phone && <span className="text-ink/70"> · {c.phone}</span>}
            </span>
            <span className="flex gap-2">
              <a href={`/admin/coaches?coach=${c.id}${selSession ? `&session=${selSession.id}` : ""}`}
                className="min-h-10 px-3 inline-flex items-center border-2 border-ink font-bold hover:bg-court">
                Assign dates
              </a>
              <form action={deleteCoach}>
                <input type="hidden" name="id" value={c.id} />
                <button className="min-h-10 px-3 border-2 border-brand text-brand font-bold hover:bg-brand hover:text-white">
                  Remove
                </button>
              </form>
            </span>
          </li>
        ))}
        {coaches.length === 0 && <li className="text-lg">No coaches yet.</li>}
      </ul>

      {selCoach && selSession && (
        <div>
          <h2 className="font-bold text-2xl mb-3">Assign {selCoach.name}</h2>
          <form method="get" className="mb-4 flex flex-wrap gap-3 items-center">
            <input type="hidden" name="coach" value={selCoach.id} />
            <label htmlFor="session" className="font-bold text-lg">Location:</label>
            <select id="session" name="session" defaultValue={selSession.id} className={inputCls}>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.location_name}, {DAY_LABELS[s.weekday]} {formatTime(s.start_time)}
                </option>
              ))}
            </select>
            <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">Open</button>
          </form>
          <p className="text-lg mb-3">Tap a date to assign or unassign. Red = assigned to {selCoach.name}.</p>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 max-w-2xl">
            {dates.map((d) => (
              <form key={d.id} action={toggleAssignment}>
                <input type="hidden" name="coachId" value={selCoach.id} />
                <input type="hidden" name="sessionDateId" value={d.id} />
                <button
                  disabled={!isHappening(d.status)}
                  className={`w-full min-h-14 border-2 text-lg font-bold ${
                    !isHappening(d.status)
                      ? "border-ink/30 text-ink/30 line-through"
                      : d.assigned
                        ? "border-brand bg-brand text-white"
                        : "border-ink bg-white hover:bg-court"
                  }`}
                >
                  {d.play_date.slice(5)}
                </button>
              </form>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
