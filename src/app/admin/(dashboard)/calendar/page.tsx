import Link from "next/link";
import { q } from "@/lib/db/mysql";
import { toggleSessionDate, updateSession, updatePriceOption } from "./actions";
import { formatTime } from "@/lib/queries/locations";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface SessionRow {
  id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  capacity: number | null;
  location_name: string;
  default_capacity: number;
}
interface DateRow {
  id: string;
  play_date: string;
  status: string;
}
interface PriceRow {
  id: string;
  kind: string;
  label: string;
  amount_cents: number;
  sale_start: string | null;
  sale_end: string | null;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; month?: string }>;
}) {
  const { session: sessionId, month } = await searchParams;

  const sessions = await q<SessionRow>(
    `SELECT CAST(s.id AS CHAR) AS id, s.weekday, s.startTime AS start_time, s.endTime AS end_time,
            s.capacity, l.name AS location_name, l.defaultCapacity AS default_capacity
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.active = 1 ORDER BY s.weekday`
  );

  const selected = sessions.find((s) => s.id === sessionId) ?? sessions[0] ?? null;

  let monthKey = month ?? "";
  if (selected) {
    const all = await q<DateRow>(
      `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
         FROM dtl_session_dates WHERE sessionId = ? ORDER BY playDate`,
      [selected.id]
    );
    const prices = await q<PriceRow>(
      `SELECT CAST(id AS CHAR) AS id, kind, label, amountCents AS amount_cents,
              saleStart AS sale_start, saleEnd AS sale_end
         FROM dtl_price_options WHERE sessionId = ?`,
      [selected.id]
    );

    const months = [...new Set(all.map((d) => d.play_date.slice(0, 7)))];
    if (!monthKey || !months.includes(monthKey)) monthKey = months[0] ?? "";
    const dates = all.filter((d) => d.play_date.startsWith(monthKey));

    const idx = months.indexOf(monthKey);
    return (
      <div>
        <h1 className="font-display text-3xl uppercase mb-6">Calendar & sessions</h1>

        <form method="get" className="mb-8 flex flex-wrap items-center gap-3">
          <label htmlFor="session" className="font-bold text-lg">Location:</label>
          <select id="session" name="session" defaultValue={selected.id}
            className="min-h-12 border-2 border-ink px-3 text-lg max-w-full">
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.location_name}, {DAY_LABELS[s.weekday]} {formatTime(s.start_time)}
              </option>
            ))}
          </select>
          <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">Open</button>
        </form>

        <div className="flex items-center gap-4 mb-4">
          {idx > 0 && (
            <Link className="text-lg underline underline-offset-4"
              href={`/admin/calendar?session=${selected.id}&month=${months[idx - 1]}`}>← {months[idx - 1]}</Link>
          )}
          <h2 className="font-bold text-2xl">{monthKey}</h2>
          {idx < months.length - 1 && (
            <Link className="text-lg underline underline-offset-4"
              href={`/admin/calendar?session=${selected.id}&month=${months[idx + 1]}`}>{months[idx + 1]} →</Link>
          )}
        </div>

        <p className="text-lg mb-4">Tap a date to cancel or restore it. Struck-out dates are cancelled.</p>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 max-w-2xl">
          {dates.map((d) => (
            <form key={d.id} action={toggleSessionDate}>
              <input type="hidden" name="sessionDateId" value={d.id} />
              <button
                className={`w-full min-h-14 border-2 text-lg font-bold ${
                  d.status === "available"
                    ? "border-go text-go bg-white hover:bg-court"
                    : "border-ink/40 text-ink/40 line-through bg-court"
                }`}
                title={d.status === "available" ? "Tap to cancel" : "Tap to restore"}
              >
                {d.play_date.slice(8)}
                <span className="block text-sm font-normal">
                  {d.status === "available" ? "on" : "cancelled"}
                </span>
              </button>
            </form>
          ))}
        </div>

        <h2 className="font-display text-2xl uppercase mt-12 mb-4">Session settings</h2>
        <form action={updateSession} className="flex flex-wrap items-end gap-4 border-2 border-ink p-4 max-w-2xl">
          <input type="hidden" name="sessionId" value={selected.id} />
          <div>
            <label htmlFor="startTime" className="block font-bold">Start</label>
            <input id="startTime" name="startTime" type="time" defaultValue={selected.start_time.slice(0, 5)}
              className="min-h-12 border-2 border-ink px-2 text-lg" />
          </div>
          <div>
            <label htmlFor="endTime" className="block font-bold">End</label>
            <input id="endTime" name="endTime" type="time" defaultValue={selected.end_time.slice(0, 5)}
              className="min-h-12 border-2 border-ink px-2 text-lg" />
          </div>
          <div>
            <label htmlFor="capacity" className="block font-bold">
              Capacity (blank = default {selected.default_capacity})
            </label>
            <input id="capacity" name="capacity" type="number" min={1}
              defaultValue={selected.capacity ?? ""}
              className="min-h-12 border-2 border-ink px-2 text-lg w-32" />
          </div>
          <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">Save</button>
        </form>

        <h2 className="font-display text-2xl uppercase mt-10 mb-4">Prices</h2>
        <div className="space-y-3 max-w-2xl">
          {prices.map((p) => (
            <form key={p.id} action={updatePriceOption}
              className="flex flex-wrap items-end gap-3 border-2 border-ink p-3">
              <input type="hidden" name="priceOptionId" value={p.id} />
              <div className="flex-1 min-w-48">
                <label className="block font-bold" htmlFor={`label-${p.id}`}>Label ({p.kind})</label>
                <input id={`label-${p.id}`} name="label" defaultValue={p.label}
                  className="w-full min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <div>
                <label className="block font-bold" htmlFor={`amt-${p.id}`}>Price ($)</label>
                <input id={`amt-${p.id}`} name="amountDollars" type="number" step="0.01" min={0}
                  defaultValue={(p.amount_cents / 100).toFixed(2)}
                  className="min-h-12 border-2 border-ink px-2 text-lg w-28" />
              </div>
              <div>
                <label className="block font-bold" htmlFor={`sale-start-${p.id}`}>On sale</label>
                <input id={`sale-start-${p.id}`} name="saleStart" type="date"
                  defaultValue={p.sale_start ?? ""}
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <div>
                <label className="block font-bold" htmlFor={`sale-end-${p.id}`}>Sale ends</label>
                <input id={`sale-end-${p.id}`} name="saleEnd" type="date"
                  defaultValue={p.sale_end ?? ""}
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">Save</button>
            </form>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-3xl uppercase mb-6">Calendar & sessions</h1>
      <p className="text-xl">No sessions yet. Seed the database first.</p>
    </div>
  );
}
