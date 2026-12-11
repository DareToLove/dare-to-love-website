"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Icon } from "./Icon";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Turnstile } from "./Turnstile";
import { TURNSTILE_FIELD } from "@/lib/turnstile";
import { type PriceKind } from "@/lib/db/types";
import { DobField } from "./DobField";
import { SkillLevelSelect } from "./SkillLevelSelect";
import { skillLevelsForBand } from "@/lib/skill-band";
import { CityField } from "./CityField";
import {
  CANADIAN_REGIONS,
  COUNTRIES,
  DEFAULT_COUNTRY,
  regionFromCityLabel,
} from "@/lib/region";
import { HEARD_ABOUT_OPTIONS } from "@/lib/intake";
import { ALLERGIES_MAX, MEDICAL_NOTES_MAX } from "@/lib/registration-validate";
import {
  WAIVER_SUMMARY,
  WAIVER_TEXT,
  MEDIA_CONSENT_TEXT,
  REFUND_POLICY_TEXT,
} from "@/lib/waiver";
import { formatDateLong } from "@/lib/dates";
import { normalizeName } from "@/lib/member-key";
import { formatMoney } from "@/lib/money";
import { formatCardFeeNote } from "@/lib/tax";
import { discountCents } from "@/lib/promo-code";
import { BookingSummary, type CourtInfo } from "./BookingSummary";
import { inputCls, labelCls, sectionCls, textareaCls } from "./form-styles";
import { DateCalendar } from "./DateCalendar";
import { CODE_PACKAGE_MISMATCH, codeFitsPackage, packageCoversNight } from "@/lib/dink-and-dash";
import {
  checkDropinCode,
  checkPromoCode,
  holdSeats,
  releaseSeats,
  submitRegistration,
} from "@/app/(public)/register/[sessionId]/actions";
import { SeatHoldBanner } from "./SeatHoldBanner";
import { computeAmountCents } from "@/lib/pricing";
import { PADDLE_CHOICES, paddleRentalCents, type PaddleChoice } from "@/lib/paddle";
import type {
  RegistrationField,
  RegistrationProblem,
} from "@/lib/registration-validate";
import {
  initialPrefill,
  mergeDefaults,
  prefillFrom,
  prefillIsComplete,
  summaryLines,
  type InitialPrefill,
  type Person,
  type PrefillDefaults,
} from "@/lib/player-prefill";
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
  /** The Dink & Dash package: books Dink & Dash nights only (src/lib/dink-and-dash.ts). */
  dink_and_dash?: boolean;
  /** Regular price, shown struck through when above amount_cents. Display only (0062). */
  regular_cents?: number | null;
  /**
   * What buying this package also earns, when a campaign is running on it -
   * "Comes with 5 codes to give away". Worked out on the server from the live
   * promotion, because whether a campaign is on is not the browser's to decide.
   */
  offer?: string | null;
}

function packageOf(p: PriceChoice): { kind: string; dink_and_dash: boolean } {
  return { kind: p.kind, dink_and_dash: Boolean(p.dink_and_dash) };
}

export interface DateTile {
  id: string;
  date: string;
  available: boolean;
  spotsLeft: number;
  /** Why the tile is unavailable, so the UI can name the reason instead of relying on color alone. Null when available. */
  unavailableReason: "full" | "cancelled" | null;
  /** What staff typed when they cancelled the night. Null when nobody wrote one. */
  cancelReason: string | null;
  /** Set only when this night was moved off the session's usual time. */
  timeLabel: string | null;
  /** A Dink & Dash mini-tournament night rather than ordinary open play. */
  dinkAndDash: boolean;
}

/**
 * The fields the summary card folds out of sight. A problem against any of
 * them has to unfold that card before the player is told about it.
 */
const DETAIL_FIELDS: RegistrationField[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "dob",
  "skillLevel",
  "city",
  "heardAbout",
  "guardianName",
  "contactsSelf",
  "emergencyName",
  "emergencyPhone",
  "emergencyRelationship",
];

/**
 * What the summary calls each control, and where its link lands. Anchors point
 * at the wrapper rather than the input, so a label stays on screen above the
 * box the player was sent to fix.
 */
const FIELD_ANCHORS: Record<
  RegistrationField,
  { label: string; href: string }
> = {
  priceOption: { label: "Package", href: "#package" },
  selectedDates: { label: "Which nights", href: "#package" },
  firstName: { label: "First name", href: "#field-firstName" },
  lastName: { label: "Last name", href: "#field-lastName" },
  email: { label: "Email", href: "#field-email" },
  phone: { label: "Phone", href: "#field-phone" },
  dob: { label: "Date of birth", href: "#field-dob" },
  skillLevel: { label: "Skill level", href: "#field-skillLevel" },
  city: { label: "City", href: "#field-city" },
  heardAbout: { label: "How you heard about us", href: "#field-heardAbout" },
  guardianName: { label: "Parent's name", href: "#field-guardianName" },
  contactsSelf: { label: "Age 17 or older", href: "#field-contactsSelf" },
  emergencyName: {
    label: "Emergency contact name",
    href: "#field-emergencyName",
  },
  emergencyPhone: {
    label: "Emergency contact phone",
    href: "#field-emergencyPhone",
  },
  emergencyRelationship: {
    label: "How your contact is related to you",
    href: "#field-emergencyRelationship",
  },
  allergies: { label: "Allergies", href: "#field-allergies" },
  medicalNotes: { label: "Medical note", href: "#field-medicalNotes" },
  waiver: { label: "Waiver", href: "#field-waiver" },
  paymentMethod: { label: "How you'd like to pay", href: "#payment" },
};

/**
 * A consistent visual landmark for each part of the registration flow.
 * The real fieldset legend stays available to assistive technology; this is
 * the larger, easier-to-scan version people see while moving down the page.
 */
function StepHeading({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-6 flex items-start gap-4">
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand font-display text-xl text-white shadow-[0_3px_0_#101a34]"
      >
        {number}
      </span>
      <div>
        <h2 className="font-display text-2xl uppercase leading-none sm:text-3xl">
          {title}
        </h2>
        <p className="mt-2 text-base leading-relaxed text-ink/70 sm:text-lg">
          {description}
        </p>
      </div>
    </div>
  );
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
  savedDefaults = null,
  initialDates = [],
  initialPriceId,
  gateToken = null,
  whosPlaying = null,
  paddleQuestion = false,
  parentContact = false,
  rentalNightsByPrice = {},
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
   * The private group's access token, when this session belongs to one. Passed
   * back with the submission so the action can check it, and so a card payment
   * that gets cancelled returns to a page that still opens.
   */
  gateToken?: string | null;
  /**
   * Details a returning PKLball+ member brought across, already exchanged
   * server-side. These are defaults, not fixed values - a phone number or an
   * emergency contact may have changed since they last updated PKLball+, and
   * every field below is an ordinary input they can overwrite. No health field
   * is ever among them; see src/lib/pkl-prefill.ts.
   */
  pklDefaults?: PklPrefillDefaults | null;
  /**
   * What the player saved on their own account here. Ranked above PKLball+,
   * which is another club's copy of the same answers and may be older, and
   * below a booking taken here, which is newer than both.
   */
  savedDefaults?: PrefillDefaults | null;
  /**
   * Nights already picked when the form opens - the one a player tapped on the
   * season calendar. Only a selection: no seat is held until they touch the
   * form themselves, so a page opened and abandoned costs nobody a spot.
   */
  initialDates?: string[];
  /** The package to open on, when the link that got here implies one. */
  initialPriceId?: string;
  /**
   * The "who's playing" panel, rendered by the page and shown under the booking
   * summary. It arrives finished because the names in it are members-only: this
   * is a client component, and attendee data has no business being serialised
   * into the browser for a guest to read out of the payload.
   */
  whosPlaying?: React.ReactNode;
  /** Pickleball asks whether they need a paddle; other sports do not. */
  paddleQuestion?: boolean;
  /**
   * A youth court: the email and phone are a parent's unless the player is 17+
   * and ticks the box. See asksParentContact() in src/lib/programs.ts.
   */
  parentContact?: boolean;
  /** Nights a season or session package would rent a paddle for, by price id. */
  rentalNightsByPrice?: Record<string, number>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // What the form opens holding. The newest person who has booked on this
  // address fills it in before the player touches anything, and PKLball+
  // covers whatever that booking left blank. Read once, as the starting value
  // of ordinary inputs: nothing below is fixed, and what they submit is what
  // is stored.
  // The levels this night takes. A saved level it rules out - a Novice
  // profile on Lisgar's 3.5+ night - is dropped rather than shown, so the
  // player picks again from what is on offer instead of submitting it unseen.
  const skillOptions = skillLevelsForBand(court.skillLevel);
  const fitSkill = (level: string) =>
    (skillOptions as readonly string[]).includes(level) ? level : "";
  const prefilled = initialPrefill({
    people,
    defaults: mergeDefaults(savedDefaults, pklDefaults),
    accountEmail,
  });
  const opening = { ...prefilled, skillLevel: fitSkill(prefilled.skillLevel) };

  const [priceId, setPriceId] = useState(initialPriceId ?? prices[0]?.id ?? "");
  const [selectedDates, setSelectedDates] = useState<string[]>(initialDates);
  const [firstName, setFirstName] = useState(opening.firstName);
  const [lastName, setLastName] = useState(opening.lastName);
  const [email, setEmail] = useState(opening.email);
  const [phone, setPhone] = useState(opening.phone);
  const [dob, setDob] = useState(opening.dob);
  const [skillLevel, setSkillLevel] = useState(opening.skillLevel);
  const [city, setCity] = useState(opening.city);
  // Province and country. Both follow the city when it is picked from the
  // suggestion list, and both stay editable for anyone the list has never
  // heard of. See src/lib/region.ts.
  // Seeded from the city and nothing else. Defaulting this to Ontario would
  // file somebody in Halifax under Peel without them ever touching the box,
  // which is the mistake src/lib/region.ts exists to avoid.
  const [region, setRegion] = useState(regionFromCityLabel(opening.city));
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  // Never prefilled: who the contact is can change between bookings, and a
  // parent's name carried onto a child who now books for themself is wrong.
  const [guardianName, setGuardianName] = useState("");
  const [contactsSelf, setContactsSelf] = useState(false);
  const [emergencyName, setEmergencyName] = useState(opening.emergencyName);
  const [emergencyPhone, setEmergencyPhone] = useState(opening.emergencyPhone);
  const [emergencyRelationship, setEmergencyRelationship] = useState(
    opening.emergencyRelationship,
  );
  // Health is never prefilled - not from a past booking here, and not from
  // PKLball+, which does send a medical note. Both are asked fresh every time
  // so a coach reads what the player affirmed for this booking. Do not seed
  // these two from anything.
  const [allergies, setAllergies] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [heardAbout, setHeardAbout] = useState("");
  const [paddle, setPaddle] = useState<PaddleChoice>("own");
  const [waiver, setWaiver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Every question the submission came back unhappy about, not just the first.
   *
   * The form used to show one message at a time in section 5, which made the
   * player submit, scroll, fix one box and submit again - up to nine times on
   * an empty form. Holding them all lets each box carry its own message and
   * lets the summary link straight to it.
   */
  const [problems, setProblems] = useState<RegistrationProblem[]>([]);
  const problemSummary = useRef<HTMLDivElement | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<{
    code: string;
    freeNights: number;
    kind: string;
  } | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codePending, startCodeTransition] = useTransition();
  const [promoInput, setPromoInput] = useState("");
  // The promo's terms, not the discount it happened to be worth when applied:
  // the night count can change afterwards, and only the terms survive that.
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    label: string;
    kind: "percent" | "amount";
    value: number;
    minSpendCents: number;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoPending, startPromoTransition] = useTransition();
  // Seat hold: taken once the player commits to a night, not on arrival.
  const [committed, setCommitted] = useState(false);
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [holdPending, startHoldTransition] = useTransition();
  const heldKeyRef = useRef<string | null>(null);
  // Which person in the household this booking is for. Starts on whoever
  // booked most recently on this address, and is null only for a guest.
  const [bookingFor, setBookingFor] = useState<string | null>(
    opening.bookingFor,
  );
  /**
   * Whether the fifteen boxes are on screen, or the one-line summary is.
   *
   * A returning player whose last booking answered everything the form asks
   * gets the summary, and their next booking is pick a night, tick the waiver,
   * pay. Anyone else - a guest, or a booking with no date of birth on it -
   * gets the boxes. Never collapsed over an unanswered required field: they
   * would pay, be refused, and not be able to see the box the message names.
   */
  const [detailsOpen, setDetailsOpen] = useState(
    () => !prefillIsComplete(opening),
  );
  // The two health questions, folded away while they are empty. They are still
  // asked fresh at every booking and still start blank - only the scrolling is
  // saved, never the answer.
  const [healthOpen, setHealthOpen] = useState(
    () => !prefillIsComplete(opening),
  );

  /**
   * Fills the form from what this person told us on their last booking.
   *
   * Health is not in `prefillFrom` and must not be added here. Allergies and
   * medical notes are asked fresh at every booking so the coach reads what the
   * player affirmed this season - a stale medical note is worse than an empty
   * one, because it is believed. See src/lib/player-prefill.ts.
   */
  function choosePerson(person: Person) {
    const fromPerson = prefillFrom(person);
    const filled = { ...fromPerson, skillLevel: fitSkill(fromPerson.skillLevel) };
    setBookingFor(person.nameKey);
    // Their details fold away again if this person's last booking answered
    // everything, and stay on screen if it did not.
    setDetailsOpen(
      !prefillIsComplete({ ...filled, email, bookingFor: person.nameKey }),
    );
    setFirstName(filled.firstName);
    setLastName(filled.lastName);
    setPhone(filled.phone);
    setDob(filled.dob);
    setSkillLevel(filled.skillLevel);
    setCity(filled.city);
    const filledRegion = regionFromCityLabel(filled.city);
    if (filledRegion) setRegion(filledRegion);
    setEmergencyName(filled.emergencyName);
    setEmergencyPhone(filled.emergencyPhone);
    setEmergencyRelationship(filled.emergencyRelationship);
    clearHealth(false);
    setCommitted(true);
  }

  /**
   * Empties the two health boxes, and folds them away again.
   *
   * Called whenever the booking changes person. A parent who typed their own
   * inhaler note and then tapped their daughter's name would otherwise send
   * that note to the coach against the daughter's name, and the coach has no
   * way to know it is not hers. The file-level rule is that a stale note is
   * worse than an empty one because it is believed; a note belonging to
   * somebody else is worse again.
   */
  function clearHealth(leaveOpen: boolean) {
    setAllergies("");
    setMedicalNotes("");
    setHealthOpen(leaveOpen);
  }

  /** "Someone else" leaves the form blank - exactly the guest experience. */
  /**
   * The household picker needs somebody to be "you".
   *
   * A member who has booked here before gets that from `people` - the distinct
   * people seen on their address. A member who saved their details and has not
   * booked yet has no such row, and without one the picker cannot appear at all,
   * so their only way to book for a child is to overtype their own name. This
   * stands in for the booking they have not made, using exactly the details they
   * saved, so choosing between themselves and someone else works from the very
   * first booking.
   */
  const selfPerson: Person | null = useMemo(() => {
    if (people.length > 0 || !savedDefaults) return null;
    const name =
      `${savedDefaults.firstName ?? ""} ${savedDefaults.lastName ?? ""}`.trim();
    if (!name) return null;
    return {
      nameKey: normalizeName(name),
      name,
      phone: savedDefaults.phone ?? null,
      dob: savedDefaults.dob ?? null,
      skillLevel: savedDefaults.skillLevel ?? null,
      city: savedDefaults.city ?? null,
      emergencyName: savedDefaults.emergencyName ?? null,
      emergencyPhone: savedDefaults.emergencyPhone ?? null,
      emergencyRelationship: savedDefaults.emergencyRelationship ?? null,
      // No booking, so no booking date. Nothing sorts this list of one.
      lastRegistered: "",
    };
  }, [people.length, savedDefaults]);

  /** Who the picker offers: real past bookings, or the account holder alone. */
  const pickerPeople =
    people.length > 0 ? people : selfPerson ? [selfPerson] : [];

  function chooseSomeoneElse() {
    setBookingFor("");
    setDetailsOpen(true);
    setFirstName("");
    setLastName("");
    setPhone("");
    setDob("");
    setSkillLevel("");
    setCity("");
    setEmergencyName("");
    setEmergencyPhone("");
    setEmergencyRelationship("");
    // Open, because "someone else" is the guest experience exactly.
    clearHealth(true);
  }

  // Everything the form currently holds about the player, for the summary the
  // collapsed card shows. Built from the live state rather than from `opening`,
  // so it stays true after an edit.
  const entered: InitialPrefill = {
    bookingFor,
    firstName,
    lastName,
    email,
    phone,
    dob,
    skillLevel,
    city,
    emergencyName,
    emergencyPhone,
    emergencyRelationship,
  };
  const summary = summaryLines(entered);

  /** The message against one control, or undefined when it is fine. */
  const problemFor = (field: RegistrationField) =>
    problems.find((p) => p.field === field)?.message;

  /**
   * The wiring that ties a message to its box: `aria-invalid` so a screen
   * reader announces the box as wrong, and `aria-describedby` so it reads the
   * message when the box takes focus.
   */
  const problemProps = (field: RegistrationField) =>
    problemFor(field)
      ? ({
          "aria-invalid": true,
          "aria-describedby": `${field}-error`,
        } as const)
      : {};

  /** The message itself, under the box it belongs to. */
  const fieldError = (field: RegistrationField) => {
    const message = problemFor(field);
    if (!message) return null;
    return (
      <p id={`${field}-error`} className="mt-1 text-lg font-bold text-brand">
        {message}
      </p>
    );
  };

  /**
   * The email and phone boxes. Rendered in the player's details normally, and
   * under "Parent's information" on a youth court, where `whose` relabels them.
   */
  const contactFields = (whose: string) => (
    <>
              <div id="field-email">
                <label htmlFor="email" className={labelCls}>
                  {whose ? `${whose}email` : "Email"}
                </label>
                <input
                  id="email"
                  type="email"
                  className={inputCls}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  {...problemProps("email")}
                />
                {fieldError("email")}
              </div>
              <div id="field-phone">
                <label htmlFor="phone" className={labelCls}>
                  {whose ? `${whose}phone` : "Phone"}
                </label>
                <input
                  id="phone"
                  type="tel"
                  className={inputCls}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  {...problemProps("phone")}
                />
                {fieldError("phone")}
              </div>
    </>
  );

  const price = prices.find((p) => p.id === priceId);
  const isDropin = price?.kind === "dropin";
  // The nights the chosen package can book: the tournament shows only Dink &
  // Dash nights; the ordinary drop-in shows them all. The same rule
  // insertRegistration enforces.
  const packageDates = useMemo(
    () => (price && isDropin ? dates.filter((d) => packageCoversNight(packageOf(price), d)) : dates),
    [price, isDropin, dates],
  );
  const freeNights = isDropin && appliedCode ? appliedCode.freeNights : 0;

  const total = useMemo(() => {
    if (!price) return 0;
    if (price.kind !== "dropin") return price.amount_cents;
    return selectedDates.length
      ? computeAmountCents(price, selectedDates.length, freeNights)
      : 0;
  }, [price, selectedDates, freeNights]);

  // Recomputed from the code's own terms against the current total, exactly as
  // insertRegistration will at submit. Capping the preview's figure instead
  // would keep a 25%-of-four-nights discount alive after three were dropped,
  // and the page would offer "Register for free" for a booking still owing
  // money. The minimum spend is re-checked for the same reason.
  const promoDiscount = useMemo(() => {
    if (!appliedPromo) return 0;
    if (total < appliedPromo.minSpendCents) return 0;
    return discountCents(
      { kind: appliedPromo.kind, value: appliedPromo.value },
      total,
    );
  }, [appliedPromo, total]);
  // Rental rides on top of what the codes leave, exactly as insertRegistration
  // adds it - codes buy nights of play, not equipment.
  const rentalNights = isDropin ? selectedDates.length : (rentalNightsByPrice[priceId] ?? 0);
  const rentalCents = paddleQuestion ? paddleRentalCents(paddle, rentalNights) : 0;
  const payable = total - promoDiscount + rentalCents;

  const selection = {
    packageLabel: price?.label ?? null,
    packagePerNight: isDropin,
    packageCents: price?.amount_cents ?? 0,
    dates: isDropin
      ? dates
          .filter((d) => selectedDates.includes(d.id))
          .map((d) => ({ date: d.date }))
      : [],
    totalCents: payable,
    appliedCode: isDropin ? appliedCode : null,
    appliedPromo: appliedPromo
      ? { label: appliedPromo.label, discountCents: promoDiscount }
      : null,
  };

  function applyCode() {
    setCodeError(null);
    const typed = codeInput.trim();
    if (!typed) return;
    startCodeTransition(async () => {
      const res = await checkDropinCode(
        typed,
        email,
        { firstName, lastName },
        sessionId,
      );
      if (!res.ok) {
        setAppliedCode(null);
        setCodeError(res.error);
        return;
      }
      // The tournament takes Dink & Dash vouchers only - checked again at submit.
      if (price && !codeFitsPackage(res.kind, packageOf(price))) {
        setAppliedCode(null);
        setCodeError(CODE_PACKAGE_MISMATCH);
        return;
      }
      setAppliedCode({ code: res.code, freeNights: res.freeNights, kind: res.kind });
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
    const next = prices.find((p) => p.id === id);
    // A code is worth drop-in nights and nothing else, so it doesn't follow the
    // player over to a season package - nor an ordinary code over to the
    // tournament, which takes Dink & Dash vouchers only.
    if (next?.kind !== "dropin" || (appliedCode && !codeFitsPackage(appliedCode.kind, packageOf(next)))) {
      setAppliedCode(null);
      setCodeError(null);
    }
    // Nights the new package cannot book drop out of the basket, so switching
    // to the tournament never carries an open-play night over.
    if (next?.kind === "dropin") {
      const allowed = new Set(
        dates.filter((d) => packageCoversNight(packageOf(next), d)).map((d) => d.id),
      );
      setSelectedDates((cur) => cur.filter((d) => allowed.has(d)));
    }
  }

  // A per-night total is meaningless until at least one date is picked,
  // otherwise it reads as a finished $0 price instead of "nothing chosen yet".
  const hasPriceableSelection = !isDropin || selectedDates.length > 0;

  function toggleDate(id: string) {
    setSelectedDates((cur) =>
      cur.includes(id) ? cur.filter((d) => d !== id) : [...cur, id],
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
          setSelectedDates((cur) =>
            cur.filter((d) => !res.fullDateIds.includes(d)),
          );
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
          setSelectedDates((cur) =>
            cur.filter((d) => !res.fullDateIds.includes(d)),
          );
        return;
      }
      heldKeyRef.current = holdKey;
      setHoldExpiresAt(res.expiresAtMs);
    });
  }

  const formRef = useRef<HTMLFormElement>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  function submit(paymentMethod: "stripe" | "etransfer") {
    setError(null);
    setProblems([]);
    // No client-side pre-check for the date of birth here any more. It used to
    // jump the queue and report itself before every other empty box, which is
    // exactly the one-at-a-time behaviour this form is trying to stop; the
    // ordering now lives in validateRegistrationInput alone.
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
        region: region.trim() || null,
        country: country.trim() || null,
        heardAbout: heardAbout || null,
        emergencyName,
        emergencyPhone,
        emergencyRelationship,
        allergies: allergies.trim() || null,
        medicalNotes: medicalNotes.trim() || null,
        dropinCode: isDropin && appliedCode ? appliedCode.code : null,
        promoCode: appliedPromo ? appliedPromo.code : null,
        paddle: paddleQuestion ? paddle : null,
        guardianName: parentContact && !contactsSelf ? guardianName.trim() || null : null,
        contactsSelf: parentContact ? contactsSelf : null,
        gateToken,
        waiverAccepted: waiver,
        paymentMethod,
      }, String(new FormData(formRef.current ?? undefined).get(TURNSTILE_FIELD) ?? ""));
      if (!res.ok) {
        // A token is single-use: a fresh widget for the next attempt.
        setCaptchaKey((k) => k + 1);
        const found = res.problems ?? [];
        setProblems(found);
        // A message about a box nobody can see is a dead end, so anything
        // folded away opens before the message lands. The details card hides
        // most of the form's boxes; the health section hides two more.
        if (found.some((p) => DETAIL_FIELDS.includes(p.field)))
          setDetailsOpen(true);
        if (
          found.some(
            (p) => p.field === "allergies" || p.field === "medicalNotes",
          )
        )
          setHealthOpen(true);
        // Only the bare message when the refusal names no field - a full
        // session, a closed gate, a code already spent.
        setError(found.length > 0 ? null : res.error);
        // Focus the summary rather than the first bad box: it announces how
        // many answers need attention, and every one of them is a link away.
        requestAnimationFrame(() => problemSummary.current?.focus());
        return;
      }
      if (res.mode === "stripe") {
        window.location.href = res.checkoutUrl;
        return;
      }
      router.push(`/register/confirmed/${res.confirmationToken}`);
    });
  }

  /**
   * Where the answers on this form came from, in one sentence used in both
   * places that say it. Ordered the way the values themselves are ranked in
   * `opening`: a booking taken here beats the account, which beats PKLball+'s
   * copy of the same answers. Naming a different source than the one the values
   * came from is worse than naming none.
   */
  const prefillSourceLine =
    people.length > 0
      ? "Filled in from your last booking."
      : savedDefaults
        ? "Filled in from the details on your account."
        : "Filled in from your PKLball+ account.";

  return (
    <div className="lg:grid lg:grid-cols-5 lg:items-start lg:gap-8 xl:gap-12">
      {/* The whole column scrolls, not the panels inside it.
          It sticks beside the form, so on a laptop the booking summary plus an
          open list of players is taller than the screen. One scroller for the
          column means everything in it can be reached by scrolling over it,
          and nothing inside has to fight the page for the wheel.
          `tabIndex` because a scrollable region has to be reachable by keyboard
          as well as by pointer; the label says what it is once you land there.
          Below `lg` this is an ordinary block above the form: the page scrolls,
          and a phone must never have a scrollbox inside a scrolling page. */}
      <aside
        tabIndex={0}
        aria-label="Your booking"
        className="mb-8 lg:order-2 lg:col-span-2 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:mb-0 lg:max-h-[calc(100vh-var(--header-h)-3rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1"
      >
        <BookingSummary court={court} selection={selection} unit={unit} />
        {/* Rendered by the page, not here: who is playing is members-only data
            and this is a client component. Passing the finished panel keeps the
            names on the server side of that line. */}
        {whosPlaying}
      </aside>

      {/* data-clarity-mask: session replay must never capture a player's name,
          email, or phone number. Keep it on any replacement. */}
      <form
        ref={formRef}
        onSubmit={(e) => e.preventDefault()}
        data-clarity-mask="true"
        className="space-y-6 pb-24 lg:order-1 lg:col-span-3 lg:pb-0"
      >
        <SeatHoldBanner
          expiresAtMs={holdExpiresAt}
          onExpired={handleHoldExpired}
          onRecheck={recheckHold}
          rechecking={holdPending}
        />
        {holdError && (
          <p
            aria-live="polite"
            className="rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg font-bold text-brand"
          >
            {holdError}
          </p>
        )}

        {/* Package */}
        <fieldset id="package" tabIndex={-1} className={sectionCls}>
          <legend className="sr-only">1. Choose your package</legend>
          <StepHeading
            number="1"
            title="Choose your package"
            description={`Join for the season, or choose only the ${unit}s that work for you.`}
          />
          <div className="space-y-3">
            {prices.map((p) => (
              <label
                key={p.id}
                className={`relative flex cursor-pointer items-center gap-4 rounded-xl border-2 p-4 text-lg transition duration-200 sm:p-5 ${
                  priceId === p.id
                    ? "border-brand bg-brand-tint/60 shadow-[0_6px_18px_rgb(226_43_43_/_0.14)] ring-2 ring-brand/20"
                    : "border-ink/25 bg-white hover:-translate-y-0.5 hover:border-ink/60 hover:shadow-md"
                }`}
              >
                {priceId === p.id && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2.5 -top-2.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-brand text-lg font-bold leading-none text-white shadow-md"
                  >
                    <Icon name="check" className="h-5 w-5" />
                  </span>
                )}
                <input
                  type="radio"
                  name="package"
                  checked={priceId === p.id}
                  onChange={() => choosePackage(p.id)}
                  className="h-6 w-6 accent-brand"
                />
                <span className="min-w-0 flex-1">
                  <strong className="block leading-tight">{p.label}</strong>
                  {p.window_start && p.window_end && (
                    <span className="mt-1 block text-base text-ink/70">
                      {formatDateLong(p.window_start)} –{" "}
                      {formatDateLong(p.window_end)}
                    </span>
                  )}
                  {/* The campaign, on the option it applies to. The notice above
                    the form says it in full; this is what stops somebody
                    picking a different package without knowing what it costs
                    them. */}
                  {p.offer && (
                    <span className="mt-2 flex items-start gap-1.5 text-base font-bold">
                      <Icon name="spark" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{p.offer}</span>
                    </span>
                  )}
                </span>
                <strong className="shrink-0 text-right text-xl">
                  {/* "Reg $25, on for $15": the regular price struck through.
                      Only ever shown above the real price, which is charged. */}
                  {p.regular_cents != null && p.regular_cents > p.amount_cents && (
                    <span className="block text-base font-normal text-ink/60">
                      <span className="sr-only">Regular price </span>
                      <s>{formatMoney(p.regular_cents)}</s>
                      <span className="sr-only">, now</span>
                    </span>
                  )}
                  {formatMoney(p.amount_cents)}
                  {p.kind === "dropin" ? `/${unit}` : ""}
                  {p.amount_cents > 0 && (
                    <span className="block text-sm font-normal">+tax</span>
                  )}
                </strong>
              </label>
            ))}
          </div>

          {isDropin && (
            <>
              <div className="mt-6">
                <p className={labelCls}>Pick your {unit}(s):</p>
                {/* Keyed by package: the calendar opens on the first month with a
                    night to book, and the tournament's first night may be months
                    after the drop-in's. */}
                <DateCalendar
                  key={priceId}
                  dates={packageDates}
                  selectedIds={selectedDates}
                  onToggle={toggleDate}
                  timeLabel={court.timeLabel}
                />
              </div>

              <div className="mt-6 rounded-xl bg-court/50 p-4 sm:p-5">
                <label htmlFor="dropinCode" className={labelCls}>
                  Have a code? (optional)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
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
                    className="min-h-12 shrink-0 rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold transition hover:bg-ink hover:text-white disabled:border-ink/20 disabled:bg-white disabled:text-ink/30"
                  >
                    {codePending ? "Checking…" : "Apply"}
                  </button>
                </div>
                {appliedCode && (
                  <p
                    aria-live="polite"
                    className="mt-2 text-lg font-bold text-go"
                  >
                    {appliedCode.code} applied - {appliedCode.freeNights} night
                    {appliedCode.freeNights === 1 ? "" : "s"} free.
                  </p>
                )}
                {codeError && (
                  <p
                    aria-live="polite"
                    className="mt-2 text-lg font-bold text-brand"
                  >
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
        <fieldset onFocus={() => setCommitted(true)} className={sectionCls}>
          <legend className="sr-only">2. About you</legend>
          <StepHeading
            number="2"
            title={parentContact ? "Player information" : "About you"}
            description={
              parentContact
                ? "Tell us who is playing, then who we contact about this booking."
                : "Tell us who is playing and how to reach you about this booking."
            }
          />

          {/* Where the answers came from. Said out loud, because a form that
            fills itself in without explanation is unsettling, and because the
            player is the only one who knows whether the phone number is still
            right. Every box below is theirs to change.

            Only while the fields are open. Folded, the summary card below says
            the same thing over the values it is describing, and two boxes
            saying "filled in from..." one above the other said it twice - in
            two different ways, since this one named the account and that one
            named the last booking. */}
          {detailsOpen && (pklDefaults || savedDefaults) && (
            <div className="mb-6 rounded-xl border border-ink/15 bg-court/60 p-5 text-lg">
              <p>
                <strong>{prefillSourceLine}</strong> Please check it over - you
                can change anything here, and what you submit is what we use.
              </p>
            </div>
          )}

          {/* The household picker. One email covers several people - a parent
            enters their own address for each of their kids - so the address
            alone is not the person. Choosing one fills the rest of this
            section from that person's last booking. The health questions
            further down are never filled in: they are asked fresh every time,
            on purpose. */}
          {pickerPeople.length > 0 &&
            (detailsOpen || pickerPeople.length > 1) && (
              <div className="mb-6 rounded-xl border border-ink/15 bg-court/60 p-5">
                <p className={labelCls}>Who is this booking for?</p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {pickerPeople.map((person) => (
                    <button
                      key={person.nameKey}
                      type="button"
                      onClick={() => choosePerson(person)}
                      aria-pressed={bookingFor === person.nameKey}
                      className={`min-h-12 rounded-full border-2 px-5 text-lg font-bold transition ${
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
                    className={`min-h-12 rounded-full border-2 px-5 text-lg font-bold transition ${
                      bookingFor === ""
                        ? "border-brand bg-brand text-white"
                        : "border-ink bg-white hover:bg-brand-tint"
                    }`}
                  >
                    + Someone else
                  </button>
                </div>
                {bookingFor && detailsOpen && (
                  <p aria-live="polite" className="mt-3 text-lg">
                    Filled in from last time. Please check it is still right -
                    you can change anything below.
                  </p>
                )}
              </div>
            )}

          {/* The whole of sections 2 and 3, said back in two lines. A player who
            books a night a month has answered these fifteen questions before,
            and the club's own worry is that registration is already too long.
            The values are all spelled out rather than summarised, because the
            phone number that changed over the summer is exactly what this card
            exists to catch. */}
          {!detailsOpen && (
            <div className="mb-6 rounded-xl border border-ink/15 bg-court/60 p-5">
              <p className={labelCls}>Booking for</p>
              <p className="mt-1 text-lg">{summary.person}</p>
              {summary.emergency && (
                <p className="mt-2 text-lg">
                  <span className="font-bold">In an emergency:</span>{" "}
                  {summary.emergency}
                </p>
              )}
              <p className="mt-3 text-lg">
                {prefillSourceLine} Please check it is still right.
              </p>
              {/* Two ways out of the summary, because they are different
                intentions. A signed-in member booking their own night should
                never have to open the fields at all - but the same member
                booking their partner or their child has to be able to say so
                without hunting through boxes that already hold their own name.
                Someone who has booked here before reaches this through the
                household picker above; someone whose details came from their
                account has no picker yet, and this is their only door. */}
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="min-h-12 rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold transition hover:bg-brand-tint"
                >
                  Change these details
                </button>
                <button
                  type="button"
                  onClick={chooseSomeoneElse}
                  className="min-h-12 rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold transition hover:bg-brand-tint"
                >
                  Booking for someone else
                </button>
              </div>
            </div>
          )}

          {detailsOpen && (
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <div id="field-firstName">
                <label htmlFor="firstName" className={labelCls}>
                  First name
                </label>
                <input
                  id="firstName"
                  className={inputCls}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                  {...problemProps("firstName")}
                />
                {fieldError("firstName")}
              </div>
              <div id="field-lastName">
                <label htmlFor="lastName" className={labelCls}>
                  Last name
                </label>
                <input
                  id="lastName"
                  className={inputCls}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                  {...problemProps("lastName")}
                />
                {fieldError("lastName")}
              </div>
              {!parentContact && contactFields("")}
              {/* The three fields below own their own inputs, so the message sits
              under the whole group rather than on one box of it. */}
              {/* The wrapper is the grid item, so the full-width span has to live on
              it - the fieldset inside asks for `sm:col-span-2` and never got it,
              which squeezed three date boxes into half a row and left them
              hanging below the field beside them. */}
              <div id="field-dob" className="sm:col-span-2">
                <DobField
                  value={dob}
                  onChange={setDob}
                  labelCls={labelCls}
                  inputCls={inputCls}
                />
                {fieldError("dob")}
              </div>
              <div id="field-skillLevel">
                <label htmlFor="skillLevel" className={labelCls}>
                  Skill level
                </label>
                <SkillLevelSelect
                  value={skillLevel}
                  onChange={setSkillLevel}
                  inputCls={inputCls}
                  options={skillOptions}
                />
                {fieldError("skillLevel")}
              </div>
              <div id="field-city">
                <CityField
                  value={city}
                  onChange={(next) => {
                    setCity(next);
                    // Picking "Milton, ON" answers the province too. Typed text
                    // leaves whatever was chosen alone.
                    const picked = regionFromCityLabel(next);
                    if (picked) setRegion(picked);
                  }}
                  labelCls={labelCls}
                  inputCls={inputCls}
                />
                {fieldError("city")}
              </div>
              <div id="field-region">
                <label htmlFor="region" className={labelCls}>
                  Province or state{" "}
                  <span className="font-normal text-ink/70">(optional)</span>
                </label>
                <select
                  id="region"
                  className={inputCls}
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                >
                  <option value="">Prefer not to say</option>
                  {CANADIAN_REGIONS.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                  {region &&
                    !CANADIAN_REGIONS.some(
                      (option) => option.code === region,
                    ) && <option value={region}>{region}</option>}
                </select>
              </div>
              <div id="field-country">
                <label htmlFor="country" className={labelCls}>
                  Country{" "}
                  <span className="font-normal text-ink/70">(optional)</span>
                </label>
                <select
                  id="country"
                  className={inputCls}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                >
                  {COUNTRIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  <option value="Other">Somewhere else</option>
                </select>
              </div>
              <div id="field-heardAbout">
                <label htmlFor="heardAbout" className={labelCls}>
                  How did you hear about us?{" "}
                  <span className="font-normal text-ink/70">(optional)</span>
                </label>
                <select
                  id="heardAbout"
                  className={inputCls}
                  value={heardAbout}
                  onChange={(e) => setHeardAbout(e.target.value)}
                >
                  <option value="">Choose…</option>
                  {HEARD_ABOUT_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                {fieldError("heardAbout")}
              </div>
            </div>
          )}

          {/* Mary, 2026-10-16: on a youth court the contact is a parent unless
            the player is old enough to be reached directly and says so. */}
          {detailsOpen && parentContact && (
            <div className="mt-8 border-t-2 border-ink/15 pt-6">
              <h3 className="font-display text-xl uppercase">
                {contactsSelf ? "Your contact information" : "Parent's information"}
              </h3>
              <p className="mt-2 text-lg">
                For youths age 16 and under, a parent&apos;s information is required for contact
                purposes.
              </p>
              <div id="field-contactsSelf" className="mt-4">
                <label className="flex min-h-12 items-center gap-3 text-lg">
                  <input
                    type="checkbox"
                    className="h-6 w-6"
                    checked={contactsSelf}
                    onChange={(e) => setContactsSelf(e.target.checked)}
                    {...problemProps("contactsSelf")}
                  />
                  I am age 17 or older and wish to be contacted directly
                </label>
                {fieldError("contactsSelf")}
              </div>
              <div className="mt-5 grid gap-x-4 gap-y-5 sm:grid-cols-2">
                {!contactsSelf && (
                  <div id="field-guardianName" className="sm:col-span-2">
                    <label htmlFor="guardianName" className={labelCls}>
                      Parent&apos;s name
                    </label>
                    <input
                      id="guardianName"
                      className={inputCls}
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      autoComplete="name"
                      {...problemProps("guardianName")}
                    />
                    {fieldError("guardianName")}
                  </div>
                )}
                {contactFields(contactsSelf ? "Your " : "Parent's ")}
              </div>
            </div>
          )}
        </fieldset>

        {paddleQuestion && (
          <fieldset className={sectionCls}>
            <legend className={labelCls}>Do you need a paddle?</legend>
            <div className="mt-2 space-y-2">
              {PADDLE_CHOICES.map((c) => (
                <label key={c.id} className="flex min-h-12 items-center gap-3 text-lg">
                  <input
                    type="radio"
                    name="paddle"
                    value={c.id}
                    checked={paddle === c.id}
                    onChange={() => setPaddle(c.id)}
                    className="h-6 w-6"
                  />
                  {c.label}
                </label>
              ))}
            </div>
            {paddle === "rent_online" && (
              <p className="mt-2 text-lg">
                {rentalNights > 0
                  ? `${formatMoney(rentalCents)} for ${rentalNights} night${rentalNights === 1 ? "" : "s"}, added to your total.`
                  : "Pick your nights and the rental is added to your total."}
              </p>
            )}
            {paddle === "buy" && (
              <p className="mt-2 text-lg">The club will email you what paddles it has for sale.</p>
            )}
          </fieldset>
        )}

        {/* Emergency contact */}
        {/* Everyone gives one, not only youth players: the club plays in school
          gyms with no staff on site after hours, and the roster the coach
          carries is the only place this number will ever be looked up. */}
        <fieldset onFocus={() => setCommitted(true)} className={sectionCls}>
          <legend className="sr-only">
            {detailsOpen ? "3. Emergency contact and health" : "3. Health"}
          </legend>
          <StepHeading
            number="3"
            title={detailsOpen ? "Emergency contact & health" : "Health"}
            description="This information stays private and helps our team respond safely if you need support."
          />
          {detailsOpen && (
            <>
              <p className="mb-5 rounded-xl bg-court/50 p-4 text-lg text-ink/70">
                Someone we can reach if you get hurt while you&apos;re playing.
                Please don&apos;t use your own number.
              </p>
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <div id="field-emergencyName">
                  <label htmlFor="emergencyName" className={labelCls}>
                    Contact name
                  </label>
                  <input
                    id="emergencyName"
                    className={inputCls}
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    autoComplete="off"
                    {...problemProps("emergencyName")}
                  />
                  {fieldError("emergencyName")}
                </div>
                <div id="field-emergencyPhone">
                  <label htmlFor="emergencyPhone" className={labelCls}>
                    Contact phone
                  </label>
                  <input
                    id="emergencyPhone"
                    type="tel"
                    className={inputCls}
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    autoComplete="off"
                    {...problemProps("emergencyPhone")}
                  />
                  {fieldError("emergencyPhone")}
                </div>
                <div
                  id="field-emergencyRelationship"
                  className="sm:col-span-2 sm:max-w-xs"
                >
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
                    {...problemProps("emergencyRelationship")}
                  />
                  {fieldError("emergencyRelationship")}
                </div>
              </div>
            </>
          )}

          {/* Health. Two optional questions, not a medical form: the club asked
            for this after a player had a heart attack at a session, and the
            same club's worry is that registration is already too long. Both
            answers go to the coach's roster and nowhere else - never emailed,
            never exported. See 0023_participant_medical.sql. */}
          {/* Folded shut for a returning player, who is here to click and pay and
            has two empty optional boxes in their way. Folded, never filled: the
            answers still start blank every time. */}
          <details
            open={healthOpen}
            onToggle={(e) => setHealthOpen(e.currentTarget.open)}
            className={`group overflow-hidden rounded-xl border border-ink/15 bg-court/40 ${detailsOpen ? "mt-7" : ""}`}
          >
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-3 text-lg font-bold sm:px-5">
              <span>
                Anything the coach should know if you need help on the court?
              </span>
              <Icon
                name="chevron"
                className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="border-t border-ink/15 bg-white px-4 pb-5 pt-4 sm:px-5">
              <p className="mb-4 text-lg text-ink/70">
                Both are optional, and only our staff see them.
              </p>
              <div className="space-y-5">
                <div id="field-allergies">
                  <label htmlFor="allergies" className={labelCls}>
                    Allergies{" "}
                    <span className="font-normal text-ink/70">(optional)</span>
                  </label>
                  <input
                    id="allergies"
                    className={inputCls}
                    value={allergies}
                    maxLength={ALLERGIES_MAX}
                    placeholder="Peanuts, bee stings, penicillin…"
                    onChange={(e) => setAllergies(e.target.value)}
                    autoComplete="off"
                    {...problemProps("allergies")}
                  />
                  {fieldError("allergies")}
                </div>
                <div id="field-medicalNotes">
                  <label htmlFor="medicalNotes" className={labelCls}>
                    Medical conditions or medications{" "}
                    <span className="font-normal text-ink/70">(optional)</span>
                  </label>
                  <textarea
                    id="medicalNotes"
                    className={`${textareaCls} min-h-24`}
                    value={medicalNotes}
                    maxLength={MEDICAL_NOTES_MAX}
                    rows={3}
                    placeholder="Asthma, inhaler in my bag. Heart condition. Diabetic."
                    onChange={(e) => setMedicalNotes(e.target.value)}
                    autoComplete="off"
                    {...problemProps("medicalNotes")}
                  />
                  {fieldError("medicalNotes")}
                </div>
              </div>
            </div>
          </details>
        </fieldset>

        {/* Waiver */}
        <fieldset className={sectionCls}>
          <legend className="sr-only">4. Waiver</legend>
          <StepHeading
            number="4"
            title="Waiver"
            description="Please review the participation and media terms before continuing."
          />
          <p className="mb-4 text-lg leading-relaxed">{WAIVER_SUMMARY}</p>
          <details className="group mb-5 overflow-hidden rounded-xl border border-ink/20 bg-court/40">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-3 text-lg font-bold sm:px-5">
              <span>Read the full waiver & refund policy</span>
              <Icon
                name="chevron"
                className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="space-y-3 border-t border-ink/15 bg-white px-4 pb-5 pt-4 text-base leading-relaxed sm:px-5">
              <p>{WAIVER_TEXT}</p>
              <p>{MEDIA_CONSENT_TEXT}</p>
              <p>{REFUND_POLICY_TEXT}</p>
            </div>
          </details>
          <div id="field-waiver">
            <label className="flex cursor-pointer items-start gap-4 rounded-xl border-2 border-ink/20 bg-court/50 p-4 text-lg transition hover:border-ink/50 sm:p-5">
              <input
                type="checkbox"
                checked={waiver}
                onChange={(e) => setWaiver(e.target.checked)}
                className="mt-1 h-6 w-6 accent-brand"
                {...problemProps("waiver")}
              />
              <span className="font-bold">
                I have read the waiver and media consent, and I agree.
              </span>
            </label>
            {fieldError("waiver")}
          </div>
        </fieldset>

        {/* Payment */}
        <fieldset
          id="payment"
          tabIndex={-1}
          className={`${sectionCls} border-brand/35`}
        >
          <legend className="sr-only">5. Pay and finish</legend>
          <StepHeading
            number="5"
            title="Pay & finish"
            description="Choose your payment method. We will email your confirmation immediately."
          />
          {/* Promo codes apply to any package, so this sits outside the drop-in
            branch that holds the free-nights code box. */}
          <div className="mb-6 rounded-xl bg-court/50 p-4 sm:p-5">
            <label htmlFor="promoCode" className={labelCls}>
              Promo code? (optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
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
                disabled={
                  promoPending || !promoInput.trim() || !hasPriceableSelection
                }
                aria-label="Apply promo code"
                className="min-h-12 shrink-0 rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold transition hover:bg-ink hover:text-white disabled:border-ink/20 disabled:bg-white disabled:text-ink/30"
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
              <p
                aria-live="polite"
                className="mt-2 text-lg font-bold text-brand"
              >
                {promoError}
              </p>
            )}
          </div>

          <p className="mb-6 rounded-xl bg-ink px-5 py-4 text-xl text-white sm:text-2xl">
            {hasPriceableSelection ? (
              <>
                Total:{" "}
                <strong>
                  {formatMoney(payable)}
                  {payable > 0 ? " +tax" : ""}
                </strong>
              </>
            ) : (
              `Pick your ${unit}(s) above to see the total.`
            )}
          </p>
          {/* Every unanswered question at once, each one a link to the box it
            belongs to. The player pressed a button down here, so the list is
            here rather than at the top of a form seven screens long - and it
            takes focus, so a screen reader announces the count instead of
            leaving the message sitting silently in a distant fieldset. */}
          {problems.length > 0 && (
            <div
              ref={problemSummary}
              tabIndex={-1}
              role="alert"
              className="mb-6 rounded-xl border-2 border-brand bg-brand-tint/40 p-5"
            >
              <p className="text-lg font-bold text-brand">
                {problems.length === 1
                  ? "Please check one answer below."
                  : `Please check ${problems.length} answers below.`}
              </p>
              <ul className="mt-3 space-y-2">
                {problems.map((p) => (
                  <li key={p.field} className="text-lg">
                    <a
                      href={FIELD_ANCHORS[p.field].href}
                      className="font-bold underline"
                    >
                      {FIELD_ANCHORS[p.field].label}
                    </a>
                    {" - "}
                    {p.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-xl border-2 border-brand bg-brand-tint/40 p-4 text-lg font-bold text-brand"
            >
              {error}
            </p>
          )}
          <div className="mb-4">
            <Turnstile key={captchaKey} />
          </div>
          {hasPriceableSelection && payable === 0 ? (
            <Button
              size="lg"
              disabled={pending}
              onClick={() => submit("etransfer")}
            >
              {pending ? "One moment…" : "Register for free"}
            </Button>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  size="lg"
                  disabled={pending}
                  onClick={() => submit("etransfer")}
                >
                  {pending ? "One moment…" : "Pay by Interac e-Transfer"}
                </Button>
                <Button
                  size="lg"
                  disabled={pending}
                  onClick={() => submit("stripe")}
                >
                  {pending ? "One moment…" : "Pay by card"}
                </Button>
              </div>
              <p className="mt-4 text-lg text-ink/70">
                E-transfer instructions arrive by email right after you
                register.
              </p>
              {/* Card networks require the surcharge to be disclosed before the
                player commits, not on the Stripe page after. */}
              <p className="mt-2 text-lg text-ink/70">
                {formatCardFeeNote(payable)}
              </p>
            </>
          )}
        </fieldset>
      </form>

      {price && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t-2 border-ink bg-white/95 p-3 shadow-[0_-8px_30px_rgb(16_35_63_/_0.15)] backdrop-blur lg:hidden">
          <p className="text-lg font-bold">
            {hasPriceableSelection
              ? `Total: ${formatMoney(payable)}${payable > 0 ? " +tax" : ""}`
              : `Pick your ${unit}(s) to see the total.`}
          </p>
          <a
            href="#payment"
            className="inline-flex min-h-12 items-center rounded-xl border-2 border-ink bg-brand px-5 text-lg font-bold text-white shadow-sm"
          >
            {payable === 0 ? "Continue to registration" : "Continue to payment"}
          </a>
        </div>
      )}
    </div>
  );
}
