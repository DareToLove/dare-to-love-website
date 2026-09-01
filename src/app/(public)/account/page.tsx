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
import { signOut } from "@/lib/auth-actions";
import { appointSub, removeSub, setNightRsvp, setPlayerPassword, setRosterVisibility } from "./actions";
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
import { subLinkPath } from "@/lib/night-sub";
import { publicSiteOrigin } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "My bookings | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  good: "border-go text-go",
  owing: "border-brand text-brand",
  off: "border-ink/40 text-ink/60",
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
      ? getUpcomingNightsForEmail(email, { from: todayToronto() }).catch((error) => {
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
    ? bundlerLessonState(freeLesson[0], freeLesson[1], todayToronto())
    : null;

  const liveGiftCodes = giftCodes.filter(
    (c) => c.active && c.uses_remaining > 0 && (!c.expires_at || c.expires_at >= todayToronto())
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl uppercase">My bookings</h1>
          <p className="mt-2 text-lg text-ink/70 break-words">{email}</p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>

      {passwordMessage && (
        <p
          role={password === "saved" ? "status" : "alert"}
          className={`mt-6 border-2 p-4 text-lg font-bold ${
            password === "saved" ? "border-go text-go" : "border-brand text-brand"
          }`}
        >
          {passwordMessage}
        </p>
      )}

      {details === "saved" && (
        <p role="status" className="mt-6 border-2 border-go p-4 text-lg font-bold text-go">
          Saved. Your next booking form will open already filled in.
        </p>
      )}

      {membershipMessage && (
        <p
          role={membershipMessage.ok ? "status" : "alert"}
          className={`mt-6 border-2 p-4 text-lg font-bold ${
            membershipMessage.ok ? "border-go text-go" : "border-brand text-brand"
          }`}
        >
          {membershipMessage.text}
        </p>
      )}

      {shownMembership && (
        <section className="mt-8 rounded-xl border-2 border-ink p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl uppercase">Club membership</h2>
            <span
              className={`inline-block border-2 px-3 py-1 text-base font-bold ${
                TONE[shownMembership.tone] ?? TONE.off
              }`}
            >
              {shownMembership.label}
            </span>
          </div>

          {shownMembership.detail && (
            <p className="mt-3 text-lg">{shownMembership.detail}</p>
          )}

          {shownMembership.canStart && (
            <>
              <p className="mt-3 text-lg">
                {price ? (
                  <>
                    <strong>{price.name}</strong>: {price.amount}
                    {price.interval ? ` per ${price.interval}` : ""}, billed automatically.
                  </>
                ) : (
                  // The price could not be read from Stripe. Better to say so
                  // than to show a number this page has made up.
                  <>Membership is billed automatically. We will show you the exact amount on
                  the payment page before anything is charged.</>
                )}
              </p>
              <p className="mt-2 text-lg text-ink/70">
                You can opt out any time from this page, and you keep your membership
                until the end of the period you have paid for.
              </p>
              <form action={startMembership} className="mt-5">
                <Button type="submit" size="lg">Become a member</Button>
              </form>
            </>
          )}

          {/* The opt-out sits beside the status, not behind a support email.
              A charge that repeats on its own has to be stoppable by the person
              paying it, in one click, on the page they already know. */}
          {shownMembership.canCancel && (
            <form action={optOutOfMembership} className="mt-5">
              <Button type="submit" variant="outline">
                Opt out: do not renew
              </Button>
            </form>
          )}

          {shownMembership.canResume && (
            <form action={resumeMembership} className="mt-5">
              <Button type="submit">Turn renewals back on</Button>
            </form>
          )}
        </section>
      )}

      {subMessage && (
        <p role="status" className="mt-6 border-2 border-go p-4 text-lg font-bold text-go">
          {subMessage}
        </p>
      )}

      {rosterMessage && (
        <p role="status" className="mt-6 border-2 border-go p-4 text-lg font-bold text-go">
          {rosterMessage}
        </p>
      )}

      {upcomingNights.length > 0 && (
        <section id="nights" className="mt-8 rounded-xl border-2 border-ink p-5">
          <h2 className="font-display text-2xl uppercase">Your next nights</h2>
          <p className="mt-3 text-lg">
            Let the group know whether you are coming. It helps whoever arranges the court set
            out the right number, and you can change your mind any time.
          </p>
          <ul className="mt-5 divide-y-2 divide-ink">
            {upcomingNights.map((night) => (
              <li
                key={`${night.registration_id}-${night.session_date_id}`}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-lg font-bold">
                    {formatDateLong(night.play_date)} &middot; {night.location}
                  </p>
                  <p className="text-lg text-ink/70">
                    {night.start_time && night.end_time
                      ? `${formatTime(night.start_time)}–${formatTime(night.end_time)} · `
                      : ""}
                    for {night.name}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Each button posts the answer it stands for, and posts
                      "none" when it is already the current answer, so tapping
                      the same one twice takes the answer back rather than
                      leaving a member unable to undo a mis-tap. */}
                  <form action={setNightRsvp}>
                    <input type="hidden" name="registrationId" value={night.registration_id} />
                    <input type="hidden" name="dateId" value={night.session_date_id} />
                    <input type="hidden" name="answer" value={night.rsvp === "in" ? "none" : "in"} />
                    <Button type="submit" variant={night.rsvp === "in" ? "dark" : "outline"}>
                      {night.rsvp === "in" ? "Coming ✓" : "I am coming"}
                    </Button>
                  </form>
                  <form action={setNightRsvp}>
                    <input type="hidden" name="registrationId" value={night.registration_id} />
                    <input type="hidden" name="dateId" value={night.session_date_id} />
                    <input type="hidden" name="answer" value={night.rsvp === "out" ? "none" : "out"} />
                    <Button type="submit" variant={night.rsvp === "out" ? "dark" : "outline"}>
                      {night.rsvp === "out" ? "Not coming ✓" : "Cannot make it"}
                    </Button>
                  </form>
                </div>

                {/* The sub, for bundlers only. A drop-in who cannot come has
                    held nothing back from anybody and simply comes off the
                    list; a bundler's seat stays sold, which is why the club
                    asks them to find their own replacement. */}
                {night.kind !== "dropin" && (
                  <div className="w-full">
                    {night.sub && night.sub.filled_at ? (
                      <div className="rounded-lg border-2 border-go bg-court p-4">
                        <p className="text-lg font-bold">
                          {night.sub.first_name} {night.sub.last_name} is covering this night.
                        </p>
                        <p className="text-lg">
                          They gave us their own details and signed the waiver, so there is
                          nothing else for you to do. The list will show your name with theirs
                          beside it.
                        </p>
                        <form action={removeSub} className="mt-3">
                          <input type="hidden" name="registrationId" value={night.registration_id} />
                          <input type="hidden" name="dateId" value={night.session_date_id} />
                          <Button type="submit" variant="outline">
                            They can no longer come
                          </Button>
                        </form>
                      </div>
                    ) : night.sub ? (
                      <div className="rounded-lg border-2 border-ink p-4">
                        <p className="text-lg font-bold">
                          Waiting for your sub to fill this in.
                        </p>
                        <p className="mt-1 text-lg">
                          Send them this link. They answer a few questions and sign the waiver,
                          and the seat is theirs for the night.
                        </p>
                        {/* Selectable text rather than a copy button: this has
                            to work on whatever phone somebody is holding, and a
                            long-press copy works where a clipboard API may not. */}
                        <p className="mt-3 break-all rounded-lg border-2 border-ink bg-court p-3 text-lg">
                          {`${siteOrigin}${subLinkPath(night.sub.token)}`}
                        </p>
                        <form action={removeSub} className="mt-3">
                          <input type="hidden" name="registrationId" value={night.registration_id} />
                          <input type="hidden" name="dateId" value={night.session_date_id} />
                          <Button type="submit" variant="outline">
                            Cancel this link
                          </Button>
                        </form>
                      </div>
                    ) : (
                      <form action={appointSub}>
                        <input type="hidden" name="registrationId" value={night.registration_id} />
                        <input type="hidden" name="dateId" value={night.session_date_id} />
                        <Button type="submit" variant="outline">
                          Find a sub for this night
                        </Button>
                        <span className="ml-3 text-lg">
                          Your seat stays yours. We give you a link to send to whoever is taking
                          it, and they fill in their own details.
                        </span>
                      </form>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The opt-out for the player-facing attendee list. Stated as what other
          members see, not as a setting name, because the question somebody
          actually has is "who can see me". */}
      {giftCodes.length > 0 && (
        <section className="mt-8 rounded-xl border-2 border-ink p-5">
          <h2 className="font-display text-2xl uppercase leading-[1.05]">Codes to give away</h2>
          <p className="mt-3 text-lg">
            Your bundle came with these. Give one to someone who has never played with us and their
            night is on the club - they type it into the registration form where it asks for a code.
          </p>
          <ul className="mt-5 space-y-3">
            {giftCodes.map((c) => {
              const expired = Boolean(c.expires_at && c.expires_at < todayToronto());
              const spent = c.uses_remaining < 1;
              const used = !c.active || expired || spent;
              return (
                <li
                  key={c.code}
                  className={`flex flex-wrap items-baseline justify-between gap-3 border-2 p-4 ${
                    used ? "border-ink/40 bg-court/40 text-ink/60" : "border-ink"
                  }`}
                >
                  <span className="font-display text-2xl tracking-wide">{c.code}</span>
                  <span className="text-lg">
                    {spent
                      ? "Used - thank you"
                      : !c.active
                        ? "No longer active"
                        : expired
                          ? `Expired ${formatDateLong(c.expires_at!)}`
                          : c.expires_at
                            ? `Good until ${formatDateLong(c.expires_at)}`
                            : "No expiry"}
                  </span>
                </li>
              );
            })}
          </ul>
          {liveGiftCodes.length > 0 && (
            <p className="mt-4 text-lg text-ink/70">
              {liveGiftCodes.length} of {giftCodes.length} still to give away.
              {liveGiftCodes.some((c) => c.new_players_only) &&
                " They only work for someone the club has not registered before - that is the point of them."}
            </p>
          )}
        </section>
      )}

      {bundlerLesson && (
        <section className="mt-8 rounded-xl border-2 border-ink p-5">
          <h2 className="font-display text-2xl uppercase">Your free lesson</h2>
          <p className="mt-3 text-lg">{bundlerLessonLine(bundlerLesson)}</p>
          {canClaimBundlerLesson(bundlerLesson) && (
            <p className="mt-3 text-lg">
              <a className="font-bold underline decoration-2 underline-offset-4" href="/lessons">
                Ask the club to arrange it
              </a>{" "}
              using this email address.
            </p>
          )}
        </section>
      )}

      <section className="mt-8 rounded-xl border-2 border-ink p-5">
        <h2 className="font-display text-2xl uppercase">Your details</h2>
        <p className="mt-3 text-lg">
          {savedDetails
            ? "Saved. Every booking form you open starts with these answers, and you can change any of them before you pay."
            : "Save your name, phone, date of birth, skill level and emergency contact once, and every booking form opens already filled in."}
        </p>
        <Link
          href="/account/details"
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-court"
        >
          {savedDetails ? "Change my details" : "Save my details"}
        </Link>
      </section>

      <section className="mt-8 rounded-xl border-2 border-ink p-5">
        <h2 className="font-display text-2xl uppercase">Appearing on session pages</h2>
        <p className="mt-3 text-lg">
          So people know who they will be playing with, signed-in club members can see
          who has booked a night, shown as a first name and last initial, like
          &ldquo;Jane D.&rdquo; Never your email address, phone number or anything else,
          and never to anyone who is not signed in.
        </p>
        <p className="mt-3 text-lg">
          Right now you are{" "}
          <strong>{hiddenFromRosters ? "not listed" : "listed as “first name + initial”"}</strong>.
          This covers everyone booked on this email address.
        </p>
        <form action={setRosterVisibility} className="mt-5">
          {/* The state being asked for, not a toggle: a double submit on a slow
              connection must not flip the preference back. */}
          <input type="hidden" name="hidden" value={hiddenFromRosters ? "0" : "1"} />
          <Button type="submit" variant="outline">
            {hiddenFromRosters ? "Show my name to other members" : "Do not list my name"}
          </Button>
        </form>
      </section>

      <details className="mt-8 rounded-xl border-2 border-ink p-5">
        <summary className="cursor-pointer text-lg font-bold">Set or change my password</summary>
        <p className="mt-3 text-lg text-ink/70">
          Optional. You can always keep signing in with an emailed code instead.
        </p>
        <form action={setPlayerPassword} data-clarity-mask="true" className="mt-5 space-y-4">
          <div>
            <label htmlFor="playerPassword" className="mb-1 block text-lg font-bold">
              New password
            </label>
            <input
              id="playerPassword"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full border-2 border-ink px-4 text-lg"
            />
          </div>
          <div>
            <label htmlFor="playerPasswordConfirm" className="mb-1 block text-lg font-bold">
              Confirm new password
            </label>
            <input
              id="playerPasswordConfirm"
              name="confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full border-2 border-ink px-4 text-lg"
            />
          </div>
          <Button type="submit" size="lg">Save password</Button>
        </form>
      </details>

      {bookings.length === 0 ? (
        <div className="mt-8 rounded-xl border-2 border-ink bg-court p-6 text-xl">
          <p>
            <strong>Nothing booked on this address yet.</strong>
          </p>
          <p className="mt-3 text-lg">
            When you book, it will show up here - and the form will already know your details.
          </p>
          <Button href="/pickleball" size="lg" className="mt-5">
            See the schedule
          </Button>
        </div>
      ) : (
        <ul className="mt-8 space-y-5">
          {bookings.map((b) => {
            const shown = describeBooking(b);
            return (
              <li key={b.id} className="rounded-xl border-2 border-ink p-5 text-lg">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-display text-2xl uppercase">{b.location}</h2>
                  <span
                    className={`inline-block border-2 px-3 py-1 text-base font-bold ${
                      TONE[shown.tone] ?? TONE.off
                    }`}
                  >
                    {shown.label}
                  </span>
                </div>
                <p className="mt-1 text-ink/70">
                  {b.program} · {b.package_label} · {formatMoney(b.amount_cents)}
                </p>
                <p className="mt-1 text-ink/70">
                  Booked for <strong>{b.name}</strong> on{" "}
                  {formatTimestampToronto(b.created_at)}
                </p>
                {shown.dates.length > 0 && (
                  <p className="mt-3">
                    <strong>Your nights:</strong>{" "}
                    {shown.dates.map((d) => formatDateLong(d)).join(", ")}
                  </p>
                )}
                {shown.reference && (
                  // Shown only while the money is outstanding: see
                  // describeBooking(). This is the whole reason a player who
                  // has lost the confirmation email comes to this page.
                  <p className="mt-3 rounded-xl border-2 border-brand bg-brand-tint p-4">
                    <strong>Still to pay.</strong> Send your e-transfer and put this reference in
                    the message: <strong className="whitespace-nowrap">{shown.reference}</strong>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Out of scope on purpose: changing or cancelling a booking touches
          capacity, refunds and drop-in code burn-down - real money logic, and
          its own piece of work. Until then, say who to ask. */}
      <p className="mt-10 text-lg text-ink/70">
        Need to change or cancel something? Please{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/contact">
          get in touch
        </a>{" "}
        and we will sort it out.
      </p>
    </div>
  );
}
