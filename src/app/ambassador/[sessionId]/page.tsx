import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAmbassadorFor } from "@/lib/auth";
import { codeRequestsForSession } from "@/lib/queries/code-requests";
import { describeCodeRequest } from "@/lib/code-requests";
import { getAmbassadorSessions } from "@/lib/queries/ambassadors";
import { getAllowlist, getSessionAccess } from "@/lib/queries/session-access";
import { dropInPriceCents, getNightRoster, getSessionNights } from "@/lib/queries/night-roster";
import { checkinTokenFor, walkinsForNight } from "@/lib/queries/checkin";
import { qrSvg } from "@/lib/qr";
import { QrPanel } from "@/components/QrPanel";
import { NightList } from "@/components/NightList";
import { buildNightList, dropInInstruction, nightListHeading, nightListIsOpen } from "@/lib/night-list";
import { CLUB_EMAIL, CLUB_SITE } from "@/lib/club";
import {
  attendanceLabel,
  expectedLabel,
  summariseNight,
  unpaidLabel,
} from "@/lib/night-summary";
import { formatTime } from "@/lib/queries/locations";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { publicSiteOrigin } from "@/lib/site-url";
import { Button } from "@/components/Button";
import { CopyButton } from "@/components/CopyButton";
import {
  allowEmail,
  disallowEmail,
  markAttendance,
  markPaid,
  renameGroup,
  requestCode,
  rotateLink,
  updateRequirements,
} from "../actions";

export const metadata: Metadata = { title: "Your court | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

/** How many nights of the season to offer at once. */
const NIGHTS_SHOWN = 8;

export default async function AmbassadorSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ date?: string; codeError?: string; codeRequested?: string }>;
}) {
  const { sessionId } = await params;
  const { userId } = await requireAmbassadorFor(sessionId);
  const { date, codeError, codeRequested } = await searchParams;
  const codeRequests = await codeRequestsForSession(sessionId);
  const session = (await getAmbassadorSessions(userId)).find((s) => s.session_id === sessionId);
  if (!session) notFound();

  const access = await getSessionAccess(sessionId);
  const allowlist = access?.require_allowlist ? await getAllowlist(sessionId) : [];

  // From today rather than the whole season: an ambassador opens this to run
  // tonight, and last March is not what they came for.
  const nights = (await getSessionNights(sessionId, { from: todayToronto() })).slice(
    0,
    NIGHTS_SHOWN
  );
  const selected = nights.find((n) => n.id === date) ?? nights[0] ?? null;
  const roster = selected ? await getNightRoster(sessionId, selected) : [];
  const walkins = selected ? await walkinsForNight(selected.id) : [];
  const summary = summariseNight(roster);

  /**
   * The WhatsApp list, seven days out.
   *
   * Not shown earlier because that is when the club has always sent it, and a
   * list posted a fortnight ahead is a list people stop re-reading. See
   * src/lib/night-list.ts for every rule it is built by.
   */
  const listIsOpen = selected ? nightListIsOpen(selected.play_date, todayToronto()) : false;
  const nightList = listIsOpen ? buildNightList(roster, session.capacity) : null;
  const dropInCents = listIsOpen ? await dropInPriceCents(sessionId) : null;
  const attendance = attendanceLabel(summary);
  const unpaid = unpaidLabel(summary);

  const shareLink = access ? `${publicSiteOrigin()}/register/${sessionId}?k=${access.token}` : null;
  const shareQr = shareLink ? await qrSvg(shareLink) : null;
  // Every court gets one, private or not: attendance is not a private-group thing.
  const attendLink = `${publicSiteOrigin()}/attend/${sessionId}?k=${await checkinTokenFor(sessionId)}`;
  const attendQr = await qrSvg(attendLink);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Link href="/ambassador" className="text-lg underline decoration-2 underline-offset-4">
        &larr; All your courts
      </Link>
      <h1 className="mt-4 font-display text-3xl md:text-4xl uppercase">
        {session.location_name}
      </h1>
      <p className="mt-1 text-lg">
        {formatTime(session.start_time)}&ndash;{formatTime(session.end_time)} &middot;{" "}
        {session.location_address}
      </p>

      {/* ------------------------------------------------------------------ *
          The night
          ------------------------------------------------------------------ */}
      <section className="mt-10">
        <h2 className="font-display text-2xl uppercase">Who is coming</h2>

        {nights.length === 0 ? (
          <p className="mt-4 rounded-xl border-2 border-ink bg-court p-6 text-lg">
            No nights left in this season.
          </p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {nights.map((n) => (
                <Link
                  key={n.id}
                  href={`/ambassador/${sessionId}?date=${n.id}`}
                  className={`min-h-12 rounded-xl border-2 border-ink px-4 py-2 text-lg ${
                    n.id === selected?.id ? "bg-ink text-court font-bold" : ""
                  }`}
                >
                  {formatDateLong(n.play_date)}
                  {n.status === "cancelled" && ` (off${n.cancel_reason ? `: ${n.cancel_reason}` : ""})`}
                </Link>
              ))}
            </div>

            {selected && (
              <div className="mt-6 rounded-xl border-2 border-ink p-6">
                <h3 className="font-display text-xl uppercase">
                  {formatDateLong(selected.play_date)}
                  {selected.start_time && selected.end_time && (
                    <> &middot; {formatTime(selected.start_time)}&ndash;{formatTime(selected.end_time)}</>
                  )}
                </h3>
                <p className="mt-2 text-lg">{expectedLabel(summary)}</p>
                {/* Null until somebody has actually been ticked - before that,
                    "0 turned up" and "nobody has marked anyone" look the same
                    and mean opposite things. */}
                {attendance && <p className="mt-1 text-lg">{attendance}</p>}
                {unpaid && <p className="mt-1 text-lg font-bold text-brand">{unpaid}</p>}

                {nightList && selected && (
                  <NightList
                    list={nightList}
                    heading={nightListHeading({
                      location: session.location_name,
                      dayAndDate: formatDateLong(selected.play_date),
                      time:
                        selected.start_time && selected.end_time
                          ? `${formatTime(selected.start_time)}-${formatTime(selected.end_time)}`
                          : session.start_time && session.end_time
                            ? `${formatTime(session.start_time)}-${formatTime(session.end_time)}`
                            : null,
                      capacity: session.capacity,
                    })}
                    dropIn={dropInInstruction({
                      priceCents: dropInCents,
                      site: CLUB_SITE,
                      etransferTo: CLUB_EMAIL,
                    })}
                  />
                )}

                {roster.length === 0 ? (
                  <p className="mt-4 text-lg">Nobody is booked for this night yet.</p>
                ) : (
                  <ul className="mt-4 divide-y-2 divide-ink">
                    {roster.map((entry) => (
                      <li
                        key={entry.registration_id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-lg font-bold">
                            {entry.first_name} {entry.last_name}
                          </p>
                          <p className="text-lg">
                            {entry.rsvp === "in"
                              ? "Said they are coming"
                              : entry.rsvp === "out"
                                ? "Said they cannot make it"
                                : "Has not answered"}
                            {entry.status === "pending_payment" && " · still to pay"}
                          </p>
                          {entry.paddle && <p className="text-lg font-bold">{entry.paddle}</p>}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <form action={markAttendance}>
                            <input type="hidden" name="sessionId" value={sessionId} />
                            <input type="hidden" name="dateId" value={selected.id} />
                            <input
                              type="hidden"
                              name="registrationId"
                              value={entry.registration_id}
                            />
                            <input
                              type="hidden"
                              name="mark"
                              value={entry.present === true ? "clear" : "present"}
                            />
                            <Button type="submit" variant={entry.present === true ? "dark" : "outline"}>
                              {entry.present === true ? "Here ✓" : "Mark here"}
                            </Button>
                          </form>

                          <form action={markAttendance}>
                            <input type="hidden" name="sessionId" value={sessionId} />
                            <input type="hidden" name="dateId" value={selected.id} />
                            <input
                              type="hidden"
                              name="registrationId"
                              value={entry.registration_id}
                            />
                            <input
                              type="hidden"
                              name="mark"
                              value={entry.present === false ? "clear" : "absent"}
                            />
                            <Button type="submit" variant={entry.present === false ? "dark" : "outline"}>
                              {entry.present === false ? "Away ✓" : "Mark away"}
                            </Button>
                          </form>

                          {/* Undo is offered only for a mark this side made.
                              A Stripe payment or an e-transfer the office
                              reconciled is refused by the action, so showing
                              the button would be a control that does nothing. */}
                          {(entry.status !== "paid" || entry.payment_method === "manual") && (
                            <form action={markPaid}>
                              <input type="hidden" name="sessionId" value={sessionId} />
                              <input type="hidden" name="dateId" value={selected.id} />
                              <input
                                type="hidden"
                                name="registrationId"
                                value={entry.registration_id}
                              />
                              <input
                                type="hidden"
                                name="paid"
                                value={entry.status === "paid" ? "0" : "1"}
                              />
                              <Button type="submit" variant="outline">
                                {entry.status === "paid" ? "Undo paid" : "Mark paid"}
                              </Button>
                            </form>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {/* People who scanned the door QR with no booking here. Real
                    players at an ambassador's court more often than not, and
                    the ones to collect a drop-in from. */}
                {walkins.length > 0 && (
                  <>
                    <h4 className="mt-6 font-display text-lg uppercase">
                      Walk-ins ({walkins.length})
                    </h4>
                    <ul className="mt-2 divide-y-2 divide-ink/20">
                      {walkins.map((w) => (
                        <li key={w.email} className="flex flex-wrap items-baseline gap-x-3 py-2 text-lg">
                          <span className="font-bold">{w.name}</span>
                          <span className="text-ink/70">{w.email}</span>
                          <span className="ml-auto text-ink/70">Scanned in ✓</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* ------------------------------------------------------------------ *
          Attendance by QR
          ------------------------------------------------------------------ */}
      <section className="mt-12">
        <h2 className="font-display text-2xl uppercase">Attendance QR code</h2>
        <p className="mt-2 text-lg">
          Print this and put it on the door. Anyone who scans it is marked here for that
          night - members straight away, everyone else after typing a name and email. It
          only works on a game day, so one printout lasts the season.
        </p>
        <QrPanel svg={attendQr} title={`${session.location_name} attendance`} url={attendLink} summary="Show attendance QR code" />
      </section>

      <section id="code-request" className="mt-12">
        <h2 className="font-display text-2xl uppercase">Ask for a code</h2>
        <p className="mt-2 text-lg">
          For a player who is owed a night, or deserves a thank-you. The club approves every
          request; the player is emailed the code only once it does.
        </p>
        {codeRequested && (
          <p role="status" className="mt-4 rounded-xl border-2 border-ink bg-sun p-4 text-lg font-bold">
            Sent to the club for approval.
          </p>
        )}
        {codeError && (
          <p role="alert" className="mt-4 rounded-xl border-2 border-brand p-4 text-lg font-bold text-brand">
            {codeError}
          </p>
        )}
        <form action={requestCode} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="sessionId" value={sessionId} />
          <div>
            <label htmlFor="cr-name" className="block font-bold text-lg mb-1">Player&rsquo;s name</label>
            <input id="cr-name" name="playerName" required maxLength={200} className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <div>
            <label htmlFor="cr-email" className="block font-bold text-lg mb-1">Player&rsquo;s email</label>
            <input id="cr-email" name="playerEmail" type="email" required className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <div>
            <label htmlFor="cr-kind" className="block font-bold text-lg mb-1">What for</label>
            <select id="cr-kind" name="kind" className="w-full min-h-12 border-2 border-ink px-3 text-lg">
              <option value="free_nights">Free nights</option>
              <option value="amount_off">Dollars off</option>
            </select>
          </div>
          <div>
            <label htmlFor="cr-qty" className="block font-bold text-lg mb-1">How many nights, or how many dollars</label>
            <input id="cr-qty" name="quantity" required inputMode="decimal" defaultValue="1" className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cr-reason" className="block font-bold text-lg mb-1">Why</label>
            <input id="cr-reason" name="reason" required maxLength={500} placeholder="Missed Oct 12 when the gym closed"
              className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <div>
            <Button type="submit">Send to the club</Button>
          </div>
        </form>
        {codeRequests.length > 0 && (
          <ul className="mt-6 space-y-2 text-lg">
            {codeRequests.map((r) => (
              <li key={r.id} className="rounded-xl border-2 border-ink p-3">
                {r.player_name}: {describeCodeRequest(r.kind, r.quantity)} -{" "}
                <strong>
                  {r.status === "pending" ? "waiting for the club" : r.status === "approved" ? "approved and emailed" : "declined"}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------------------------------------------------------------------ *
          The link and who may use it
          ------------------------------------------------------------------ */}
      {access ? (
        <>
          <section className="mt-12">
            <h2 className="font-display text-2xl uppercase">Your sign-up link</h2>
            <p className="mt-2 text-lg">
              Send this to your group. It opens the normal sign-up page for this court, which
              nobody else can reach.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
              <p className="min-w-0 flex-1 select-all break-all rounded-xl border-2 border-ink bg-court p-4 text-lg">
                {shareLink}
              </p>
              {shareLink && <CopyButton value={shareLink} label="Copy link" className="shrink-0" />}
            </div>
            {shareQr && shareLink && (
              <QrPanel svg={shareQr} title={`${session.location_name} sign-up`} url={shareLink} />
            )}

            <form action={rotateLink} className="mt-4">
              <input type="hidden" name="sessionId" value={sessionId} />
              <Button type="submit" variant="outline">
                Replace this link
              </Button>
              <span className="ml-3 text-lg">
                Use it if the link has gone somewhere it should not have. The old one stops
                working straight away, so everyone in your group needs the new one.
              </span>
            </form>

            <form action={renameGroup} className="mt-6 flex flex-wrap items-end gap-3">
              <input type="hidden" name="sessionId" value={sessionId} />
              <div>
                <label htmlFor="label" className="block font-bold text-lg mb-1">
                  Your group&rsquo;s name
                </label>
                <input
                  id="label"
                  name="label"
                  defaultValue={access.label}
                  maxLength={200}
                  className="min-h-12 border-2 border-ink px-4 text-lg"
                />
              </div>
              <Button type="submit" variant="outline">Save name</Button>
            </form>
          </section>

          <section className="mt-12">
            <h2 className="font-display text-2xl uppercase">Extra checks</h2>
            <p className="mt-2 text-lg">
              Off by default. The link on its own is enough for most groups.
            </p>
            <form action={updateRequirements} className="mt-4 space-y-3">
              <input type="hidden" name="sessionId" value={sessionId} />
              <label className="flex items-start gap-3 text-lg">
                <input
                  type="checkbox"
                  name="requireSignIn"
                  defaultChecked={access.require_sign_in}
                  className="mt-1 h-6 w-6"
                />
                <span>
                  Players must sign in to a club account before signing up.
                </span>
              </label>
              <label className="flex items-start gap-3 text-lg">
                <input
                  type="checkbox"
                  name="requireAllowlist"
                  defaultChecked={access.require_allowlist}
                  className="mt-1 h-6 w-6"
                />
                <span>
                  Only the email addresses on my list below can sign up.
                </span>
              </label>
              <Button type="submit" variant="outline">Save</Button>
            </form>

            {access.require_allowlist && (
              <div className="mt-8">
                <h3 className="font-display text-xl uppercase">Your list</h3>
                <form action={allowEmail} className="mt-3 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="sessionId" value={sessionId} />
                  <div>
                    <label htmlFor="email" className="block font-bold text-lg mb-1">
                      Add an address
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      className="min-h-12 border-2 border-ink px-4 text-lg"
                    />
                  </div>
                  <Button type="submit" variant="outline">Add</Button>
                </form>

                {allowlist.length === 0 ? (
                  // A live warning, not a note: this combination locks the
                  // whole group out, and the person who can fix it is reading
                  // this sentence.
                  <p className="mt-4 rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg">
                    <strong>Nobody is on the list yet.</strong> While this check is on and the
                    list is empty, nobody can sign up - not even with the link.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y-2 divide-ink">
                    {allowlist.map((email) => (
                      <li key={email} className="flex items-center justify-between gap-3 py-3">
                        <span className="text-lg break-all">{email}</span>
                        <form action={disallowEmail}>
                          <input type="hidden" name="sessionId" value={sessionId} />
                          <input type="hidden" name="email" value={email} />
                          <Button type="submit" variant="outline">Remove</Button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="mt-12">
          <h2 className="font-display text-2xl uppercase">Your sign-up link</h2>
          <p className="mt-2 rounded-xl border-2 border-ink bg-court p-6 text-lg">
            This court is open to everyone, so there is no private link for it. If your group has
            taken the whole court, ask the club office to make it private and a link will appear
            here.
          </p>
        </section>
      )}
    </div>
  );
}
