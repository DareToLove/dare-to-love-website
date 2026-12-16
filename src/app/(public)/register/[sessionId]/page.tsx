import { packageCoversNight } from "@/lib/dink-and-dash";
import { ensureDinkAndDashPackage } from "@/lib/queries/dink-and-dash";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { q, one } from "@/lib/db/mysql";
import { computeSpotsByDate } from "@/lib/capacity";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import { HOLD_COOKIE } from "@/lib/holds";
import { heldByDate } from "@/lib/queries/holds";
import { todayToronto } from "@/lib/dates";
import { bookingUnitLabel, isPriceOptionOnSale } from "@/lib/pricing";
import { formatTime } from "@/lib/queries/locations";
import { publicSkillBand } from "@/lib/skill-band";
import { asksParentContact } from "@/lib/programs";
import { ForgetSpentPklToken } from "@/components/ForgetSpentPklToken";
import { RegistrationForm, type DateTile, type PriceChoice } from "@/components/RegistrationForm";
import type { CourtInfo } from "@/components/BookingSummary";
import { SisterSiteNote } from "@/components/SisterSiteNote";
import { currentPlayer } from "@/lib/auth";
import { getPlayerProfile } from "@/lib/queries/player-profile";
import type { PrefillDefaults } from "@/lib/player-prefill";
import { getPeopleForEmail } from "@/lib/queries/players";
import { pklFailureMessage, prefillDefaultsFrom, type PklPrefillDefaults } from "@/lib/pkl-prefill";
import { exchangePklToken, pklPrefillConfigured } from "@/lib/pkl-prefill-server";
import { PklPrefillButton } from "@/components/PklPrefillButton";
import { WhoIsComing, WhoIsComingLocked, type AttendeeNight } from "@/components/WhoIsComing";
import { PrivateSessionNotice } from "@/components/PrivateSessionNotice";
import { PromotionNotice } from "@/components/PromotionNotice";
import { listLivePromotions } from "@/lib/queries/promotions";
import { promotionOffer } from "@/lib/promotions";
import { verdictForVisitor } from "@/lib/queries/session-access";
import { isGateToken, dropinsOpenToPublic } from "@/lib/session-gate";
import { isBookableBy } from "@/lib/session-date-status";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { clientIp } from "@/lib/rate-limit";
import { headers } from "next/headers";
import { getAttendeesByDate } from "@/lib/queries/session-attendees";
import { publicAttendees } from "@/lib/roster-privacy";
import { formatDateLong } from "@/lib/dates";

export const metadata: Metadata = { title: "Register | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{
    cancelled?: string;
    pklToken?: string;
    dtl?: string;
    date?: string;
    /** The private group's access token, from the link their ambassador sent. */
    k?: string;
  }>;
}) {
  const { sessionId } = await params;
  // Stripe's cancel_url, for someone who backed out of the hosted checkout.
  // `pklToken` and `dtl` are the drop-in pre-fill handoff coming back from
  // PKLball+ - see the exchange below.
  const { cancelled, pklToken, dtl, date, k } = await searchParams;

  const session = await one<{
    weekday: number;
    start_time: string;
    end_time: string;
    capacity: number | null;
    skill_level: string;
    court_notes: string;
    status: "open" | "full" | "training";
    loc_name: string;
    loc_address: string;
    loc_entry_notes: string | null;
    loc_default_capacity: number;
    program_slug: string;
  }>(
    `SELECT s.weekday, s.startTime AS start_time, s.endTime AS end_time, s.capacity,
            s.skillLevel AS skill_level, s.courtNotes AS court_notes, s.status,
            l.name AS loc_name, l.address AS loc_address, l.entryNotes AS loc_entry_notes,
            l.defaultCapacity AS loc_default_capacity, p.slug AS program_slug
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE s.id = ?`,
    [sessionId]
  );
  if (!session) notFound();

  // SUMMER CAMP PAGE OFF - taking /summer-camp down does not close this route:
  // the camp sessions are still in the database, and an old link or a guessed id
  // would reach a booking form selling a $300 week that the club does not offer.
  // Registration for camp reopens with the real packages, not before.
  if (session.program_slug === "summer-camp") notFound();

  const today = todayToronto();
  // A night can be moved on its own, so each tile carries its own time when it
  // differs from the weekly one.
  const dates = await q<{
    id: string;
    play_date: string;
    status: string;
    start_time: string | null;
    end_time: string | null;
    dink_and_dash: number;
    cancel_reason: string;
  }>(
    `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status,
            startTime AS start_time, endTime AS end_time,
            isDinkAndDash AS dink_and_dash, cancelReason AS cancel_reason
       FROM dtl_session_dates
      WHERE sessionId = ? AND playDate >= ?
      ORDER BY playDate LIMIT 30`,
    [sessionId, today]
  );

  const regs = await loadCapacityRegs([sessionId]);

  const capacity: number = session.capacity ?? session.loc_default_capacity;

  // Everyone else's live holds hide the nights they are claiming. This
  // visitor's own hold is excluded, so a night they are already holding still
  // shows as theirs to book rather than as full.
  const myToken = (await cookies()).get(HOLD_COOKIE)?.value ?? null;
  const held = await heldByDate([sessionId], myToken);

  const spotsByDate = computeSpotsByDate(
    capacity,
    regs,
    dates.map((d) => ({ id: d.id, play_date: d.play_date })),
    held
  );

  // A signed-in player gets the household picker and a prefilled form; a guest
  // gets exactly the page they always got. Sign-in is an offer, never a gate,
  // so nothing below is allowed to fail the render for somebody signed out.
  const player = await currentPlayer();
  const people = player ? await getPeopleForEmail(player.email) : [];

  /**
   * The gate on a private group's location.
   *
   * Sessions taken over by one group used to be marked `full`, which reads
   * correctly to the public and wrongly to the group: `full` does not know who
   * is asking, so the people who arranged the court could not register either.
   * A gated session shows the form to whoever holds the link and the notice to
   * everybody else. A session with no gate is untouched by any of this.
   *
   * Shaped tokens only reach the query; junk in the query string is dropped at
   * the edge rather than becoming a database round trip anyone can ask for.
   */
  const presented = isGateToken(k) ? k : null;
  const { verdict, access } = await verdictForVisitor(sessionId, {
    presented,
    email: player?.email ?? null,
  });
  // Past the gate, and only then, the nights the club closed to the public open
  // up. Read once here so the tiles and the form agree on it.
  // A public visitor on a court the club opened to drop-ins gets the same
  // nights a link-holder does, with only the drop-in package to buy them with.
  const dropinsPublic = dropinsOpenToPublic(access, verdict);
  const throughGate = (verdict === "open" && access !== null) || dropinsPublic;

  // Logged only when a token was actually presented and did not match. Logging
  // every visit with no token at all would let one crawler on a public URL write
  // unbounded rows into dtl_security_events, and page reads are outside the
  // proxy's rate limit - so the cheap signal would drown the one worth having.
  // A wrong token is that one: somebody had a link, and it is stale or leaked.
  if (verdict !== "open" && presented) {
    await recordSecurityEvent("gate.rejected", {
      ip: clientIp(await headers()),
      actorEmail: player?.email ?? null,
      detail: `session ${sessionId}: ${verdict}`,
    });
  }

  const dateTiles: DateTile[] = dates.map((d) => {
    const left = spotsByDate.get(d.id) ?? 0;
    // `throughGate` opens nights the club marked full, because on a private
    // group's court "full" was how it said "not for the public" - see
    // isBookableBy. Capacity is unaffected: `left` still has to be above zero.
    const available = isBookableBy(d.status, throughGate) && left > 0;
    return {
      id: d.id,
      date: d.play_date,
      available,
      spotsLeft: left,
      unavailableReason: available ? null : d.status === "cancelled" ? "cancelled" : "full",
      // The club is asked "why?" after every cancellation. Staff already type
      // the answer when they call a night off; this is the same sentence on the
      // square the player is looking at.
      cancelReason: d.status === "cancelled" ? d.cancel_reason || null : null,
      timeLabel:
        d.start_time && d.end_time
          ? `${formatTime(d.start_time)}–${formatTime(d.end_time)}`
          : null,
      // MySQL hands TINYINT(1) back as 0/1.
      dinkAndDash: Boolean(d.dink_and_dash),
    };
  });

  // The tournament package is automatic: a pickleball court with a Dink & Dash
  // night coming up gets one, at the club-wide price, the first time this page
  // is opened. Staff only mark the nights (src/lib/queries/dink-and-dash.ts).
  const hasDinkAndDashNight = dates.some((d) => d.dink_and_dash && d.status !== "cancelled");
  if (hasDinkAndDashNight && session.program_slug === "pickleball") {
    // Fails open: a hiccup here costs the tournament choice for one page view,
    // never the court's whole registration page. The next visit tries again.
    try {
      await ensureDinkAndDashPackage(sessionId);
    } catch (e) {
      console.error("ensureDinkAndDashPackage failed", sessionId, e);
    }
  }

  const priceRows = await q<PriceChoice>(
    `SELECT CAST(id AS CHAR) AS id, kind, label, amountCents AS amount_cents,
            windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end, dinkAndDash AS dink_and_dash,
            regularCents AS regular_cents
       FROM dtl_price_options WHERE sessionId = ?`,
    [sessionId]
  );
  // What an ordinary drop-in code is worth on the tournament: one ordinary
  // night (codeNightValueCents). Read from every row, on sale or not, the same
  // way insertRegistration reads it, so the preview and the charge agree.
  const ordinaryDropins = priceRows
    .filter((p) => p.kind === "dropin" && !p.dink_and_dash)
    .map((p) => Number(p.amount_cents));
  const ordinaryDropinCents = ordinaryDropins.length ? Math.min(...ordinaryDropins) : null;
  const onSale = priceRows
    .filter((p) => isPriceOptionOnSale(p, today))
    // MySQL hands TINYINT(1) back as 0/1.
    .map((p) => ({ ...p, dink_and_dash: Boolean(p.dink_and_dash) }))
    // A court whose tournament nights were all turned off keeps its package
    // row, but there is nothing to book with it, so the choice disappears.
    .filter((p) => !p.dink_and_dash || hasDinkAndDashNight);

  // What the club is giving away today. Read once for the page: the notice
  // above the form lists them all, and each package carries the line for its
  // own kind, so a player never has to work out which offer applies to what
  // they are about to click.
  const livePromotions = await listLivePromotions(today);
  const offerByKind = new Map(
    livePromotions.map((promo) => [promo.trigger_kind, promotionOffer(promo, formatDateLong).short])
  );
  const prices: PriceChoice[] = onSale
    .filter((p) => !dropinsPublic || p.kind === "dropin")
    .map((p) => ({
      ...p,
      offer: offerByKind.get(p.kind) ?? null,
    }));
  // Stable order: season, sessions, dropin
  const kindOrder = { season: 0, session: 1, dropin: 2 } as const;
  // The tournament sits after the ordinary drop-in: season, drop-in, Dink & Dash.
  prices.sort(
    (a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind] ||
      Number(Boolean(a.dink_and_dash)) - Number(Boolean(b.dink_and_dash)) ||
      a.amount_cents - b.amount_cents
  );

  // Only the campaigns a player could actually act on from this page. A
  // promotion on a package this session does not sell is somebody else's offer.
  const shownPromotions = livePromotions.filter((promo) =>
    prices.some((p) => p.kind === promo.trigger_kind)
  );


  // The PKLball+ drop-in pre-fill handoff.
  //
  // The token is exchanged HERE, on the server, and never in browser code: the
  // request is signed with PKL_WEBHOOK_SECRET, which must never leave this
  // machine. Only the resulting form defaults are passed down to the client
  // component - and never the medical note PKLball+ also returns.
  //
  // Every outcome ends with a usable registration form. The pre-fill is a
  // convenience; failing it costs the player a minute of typing, and it must
  // never cost them the booking.
  // Contract: PKL-Court-Connect/docs/dtl-integration.md
  let pklDefaults: PklPrefillDefaults | null = null;
  let pklNotice: string | null = pklFailureMessage(dtl);
  if (pklToken) {
    const exchanged = await exchangePklToken(pklToken);
    if (exchanged.ok) pklDefaults = prefillDefaultsFrom(exchanged.profile);
    else pklNotice = pklFailureMessage(exchanged.failure);
  }

  /**
   * The details the player saved on their own account, filling whatever their
   * past bookings and PKLball+ leave empty.
   *
   * Ranked above PKLball+ and below a booking taken here: this is what they
   * typed on this site, where PKLball+ holds another club's copy that may be
   * older, and a booking here is newer than both. Read defensively - the form
   * has to open whether or not this answers.
   */
  let savedDefaults: PrefillDefaults | null = null;
  if (player?.email) {
    try {
      savedDefaults = await getPlayerProfile(player.email);
    } catch (error) {
      console.warn("saved details unavailable for prefill", String(error));
    }
  }

  /**
   * Who else is booked, for a signed-in member only.
   *
   * The gate is the whole privacy argument. This page is public, and /privacy
   * promises that information is not shared outside the club - so a list of who
   * is playing is shown to people who have proved they are members and to
   * nobody else. A signed-out visitor gets exactly the page they always got.
   *
   * Limited to the next few nights: a season session carries thirty dates, and
   * thirty collapsed panels between the schedule and the booking form would
   * bury the thing the page is for.
   */
  const ATTENDEE_NIGHTS = 4;
  let attendeeNights: AttendeeNight[] = [];
  if (player) {
    const upcoming = dates.filter((d) => d.status !== "cancelled").slice(0, ATTENDEE_NIGHTS);
    try {
      const byDate = await getAttendeesByDate(
        sessionId,
        upcoming.map((d) => ({ id: d.id, play_date: d.play_date }))
      );
      attendeeNights = upcoming.map((d) => {
        const { shown, hiddenCount, total } = publicAttendees(byDate.get(d.id) ?? []);
        return {
          id: d.id,
          dateLabel: formatDateLong(d.play_date),
          timeLabel:
            d.start_time && d.end_time
              ? `${formatTime(d.start_time)}–${formatTime(d.end_time)}`
              : null,
          shown,
          hiddenCount,
          total,
        };
      });
    } catch (error) {
      // A nice-to-have beside a booking form. If the opt-out table has not been
      // migrated yet, or the query fails for any other reason, the page still
      // has to take the registration.
      console.warn("attendee list unavailable", String(error));
    }
  }

  // Arriving from a court on the season calendar, where `?date=` says which
  // night they tapped. That night starts picked and the drop-in price starts
  // chosen, because picking a single night off a calendar is what buying a
  // drop-in is. A night that has since filled or been cancelled preselects
  // nothing rather than putting an unbookable night in their basket, and a
  // session that sells no drop-in is left exactly as it was.
  const wantedTile = date ? dateTiles.find((t) => t.date === date) : undefined;
  // The first drop-in package that can book that night. Packages are sorted
  // with the ordinary drop-in ahead of the tournament, so a Dink & Dash night
  // opens on plain drop-in and the player picks the tournament if they want it.
  const dropinPrice = wantedTile
    ? prices.find(
        (p) =>
          p.kind === "dropin" &&
          packageCoversNight({ kind: p.kind, dink_and_dash: Boolean(p.dink_and_dash) }, wantedTile)
      )
    : undefined;
  const preselectNight = Boolean(wantedTile?.available && dropinPrice);

  const nextAvailable = dateTiles.find((t) => t.available);
  const court: CourtInfo = {
    name: session.loc_name,
    dayLabel: DAY_LABELS[session.weekday],
    timeLabel: `${formatTime(session.start_time)}–${formatTime(session.end_time)}`,
    address: session.loc_address,
    entryNotes: session.loc_entry_notes ?? null,
    spotsLeft: nextAvailable?.spotsLeft ?? 0,
    // The stored band is the club's internal rating shorthand; the page says
    // what it means to a player who has never been rated.
    skillLevel: publicSkillBand(session.skill_level),
    courtNotes: session.court_notes,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* The token has just been spent. Taking it off the URL is what stops a
          refresh from reporting the link as already used. */}
      {pklToken && <ForgetSpentPklToken />}
      <div className="max-w-3xl">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand">Secure your spot</p>
        <h1 className="mt-2 font-display text-4xl uppercase leading-none md:text-5xl">
          Register for {session.loc_name}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-ink/70 sm:text-xl">
          Choose how you want to play, add your details, and finish with your preferred payment
          method.
        </p>
      </div>
      {cancelled && (
        <p className="rounded-xl mt-4 border-2 border-brand p-4 text-lg">
          Your card payment wasn&apos;t completed. You can try again below or choose e-transfer.
        </p>
      )}
      {session.status === "training" && (
        <p className="mt-4 rounded-xl border-2 border-ink bg-court p-4 text-lg">
          This is a <strong>Training Ground</strong> night - a coached block rather than open
          play, booked for the whole run.
        </p>
      )}
      {pklNotice && (
        <p role="alert" className="mt-4 rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg">
          {pklNotice}
        </p>
      )}
      {/* Above the sign-in options and the form: what is on offer is part of
          deciding which package to buy, so it has to be read before the
          packages, not after them. */}
      <PromotionNotice promotions={shownPromotions} className="mt-7" />
      {/* These are three related ways to avoid starting from scratch. Keeping
          them in one panel gives the page one visual landmark instead of three
          competing cards; the light dividers preserve the separate actions. */}
      <aside
        aria-label="Account and PKLball+ options"
        className="mt-7 divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/15 border-l-4 border-l-brand bg-white shadow-[0_8px_24px_rgb(16_35_63_/_0.06)]"
      >
        {/* Offered only to somebody who has not already brought their details
            across, and only when the integration is configured - a button that
            leads nowhere is worse than no button.
            Not offered to a signed-in player either: their own saved details
            fill this form already, so a trip to PKLball+ and back would swap
            what they typed here for another club's older copy. The note at the
            bottom of this panel still tells them PKLball+ exists. */}
        {!pklDefaults && !player && pklPrefillConfigured() && (
          <PklPrefillButton sessionId={sessionId} embedded />
        )}
        {/* An offer, not a gate: the form below works signed out and always
            will. Booked with us before, on a phone, in a gym doorway - the
            point is that the next three nights do not mean typing the same
            eight fields three times. */}
        {!player && (
          <p className="px-5 py-4 text-base md:px-6">
            <strong>Booked with us before?</strong>{" "}
            <a
              className="font-bold text-brand underline decoration-2 underline-offset-4"
              href="/account/login"
            >
              Sign in
            </a>{" "}
            and we will fill this in for you. You do not have to - you can just carry on below.
          </p>
        )}
        <SisterSiteNote embedded />
      </aside>
      <div className="mt-10">
        {/* A session the club has closed still shows its schedule and details,
            so someone sent the link can see what they missed and pick another
            night, rather than hitting a dead page. */}
        {verdict !== "open" && !dropinsPublic ? (
          <PrivateSessionNotice verdict={verdict} label={access?.label} />
        ) : /* A gated session is full to the public on purpose - that is how the
               club marked it before there was a gate. Somebody holding the
               group's link is not the public, so the closed notice would be a
               dead end for exactly the people it is meant to let in. Capacity
               still applies: `dateTiles` decides whether a night has room. */
        session.status === "full" && !access ? (
          <p className="rounded-xl border-2 border-brand bg-brand-tint p-6 text-xl">
            <strong>This session is full for the season.</strong> No further spots are
            available here. Please <a className="underline" href="/pickleball">choose another
            night</a> - several venues still have room.
          </p>
        ) : prices.length > 0 ? (
          <>
            {dropinsPublic && (
              <p className="mb-6 rounded-xl border-2 border-ink bg-court p-5 text-lg">
                <strong>Drop-ins only at this court.</strong> Season packages are not on sale
                here - pick the nights you want below.
              </p>
            )}
          <RegistrationForm
            sessionId={sessionId}
            prices={prices}
            dates={dateTiles}
            initialDates={preselectNight ? [wantedTile!.id] : []}
            initialPriceId={preselectNight ? dropinPrice!.id : undefined}
            court={court}
            unit={bookingUnitLabel(session.program_slug)}
            gateToken={presented}
            accountEmail={player?.email ?? null}
            people={people}
            pklDefaults={pklDefaults}
            savedDefaults={savedDefaults}
            parentContact={asksParentContact(session.program_slug)}
            ordinaryDropinCents={ordinaryDropinCents}
            whosPlaying={
              /* Under "Your booking", where somebody deciding whether to come
                 is already looking. A guest gets the same panel saying what is
                 behind it rather than no panel at all - but no names: the query
                 above never ran for them. */
              player ? (
                attendeeNights.length > 0 ? <WhoIsComing nights={attendeeNights} className="mt-6" /> : null
              ) : (
                <WhoIsComingLocked className="mt-6" />
              )
            }
          />
          </>
        ) : (
          <p className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
            Registration packages are not on sale right now. Please check back soon.
          </p>
        )}
      </div>
    </div>
  );
}
