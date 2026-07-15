import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/db/server";
import { toggleSessionDate, updateSession, updatePriceOption } from "./actions";
import { formatTime } from "@/lib/queries/locations";
import type { PriceOption, SessionDate } from "@/lib/db/types";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; month?: string }>;
}) {
  const { session: sessionId, month } = await searchParams;
  const db = getSupabaseAdmin();

  const { data: sessions } = await db
    .from("sessions")
    .select("id, weekday, start_time, end_time, capacity, locations(name, default_capacity), price_options(*)")
    .eq("active", true)
    .order("weekday");

  const selected = sessions?.find((s) => s.id === sessionId) ?? sessions?.[0] ?? null;

  let dates: SessionDate[] = [];
  let monthKey = month ?? "";
  if (selected) {
    const { data: allDates } = await db
      .from("session_dates")
      .select("*")
      .eq("session_id", selected.id)
      .order("play_date");
    const all = (allDates ?? []) as SessionDate[];
    const months = [...new Set(all.map((d) => d.play_date.slice(0, 7)))];
    if (!monthKey || !months.includes(monthKey)) monthKey = months[0] ?? "";
    dates = all.filter((d) => d.play_date.startsWith(monthKey));

    const idx = months.indexOf(monthKey);
    return (
      <div>
        <h1 className="font-display text-3xl uppercase mb-6">Calendar & sessions</h1>

        <form method="get" className="mb-8 flex flex-wrap items-center gap-3">
          <label htmlFor="session" className="font-bold text-lg">Location:</label>
          <select id="session" name="session" defaultValue={selected.id}
            className="min-h-12 border-2 border-ink px-3 text-lg max-w-full">
            {sessions!.map((s) => (
              <option key={s.id} value={s.id}>
                {(s.locations as unknown as { name: string }).name} — {DAY_LABELS[s.weekday]}{" "}
                {formatTime(s.start_time)}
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
              Capacity (blank = default {(selected.locations as unknown as { default_capacity: number }).default_capacity})
            </label>
            <input id="capacity" name="capacity" type="number" min={1}
              defaultValue={selected.capacity ?? ""}
              className="min-h-12 border-2 border-ink px-2 text-lg w-32" />
          </div>
          <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">Save</button>
        </form>

        <h2 className="font-display text-2xl uppercase mt-10 mb-4">Prices</h2>
        <div className="space-y-3 max-w-2xl">
          {(selected.price_options as PriceOption[]).map((p) => (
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
      <p className="text-xl">No sessions yet — seed the database first.</p>
    </div>
  );
}
