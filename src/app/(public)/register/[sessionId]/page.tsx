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
import { WhoIsComing, type AttendeeNight } from "@/components/WhoIsComing";
import { PrivateSessionNotice } from "@/components/PrivateSessionNotice";
import { verdictForVisitor } from "@/lib/queries/session-access";
import { isGateToken } from "@/lib/session-gate";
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
  }>(
    `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status,
            startTime AS start_time, endTime AS end_time,
            isDinkAndDash AS dink_and_dash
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
  const throughGate = verdict === "open" && access !== null;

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
      timeLabel:
        d.start_time && d.end_time
          ? `${formatTime(d.start_time)}–${formatTime(d.end_time)}`
          : null,
      // MySQL hands TINYINT(1) back as 0/1.
      dinkAndDash: Boolean(d.dink_and_dash),
    };
  });

  const priceRows = await q<PriceChoice>(
    `SELECT CAST(id AS CHAR) AS id, kind, label, amountCents AS amount_cents,
            windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE sessionId = ?`,
    [sessionId]
  );
  const prices: PriceChoice[] = priceRows.filter((p) => isPriceOptionOnSale(p, today));
  // Stable order: season, sessions, dropin
  const kindOrder = { season: 0, session: 1, dropin: 2 } as const;
  prices.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.amount_cents - b.amount_cents);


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
  const dropinPrice = prices.find((p) => p.kind === "dropin");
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
    <div className="mx-auto max-w-6xl px-4 py-12">
      {/* The token has just been spent. Taking it off the URL is what stops a
          refresh from reporting the link as already used. */}
      {pklToken && <ForgetSpentPklToken />}
      <h1 className="font-display text-3xl md:text-4xl uppercase">
        Register: {session.loc_name}
      </h1>
      {cancelled && (
        <p className="mt-4 border-2 border-brand p-4 text-lg">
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
      {/* These are three related ways to avoid starting from scratch. Keeping
          them in one panel gives the page one visual landmark instead of three
          competing cards; the light dividers preserve the separate actions. */}
      <aside
        aria-label="Account and PKLball+ options"
        className="mt-6 divide-y divide-ink/20 overflow-hidden rounded-xl border-2 border-ink bg-court"
      >
        {/* Offered only to somebody who has not already brought their details
            across, and only when the integration is configured - a button that
            leads nowhere is worse than no button. */}
        {!pklDefaults && pklPrefillConfigured() && (
          <PklPrefillButton sessionId={sessionId} embedded />
        )}
        {/* An offer, not a gate: the form below works signed out and always
            will. Booked with us before, on a phone, in a gym doorway - the
            point is that the next three nights do not mean typing the same
            eight fields three times. */}
        {!player && (
          <p className="px-4 py-3 text-base md:px-5">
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
      {attendeeNights.length > 0 && <WhoIsComing nights={attendeeNights} className="mt-6" />}
      <div className="mt-8">
        {/* A session the club has closed still shows its schedule and details,
            so someone sent the link can see what they missed and pick another
            night, rather than hitting a dead page. */}
        {verdict !== "open" ? (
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
          />
        ) : (
          <p className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
            Registration packages are not on sale right now. Please check back soon.
          </p>
        )}
      </div>
    </div>
  );
}
