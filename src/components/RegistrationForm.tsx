"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Icon } from "./Icon";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { type PriceKind } from "@/lib/db/types";
import { DobField } from "./DobField";
import { SkillLevelSelect } from "./SkillLevelSelect";
import { CityField } from "./CityField";
import { HEARD_ABOUT_OPTIONS } from "@/lib/intake";
import { ALLERGIES_MAX, MEDICAL_NOTES_MAX } from "@/lib/registration-validate";
import { WAIVER_SUMMARY, WAIVER_TEXT, MEDIA_CONSENT_TEXT, REFUND_POLICY_TEXT } from "@/lib/waiver";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatCardFeeNote } from "@/lib/tax";
import { discountCents } from "@/lib/promo-code";
import { BookingSummary, type CourtInfo } from "./BookingSummary";
import { DateCalendar } from "./DateCalendar";
import {
  checkDropinCode,
  checkPromoCode,
  holdSeats,
  releaseSeats,
  submitRegistration,
} from "@/app/(public)/register/[sessionId]/actions";
import { SeatHoldBanner } from "./SeatHoldBanner";
import { computeAmountCents } from "@/lib/pricing";
import { prefillFrom, type Person } from "@/lib/player-prefill";
import type { PklPrefillDefaults } from "@/lib/pkl-prefill";

export interface PriceChoice {
  id: string;
  kind: PriceKind;
  label: string;
  amount_cents: number;
  window_start: string | null;
  window_end: string | null;
  sale_start: string | null;
  sale_end: string | null;
}

export interface DateTile {
  id: string;
  date: string;
  available: boolean;
  spotsLeft: number;
  /** Why the tile is unavailable, so the UI can name the reason instead of relying on color alone. Null when available. */
  unavailableReason: "full" | "cancelled" | null;
  /** Set only when this night was moved off the session's usual time. */
  timeLabel: string | null;
  /** A Dink & Dash mini-tournament night rather than ordinary open play. */
  dinkAndDash: boolean;
}

export function RegistrationForm({
  sessionId,
  prices,
  dates,
  court,
  unit = "night",
  accountEmail = null,
  people = [],
  pklDefaults = null,
  initialDates = [],
  initialPriceId,
}: {
  sessionId: string;
  prices: PriceChoice[];
  dates: DateTile[];
  court: CourtInfo;
  /** What one bookable date is called here - camp sells days, courts sell nights. */
  unit?: "night" | "day";
  /**
   * The signed-in player's address, or null for a guest. Guest registration is
   * untouched by everything below: signing in is an offer, never a gate.
   */
  accountEmail?: string | null;
  /**
   * The people who have booked on that address before, newest first. One email
   * covers a household - a parent enters their own address for each of their
   * kids - so the form asks who the booking is for rather than assuming.
   */
  people?: Person[];
  /**
   * Details a returning PKLball+ member brought across, already exchanged
   * server-side. These are defaults, not fixed values - a phone number or an
   * emergency contact may have changed since they last updated PKLball+, and
   * every field below is an ordinary input they can overwrite. No health field
   * is ever among them; see src/lib/pkl-prefill.ts.
   */
  pklDefaults?: PklPrefillDefaults | null;
  /**
   * Nights already picked when the form opens - the one a player tapped on the
   * season calendar. Only a selection: no seat is held until they touch the
   * form themselves, so a page opened and abandoned costs nobody a spot.
   */
  initialDates?: string[];
  /** The package to open on, when the link that got here implies one. */
  initialPriceId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [priceId, setPriceId] = useState(initialPriceId ?? prices[0]?.id ?? "");
  const [selectedDates, setSelectedDates] = useState<string[]>(initialDates);
  const [firstName, setFirstName] = useState(pklDefaults?.firstName ?? "");
  const [lastName, setLastName] = useState(pklDefaults?.lastName ?? "");
  const [email, setEmail] = useState(pklDefaults?.email || accountEmail || "");
  const [phone, setPhone] = useState(pklDefaults?.phone ?? "");
  const [dob, setDob] = useState(pklDefaults?.dob ?? "");
  const [skillLevel, setSkillLevel] = useState(pklDefaults?.skillLevel ?? "");
  const [city, setCity] = useState(pklDefaults?.city ?? "");
  const [emergencyName, setEmergencyName] = useState(pklDefaults?.emergencyName ?? "");
  const [emergencyPhone, setEmergencyPhone] = useState(pklDefaults?.emergencyPhone ?? "");
  const [emergencyRelationship, setEmergencyRelationship] = useState("");
  // Health is never prefilled - not from a past booking here, and not from
  // PKLball+, which does send a medical note. Both are asked fresh every time
  // so a coach reads what the player affirmed for this booking. Do not seed
  // these two from anything.
  const [allergies, setAllergies] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [heardAbout, setHeardAbout] = useState("");
  const [waiver, setWaiver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<{ code: string; freeNights: number } | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codePending, startCodeTransition] = useTransition();
  const [promoInput, setPromoInput] = useState("");
  // The promo's terms, not the discount it happened to be worth when applied:
  // the night count can change afterwards, and only the terms survive that.
  const [appliedPromo, setAppliedPromo] = useState<
    | {
        code: string;
        label: string;
        kind: "percent" | "amount";
        value: number;
        minSpendCents: number;
      }
    | null
  >(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoPending, startPromoTransition] = useTransition();
  // Seat hold: taken once the player commits to a night, not on arrival.
  const [committed, setCommitted] = useState(false);
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [holdPending, startHoldTransition] = useTransition();
  const heldKeyRef = useRef<string | null>(null);
  // Which person in the household this booking is for. Null until they choose,
  // so nothing is filled in behind their back.
  const [bookingFor, setBookingFor] = useState<string | null>(null);

  /**
   * Fills the form from what this person told us on their last booking.
   *
   * Health is not in `prefillFrom` and must not be added here. Allergies and
   * medical notes are asked fresh at every booking so the coach reads what the
   * player affirmed this season - a stale medical note is worse than an empty
   * one, because it is believed. See src/lib/player-prefill.ts.
   */
  function choosePerson(person: Person) {
    const filled = prefillFrom(person);
    setBookingFor(person.nameKey);
    setFirstName(filled.firstName);
    setLastName(filled.lastName);
    setPhone(filled.phone);
    setDob(filled.dob);
    setSkillLevel(filled.skillLevel);
    setCity(filled.city);
    setEmergencyName(filled.emergencyName);
    setEmergencyPhone(filled.emergencyPhone);
    setEmergencyRelationship(filled.emergencyRelationship);
    setCommitted(true);
  }

  /** "Someone else" leaves the form blank - exactly the guest experience. */
  function chooseSomeoneElse() {
    setBookingFor("");
    setFirstName("");
    setLastName("");
    setPhone("");
    setDob("");
    setSkillLevel("");
    setCity("");
    setEmergencyName("");
    setEmergencyPhone("");
    setEmergencyRelationship("");
  }

  const price = prices.find((p) => p.id === priceId);
  const isDropin = price?.kind === "dropin";
  const freeNights = isDropin && appliedCode ? appliedCode.freeNights : 0;

  const total = useMemo(() => {
    if (!price) return 0;
    if (price.kind !== "dropin") return price.amount_cents;
    return selectedDates.length ? computeAmountCents(price, selectedDates.length, freeNights) : 0;
  }, [price, selectedDates, freeNights]);

  // Recomputed from the code's own terms against the current total, exactly as
  // insertRegistration will at submit. Capping the preview's figure instead
  // would keep a 25%-of-four-nights discount alive after three were dropped,
  // and the page would offer "Register for free" for a booking still owing
  // money. The minimum spend is re-checked for the same reason.
  const promoDiscount = useMemo(() => {
    if (!appliedPromo) return 0;
    if (total < appliedPromo.minSpendCents) return 0;
    return discountCents({ kind: appliedPromo.kind, value: appliedPromo.value }, total);
  }, [appliedPromo, total]);
  const payable = total - promoDiscount;

  const selection = {
    packageLabel: price?.label ?? null,
    packagePerNight: isDropin,
    packageCents: price?.amount_cents ?? 0,
    dates: isDropin
      ? dates.filter((d) => selectedDates.includes(d.id)).map((d) => ({ date: d.date }))
      : [],
    totalCents: payable,
    appliedCode: isDropin ? appliedCode : null,
    appliedPromo: appliedPromo ? { label: appliedPromo.label, discountCents: promoDiscount } : null,
  };

  function applyCode() {
    setCodeError(null);
    const typed = codeInput.trim();
    if (!typed) return;
    startCodeTransition(async () => {
      const res = await checkDropinCode(typed, email);
      if (!res.ok) {
        setAppliedCode(null);
        setCodeError(res.error);
        return;
      }
      setAppliedCode({ code: res.code, freeNights: res.freeNights });
      setCodeInput(res.code);
    });
  }

  function applyPromo() {
    setPromoError(null);
    const typed = promoInput.trim();
    if (!typed) return;
    startPromoTransition(async () => {
      const res = await checkPromoCode(typed, sessionId, total);
      if (!res.ok) {
        setAppliedPromo(null);
        setPromoError(res.error);
        return;
      }
      setAppliedPromo({
        code: res.code,
        label: res.label,
        kind: res.kind,
        value: res.value,
        minSpendCents: res.minSpendCents,
      });
      setPromoInput(res.code);
    });
  }

  function choosePackage(id: string) {
    setPriceId(id);
    // A code is worth drop-in nights and nothing else, so it doesn't follow the
    // player over to a season package.
    if (prices.find((p) => p.id === id)?.kind !== "dropin") {
      setAppliedCode(null);
      setCodeError(null);
    }
  }

  // A per-night total is meaningless until at least one date is picked,
  // otherwise it reads as a finished $0 price instead of "nothing chosen yet".
  const hasPriceableSelection = !isDropin || selectedDates.length > 0;

  function toggleDate(id: string) {
    setSelectedDates((cur) =>
      cur.includes(id) ? cur.filter((d) => d !== id) : [...cur, id]
    );
    // Picking a night is the moment someone stops browsing and starts booking.
    setCommitted(true);
  }

  // Which nights this booking would occupy. A season or session package is not
  // tied to one night, so it holds the next upcoming date - the same
  // representative night the server's capacity check uses.
  const holdDateIds = useMemo(() => {
    if (isDropin) return selectedDates;
    const next = dates.find((d) => d.available);
    return next ? [next.id] : [];
  }, [isDropin, selectedDates, dates]);

  // Re-claims whenever the selection changes, and never for a selection already
  // held: the effect would otherwise re-fire on its own state updates.
  const holdKey = holdDateIds.join(",");
  useEffect(() => {
    if (!committed || heldKeyRef.current === holdKey) return;

    // Every night has been unpicked. Nothing is being booked any more, so the
    // rows go back now rather than sitting on the last night's spot for the
    // remainder of the ten minutes - long enough, on a nearly full court, to
    // turn someone else away from a seat nobody wants.
    if (holdDateIds.length === 0) {
      heldKeyRef.current = null;
      startHoldTransition(async () => {
        await releaseSeats();
        setHoldExpiresAt(null);
        setHoldError(null);
      });
      return;
    }

    heldKeyRef.current = holdKey;
    startHoldTransition(async () => {
      const res = await holdSeats(sessionId, holdDateIds);
      if (!res.ok) {
        setHoldExpiresAt(null);
        setHoldError(res.error);
        // Drop the nights that went while they were choosing, so the summary and
        // the total stop counting something they cannot have.
        if (res.fullDateIds.length)
          setSelectedDates((cur) => cur.filter((d) => !res.fullDateIds.includes(d)));
        return;
      }
      setHoldError(null);
      setHoldExpiresAt(res.expiresAtMs);
    });
  }, [committed, holdKey, holdDateIds, sessionId]);

  // The hold is gone; the banner keeps saying so until they ask for it back.
  const handleHoldExpired = useCallback(() => {
    heldKeyRef.current = null;
  }, []);

  // Lets the banner ask for the spot back once the ten minutes are up. The
  // clock is never extended in place - this is a fresh claim, and it loses to
  // anyone who took the night in the meantime.
  function recheckHold() {
    heldKeyRef.current = null;
    setCommitted(true);
    setHoldExpiresAt(null);
    setHoldError(null);
    startHoldTransition(async () => {
      const res = await holdSeats(sessionId, holdDateIds);
      if (!res.ok) {
        setHoldError(res.error);
        if (res.fullDateIds.length)
          setSelectedDates((cur) => cur.filter((d) => !res.fullDateIds.includes(d)));
        return;
      }
      heldKeyRef.current = holdKey;
      setHoldExpiresAt(res.expiresAtMs);
    });
  }

  function submit(paymentMethod: "stripe" | "etransfer") {
    setError(null);
    if (!dob) {
      setError("Please enter your date of birth.");
      return;
    }
    startTransition(async () => {
      const res = await submitRegistration({
        sessionId,
        priceOptionId: priceId,
        selectedDateIds: isDropin ? selectedDates : [],
        firstName,
        lastName,
        email,
        phone,
        dob,
        skillLevel,
        city: city.trim() || null,
        heardAbout: heardAbout || null,
        emergencyName,
        emergencyPhone,
        emergencyRelationship,
        allergies: allergies.trim() || null,
        medicalNotes: medicalNotes.trim() || null,
        dropinCode: isDropin && appliedCode ? appliedCode.code : null,
        promoCode: appliedPromo ? appliedPromo.code : null,
        waiverAccepted: waiver,
        paymentMethod,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.mode === "stripe") {
        window.location.href = res.checkoutUrl;
        return;
      }
      router.push(`/register/confirmed/${res.confirmationToken}`);
    });
  }

  const inputCls =
    "w-full min-h-12 border-2 border-ink px-4 text-lg bg-white placeholder:text-ink/50";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="lg:grid lg:grid-cols-5 lg:items-start lg:gap-10">
      <aside className="mb-8 lg:order-2 lg:col-span-2 lg:sticky lg:top-[var(--header-h)] lg:mb-0">
        <BookingSummary court={court} selection={selection} unit={unit} />
      </aside>

      {/* data-clarity-mask: session replay must never capture a player's name,
          email, or phone number. Keep it on any replacement. */}
      <form
        onSubmit={(e) => e.preventDefault()}
        data-clarity-mask="true"
        className="space-y-10 pb-24 lg:order-1 lg:col-span-3 lg:pb-0"
      >
      <SeatHoldBanner
        expiresAtMs={holdExpiresAt}
        onExpired={handleHoldExpired}
        onRecheck={recheckHold}
        rechecking={holdPending}
      />
      {holdError && (
        <p aria-live="polite" className="rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg font-bold text-brand">
          {holdError}
        </p>
      )}

      {/* Package */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">1. Choose your package</legend>
        <div className="space-y-3">
          {prices.map((p) => (
            <label
              key={p.id}
              className={`relative flex items-center gap-4 cursor-pointer text-lg ${
                priceId === p.id
                  ? "border-4 border-brand bg-brand/5 p-[14px]"
                  : "border-2 border-ink p-4"
              }`}
            >
              {priceId === p.id && (
                <span
                  aria-hidden="true"
                  className="absolute -top-3 -right-3 flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-brand text-lg font-bold leading-none text-white"
                >
                  <Icon name="check" className="h-5 w-5" />
                </span>
              )}
              <input
                type="radio"
                name="package"
                checked={priceId === p.id}
                onChange={() => choosePackage(p.id)}
                className="h-6 w-6 accent-[#e22b2b]"
              />
              <span className="flex-1">
                <strong>{p.label}</strong>
                {p.window_start && p.window_end && (
                  <span className="block text-ink/70">
                    {formatDateLong(p.window_start)} – {formatDateLong(p.window_end)}
                  </span>
                )}
              </span>
              <strong className="text-xl text-right shrink-0">
                {formatMoney(p.amount_cents)}
                {p.kind === "dropin" ? `/${unit}` : ""}
                {p.amount_cents > 0 && <span className="block text-sm font-normal">+tax</span>}
              </strong>
            </label>
          ))}
        </div>

        {isDropin && (
          <>
            <div className="mt-6">
              <p className={labelCls}>Pick your {unit}(s):</p>
              <DateCalendar
                dates={dates}
                selectedIds={selectedDates}
                onToggle={toggleDate}
                timeLabel={court.timeLabel}
              />
            </div>

            <div className="mt-6 max-w-md">
              <label htmlFor="dropinCode" className={labelCls}>
                Have a code? (optional)
              </label>
              <div className="flex gap-2">
                <input
                  id="dropinCode"
                  className={inputCls}
                  value={codeInput}
                  placeholder="BDAY-7K2Q"
                  autoCapitalize="characters"
                  autoComplete="off"
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    setAppliedCode(null);
                    setCodeError(null);
                  }}
                />
                <button
                  type="button"
                  onClick={applyCode}
                  disabled={codePending || !codeInput.trim()}
                  // Two "Apply" buttons sit on this page now, so each says which
                  // one it is to anyone navigating by button rather than by eye.
                  aria-label="Apply drop-in code"
                  className="min-h-12 shrink-0 border-2 border-ink px-5 text-lg font-bold hover:bg-court disabled:border-ink/30 disabled:text-ink/30"
                >
                  {codePending ? "Checking…" : "Apply"}
                </button>
              </div>
              {appliedCode && (
                <p aria-live="polite" className="mt-2 text-lg font-bold text-go">
                  {appliedCode.code} applied - {appliedCode.freeNights} night
                  {appliedCode.freeNights === 1 ? "" : "s"} free.
                </p>
              )}
              {codeError && (
                <p aria-live="polite" className="mt-2 text-lg font-bold text-brand">
                  {codeError}
                </p>
              )}
            </div>
          </>
        )}
      </fieldset>

      {/* About you */}
      {/* Typing your name is the other way to commit to a night: a season
          package has no date to click, so this is where its hold starts. */}
      <fieldset onFocus={() => setCommitted(true)}>
        <legend className="font-display text-2xl uppercase mb-4">2. About you</legend>

        {/* Brought across from PKLball+. Said out loud, because a form that
            fills itself in without explanation is unsettling, and because the
            player is the only one who knows whether the phone number is still
            right. Every box below is theirs to change. */}
        {pklDefaults && (
          <div className="mb-6 rounded-xl border-2 border-ink bg-court p-5 text-lg">
            <p>
              <strong>Filled in from your PKLball+ account.</strong> Please check it over - you can
              change anything here, and what you submit is what we use.
            </p>
          </div>
        )}

        {/* The household picker. One email covers several people - a parent
            enters their own address for each of their kids - so the address
            alone is not the person. Choosing one fills the rest of this
            section from that person's last booking. The health questions
            further down are never filled in: they are asked fresh every time,
            on purpose. */}
        {people.length > 0 && (
          <div className="mb-6 rounded-xl border-2 border-ink bg-court p-5">
            <p className={labelCls}>Who is this booking for?</p>
            <div className="mt-2 flex flex-wrap gap-3">
              {people.map((person) => (
                <button
                  key={person.nameKey}
                  type="button"
                  onClick={() => choosePerson(person)}
                  aria-pressed={bookingFor === person.nameKey}
                  className={`min-h-12 border-2 px-5 text-lg font-bold ${
                    bookingFor === person.nameKey
                      ? "border-brand bg-brand text-white"
                      : "border-ink bg-white hover:bg-brand-tint"
                  }`}
                >
                  {person.name}
                </button>
              ))}
              <button
                type="button"
                onClick={chooseSomeoneElse}
                aria-pressed={bookingFor === ""}
                className={`min-h-12 border-2 px-5 text-lg font-bold ${
                  bookingFor === ""
                    ? "border-brand bg-brand text-white"
                    : "border-ink bg-white hover:bg-brand-tint"
                }`}
              >
                + Someone else
              </button>
            </div>
            {bookingFor && (
              <p aria-live="polite" className="mt-3 text-lg">
                Filled in from last time. Please check it is still right - you can change
                anything below.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="firstName" className={labelCls}>First name</label>
            <input id="firstName" className={inputCls} value={firstName}
              onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
          </div>
          <div>
            <label htmlFor="lastName" className={labelCls}>Last name</label>
            <input id="lastName" className={inputCls} value={lastName}
              onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
          </div>
          <div>
            <label htmlFor="email" className={labelCls}>Email</label>
            <input id="email" type="email" className={inputCls} value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <label htmlFor="phone" className={labelCls}>Phone</label>
            <input id="phone" type="tel" className={inputCls} value={phone}
              onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          </div>
          <DobField value={dob} onChange={setDob} labelCls={labelCls} inputCls={inputCls} />
          <div>
            <label htmlFor="skillLevel" className={labelCls}>Skill level</label>
            <SkillLevelSelect value={skillLevel} onChange={setSkillLevel} inputCls={inputCls} />
          </div>
          <CityField value={city} onChange={setCity} labelCls={labelCls} inputCls={inputCls} />
          <div>
            <label htmlFor="heardAbout" className={labelCls}>
              How did you hear about us? <span className="font-normal text-ink/60">(optional)</span>
            </label>
            <select
              id="heardAbout"
              className={inputCls}
              value={heardAbout}
              onChange={(e) => setHeardAbout(e.target.value)}
            >
              <option value="">Choose…</option>
              {HEARD_ABOUT_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      {/* Emergency contact */}
      {/* Everyone gives one, not only youth players: the club plays in school
          gyms with no staff on site after hours, and the roster the coach
          carries is the only place this number will ever be looked up. */}
      <fieldset onFocus={() => setCommitted(true)}>
        <legend className="font-display text-2xl uppercase mb-4">
          3. Emergency contact and health
        </legend>
        <p className="text-lg mb-4 text-ink/70">
          Someone we can reach if you get hurt while you&apos;re playing. Please don&apos;t use your
          own number.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="emergencyName" className={labelCls}>Contact name</label>
            <input
              id="emergencyName"
              className={inputCls}
              value={emergencyName}
              onChange={(e) => setEmergencyName(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="emergencyPhone" className={labelCls}>Contact phone</label>
            <input
              id="emergencyPhone"
              type="tel"
              className={inputCls}
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2 sm:max-w-xs">
            <label htmlFor="emergencyRelationship" className={labelCls}>
              How are they related to you?
            </label>
            <input
              id="emergencyRelationship"
              className={inputCls}
              value={emergencyRelationship}
              placeholder="Spouse, son, neighbour…"
              onChange={(e) => setEmergencyRelationship(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>

        {/* Health. Two optional questions, not a medical form: the club asked
            for this after a player had a heart attack at a session, and the
            same club's worry is that registration is already too long. Both
            answers go to the coach's roster and nowhere else - never emailed,
            never exported. See 0023_participant_medical.sql. */}
        <div className="mt-8 border-t-2 border-ink/20 pt-6">
          <p className="text-lg mb-4 text-ink/70">
            Anything the coach should know if you need help on the court. Both are optional, and
            only our staff see them.
          </p>
          <div className="space-y-4">
            <div>
              <label htmlFor="allergies" className={labelCls}>
                Allergies <span className="font-normal text-ink/60">(optional)</span>
              </label>
              <input
                id="allergies"
                className={inputCls}
                value={allergies}
                maxLength={ALLERGIES_MAX}
                placeholder="Peanuts, bee stings, penicillin…"
                onChange={(e) => setAllergies(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="medicalNotes" className={labelCls}>
                Medical conditions or medications{" "}
                <span className="font-normal text-ink/60">(optional)</span>
              </label>
              <textarea
                id="medicalNotes"
                className={`${inputCls} min-h-24 py-3`}
                value={medicalNotes}
                maxLength={MEDICAL_NOTES_MAX}
                rows={3}
                placeholder="Asthma — inhaler in my bag. Heart condition. Diabetic."
                onChange={(e) => setMedicalNotes(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        </div>
      </fieldset>

      {/* Waiver */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">4. Waiver</legend>
        <p className="text-lg mb-3">{WAIVER_SUMMARY}</p>
        <details className="mb-4 border-2 border-ink p-4">
          <summary className="cursor-pointer font-bold text-lg">Read the full waiver</summary>
          <div className="mt-3 space-y-3 text-base">
            <p>{WAIVER_TEXT}</p>
            <p>{MEDIA_CONSENT_TEXT}</p>
            <p>{REFUND_POLICY_TEXT}</p>
          </div>
        </details>
        <label className="flex items-start gap-3 text-lg cursor-pointer">
          <input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)}
            className="mt-1 h-6 w-6 accent-[#e22b2b]" />
          <span>I have read the waiver and media consent, and I agree.</span>
        </label>
      </fieldset>

      {/* Payment */}
      <fieldset id="payment" tabIndex={-1}>
        <legend className="font-display text-2xl uppercase mb-4">5. Pay & finish</legend>
        {/* Promo codes apply to any package, so this sits outside the drop-in
            branch that holds the free-nights code box. */}
        <div className="mb-6 max-w-md">
          <label htmlFor="promoCode" className={labelCls}>
            Promo code? (optional)
          </label>
          <div className="flex gap-2">
            <input
              id="promoCode"
              className={inputCls}
              value={promoInput}
              placeholder="SPRING25"
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => {
                setPromoInput(e.target.value);
                setAppliedPromo(null);
                setPromoError(null);
              }}
            />
            <button
              type="button"
              onClick={applyPromo}
              disabled={promoPending || !promoInput.trim() || !hasPriceableSelection}
              aria-label="Apply promo code"
              className="min-h-12 shrink-0 border-2 border-ink px-5 text-lg font-bold hover:bg-court disabled:border-ink/30 disabled:text-ink/30"
            >
              {promoPending ? "Checking…" : "Apply"}
            </button>
          </div>
          {appliedPromo && (
            <p aria-live="polite" className="mt-2 text-lg font-bold text-go">
              {appliedPromo.label} - {formatMoney(promoDiscount)} off.
            </p>
          )}
          {promoError && (
            <p aria-live="polite" className="mt-2 text-lg font-bold text-brand">
              {promoError}
            </p>
          )}
        </div>

        <p className="text-2xl mb-6">
          {hasPriceableSelection ? (
            <>
              Total: <strong>{formatMoney(payable)}{payable > 0 ? " +tax" : ""}</strong>
            </>
          ) : (
            `Pick your ${unit}(s) above to see the total.`
          )}
        </p>
        {error && (
          <p role="alert" className="mb-4 border-2 border-brand text-brand font-bold p-4 text-lg">
            {error}
          </p>
        )}
        {hasPriceableSelection && payable === 0 ? (
          <Button size="lg" disabled={pending} onClick={() => submit("etransfer")}>
            {pending ? "One moment…" : "Register for free"}
          </Button>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Button size="lg" disabled={pending} onClick={() => submit("etransfer")}>
                {pending ? "One moment…" : "Pay by Interac e-Transfer"}
              </Button>
              <Button size="lg" disabled={pending} onClick={() => submit("stripe")}>
                {pending ? "One moment…" : "Pay by card"}
              </Button>
            </div>
            <p className="mt-4 text-lg text-ink/70">
              E-transfer instructions arrive by email right after you register.
            </p>
            {/* Card networks require the surcharge to be disclosed before the
                player commits, not on the Stripe page after. */}
            <p className="mt-2 text-lg text-ink/70">{formatCardFeeNote(payable)}</p>
          </>
        )}
      </fieldset>
      </form>

      {price && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t-2 border-ink bg-white p-3 lg:hidden">
          <p className="text-lg font-bold">
            {hasPriceableSelection
              ? `Total: ${formatMoney(payable)}${payable > 0 ? " +tax" : ""}`
              : `Pick your ${unit}(s) to see the total.`}
          </p>
          <a
            href="#payment"
            className="inline-flex min-h-12 items-center border-2 border-ink bg-brand px-5 text-lg font-bold text-white"
          >
            {payable === 0 ? "Continue to registration" : "Continue to payment"}
          </a>
        </div>
      )}
    </div>
  );
}
