import { q } from "@/lib/db/mysql";
import { todayToronto, formatDateLong } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
import { signupsForClinic, upcomingClinics } from "@/lib/queries/clinics";
import { CLINIC_DROPIN_CENTS, clinicLists, clinicPriceLabel, clinicSpotsLeft } from "@/lib/clinic";
import {
  markSignupPaid,
  removeSignup,
  saveClinicAction,
  toggleClinicCancelled,
} from "./actions";

export const dynamic = "force-dynamic";

interface NightOption {
  id: string;
  play_date: string;
  location_name: string;
  start_time: string;
}

/**
 * Clinics on a session night, and the two lists under each one.
 *
 * The lists are the point. Season players at that location come free and
 * everybody else pays the drop-in price, so the coach walking into gym C needs
 * both names and who still owes eleven dollars - which is exactly what the
 * WhatsApp message has carried by hand until now.
 */
export default async function AdminClinicsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const { error, edit } = await searchParams;
  const today = todayToronto();

  const clinics = await upcomingClinics(today);
  const editing = clinics.find((clinic) => clinic.id === edit) ?? null;

  const nights = await q<NightOption>(
    `SELECT CAST(d.id AS CHAR) AS id, DATE_FORMAT(d.playDate, '%Y-%m-%d') AS play_date,
            l.name AS location_name, COALESCE(d.startTime, s.startTime) AS start_time
       FROM dtl_session_dates d
       JOIN dtl_sessions s ON s.id = d.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE d.playDate >= ? AND d.status <> 'cancelled' AND s.active = 1
      ORDER BY d.playDate, l.name
      LIMIT 200`,
    [today]
  );

  const coaches = await q<{ id: string; name: string }>(
    `SELECT CAST(id AS CHAR) AS id, name FROM dtl_coaches ORDER BY name`
  );

  // Loaded per clinic rather than in one query: a night has one or two clinics,
  // the lists are short, and staff read them one clinic at a time.
  const lists = await Promise.all(
    clinics.map(async (clinic) => ({ clinic, signups: await signupsForClinic(clinic.id) }))
  );

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Clinics</h1>
      <p className="text-lg mb-6">
        A clinic runs beside an ordinary night - Coach Neil in gym C while play carries on in the
        main gym. It keeps two lists: players registered for the season at that location come free,
        and everybody else pays the drop-in price at the door.
      </p>

      {error && (
        <p role="alert" className="mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={saveClinicAction} className="border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">
          {editing ? `Edit ${editing.title}` : "New clinic"}
        </h2>
        {editing && <input type="hidden" name="clinicId" value={editing.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          {!editing && (
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="sessionDateId">Night</label>
              <select id="sessionDateId" name="sessionDateId" required className={inputCls}>
                {nights.map((night) => (
                  <option key={night.id} value={night.id}>
                    {formatDateLong(night.play_date)} · {night.location_name} ·{" "}
                    {formatTime(night.start_time)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="title">Name</label>
            <input id="title" name="title" required defaultValue={editing?.title ?? ""}
              placeholder="Third shot drop" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="coachId">Coach (optional)</label>
            <select id="coachId" name="coachId" defaultValue={""} className={inputCls}>
              <option value="">No coach on file</option>
              {coaches.map((coach) => (
                <option key={coach.id} value={coach.id}>{coach.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="room">Where in the building</label>
            <input id="room" name="room" defaultValue={editing?.room ?? ""} placeholder="Gym C"
              className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="startTime">Starts (optional)</label>
            <input id="startTime" name="startTime" type="time"
              defaultValue={editing?.start_time?.slice(0, 5) ?? ""} className={inputCls} />
            <p className="mt-1 text-base text-ink/70">Blank means the same time as the night.</p>
          </div>
          <div>
            <label className={labelCls} htmlFor="endTime">Ends (optional)</label>
            <input id="endTime" name="endTime" type="time"
              defaultValue={editing?.end_time?.slice(0, 5) ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="capacity">Cap (optional)</label>
            <input id="capacity" name="capacity" type="number" min={1}
              defaultValue={editing?.capacity ?? ""} className={inputCls} />
            <p className="mt-1 text-base text-ink/70">Blank means no cap.</p>
          </div>
          <div>
            <label className={labelCls} htmlFor="fee">Drop-in price (dollars)</label>
            <input id="fee" name="fee" type="number" min={0} step="0.01"
              defaultValue={((editing?.fee_cents ?? CLINIC_DROPIN_CENTS) / 100).toFixed(2)}
              className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              What somebody who is not registered for the season here pays. Season players are
              always free.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="description">What it covers (optional)</label>
            <textarea id="description" name="description" rows={4}
              defaultValue={editing?.description ?? ""}
              className="w-full border-2 border-ink p-3 text-lg" />
          </div>
        </div>
        <button type="submit" className="mt-4 min-h-12 border-2 border-ink bg-sun px-6 text-lg font-bold">
          {editing ? "Save changes" : "Add clinic"}
        </button>
        {editing && <a href="/admin/clinics" className="ml-4 text-lg underline">Cancel editing</a>}
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">Coming up</h2>
      {lists.length === 0 ? (
        <p className="text-lg">No clinics booked.</p>
      ) : (
        <ul className="space-y-5">
          {lists.map(({ clinic, signups }) => {
            const split = clinicLists(signups);
            const left = clinicSpotsLeft(clinic, signups);
            return (
              <li key={clinic.id} className="border-2 border-ink p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xl font-bold">{clinic.title}</p>
                  <span className="text-lg font-bold">
                    {clinic.cancelled_at ? "Cancelled" : left === null ? "No cap" : `${left} left`}
                  </span>
                </div>
                <p className="text-lg">
                  {formatDateLong(clinic.play_date)} · {clinic.location_name}
                  {clinic.room ? ` · ${clinic.room}` : ""}
                  {clinic.coach_name ? ` · Coach ${clinic.coach_name}` : ""}
                </p>
                <p className="text-lg">
                  Season players free · everybody else {clinicPriceLabel(clinic.fee_cents)}
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-lg font-bold">
                      Season players ({split.seasonPlayers.length})
                    </h3>
                    <ul className="mt-1 space-y-1 text-lg">
                      {split.seasonPlayers.map((signup) => (
                        <li key={signup.id} className="flex flex-wrap items-baseline gap-2">
                          <span>
                            {signup.first_name} {signup.last_name} · {signup.phone}
                          </span>
                          <form action={removeSignup}>
                            <input type="hidden" name="signupId" value={signup.id} />
                            <input type="hidden" name="clinicId" value={clinic.id} />
                            <button type="submit" className="underline text-brand">Remove</button>
                          </form>
                        </li>
                      ))}
                      {split.seasonPlayers.length === 0 && <li>Nobody yet.</li>}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold">Drop-ins ({split.dropIns.length})</h3>
                    <ul className="mt-1 space-y-1 text-lg">
                      {split.dropIns.map((signup) => (
                        <li key={signup.id} className="flex flex-wrap items-baseline gap-2">
                          <span>
                            {signup.first_name} {signup.last_name} · {signup.phone} ·{" "}
                            {signup.status === "paid"
                              ? "paid"
                              : `owes ${clinicPriceLabel(signup.amount_cents)}`}
                          </span>
                          {signup.status === "reserved" && (
                            <form action={markSignupPaid}>
                              <input type="hidden" name="signupId" value={signup.id} />
                              <button type="submit" className="underline">Mark paid</button>
                            </form>
                          )}
                          <form action={removeSignup}>
                            <input type="hidden" name="signupId" value={signup.id} />
                            <input type="hidden" name="clinicId" value={clinic.id} />
                            <button type="submit" className="underline text-brand">Remove</button>
                          </form>
                        </li>
                      ))}
                      {split.dropIns.length === 0 && <li>Nobody yet.</li>}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <a className="text-lg underline" href={`/admin/clinics?edit=${clinic.id}`}>Edit</a>
                  <a className="text-lg underline" href={`/clinic/${clinic.id}`}>Player page</a>
                  <form action={toggleClinicCancelled}>
                    <input type="hidden" name="clinicId" value={clinic.id} />
                    <input type="hidden" name="cancel" value={clinic.cancelled_at ? "0" : "1"} />
                    <button type="submit" className="text-lg underline">
                      {clinic.cancelled_at ? "Un-cancel" : "Cancel this clinic"}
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
