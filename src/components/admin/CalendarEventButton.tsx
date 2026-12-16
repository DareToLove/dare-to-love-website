"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import type { ProgramChip } from "@/lib/programs";
import {
  getDateAttendees,
  setDinkAndDashNight,
  setSessionDateFullness,
  setSessionDateStatus,
  updateSessionDateTime,
  type DateAttendees,
} from "@/app/admin/(dashboard)/calendar/actions";
import type { SessionDateStatus } from "@/lib/db/types";
import { priceKindLabel } from "@/lib/pricing";
import { CLUB_CONTACT_LINE, CUSTOM_NOTICE_MAX, NOTICE_AUDIENCES } from "@/lib/cancellation-notice";

export interface CalendarEvent {
  sessionDateId: string;
  /** The weekly session this night belongs to, for the settings link. */
  sessionId: string;
  locationName: string;
  playDate: string;
  /** "7 pm–9 pm", already formatted for reading. */
  timeLabel: string;
  /** HH:MM, for the time inputs. */
  startTime: string;
  endTime: string;
  /** `full` still plays and still rosters; `cancelled` does not. */
  status: SessionDateStatus;
  /** True when this night runs at its own time rather than the weekly one. */
  moved: boolean;
  /** Why it was called off, when staff wrote one. Empty otherwise. */
  cancelReason: string;
  cancelledBy: string;
  /** Already formatted for Toronto, or null on a night nobody's name is on. */
  cancelledAt: string | null;
  /** Which sport this is - the club runs two out of the same schools. */
  program: ProgramChip;
  /** A Dink & Dash mini-tournament night rather than open play. */
  dinkAndDash: boolean;
  /** People expected, and the seats there are. */
  registered: number;
  capacity: number;
}

/**
 * One night in the admin month grid. The chip itself is the whole story at a
 * glance; opening it gives staff the three things they actually do with a
 * night - see who's coming, move it, or call it off.
 */
export function CalendarEventButton({ event }: { event: CalendarEvent }) {
  const cancelled = event.status === "cancelled";
  const full = event.status === "full";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [attendees, setAttendees] = useState<DateAttendees | null>(null);
  const [loading, startLoading] = useTransition();
  const [notify, setNotify] = useState(false);
  const [mode, setMode] = useState<"standard" | "custom">("standard");
  const [customText, setCustomText] = useState("");
  const [reviewed, setReviewed] = useState(false);

  function open() {
    dialogRef.current?.showModal();
    startLoading(async () => {
      setAttendees(await getDateAttendees(event.sessionDateId));
    });
  }

  const close = () => dialogRef.current?.close();

  const labelCls = "block font-bold text-lg mb-1";
  const inputCls = "min-h-12 border-2 border-ink px-2 text-lg";

  return (
    <>
      <button
        type="button"
        onClick={open}
        title={`${event.program.label} · ${event.locationName} · ${event.timeLabel} · ${event.registered} registered${full ? " · full" : ""} - tap to view, edit, close or cancel`}
        className={`w-full text-left px-1 py-0.5 text-sm border-2 bg-white ${
          cancelled
            ? "border-ink/40 text-ink/40 line-through bg-court"
            : full
              ? `${event.program.classes} bg-sun hover:bg-court`
              : `${event.program.classes} hover:bg-court`
        }`}
      >
        <span className="block font-bold truncate">
          {event.program.short} {event.locationName}
        </span>
        <span className="block">
          {event.timeLabel}
          {event.moved && !cancelled && <span title="Moved for this date only"> ·moved</span>}
        </span>
        {event.dinkAndDash && !cancelled && (
          <span className="block font-bold" title="Dink & Dash tournament night">★ Dink &amp; Dash</span>
        )}
        {!cancelled && (
          <span className="block font-bold" title="Registered / capacity">
            {event.registered}/{event.capacity}
            {full && <span title="Closed to new bookings"> · FULL</span>}
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        className="overflow-hidden rounded-xl w-[min(36rem,92vw)] border-2 border-ink p-0 backdrop:bg-ink/50"
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
      >
        <div className="max-h-[80vh] overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl uppercase">{event.locationName}</h2>
              <p className={`rounded-full inline-block border-2 px-2 font-bold ${event.program.classes}`}>
                {event.program.label}
              </p>
              <p className="text-lg">
                {attendees?.dateLabel ?? event.playDate} · {event.timeLabel}
                {cancelled && <strong className="text-brand"> · cancelled</strong>}
                {full && <strong className="text-brand"> · full</strong>}
                {event.dinkAndDash && <strong> · Dink &amp; Dash night</strong>}
              </p>
              {cancelled && event.cancelReason && (
                <p className="text-lg">
                  <strong>Why:</strong> {event.cancelReason}
                </p>
              )}
              {cancelled && event.cancelledBy && (
                <p className="text-lg">
                  <strong>Removed by:</strong> {event.cancelledBy}
                  {event.cancelledAt && ` · ${event.cancelledAt}`}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="min-h-12 min-w-12 border-2 border-ink text-2xl font-bold hover:bg-court"
            >
              ×
            </button>
          </div>

          {/* Who's coming */}
          <h3 className="font-bold text-xl mt-5">
            Who&rsquo;s coming
            {attendees && ` (${attendees.players.length} / ${attendees.capacity})`}
          </h3>
          {attendees && attendees.coachNames.length > 0 && (
            <p className="text-base text-ink/70">Coach: {attendees.coachNames.join(", ")}</p>
          )}
          {loading && !attendees && <p className="text-lg mt-2">Loading…</p>}
          {attendees && attendees.players.length === 0 && (
            <p className="text-lg mt-2">Nobody registered yet.</p>
          )}
          {attendees && attendees.players.length > 0 && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-2 border-ink text-base">
                <thead>
                  <tr>
                    <th className="border border-ink bg-ink text-white p-2 text-left">Player</th>
                    <th className="border border-ink bg-ink text-white p-2 text-left">Booked</th>
                    <th className="border border-ink bg-ink text-white p-2 text-left">Skill</th>
                    <th className="border border-ink bg-ink text-white p-2 text-left">Paid</th>
                    <th className="border border-ink bg-ink text-white p-2 text-left">Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {attendees.players.map((p) => (
                    <Fragment key={p.registrationId}>
                      <tr>
                        <td className="border border-ink p-2">
                          {p.name}
                          {p.subFor && (
                            <span className="block text-sm">sub for {p.subFor}</span>
                          )}
                        </td>
                        <td className="border border-ink p-2">{priceKindLabel(p.purchase, p.dinkAndDash)}{p.paddle && <span className="block font-bold">{p.paddle}</span>}</td>
                        <td className="border border-ink p-2">{p.skill}</td>
                        <td className="border border-ink p-2">
                          {p.status === "paid" ? "Paid" : `Pending (${p.method})`}
                        </td>
                        <td className="border border-ink p-2">{p.phone}</td>
                      </tr>
                      {/* Same shape the today roster uses: its own line, only
                          for the players who declared something, and nothing at
                          all when they did not - an empty answer is unasked,
                          not "none". */}
                      {(p.allergies || p.medicalNotes) && (
                        <tr>
                          <td colSpan={5} className="border border-ink p-2">
                            <div className="border-l-4 border-brand pl-3 space-y-1">
                              {p.allergies && (
                                <p>
                                  <strong className="uppercase text-sm tracking-wide">
                                    Allergies:
                                  </strong>{" "}
                                  {p.allergies}
                                </p>
                              )}
                              {p.medicalNotes && (
                                <p>
                                  <strong className="uppercase text-sm tracking-wide">
                                    Medical:
                                  </strong>{" "}
                                  {p.medicalNotes}
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-base mt-4">
            <a
              href={`/admin/calendar?session=${event.sessionId}`}
              className="underline underline-offset-4 font-bold"
            >
              Season settings for this court
            </a>{" "}
            - capacity, prices, and closing a run of nights at once.
          </p>

          {/* Move the night */}
          <h3 className="font-bold text-xl mt-6">Change the time</h3>
          <form action={updateSessionDateTime} onSubmit={close} className="mt-2">
            <input type="hidden" name="sessionDateId" value={event.sessionDateId} />
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className={labelCls} htmlFor={`start-${event.sessionDateId}`}>Start</label>
                <input id={`start-${event.sessionDateId}`} name="startTime" type="time"
                  defaultValue={event.startTime} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`end-${event.sessionDateId}`}>End</label>
                <input id={`end-${event.sessionDateId}`} name="endTime" type="time"
                  defaultValue={event.endTime} className={inputCls} />
              </div>
            </div>
            <fieldset className="mt-3">
              <legend className="font-bold text-lg">Apply to</legend>
              <label className="flex items-center gap-3 text-lg min-h-12">
                <input type="radio" name="scope" value="date" defaultChecked
                  className="h-6 w-6 accent-[#e22b2b]" />
                This date only
              </label>
              <label className="flex items-center gap-3 text-lg min-h-12">
                <input type="radio" name="scope" value="series" className="h-6 w-6 accent-[#e22b2b]" />
                Every date in this weekly session (clears one-off changes)
              </label>
            </fieldset>
            <button className="mt-2 min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
              Save time
            </button>
          </form>

          {/* Close or reopen bookings. Milder than cancelling, so it comes
              first - and it is the one staff reach for most. */}
          {!cancelled && (
            <>
              <h3 className="font-bold text-xl mt-6">{full ? "Reopen bookings" : "Mark full"}</h3>
              <p className="text-base text-ink/70">
                {full
                  ? "This night is closed to new bookings. Everyone already registered still plays."
                  : "Stops new bookings for this night. The game still runs and the roster is unchanged - nobody is emailed."}
              </p>
              <form action={setSessionDateFullness} onSubmit={close} className="mt-2">
                <input type="hidden" name="sessionDateId" value={event.sessionDateId} />
                <input type="hidden" name="full" value={full ? "0" : "1"} />
                <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
                  {full ? "Reopen this night" : "Mark this night full"}
                </button>
              </form>
            </>
          )}

          {/* Dink & Dash on or off for this one night - staff add and drop
              tournament nights themselves (Marie, 2026-12-11). Players already
              booked keep what they booked; the form changes from here on. */}
          {!cancelled && (
            <>
              <h3 className="font-bold text-xl mt-6">
                {event.dinkAndDash ? "Dink & Dash tournament" : "Make it a Dink & Dash night"}
              </h3>
              <p className="text-base text-ink/70">
                {event.dinkAndDash
                  ? "This night is a Dink & Dash tournament. Turning it back to open play removes the tournament choice for this night; Drop-in still sells it. Bookings already made are unchanged."
                  : "Marks this night as a Dink & Dash tournament. Pickleball players can then register for the tournament on this night at the club-wide price; Drop-in stays on sale too. Bookings already made are unchanged."}
              </p>
              <form action={setDinkAndDashNight} onSubmit={close} className="mt-2">
                <input type="hidden" name="sessionId" value={event.sessionId} />
                <input type="hidden" name="playDate" value={event.playDate} />
                <input type="hidden" name="on" value={event.dinkAndDash ? "0" : "1"} />
                <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
                  {event.dinkAndDash ? "Back to open play" : "Make it Dink & Dash"}
                </button>
              </form>
            </>
          )}

          {/* Cancel or restore */}
          <h3 className="font-bold text-xl mt-6">{cancelled ? "Restore" : "Cancel"}</h3>
          <form action={setSessionDateStatus} onSubmit={close} className="mt-2">
            <input type="hidden" name="sessionDateId" value={event.sessionDateId} />
            <input type="hidden" name="status" value={cancelled ? "available" : "cancelled"} />
            {!cancelled && (
              <>
                {/* Optional, because a night gets called off from a phone at the
                    gym door and a required field would be typed as "x". When it
                    is filled in it goes into the players' email too. */}
                <label className={labelCls} htmlFor={`reason-${event.sessionDateId}`}>
                  Why is it off? (optional)
                </label>
                <input
                  id={`reason-${event.sessionDateId}`}
                  name="reason"
                  maxLength={300}
                  placeholder="e.g. Snow - the school is closed"
                  className={`${inputCls} w-full`}
                />
              </>
            )}
            {!cancelled && (
              <fieldset className="mt-3">
                <legend className="font-bold text-lg">Cancel</legend>
                <label className="flex items-center gap-3 text-lg min-h-12">
                  <input type="radio" name="scope" value="date" defaultChecked
                    className="h-6 w-6 accent-[#e22b2b]" />
                  This night only
                </label>
                <label className="flex items-center gap-3 text-lg min-h-12">
                  <input type="radio" name="scope" value="rest" className="h-6 w-6 accent-[#e22b2b]" />
                  This night and every night after it at this court
                </label>
                <p className="text-base text-ink/70">
                  Use the second one when the club loses the permit. Nights already cancelled
                  keep their own reason. To take the court off the site as well, see the
                  bottom of the calendar page.
                </p>
              </fieldset>
            )}
            {!cancelled && (
              <label className="flex items-center gap-3 text-lg min-h-12">
                <input type="checkbox" name="notifyPlayers" checked={notify}
                  onChange={(e) => setNotify(e.target.checked)} className="h-6 w-6 accent-[#e22b2b]" />
                Email the registered players (once each)
              </label>
            )}
            {!cancelled && notify && (
              <div className="rounded-xl mt-2 space-y-3 border-2 border-ink p-3">
                <p className="text-base text-ink/70">
                  For &quot;this night only&quot;. Losing the rest of the season sends one notice to everyone instead.
                </p>
                <fieldset>
                  <legend className="font-bold text-lg">Who to email</legend>
                  {NOTICE_AUDIENCES.map((a) => (
                    <label key={a.id} className="flex items-center gap-3 text-lg min-h-12">
                      <input type="checkbox" name="audience" value={a.id} defaultChecked
                        className="h-6 w-6 accent-[#e22b2b]" />
                      {a.label}
                    </label>
                  ))}
                  <p className="text-base text-ink/70">
                    Season bundlers are told their guaranteed number of nights still stands - no code, no refund.
                  </p>
                </fieldset>
                <fieldset>
                  <legend className="font-bold text-lg">Email to drop-ins and packagers</legend>
                  <label className="flex items-center gap-3 text-lg min-h-12">
                    <input type="radio" name="noticeMode" value="standard" checked={mode === "standard"}
                      onChange={() => setMode("standard")} className="h-6 w-6 accent-[#e22b2b]" />
                    Standard: a code for another night + $5 off, both expiring in 30 days
                  </label>
                  <label className="flex items-center gap-3 text-lg min-h-12">
                    <input type="radio" name="noticeMode" value="custom" checked={mode === "custom"}
                      onChange={() => { setMode("custom"); setReviewed(false); }}
                      className="h-6 w-6 accent-[#e22b2b]" />
                    Write my own
                  </label>
                </fieldset>
                {mode === "custom" && (
                  <div>
                    <label className={labelCls} htmlFor={`custom-${event.sessionDateId}`}>
                      Your message ({customText.length} / {CUSTOM_NOTICE_MAX})
                    </label>
                    <textarea id={`custom-${event.sessionDateId}`} name="customText" rows={6}
                      maxLength={CUSTOM_NOTICE_MAX} value={customText}
                      onChange={(e) => { setCustomText(e.target.value); setReviewed(false); }}
                      className="w-full border-2 border-ink px-3 py-2 text-lg" />
                    {!reviewed ? (
                      <button type="button" disabled={!customText.trim()} onClick={() => setReviewed(true)}
                        className="mt-2 min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
                        Review
                      </button>
                    ) : (
                      <div className="rounded-xl mt-2 border-2 border-ink bg-court p-3 text-lg">
                        <p className="font-bold">Each drop-in and packager will receive:</p>
                        <p className="mt-2">Dear [their first name],</p>
                        <p className="mt-2 whitespace-pre-line">{customText.trim()}</p>
                        <p className="mt-2 text-base">{CLUB_CONTACT_LINE}</p>
                        <p className="mt-2 text-base">Be well. God bless. The Admin Team at DARE to LOVE Sports Club</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            <button
              disabled={!cancelled && notify && mode === "custom" && !reviewed}
              className="mt-3 min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court disabled:opacity-50"
            >
              {cancelled ? "Put this night back on" : notify && mode === "custom" ? "Submit - cancel and email" : "Cancel"}
            </button>
            {cancelled && (
              <p className="mt-2 text-base text-ink/70">
                Putting the night back on clears the reason it was called off.
              </p>
            )}
          </form>
        </div>
      </dialog>
    </>
  );
}
