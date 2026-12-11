import Link from "next/link";
import { q } from "@/lib/db/mysql";
import { setDinkAndDashNight, setDinkAndDashPrice, setSessionDateFullness, updateSession, updatePriceOption } from "./actions";
import { toggleVenueActive } from "../venues/actions";
import { getDinkAndDashPrices } from "@/lib/queries/dink-and-dash";
import type { SessionDateStatus } from "@/lib/db/types";
import { CalendarEventButton } from "@/components/admin/CalendarEventButton";
import { DeleteVenueButton } from "@/components/admin/DeleteVenueButton";
import { formatTime } from "@/lib/queries/locations";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import { countRegistrationsByDate } from "@/lib/capacity";
import { programChip, PROGRAM_CHIPS } from "@/lib/programs";
import { formatDateLong, formatTimestampToronto, todayToronto } from "@/lib/dates";
import {
  WEEKDAY_LABELS,
  monthGrid,
  monthLabel,
  monthOf,
  resolveMonth,
  shiftMonth,
} from "@/lib/calendar-grid";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ALL = "all";

interface SessionRow {
  id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  capacity: number | null;
  location_name: string;
  default_capacity: number;
  program_slug: string;
  program_name: string;
  /** 0 when the court has been taken off the site. Still listed here so it can be put back. */
  active: number;
}
interface DateRow {
  id: string;
  session_id: string;
  play_date: string;
  status: SessionDateStatus;
  location_name: string;
  /** The time this night actually runs at: its own override, else the session's. */
  start_time: string;
  end_time: string;
  /** 1 when this night carries its own time. */
  moved: number;
  /** Why it was called off. Empty on every night nobody wrote a reason for. */
  cancel_reason: string;
  /** 1 on a Dink & Dash tournament night. */
  dink_and_dash: number;
  /** Who called it off and when, UTC. Both blank on nights cancelled before 0048. */
  cancelled_by: string;
  cancelled_at: string | null;
  program_slug: string;
  program_name: string;
}
interface PriceRow {
  id: string;
  kind: string;
  label: string;
  amount_cents: number;
  sale_start: string | null;
  sale_end: string | null;
  dink_and_dash: number;
  regular_cents: number | null;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    session?: string;
    month?: string;
    error?: string;
    added?: string;
    deleted?: string;
    nights?: string;
  }>;
}) {
  const {
    session: sessionParam,
    month,
    error,
    added,
    deleted,
    nights: deletedNights,
  } = await searchParams;

  const sessions = await q<SessionRow>(
    `SELECT CAST(s.id AS CHAR) AS id, s.weekday, s.startTime AS start_time, s.endTime AS end_time,
            s.capacity, l.name AS location_name, l.defaultCapacity AS default_capacity,
            p.slug AS program_slug, p.name AS program_name, s.active
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      ORDER BY s.active DESC, l.name, s.weekday`
  );

  if (sessions.length === 0) {
    return (
      <div>
        <h1 className="font-display text-3xl uppercase mb-6">Calendar & sessions</h1>
        <p className="text-xl mb-4">No sessions yet.</p>
        <Link href="/admin/venues/new"
          className="rounded-lg min-h-12 inline-flex items-center px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
          + Add a venue
        </Link>
      </div>
    );
  }

  // Everything by default: the calendar is for seeing the whole schedule, and
  // narrowing to one court is the exception rather than the way in.
  const selected = sessions.find((s) => s.id === sessionParam) ?? null;
  const scope = selected ? selected.id : ALL;

  const DATE_SELECT = `SELECT CAST(d.id AS CHAR) AS id, CAST(d.sessionId AS CHAR) AS session_id,
            d.playDate AS play_date, d.status, l.name AS location_name,
            COALESCE(d.startTime, s.startTime) AS start_time,
            COALESCE(d.endTime, s.endTime) AS end_time,
            (d.startTime IS NOT NULL) AS moved, d.cancelReason AS cancel_reason,
            d.isDinkAndDash AS dink_and_dash,
            d.cancelledBy AS cancelled_by,
            DATE_FORMAT(d.cancelledAt, '%Y-%m-%d %H:%i:%s') AS cancelled_at,
            p.slug AS program_slug, p.name AS program_name
       FROM dtl_session_dates d
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId`;

  const dates = selected
    ? await q<DateRow>(`${DATE_SELECT} WHERE d.sessionId = ? ORDER BY d.playDate, start_time`, [
        selected.id,
      ])
    : await q<DateRow>(`${DATE_SELECT} WHERE s.active = 1 ORDER BY d.playDate, start_time`);

  const months = [...new Set(dates.map((d) => monthOf(d.play_date)))].sort();
  const monthKey = resolveMonth(month, months, todayToronto().slice(0, 7));
  const weeks = monthKey ? monthGrid(monthKey) : [];

  const byDate = new Map<string, DateRow[]>();
  for (const d of dates) {
    if (!byDate.has(d.play_date)) byDate.set(d.play_date, []);
    byDate.get(d.play_date)!.push(d);
  }

  const monthHref = (key: string) => `/admin/calendar?session=${scope}&month=${key}`;
  const prev = monthKey ? shiftMonth(monthKey, -1) : "";
  const next = monthKey ? shiftMonth(monthKey, 1) : "";
  const inMonth = dates.filter((d) => monthOf(d.play_date) === monthKey);
  const cancelledCount = inMonth.filter((d) => d.status === "cancelled").length;
  // Counted apart from cancelled: a full night is still being played.
  const fullCount = inMonth.filter((d) => d.status === "full").length;

  // Head count per night, so staff can see how full a court is without opening
  // every square. Counted from the same registrations the booking page counts
  // against capacity, minus seat holds - a stranger mid-form is not somebody
  // the club can expect at the gym.
  const capacityRegs = await loadCapacityRegs(sessions.map((s) => s.id));
  const countByDate = new Map<string, number>();
  const capacityBySession = new Map<string, number>();
  for (const session of sessions) {
    capacityBySession.set(session.id, session.capacity ?? session.default_capacity);
    const own = dates.filter((d) => d.session_id === session.id);
    if (own.length === 0) continue;
    const counts = countRegistrationsByDate(
      capacityRegs.filter((r) => r.session_id === session.id),
      own
    );
    for (const [dateId, count] of counts) countByDate.set(dateId, count);
  }

  const ddPrices = await getDinkAndDashPrices();
  const prices = selected
    ? await q<PriceRow>(
        `SELECT CAST(id AS CHAR) AS id, kind, label, amountCents AS amount_cents,
                saleStart AS sale_start, saleEnd AS sale_end, dinkAndDash AS dink_and_dash,
                regularCents AS regular_cents
           FROM dtl_price_options WHERE sessionId = ?`,
        [selected.id]
      )
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="font-display text-3xl uppercase">Calendar &amp; sessions</h1>
        <Link href="/admin/venues/new"
          className="rounded-lg min-h-12 inline-flex items-center px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
          + Add a venue
        </Link>
      </div>

      {deleted && (
        <p role="status"
          className="mb-6 rounded-xl border-2 border-ink bg-court p-4 text-lg font-bold">
          {deleted} was deleted, along with {deletedNights ?? "all"} of its dates. Nobody
          was emailed - a deleted venue had no registrations to email.
        </p>
      )}

      {added && (
        <p role="status"
          className="mb-6 rounded-xl border-2 border-ink bg-court p-4 text-lg font-bold">
          Venue created with {added} {added === "1" ? "night" : "nights"}. Cancel any
          the school takes back below.
        </p>
      )}

      {error && (
        <p
          role="status"
          className="mb-6 rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg font-bold text-brand"
        >
          {error}
        </p>
      )}

      <form method="get" className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="session" className="font-bold text-lg">Court / location:</label>
        <select id="session" name="session" defaultValue={scope}
          className="min-h-12 border-2 border-ink px-3 text-lg max-w-full">
          <option value={ALL}>All courts and locations</option>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {/* The sport, not just the venue: four schools host two sports on
                  the same night at the same time, so the venue and time alone
                  produce two identical options that read as a duplicate row. */}
              {s.location_name} · {programChip(s.program_slug, s.program_name).label},{" "}
              {DAY_LABELS[s.weekday]} {formatTime(s.start_time)}
              {s.active ? "" : " (off the site)"}
            </option>
          ))}
        </select>
        {monthKey && <input type="hidden" name="month" value={monthKey} />}
        <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">Show</button>
        {selected && (
          <Link href={`/admin/calendar?month=${monthKey}`}
            className="min-h-12 content-center text-lg underline underline-offset-4">
            Show all
          </Link>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-4 mb-3">
        <Link className="min-h-12 content-center text-lg underline underline-offset-4" href={monthHref(prev)}>
          ← {monthLabel(prev)}
        </Link>
        <h2 className="font-bold text-2xl">{monthKey ? monthLabel(monthKey) : "No dates"}</h2>
        <Link className="min-h-12 content-center text-lg underline underline-offset-4" href={monthHref(next)}>
          {monthLabel(next)} →
        </Link>
      </div>

      <p className="text-lg mb-4">
        {inMonth.length} {inMonth.length === 1 ? "session" : "sessions"} this month
        {fullCount > 0 && `, ${fullCount} full`}
        {cancelledCount > 0 && `, ${cancelledCount} cancelled`}. Each chip shows the head count
        against capacity. Tap one to see who&rsquo;s coming, change the time, mark it full, or
        cancel it.
      </p>

      {/* Two sports run out of the same schools, so a venue name on its own
          reads as a duplicate row. The colour is what tells them apart. */}
      <ul className="mb-4 flex flex-wrap items-center gap-3 text-base">
        {PROGRAM_CHIPS.map((chip) => (
          <li key={chip.slug} className={`rounded-full border-2 px-2 py-1 font-bold ${chip.classes}`}>
            {chip.short} · {chip.label}
          </li>
        ))}
      </ul>

      <div className="overflow-x-auto">
        <table className="w-full min-w-3xl border-2 border-ink table-fixed">
          <thead>
            <tr>
              {WEEKDAY_LABELS.map((day) => (
                <th key={day} className="border border-ink bg-ink text-white p-2 text-lg w-[14.28%]">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, i) => (
              <tr key={i}>
                {week.map((day, j) => {
                  const entries = day ? byDate.get(day) ?? [] : [];
                  return (
                    <td key={j} className={`border border-ink align-top p-1 h-28 ${day ? "" : "bg-court/40"}`}>
                      {day && (
                        <>
                          <span className="block text-base font-bold text-ink/70">{day.slice(8)}</span>
                          <ul className="space-y-1 mt-1">
                            {entries.map((entry) => (
                              <li key={entry.id}>
                                <CalendarEventButton
                                  event={{
                                    sessionDateId: entry.id,
                                    locationName: entry.location_name,
                                    playDate: entry.play_date,
                                    timeLabel: formatTime(entry.start_time),
                                    startTime: entry.start_time.slice(0, 5),
                                    endTime: entry.end_time.slice(0, 5),
                                    sessionId: entry.session_id,
                                    status: entry.status,
                                    moved: Boolean(entry.moved),
                                    cancelReason: entry.cancel_reason,
                                    cancelledBy: entry.cancelled_by,
                                    cancelledAt: entry.cancelled_at
                                      ? formatTimestampToronto(entry.cancelled_at)
                                      : null,
                                    program: programChip(entry.program_slug, entry.program_name),
                                    dinkAndDash: Boolean(entry.dink_and_dash),
                                    registered: countByDate.get(entry.id) ?? 0,
                                    capacity: capacityBySession.get(entry.session_id) ?? 0,
                                  }}
                                />
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected ? (
        <>
          <h2 className="font-display text-2xl uppercase mt-12 mb-4">
            Session settings: {selected.location_name} ·{" "}
            {programChip(selected.program_slug, selected.program_name).label}
          </h2>
          <form action={updateSession} className="rounded-xl flex flex-wrap items-end gap-4 border-2 border-ink p-4 max-w-2xl">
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

          <h2 className="font-display text-2xl uppercase mt-10 mb-4">Bookings</h2>
          <div className="rounded-xl border-2 border-ink p-4 max-w-2xl">
            <p className="text-lg">
              Close this court to new bookings. The games still run and every roster stays
              as it is - this only stops new people registering. To call a night off
              instead, tap it in the calendar and cancel it.
            </p>
            <p className="text-lg mt-2">
              Leave both dates blank to cover every remaining night. Nights already played,
              and nights already cancelled, are never changed.
            </p>
            <form action={setSessionDateFullness} className="mt-4 flex flex-wrap items-end gap-4">
              <input type="hidden" name="sessionId" value={selected.id} />
              <input type="hidden" name="full" value="1" />
              <div>
                <label htmlFor="full-from" className="block font-bold">From (optional)</label>
                <input id="full-from" name="from" type="date"
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <div>
                <label htmlFor="full-to" className="block font-bold">To (optional)</label>
                <input id="full-to" name="to" type="date"
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
                Mark full
              </button>
            </form>
            <form action={setSessionDateFullness} className="mt-3 flex flex-wrap items-end gap-4">
              <input type="hidden" name="sessionId" value={selected.id} />
              <input type="hidden" name="full" value="0" />
              <div>
                <label htmlFor="open-from" className="block font-bold">From (optional)</label>
                <input id="open-from" name="from" type="date"
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <div>
                <label htmlFor="open-to" className="block font-bold">To (optional)</label>
                <input id="open-to" name="to" type="date"
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
                Reopen bookings
              </button>
            </form>
          </div>

          <h2 className="font-display text-2xl uppercase mt-10 mb-4">Prices</h2>
          <div className="space-y-3 max-w-2xl">
            {/* The tournament package is automatic and priced club-wide, so it is
                not edited here - see the Dink & Dash section below. */}
            {prices.filter((p) => !p.dink_and_dash).map((p) => (
              <form key={p.id} action={updatePriceOption}
                className="rounded-xl flex flex-wrap items-end gap-3 border-2 border-ink p-3">
                <input type="hidden" name="priceOptionId" value={p.id} />
                <div className="flex-1 min-w-48">
                  <label className="block font-bold" htmlFor={`label-${p.id}`}>
                    Label ({p.kind})
                  </label>
                  <input id={`label-${p.id}`} name="label" defaultValue={p.label}
                    className="w-full min-h-12 border-2 border-ink px-2 text-lg" />
                </div>
                <div>
                  <label className="block font-bold" htmlFor={`amt-${p.id}`}>
                    Price ($, before HST)
                  </label>
                  <input id={`amt-${p.id}`} name="amountDollars" type="number" step="0.01" min={0}
                    defaultValue={(p.amount_cents / 100).toFixed(2)}
                    className="min-h-12 border-2 border-ink px-2 text-lg w-28" />
                </div>
                <div>
                  {/* Shown struck through on the form when above the price.
                      Display only - the price is what is charged. */}
                  <label className="block font-bold" htmlFor={`reg-${p.id}`}>Regular ($, optional)</label>
                  <input id={`reg-${p.id}`} name="regularDollars" type="number" step="0.01" min={0}
                    defaultValue={p.regular_cents != null ? (p.regular_cents / 100).toFixed(2) : ""}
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

          {/* The tournament package and the nights it sells. Sold as a drop-in
              that books Dink & Dash nights only. The ordinary drop-in still
              sells those nights for players who want open play. */}
          <h2 className="font-display text-2xl uppercase mt-10 mb-4">Dink &amp; Dash</h2>
          <div className="rounded-xl border-2 border-ink p-4 max-w-2xl space-y-6">
            <p className="text-lg">
              Dink &amp; Dash nights on the schedule:{" "}
              <strong>
                {dates.filter((d) => d.dink_and_dash && d.play_date >= todayToronto()).map((d) => formatDateLong(d.play_date)).join(", ") || "none coming up"}
              </strong>
            </p>
            <p className="text-base text-ink/70">
              A pickleball court with a Dink &amp; Dash night coming up shows a third choice on its
              registration form, <strong>Dink &amp; Dash mini tournament with prizes</strong>, that
              books those nights only. It appears and disappears by itself as nights are marked
              below. Drop-in stays on sale on those nights for players who just want open play.
            </p>
            <form action={setDinkAndDashPrice} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="sessionId" value={selected.id} />
              <div>
                <label className="block font-bold" htmlFor="dd-amount">Tournament price ($, before HST)</label>
                <input id="dd-amount" name="amountDollars" type="number" step="0.01" min={0}
                  defaultValue={(ddPrices.priceCents / 100).toFixed(2)}
                  className="min-h-12 border-2 border-ink px-2 text-lg w-28" />
              </div>
              <div>
                <label className="block font-bold" htmlFor="dd-regular">Regular ($, shown crossed out)</label>
                <input id="dd-regular" name="regularDollars" type="number" step="0.01" min={0}
                  defaultValue={ddPrices.regularCents != null ? (ddPrices.regularCents / 100).toFixed(2) : ""}
                  className="min-h-12 border-2 border-ink px-2 text-lg w-28" />
              </div>
              <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                Save price for every court
              </button>
              <p className="w-full text-base text-ink/70">
                One price for every court. Changing it updates them all; bookings already made keep
                what they paid. Leave Regular empty to show just the price.
              </p>
            </form>
            <form action={setDinkAndDashNight} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="sessionId" value={selected.id} />
              <div>
                <label className="block font-bold" htmlFor="dd-night">Night</label>
                <input id="dd-night" name="playDate" type="date" required
                  className="min-h-12 border-2 border-ink px-2 text-lg" />
              </div>
              <button name="on" value="1" className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                Make it Dink &amp; Dash
              </button>
              <button name="on" value="0" className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                Back to open play
              </button>
            </form>
          </div>

          <h2 className="font-display text-2xl uppercase mt-10 mb-4">
            {selected.active ? "Take this venue off the site" : "This venue is off the site"}
          </h2>
          <div className="rounded-xl border-2 border-ink p-4 max-w-2xl">
            <p className="text-lg">
              {selected.active
                ? "Hides " + selected.location_name + " from the finder and the schedule. Nothing is deleted: every night, booking and roster stays, and it can be put back with one click. This is the way to retire a court that people have registered for."
                : selected.location_name + " is not listed anywhere on the public site. Its nights and bookings are untouched."}
            </p>
            <form action={toggleVenueActive} className="mt-4">
              <input type="hidden" name="sessionId" value={selected.id} />
              <input type="hidden" name="active" value={selected.active ? "0" : "1"} />
              <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
                {selected.active ? "Take off the site" : "Put back on the site"}
              </button>
            </form>
          </div>

          <h2 className="font-display text-2xl uppercase mt-10 mb-4">Delete this venue</h2>
          <div className="rounded-xl border-2 border-brand p-4 max-w-2xl">
            <p className="text-lg">
              Removes {selected.location_name} and all {dates.length} of its dates from the
              site completely. Use this for a court added by mistake or one that fell through
              before anybody registered.
            </p>
            <p className="text-lg mt-2">
              <strong>Not the same as cancelling.</strong> A cancelled night stays on the
              calendar, keeps its roster and emails the players. This leaves nothing behind,
              and a venue somebody has already registered for cannot be deleted at all - take
              it off the site instead, above.
            </p>
            <div className="mt-4">
              <DeleteVenueButton
                sessionId={selected.id}
                venueName={selected.location_name}
                nights={dates.length}
              />
            </div>
          </div>
        </>
      ) : (
        <p className="rounded-xl text-lg mt-10 border-2 border-ink p-4 max-w-2xl">
          Pick one court from the <strong>Court / location</strong> dropdown at the top of this
          page and press <strong>Show</strong> to edit its times, capacity and prices, or to close
          a run of nights to new bookings. Tapping a night in the calendar above opens that night
          on its own instead.
        </p>
      )}
    </div>
  );
}
