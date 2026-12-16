import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { bundlerLessonLine, bundlerLessonState, canClaimBundlerLesson } from "@/lib/lessons";
import { bundlerLessonExpiry, bundlerLessonFor } from "@/lib/queries/lessons";
import { getBookingsForEmail } from "@/lib/queries/players";
import { getPlayerProfile } from "@/lib/queries/player-profile";
import { codesGrantedTo } from "@/lib/queries/promotions";
import { describeBooking } from "@/lib/player-bookings";
import { formatDateLong, formatTimestampToronto, todayToronto } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/Button";
import { inputCls, labelCls } from "@/components/form-styles";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip";
import { signOut } from "@/lib/auth-actions";
import { setPlayerPassword, setRosterVisibility } from "./actions";
import { isHiddenFromRosters } from "@/lib/queries/session-attendees";
import {
  optOutOfMembership,
  resumeMembership,
  startMembership,
} from "./membership-actions";
import { describeMembership, membershipEnabled } from "@/lib/membership";
import { getMembershipForEmail } from "@/lib/queries/membership-subscriptions";
import { getMembershipPrice } from "@/lib/queries/membership-price";
import { getUpcomingNightsForEmail } from "@/lib/queries/night-roster";
import { formatTime } from "@/lib/queries/locations";
import { publicSiteOrigin } from "@/lib/site-url";
import { NightSchedule, type ScheduleNight } from "./NightSchedule";

export const metadata: Metadata = {
  title: "My bookings | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  good: "border-go bg-court text-go",
  owing: "border-brand bg-brand-tint text-brand-deep",
  off: "border-ink/30 bg-court/60 text-ink/70",
};

/**
 * What each `?membership=` marker says back to the member.
 *
 * The membership actions redirect rather than returning a result, the same way
 * the password action does, so the outcome has to survive a page load. Every
 * message is written to be readable by someone who has just been sent back from
 * Stripe and does not know which of the two sites they are on.
 */
const MEMBERSHIP_MESSAGES: Record<string, { text: string; ok: boolean }> = {
  started: {
    text: "Thank you - your membership is being set up. It shows up here within a minute of Stripe confirming the payment.",
    ok: true,
  },
  stopped: {
    text: "You have opted out. You will not be charged again, and your membership stays active until the date below.",
    ok: true,
  },
  resumed: { text: "Your membership will renew as normal again.", ok: true },
  abandoned: { text: "No problem - nothing was charged and nothing has changed.", ok: true },
  already: { text: "You already have a membership on this address.", ok: true },
  none: { text: "There is no membership on this address to change.", ok: false },
  unavailable: {
    text: "Memberships are not available right now. Please get in touch and we will sort it out.",
    ok: false,
  },
  error: {
    text: "Something went wrong on our side and nothing was changed. Please get in touch.",
    ok: false,
  },
};

/**
 * Everything booked on this address, across everybody on it.
 *
 * Keyed on the email alone rather than email plus name, because a household
 * books on one address and the household should see the household: a parent who
 * booked their child's night has to be able to find it.
 *
 * No health information appears here or anywhere a member can reach. Allergies
 * and medical notes go to the coach's roster and nowhere else - see
 * src/lib/player-prefill.ts.
 */
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{
    password?: string;
    membership?: string;
    roster?: string;
    details?: string;
    sub?: string;
  }>;
}) {
  const { email } = await requireRole("player");
  // Read once: the sub link is absolute because it is pasted into WhatsApp.
  const siteOrigin = publicSiteOrigin();
  const today = todayToronto();
  const { password, membership, roster, details, sub } = await searchParams;

  /**
   * The two answers the redirect below turns on, asked together.
   *
   * These come first and on their own because a brand new account is about to
   * be sent somewhere else: fetching this page's other half-dozen queries before
   * deciding that meant a new member waited for a roster, a membership and a
   * Stripe price that were all thrown away on the redirect. That wait, with the
   * body still empty, is the blank screen under a footer that signing up used
   * to end on.
   *
   * Read defensively: a database blip must not stand between a member and their
   * bookings.
   */
  const [bookings, savedDetails] = await Promise.all([
    email ? getBookingsForEmail(email) : Promise.resolve([]),
    email
      ? getPlayerProfile(email).catch((error) => {
          console.warn("saved details unavailable", String(error));
          return null;
        })
      : Promise.resolve(null),
  ]);

  /**
   * A brand new account is sent to fill its details in before it sees anything
   * else. That is the whole bargain of signing in: type these once, and every
   * booking form afterwards opens already filled.
   *
   * Only when there is nothing to prefill from either - a member who has booked
   * here before is never held up, because their last booking already answers
   * the same questions, and this page is what they came for.
   */
  if (email && !savedDetails && bookings.length === 0) redirect("/account/details");

  // The membership block is absent entirely until the club has created the
  // Stripe Price - see membershipPriceId(). Off by default is the right way
  // round for a charge that repeats.
  const membershipOn = membershipEnabled();

  /**
   * Everything else this page shows, fetched at once.
   *
   * None of these four answers depends on another, and they were being awaited
   * one after the next - four round trips to a database in another data centre,
   * stacked end to end, with the page body empty for all of it. Together they
   * cost roughly the slowest one.
   *
   * Each keeps its own catch, because they are not equally important: the
   * bookings above are why a member came, and a missing campaign table or a
   * roster blip must not take the page down with it.
   *
   * `giftCodes` are the codes a bundle purchase earned, to hand out.
   * `upcomingNights` are the nights ahead, so a member can say whether they are
   * coming - nothing else in the club's data answers that, because a season
   * holder is registered for every night of their window.
   */
  const [giftCodes, upcomingNights, subscription, hiddenFlag, freeLesson] = await Promise.all([
    email
      ? codesGrantedTo(email).catch((error) => {
          console.warn("gift codes unavailable", String(error));
          return [];
        })
      : Promise.resolve([]),
    email
      ? getUpcomingNightsForEmail(email, { from: today }).catch((error) => {
          console.warn("upcoming nights unavailable", String(error));
          return [];
        })
      : Promise.resolve([]),
    membershipOn && email ? getMembershipForEmail(email) : Promise.resolve(null),
    email
      ? isHiddenFromRosters(email).catch((error) => {
          console.warn("roster visibility unavailable", String(error));
          return false;
        })
      : Promise.resolve(false),
    // The free bundler lesson, and the club's optional deadline on it. Read
    // together because one is meaningless without the other, and defensively
    // because a lesson note must not take somebody's bookings down.
    email
      ? Promise.all([bundlerLessonFor(email), bundlerLessonExpiry()]).catch((error) => {
          console.warn("bundler lesson unavailable", String(error));
          return [null, null] as [null, null];
        })
      : Promise.resolve([null, null] as [null, null]),
  ]);

  // Only shown to bundlers: a drop-in player reading "you have a free lesson"
  // would be told something that is not true of them.
  const isBundler = bookings.some((booking) => booking.kind !== "dropin");
  const bundlerLesson = isBundler
    ? bundlerLessonState(freeLesson[0], freeLesson[1], today)
    : null;

  const liveGiftCodes = giftCodes.filter(
    (c) => c.active && c.uses_remaining > 0 && (!c.expires_at || c.expires_at >= today)
  );
  const shownMembership = membershipOn
    ? describeMembership(subscription, formatDateLong)
    : null;
  // Only asked for when there is an offer to make, so a member who is already
  // paying does not cost a Stripe call on every page load.
  const price =
    membershipOn && shownMembership?.canStart ? await getMembershipPrice() : null;
  const membershipMessage = MEMBERSHIP_MESSAGES[membership ?? ""] ?? null;

  // Whether this address appears on the "who's playing" list other signed-in
  // members see on a session page. Fetched above with the rest; a preference,
  // and a database blip must not stop somebody reading their bookings.
  const hiddenFromRosters = hiddenFlag;
  const rosterMessage =
    roster === "hidden"
      ? "Done - your name will not appear on session pages."
      : roster === "listed"
        ? "Done - other members will see your first name and last initial."
        : null;

  const subMessage =
    sub === "link"
      ? "Your sub link is ready. Send it to whoever is covering your seat - the whole thing, exactly as it is."
      : sub === "removed"
        ? "Done - that seat is yours again, and the old link has stopped working."
        : sub === "no"
          ? "That seat cannot be handed on. Drop-in spots come off the list instead, and a night that is off or already played has nothing to cover."
          : null;

  const passwordMessage =
    password === "saved"
      ? "Your password is ready. You can use it the next time you sign in."
      : password === "short"
        ? "Please use at least 8 characters."
        : password === "mismatch"
          ? "The two passwords don’t match."
          : password === "weak"
            ? "That password was rejected. Try a longer, less common one."
            : null;
  const hasAccountExtras = Boolean(shownMembership || giftCodes.length > 0 || bundlerLesson);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
      <header className="overflow-hidden rounded-2xl border-2 border-ink bg-night text-white shadow-[0_12px_0_rgb(199_0_57_/_0.18)]">
        <div className="flex flex-wrap items-start justify-between gap-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow text-sm text-sun">Player account</p>
            <h1 className="mt-2 font-display text-3xl uppercase sm:text-4xl">My court calendar</h1>
            <p className="mt-2 break-words text-lg text-white/75">{email}</p>
            <p className="mt-4 max-w-2xl text-lg text-white/90">
              Welcome! This is your home for everything you have booked with the club: the
              nights you are playing, what you have paid, and the details we keep for you.
              Tap any <span aria-hidden="true" className="font-bold">?</span> for a quick explanation.
            </p>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
        </div>
        <dl className="grid border-t-2 border-white/25 sm:grid-cols-3">
          <div className="relative border-b border-white/20 px-6 py-4 sm:border-b-0 sm:border-r sm:px-8">
            <dt className="eyebrow text-xs text-white/60">
              Next night
              <InfoTip label="Next night" side="above">
                The next date anyone booked on this email is playing. Choose it on the calendar
                below to say whether you are coming or to send a substitute.
              </InfoTip>
            </dt>
            <dd className="mt-1 text-lg font-bold">
              {upcomingNights[0] ? formatDateLong(upcomingNights[0].play_date) : "Nothing scheduled"}
            </dd>
            {upcomingNights[0] && (
              <dd className="text-base text-white/65">{upcomingNights[0].location}</dd>
            )}
          </div>
          <div className="relative border-b border-white/20 px-6 py-4 sm:border-b-0 sm:border-r sm:px-8">
            <dt className="eyebrow text-xs text-white/60">
              Upcoming
              <InfoTip label="Upcoming nights" side="above">
                How many nights from today on are booked on this email, counting family members
                you booked for.
              </InfoTip>
            </dt>
            <dd className="mt-1 text-2xl font-bold">{upcomingNights.length}</dd>
            <dd className="text-base text-white/65">booked {upcomingNights.length === 1 ? "night" : "nights"}</dd>
          </div>
          <div className="relative px-6 py-4 sm:px-8">
            <dt className="eyebrow text-xs text-white/60">
              Bookings
              <InfoTip label="Bookings" side="above">
                Every registration made with this email address, past and present, listed under
                Bookings &amp; payments below.
              </InfoTip>
            </dt>
            <dd className="mt-1 text-2xl font-bold">{bookings.length}</dd>
            <dd className="text-base text-white/65">on this email address</dd>
          </div>
        </dl>
      </header>

      {(passwordMessage || details === "saved" || membershipMessage || subMessage || rosterMessage) && (
        <div className="mt-6 space-y-3">
          {passwordMessage && (
            <p
              role={password === "saved" ? "status" : "alert"}
              className={`rounded-xl border-2 bg-white p-4 text-lg font-bold ${
                password === "saved" ? "border-go text-go" : "border-brand text-brand"
              }`}
            >
              {passwordMessage}
            </p>
          )}
          {details === "saved" && (
            <p role="status" className="rounded-xl border-2 border-go bg-white p-4 text-lg font-bold text-go">
              Saved. Your next booking form will open already filled in.
            </p>
          )}
          {membershipMessage && (
            <p
              role={membershipMessage.ok ? "status" : "alert"}
              className={`rounded-xl border-2 bg-white p-4 text-lg font-bold ${
                membershipMessage.ok ? "border-go text-go" : "border-brand text-brand"
              }`}
            >
              {membershipMessage.text}
            </p>
          )}
          {subMessage && (
            <p role="status" className="rounded-xl border-2 border-go bg-white p-4 text-lg font-bold text-go">
              {subMessage}
            </p>
          )}
          {rosterMessage && (
            <p role="status" className="rounded-xl border-2 border-go bg-white p-4 text-lg font-bold text-go">
              {rosterMessage}
            </p>
          )}
        </div>
      )}

      <div className="mt-8">
        {upcomingNights.length > 0 ? (
          <NightSchedule
            today={today}
            siteOrigin={siteOrigin}
            nights={upcomingNights.map(
              (night): ScheduleNight => ({
                registrationId: night.registration_id,
                dateId: night.session_date_id,
                playDate: night.play_date,
                time:
                  night.start_time && night.end_time
                    ? `${formatTime(night.start_time)}–${formatTime(night.end_time)}`
                    : null,
                location: night.location,
                playerName: night.name,
                rsvp: night.rsvp,
                kind: night.kind,
                // The client calendar gets only what it displays. A sub's
                // private form answers stay on the server.
                sub: night.sub
                  ? {
                      token: night.sub.token,
                      firstName: night.sub.first_name,
                      lastName: night.sub.last_name,
                      filledAt: night.sub.filled_at,
                    }
                  : null,
              })
            )}
          />
        ) : (
          <section className="rounded-2xl border-2 border-ink bg-court p-6 sm:p-8">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-ink text-white">
              <Icon name="calendar" className="h-7 w-7" />
            </span>
            <h2 className="mt-4 font-display text-2xl uppercase">No upcoming nights</h2>
            <p className="mt-2 max-w-2xl text-lg text-ink/70">
              When you book your next session, its dates will appear here on your calendar.
            </p>
            <Button href="/pickleball" className="mt-5">See the schedule</Button>
          </section>
        )}
      </div>

      <div
        className={`mt-10 grid gap-8 ${
          hasAccountExtras ? "xl:grid-cols-[minmax(0,1.55fr)_minmax(20rem,0.85fr)]" : ""
        }`}
      >
        <section className="overflow-hidden rounded-2xl border-2 border-ink bg-white">
          <div className="relative flex items-start gap-3 border-b-2 border-ink bg-court p-5 sm:p-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
              <Icon name="check" className="h-6 w-6" />
            </span>
            <div>
              <h2 className="font-display text-2xl uppercase">
                Bookings &amp; payments
                <InfoTip label="Bookings and payments">
                  &ldquo;Paid&rdquo; means you are all set. If a booking is waiting for an
                  e-transfer, send it with the reference shown so the club can match your payment.
                </InfoTip>
              </h2>
              <p className="mt-1 text-lg text-ink/70">Everything booked on this email address.</p>
            </div>
          </div>

          {bookings.length === 0 ? (
            <div className="p-6 text-lg">
              <p className="font-bold">Nothing booked yet.</p>
              <p className="mt-2 text-ink/70">Your registrations and payment status will appear here.</p>
              <Button href="/pickleball" className="mt-5">Find a session</Button>
            </div>
          ) : (
            <ul className="divide-y-2 divide-ink/20">
              {bookings.map((booking) => {
                const shown = describeBooking(booking);
                return (
                  <li key={booking.id} className="p-5 text-lg sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-xl uppercase sm:text-2xl">{booking.location}</h3>
                        <p className="mt-1 text-ink/70">
                          {booking.program} · {booking.package_label} · {formatMoney(booking.amount_cents)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex min-h-10 items-center rounded-full border-2 px-3 text-base font-bold ${
                          TONE[shown.tone] ?? TONE.off
                        }`}
                      >
                        {shown.label}
                      </span>
                    </div>
                    <p className="mt-3 text-ink/70">
                      For <strong className="text-body">{booking.name}</strong> · booked {formatTimestampToronto(booking.created_at)}
                    </p>
                    {shown.dates.length > 0 && (
                      <div className="mt-4 rounded-xl bg-court px-4 py-3">
                        <p className="text-base font-bold text-ink/70">Included nights</p>
                        <p className="mt-1">{shown.dates.map((date) => formatDateLong(date)).join(", ")}</p>
                      </div>
                    )}
                    {shown.reference && (
                      <div className="mt-4 rounded-xl border-2 border-brand bg-brand-tint p-4">
                        <p><strong>Still to pay.</strong> Use this reference in your e-transfer message:</p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <strong className="text-xl whitespace-nowrap">{shown.reference}</strong>
                          <CopyButton value={shown.reference} label="Copy reference" />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="border-t-2 border-ink/20 bg-court px-5 py-4 text-lg text-ink/70 sm:px-6">
            Need to change or cancel a booking?{" "}
            <a className="font-bold text-ink underline decoration-2 underline-offset-4" href="/contact">
              Contact the club
            </a>{" "}
            and we will sort it out.
          </p>
        </section>

        {hasAccountExtras && (
          <aside className="space-y-6">
            {shownMembership && (
              <section className="rounded-2xl border-2 border-ink bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow text-sm text-brand">Club</p>
                    <h2 className="mt-1 font-display text-2xl uppercase">Membership</h2>
                  </div>
                  <span className={`rounded-full border-2 px-3 py-1 text-base font-bold ${TONE[shownMembership.tone] ?? TONE.off}`}>
                    {shownMembership.label}
                  </span>
                </div>
                {shownMembership.detail && <p className="mt-4 text-lg">{shownMembership.detail}</p>}
                {shownMembership.canStart && (
                  <>
                    <p className="mt-4 text-lg">
                      {price ? (
                        <><strong>{price.name}</strong>: {price.amount}{price.interval ? ` per ${price.interval}` : ""}, billed automatically.</>
                      ) : (
                        <>The exact recurring amount is shown before payment.</>
                      )}
                    </p>
                    <p className="mt-2 text-base text-ink/70">You can opt out any time and keep access through the paid period.</p>
                    <form action={startMembership} className="mt-5">
                      <Button type="submit" size="lg">Become a member</Button>
                    </form>
                  </>
                )}
                {shownMembership.canCancel && (
                  <form action={optOutOfMembership} className="mt-5">
                    <Button type="submit" variant="outline">Opt out: do not renew</Button>
                  </form>
                )}
                {shownMembership.canResume && (
                  <form action={resumeMembership} className="mt-5">
                    <Button type="submit">Turn renewals back on</Button>
                  </form>
                )}
              </section>
            )}

            {giftCodes.length > 0 && (
              <section className="rounded-2xl border-2 border-ink bg-white p-5 sm:p-6">
                <p className="eyebrow text-sm text-brand">Share the game</p>
                <h2 className="mt-1 font-display text-2xl uppercase leading-tight">Codes to give away</h2>
                <p className="mt-3 text-lg text-ink/70">Send one to a new player and their night is on the club.</p>
                <ul className="mt-5 space-y-3">
                  {giftCodes.map((code) => {
                    const expired = Boolean(code.expires_at && code.expires_at < today);
                    const spent = code.uses_remaining < 1;
                    const used = !code.active || expired || spent;
                    return (
                      <li
                        key={code.code}
                        className={`rounded-xl border-2 p-4 ${used ? "border-ink/25 bg-court/60 text-ink/70" : "border-ink bg-court"}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display text-xl tracking-wide">{code.code}</span>
                          <span className="text-base font-bold">
                            {spent
                              ? "Used"
                              : !code.active
                                ? "Inactive"
                                : expired
                                  ? "Expired"
                                  : code.expires_at
                                    ? `Until ${formatDateLong(code.expires_at)}`
                                    : "No expiry"}
                          </span>
                        </div>
                        <CopyButton value={code.code} label="Copy code" className="mt-3 w-full" />
                      </li>
                    );
                  })}
                </ul>
                {liveGiftCodes.length > 0 && (
                  <p className="mt-4 text-base text-ink/70">
                    {liveGiftCodes.length} of {giftCodes.length} still available.
                    {liveGiftCodes.some((code) => code.new_players_only) && " For players new to the club."}
                  </p>
                )}
              </section>
            )}

            {bundlerLesson && (
              <section className="rounded-2xl border-2 border-ink bg-sun/20 p-5 sm:p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-ink text-white">
                  <Icon name="spark" className="h-6 w-6" />
                </div>
                <h2 className="mt-4 font-display text-2xl uppercase">Your free lesson</h2>
                <p className="mt-3 text-lg">{bundlerLessonLine(bundlerLesson)}</p>
                {canClaimBundlerLesson(bundlerLesson) && (
                  <p className="mt-4 text-lg">
                    <a className="font-bold underline decoration-2 underline-offset-4" href="/lessons">Ask the club to arrange it</a>{" "}
                    using this email address.
                  </p>
                )}
              </section>
            )}
          </aside>
        )}
      </div>

      <section className="mt-10">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-ink text-white">
            <Icon name="users" className="h-6 w-6" />
          </span>
          <div>
            <p className="eyebrow text-sm text-brand">Account</p>
            <h2 className="font-display text-2xl uppercase">Details &amp; privacy</h2>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-3 lg:items-start">
          <section className="rounded-2xl border-2 border-ink bg-white p-5 sm:p-6">
            <h3 className="font-display text-xl uppercase">Your details</h3>
            <p className="mt-3 text-lg text-ink/70">
              {savedDetails
                ? "Your booking forms open with your saved contact, skill and emergency details."
                : "Save your contact, skill and emergency details once for faster bookings."}
            </p>
            <Link
              href="/account/details"
              className="mt-5 inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-court"
            >
              {savedDetails ? "Change my details" : "Save my details"}
            </Link>
          </section>

          <section className="rounded-2xl border-2 border-ink bg-white p-5 sm:p-6">
            <h3 className="font-display text-xl uppercase">Who can see me</h3>
            <p className="mt-3 text-lg text-ink/70">
              Signed-in members may see only your first name and last initial on session pages—never your contact or health information.
            </p>
            <p className="mt-3 text-lg">
              You are <strong>{hiddenFromRosters ? "not listed" : "listed as first name + initial"}</strong>.
            </p>
            <form action={setRosterVisibility} className="mt-5">
              <input type="hidden" name="hidden" value={hiddenFromRosters ? "0" : "1"} />
              <Button type="submit" variant="outline">
                {hiddenFromRosters ? "Show my name" : "Do not list my name"}
              </Button>
            </form>
          </section>

          <details className="rounded-2xl border-2 border-ink bg-white p-5 sm:p-6">
            <summary className="cursor-pointer font-display text-xl uppercase">Password</summary>
            <p className="mt-3 text-lg text-ink/70">Optional. You can always sign in with an emailed code.</p>
            <form action={setPlayerPassword} data-clarity-mask="true" className="mt-5 space-y-4">
              <div>
                <label htmlFor="playerPassword" className={labelCls}>New password</label>
                <input
                  id="playerPassword"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="playerPasswordConfirm" className={labelCls}>Confirm password</label>
                <input
                  id="playerPasswordConfirm"
                  name="confirm"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={inputCls}
                />
              </div>
              <Button type="submit">Save password</Button>
            </form>
          </details>
        </div>
      </section>
    </div>
  );
}
