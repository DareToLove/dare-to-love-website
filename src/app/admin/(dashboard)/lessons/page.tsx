import { bundlerLessonExpiry, lessonRequests } from "@/lib/queries/lessons";
import { groupBookings, membersForBookings } from "@/lib/queries/group-bookings";
import { lessonOption } from "@/lib/lessons";
import { formatMoney } from "@/lib/money";
import { formatPriceWithHst } from "@/lib/tax";
import { WEEKDAY_LABELS } from "@/lib/calendar-grid";
import { saveBundlerExpiry, updateGroupBooking, updateLessonRequest } from "./actions";

export const dynamic = "force-dynamic";

/**
 * Lesson enquiries, the free bundler lesson, and group bookings.
 *
 * One screen because they are one job: somebody asked for something with a
 * price on it and a person has to call them back. The prices themselves live in
 * src/lib/lessons.ts and src/lib/group-booking.ts and are not editable here -
 * they are quoted on the public pages, and two places to change a price is how
 * the two end up disagreeing.
 */
export default async function AdminLessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [expiresAt, requests, bookings] = await Promise.all([
    bundlerLessonExpiry(),
    lessonRequests(),
    groupBookings(),
  ]);
  const rosters = await membersForBookings(bookings.map((booking) => booking.id));

  const rosterFor = (bookingId: string) =>
    rosters.filter((member) => member.booking_id === bookingId);

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Lessons and groups</h1>
      <p className="text-lg mb-6">
        Everybody who has asked about a lesson or sent in a group. Prices are on{" "}
        <a className="underline" href="/lessons">the lessons page</a> and{" "}
        <a className="underline" href="/group-booking">the group page</a>; nothing here charges
        anybody, it is the list to work through.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={saveBundlerExpiry} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">Free bundler lesson</h2>
        <label className={labelCls} htmlFor="expiresAt">Expires on (optional)</label>
        <input id="expiresAt" name="expiresAt" type="date" defaultValue={expiresAt ?? ""}
          className={inputCls} />
        <p className="mt-1 text-base text-ink/70">
          Leave this blank and the free lesson never expires. Set a date and it stops being
          claimable after it. Bundlers who have already taken theirs keep it either way.
        </p>
        <button type="submit" className="mt-4 min-h-12 border-2 border-ink bg-sun px-6 text-lg font-bold">
          Save
        </button>
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">Lesson requests</h2>
      {requests.length === 0 ? (
        <p className="text-lg mb-10">Nobody has asked yet.</p>
      ) : (
        <ul className="space-y-3 mb-10">
          {requests.map((request) => {
            const option = lessonOption(request.option_id);
            return (
              <li key={request.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xl font-bold">
                    {request.first_name} {request.last_name}
                  </p>
                  <span className="text-lg font-bold capitalize">{request.status}</span>
                </div>
                <p className="text-lg">
                  {option?.label ?? request.option_id} ·{" "}
                  {request.quoted_cents === 0 ? "Free" : formatPriceWithHst(request.quoted_cents)}
                  {request.coach_name && <> · with {request.coach_name}</>}
                </p>
                <p className="text-lg">
                  {request.email} · {request.phone} · asked {request.created_at}
                </p>
                {request.notes && <p className="mt-2 whitespace-pre-line text-lg">{request.notes}</p>}
                {request.staff_note && <p className="mt-2 text-lg"><strong>Note:</strong> {request.staff_note}</p>}
                <form action={updateLessonRequest} className="reveal-actions mt-3 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="requestId" value={request.id} />
                  <div>
                    <label className="block text-base font-bold" htmlFor={`status-${request.id}`}>
                      Status
                    </label>
                    <select id={`status-${request.id}`} name="status" defaultValue={request.status}
                      className="min-h-12 border-2 border-ink px-3 text-lg">
                      <option value="new">New</option>
                      <option value="booked">Booked</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div className="flex-1 min-w-48">
                    <label className="block text-base font-bold" htmlFor={`note-${request.id}`}>
                      Note
                    </label>
                    <input id={`note-${request.id}`} name="staffNote" defaultValue={request.staff_note}
                      maxLength={500} className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
                  </div>
                  <button type="submit" className="min-h-12 border-2 border-ink bg-sun px-4 text-lg font-bold">
                    Save
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="font-display text-2xl uppercase mb-4">Group bookings</h2>
      {bookings.length === 0 ? (
        <p className="text-lg">No groups yet.</p>
      ) : (
        <ul className="space-y-3">
          {bookings.map((booking) => {
            const roster = rosterFor(booking.id);
            return (
              <li key={booking.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xl font-bold">
                    {booking.organiser_first_name} {booking.organiser_last_name} · {booking.people}{" "}
                    people
                  </p>
                  <span className="text-lg font-bold capitalize">{booking.status}</span>
                </div>
                <p className="text-lg">
                  {booking.location_name} · {WEEKDAY_LABELS[booking.play_weekday] ?? ""} ·{" "}
                  {booking.organiser_email} · {booking.organiser_phone}
                </p>
                <p className="text-lg">
                  {formatMoney(booking.per_person_cents)} each
                  {booking.saving_per_person_cents > 0
                    ? ` (${formatMoney(booking.saving_per_person_cents)} off ${formatMoney(booking.regular_cents)})`
                    : " (regular rate)"}{" "}
                  · group total {formatPriceWithHst(booking.per_person_cents * booking.people)}
                </p>
                {booking.notes && <p className="mt-2 whitespace-pre-line text-lg">{booking.notes}</p>}
                <ol className="mt-2 text-lg">
                  {roster.map((member, index) => (
                    <li key={member.id}>
                      {index + 1}. {member.first_name} {member.last_name}
                      {member.email ? ` · ${member.email}` : ""}
                      {member.registration_id ? " · registered" : ""}
                    </li>
                  ))}
                </ol>
                <form action={updateGroupBooking} className="reveal-actions mt-3 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <div>
                    <label className="block text-base font-bold" htmlFor={`gstatus-${booking.id}`}>
                      Status
                    </label>
                    <select id={`gstatus-${booking.id}`} name="status" defaultValue={booking.status}
                      className="min-h-12 border-2 border-ink px-3 text-lg">
                      <option value="new">New</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                  <button type="submit" className="min-h-12 border-2 border-ink bg-sun px-4 text-lg font-bold">
                    Save
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
