import { allEvents } from "@/lib/queries/club-events";
import { eventPriceLabel, eventState, eventStateLabel, eventTimeLabel } from "@/lib/club-events";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { removeClubEvent, saveClubEvent, toggleEventCancelled } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const { error, edit } = await searchParams;
  const events = await allEvents();
  const editing = events.find((event) => event.id === edit) ?? null;
  const today = todayToronto();

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Events</h1>
      <p className="text-lg mb-6">
        Glow in the Dark, Cardiac Crash, Money Balls, Dink &amp; Dash - anything that is not an
        ordinary session night. Published events show on{" "}
        <a className="underline" href="/events">the events page</a> and on the club&rsquo;s page on
        PKLball+, which reads these same rows. Leave one unpublished while you are still writing it.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={saveClubEvent} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">
          {editing ? `Edit ${editing.title}` : "New event"}
        </h2>
        {editing && <input type="hidden" name="eventId" value={editing.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="title">Name</label>
            <input id="title" name="title" required defaultValue={editing?.title ?? ""}
              placeholder="Glow in the Dark New Year's Eve" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="eventDate">Date</label>
            <input id="eventDate" name="eventDate" type="date" required
              defaultValue={editing?.event_date ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="price">Price (dollars)</label>
            <input id="price" name="price" type="number" min={0} step="0.01"
              defaultValue={editing ? (editing.price_cents / 100).toFixed(2) : "0"}
              className={inputCls} />
            <p className="mt-1 text-base text-ink/70">Zero shows as &ldquo;Free&rdquo;.</p>
          </div>
          <div>
            <label className={labelCls} htmlFor="startTime">Starts (optional)</label>
            <input id="startTime" name="startTime" type="time"
              defaultValue={editing?.start_time?.slice(0, 5) ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="endTime">Ends (optional)</label>
            <input id="endTime" name="endTime" type="time"
              defaultValue={editing?.end_time?.slice(0, 5) ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="locationName">Where</label>
            <input id="locationName" name="locationName" defaultValue={editing?.location_name ?? ""}
              placeholder="St. Francis Xavier gym" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="address">Address (optional)</label>
            <input id="address" name="address" defaultValue={editing?.address ?? ""}
              className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="summary">One line for the card</label>
            <input id="summary" name="summary" maxLength={300} defaultValue={editing?.summary ?? ""}
              placeholder="Paddles that glow, music, and a countdown at midnight." className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="description">The full details (optional)</label>
            <textarea id="description" name="description" rows={5}
              defaultValue={editing?.description ?? ""}
              className="w-full border-2 border-ink p-3 text-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="signupUrl">Sign-up link (optional)</label>
            <input id="signupUrl" name="signupUrl" type="url" defaultValue={editing?.signup_url ?? ""}
              placeholder="https://..." className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              Leave blank and the page tells players to contact the club.
            </p>
          </div>
          <label className="flex items-center gap-3 text-lg font-bold sm:col-span-2">
            <input type="checkbox" name="published" defaultChecked={editing?.published ?? false}
              className="h-6 w-6" />
            Show this on the events page
          </label>
        </div>
        <button type="submit" className="mt-4 min-h-12 border-2 border-ink bg-sun px-6 text-lg font-bold">
          {editing ? "Save changes" : "Add event"}
        </button>
        {editing && (
          <a href="/admin/events" className="ml-4 text-lg underline">Cancel editing</a>
        )}
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">All events</h2>
      {events.length === 0 ? (
        <p className="text-lg">No events yet.</p>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => {
            const state = eventState(event, today);
            const time = eventTimeLabel(event.start_time, event.end_time);
            return (
              <li key={event.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xl font-bold">{event.title}</p>
                  <span className="text-lg font-bold">
                    {event.published ? eventStateLabel(state) : "Draft"}
                  </span>
                </div>
                <p className="text-lg">
                  {formatDateLong(event.event_date)}
                  {time ? ` · ${time}` : ""} · {eventPriceLabel(event.price_cents)}
                  {event.location_name ? ` · ${event.location_name}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <a className="text-lg underline" href={`/admin/events?edit=${event.id}`}>Edit</a>
                  <form action={toggleEventCancelled} className="reveal-actions">
                    <input type="hidden" name="eventId" value={event.id} />
                    <input type="hidden" name="cancel" value={event.cancelled_at ? "0" : "1"} />
                    <button type="submit" className="text-lg underline">
                      {event.cancelled_at ? "Un-cancel" : "Cancel this event"}
                    </button>
                  </form>
                  <form action={removeClubEvent} className="reveal-actions">
                    <input type="hidden" name="eventId" value={event.id} />
                    <button type="submit" className="text-lg underline text-brand">
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
