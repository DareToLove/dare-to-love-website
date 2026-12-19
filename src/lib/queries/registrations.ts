import "server-only";
import { q, one, exec, getMysql } from "@/lib/db/mysql";
import { computeSpotsByDate } from "@/lib/capacity";
import { placeFor } from "@/lib/region";
import { computeAmountCents } from "@/lib/pricing";
import { newEtransferRef } from "@/lib/reference-code";
import { isConfirmationToken, newConfirmationToken } from "@/lib/confirmation-token";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { bracketFromDob } from "@/lib/dob";
import { normalizeCode } from "@/lib/dropin-code";
import { isBookableBy } from "@/lib/session-date-status";
import { discountCents, type PromoCode } from "@/lib/promo-code";
import {
  recordPromoRedemption,
  releasePromoForRegistration,
  releasePromoUse,
  reservePromoUse,
  resolvePromoCode,
} from "@/lib/queries/promo-codes";
import {
  getRedemptionForRegistration,
  recordRedemption,
  releaseCodeUse,
  releaseRedemptionForRegistration,
  reserveCodeUse,
  resolveDropinCode,
} from "@/lib/queries/dropin-codes";
import { formatTime } from "@/lib/queries/locations";
import { codesForRegistration, grantPromoCodes, purchasedKindFor } from "@/lib/queries/promotions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";
import { registrationBlock } from "@/lib/sanctions";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import { heldByDate, releaseHold } from "@/lib/queries/holds";
import { isPickleballSession, paddleForRegistration } from "@/lib/queries/paddles";
import { isOfferedPaddleChoice, paddleNote, type PaddleChoice } from "@/lib/paddle";
import { NOT_A_DINK_AND_DASH_NIGHT, codeNightValueCents, packageCoversNight } from "@/lib/dink-and-dash";
import { ordinaryDropinCents } from "@/lib/queries/dink-and-dash";
import type {
  DropinCode,
  PaymentMethod,
  PriceOption,
  PriceKind,
  Registration,
  RegistrationStatus,
} from "@/lib/db/types";
import type { RegistrationInput } from "@/lib/registration-validate";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  adminNewRegistrationHtml,
  confirmationHtml,
  etransferInstructionsHtml,
  type SessionSummary,
} from "@/lib/email/templates";

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

// Every read of a registration row aliased back to the app's snake_case shape.
const REG_COLS = `CAST(id AS CHAR) AS id,
  CAST(sessionId AS CHAR) AS session_id,
  CAST(priceOptionId AS CHAR) AS price_option_id,
  firstName AS first_name, lastName AS last_name, email, phone,
  DATE_FORMAT(dob, '%Y-%m-%d') AS dob,
  ageBracket AS age_bracket, skillLevel AS skill_level,
  amountCents AS amount_cents, paymentMethod AS payment_method, status,
  stripeCheckoutId AS stripe_checkout_id, etransferRef AS etransfer_ref,
  heardAbout AS heard_about, city, region, country, postalCode AS postal_code,
  waiverAcceptedAt AS waiver_accepted_at,
  createdAt AS created_at`;

export async function getRegistrationById(id: string): Promise<Registration | null> {
  return one<Registration>(`SELECT ${REG_COLS} FROM dtl_registrations WHERE id = ?`, [id]);
}

/**
 * Receipt lookup by an unguessable bearer token. This intentionally has no
 * numeric-ID fallback: legacy enumerable URLs must fail closed.
 */
export async function getRegistrationByConfirmationToken(
  token: string
): Promise<Registration | null> {
  if (!isConfirmationToken(token)) return null;
  return one<Registration>(
    `SELECT ${REG_COLS} FROM dtl_registrations WHERE confirmationToken = ?`,
    [token]
  );
}

/**
 * Records a waiver and media consent acceptance against one registration.
 *
 * Guarded on the column being NULL, so a second submission - a double click, or
 * a link opened twice - cannot rewrite the date on an acceptance the club
 * already holds. Returns false when there was nothing to accept, which the page
 * reads as "you have already done this" rather than as an error.
 */
export async function acceptWaiverByToken(token: string): Promise<boolean> {
  if (!isConfirmationToken(token)) return false;
  const res = await exec(
    `UPDATE dtl_registrations SET waiverAcceptedAt = NOW()
      WHERE confirmationToken = ? AND waiverAcceptedAt IS NULL AND status <> 'cancelled'`,
    [token]
  );
  return res.affectedRows > 0;
}

export interface ConsentOutstanding {
  id: string;
  confirmation_token: string;
  first_name: string;
  email: string;
  location_name: string;
  /** When they were last emailed the request, or null if never. */
  consent_requested_at: string | null;
}

/**
 * Everybody registered to play who has no consent on file.
 *
 * Cancelled bookings are left out: chasing a consent for a booking nobody is
 * coming to is a nuisance email for no reason.
 */
export async function registrationsMissingConsent(limit = 500): Promise<ConsentOutstanding[]> {
  return q<ConsentOutstanding>(
    `SELECT CAST(r.id AS CHAR) AS id, r.confirmationToken AS confirmation_token,
            r.firstName AS first_name, r.email, l.name AS location_name,
            DATE_FORMAT(r.consentRequestedAt, '%Y-%m-%d %H:%i') AS consent_requested_at
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE r.waiverAcceptedAt IS NULL AND r.status <> 'cancelled'
      ORDER BY r.consentRequestedAt IS NOT NULL, r.consentRequestedAt, r.createdAt
      LIMIT ?`,
    [limit]
  );
}

/** How many people still owe a consent, and how many have never been asked. */
export async function consentOutstandingCounts(): Promise<{ total: number; never_asked: number }> {
  const row = await one<{ total: number; never_asked: number }>(
    `SELECT COUNT(*) AS total,
            SUM(consentRequestedAt IS NULL) AS never_asked
       FROM dtl_registrations
      WHERE waiverAcceptedAt IS NULL AND status <> 'cancelled'`
  );
  return { total: Number(row?.total ?? 0), never_asked: Number(row?.never_asked ?? 0) };
}

/** Stamps the moment the consent request was emailed, so a re-run continues. */
export async function markConsentRequested(registrationId: string): Promise<void> {
  await exec(`UPDATE dtl_registrations SET consentRequestedAt = NOW() WHERE id = ?`, [
    registrationId,
  ]);
}

export interface InsertOptions {
  method: PaymentMethod;
  status: RegistrationStatus;
  /**
   * Whether this registrant genuinely accepted the waiver and media consent.
   *
   * `input.waiverAccepted` cannot answer this: validation refuses a
   * registration without it, so every caller has to pass true whether or not
   * anyone ever saw the waiver, and the CSV importer did exactly that. This is
   * the honest answer, and it is required rather than defaulted - a consent
   * record that defaults to "yes" is the bug this replaces.
   *
   * True writes an acceptance timestamp. False leaves it NULL, and the admin
   * registrations list can then find everyone who still owes one.
   */
  waiverOnFile: boolean;
  /**
   * The seat hold this booking is cashing in, when there is one. Admin and
   * import entry have none and are checked against whatever is genuinely free.
   */
  holdToken?: string | null;
  /**
   * True when a member of staff is entering this booking, not the public form.
   *
   * A ban stops a public registration; it must never stop the club putting
   * somebody on a court deliberately. Explicit rather than inferred from
   * `method: "manual"`, so a future manual path that is genuinely public cannot
   * pick up an exemption nobody meant to give it.
   */
  staffEntry?: boolean;
  /**
   * True when this booking came through a private group's gate, already proved
   * in the action that called here. Nights the club marked `full` are bookable
   * for those bookings, because on a group's court `full` means "closed to the
   * public" and the group is not the public. Real capacity still applies.
   *
   * Never set from anything a browser sent: the caller works it out from the
   * token check, and defaulting to false keeps every other path exactly as it
   * was.
   */
  throughGate?: boolean;
}

export interface InsertResult {
  ok: true;
  registration: Registration;
  confirmationToken: string;
  amountCents: number;
  /** Set when a drop-in code was redeemed on this registration. */
  redeemedCode: { code: string; freeNights: number } | null;
  /** Set when a promo code was redeemed on this registration. */
  redeemedPromo: { code: string; discountCents: number } | null;
  /** The part of amountCents that is paddle rental paid online. 0 when none. */
  paddleRentalCents: number;
}
export interface InsertError {
  ok: false;
  error: string;
}

/**
 * Validated insert with capacity enforcement. Shared by the public
 * registration action and admin manual/import entry.
 */
export async function insertRegistration(
  input: RegistrationInput,
  opts: InsertOptions
): Promise<InsertResult | InsertError> {
  const priceOption = await one<PriceOption>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, kind, label,
            amountCents AS amount_cents, windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end, dinkAndDash AS dink_and_dash
       FROM dtl_price_options WHERE id = ? AND sessionId = ?`,
    [input.priceOptionId, input.sessionId]
  );
  if (!priceOption) return { ok: false, error: "That package is no longer available." };
  // MySQL hands TINYINT(1) back as 0/1.
  priceOption.dink_and_dash = Boolean(priceOption.dink_and_dash);

  // Before anything is reserved or written. A banned member is refused here
  // rather than at the form, because this is the one function every booking
  // path routes through - the public form, the importer and admin entry - so a
  // ban cannot be walked around by reaching a different one.
  const block = registrationBlock(await sanctionsForEmail(input.email), {
    staffEntry: opts.staffEntry ?? false,
  });
  if (block) return { ok: false, error: block };

  const today = todayToronto();

  // Codes only ever apply to drop-in nights, so one typed against a season
  // package is rejected rather than silently ignored.
  const typedCode = normalizeCode(input.dropinCode ?? "");
  let code: DropinCode | null = null;
  // What each free night of the code is worth here; null = the whole night.
  let freeNightValue: number | null = null;
  if (typedCode) {
    if (priceOption.kind !== "dropin")
      return { ok: false, error: "Codes only work on the drop-in package." };
    // The name goes with the address: a code reserved for new players is
    // checked against both, and this is the moment both are known.
    const resolved = await resolveDropinCode(
      typedCode,
      today,
      input.email,
      { firstName: input.firstName, lastName: input.lastName },
      input.sessionId
    );
    if (!resolved.ok) return resolved;
    code = resolved.code;
    // An ordinary code on the tournament takes an ordinary night's price off
    // rather than the whole tournament fee.
    const ordinary = priceOption.dink_and_dash ? await ordinaryDropinCents(input.sessionId) : null;
    freeNightValue = codeNightValueCents(
      code.kind,
      { kind: priceOption.kind, dink_and_dash: priceOption.dink_and_dash },
      ordinary
    );
  }

  let amountCents: number;
  try {
    amountCents = computeAmountCents(
      priceOption,
      input.selectedDateIds.length,
      code?.free_nights ?? 0,
      freeNightValue
    );
  } catch {
    return { ok: false, error: "Please pick at least one date for drop-in." };
  }

  // A promo code applies to whatever is left after free nights, so the two kinds
  // of code stack in the player's favour rather than cancelling each other.
  const typedPromo = normalizeCode(input.promoCode ?? "");
  let promo: PromoCode | null = null;
  let promoDiscount = 0;
  if (typedPromo) {
    const programRow = await one<{ program_id: string }>(
      `SELECT CAST(programId AS CHAR) AS program_id FROM dtl_sessions WHERE id = ?`,
      [input.sessionId]
    );
    const resolved = await resolvePromoCode(
      typedPromo,
      today,
      amountCents,
      programRow?.program_id ?? null
    );
    if (!resolved.ok) return resolved;
    promo = resolved.promo;
    promoDiscount = discountCents(promo, amountCents);
    amountCents -= promoDiscount;
  }

  // The paddle answer. Pickleball only - a basketball or camp form never asks,
  // and a crafted answer there is ignored. Rental is no longer offered
  // (2026-12-14), so a rent answer is treated as "own" rather than charged or
  // promised; nothing a new booking can say adds to its total.
  const paddle: PaddleChoice =
    isOfferedPaddleChoice(input.paddle) && (await isPickleballSession(input.sessionId)) ? input.paddle : "own";
  const paddleNights = 0;
  const rentalCents = 0;

  // Capacity check on the dates this registration would occupy.
  const session = await one<{ capacity: number | null; default_capacity: number }>(
    `SELECT s.capacity, l.defaultCapacity AS default_capacity
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.id = ?`,
    [input.sessionId]
  );
  if (!session) return { ok: false, error: "That program was not found." };
  const capacity: number = session.capacity ?? session.default_capacity;

  let checkDateIds: string[] = [];
  if (priceOption.kind === "dropin") {
    checkDateIds = input.selectedDateIds;
  } else {
    // Season/session occupies the next upcoming date, representative capacity check.
    // A gated booking counts a night marked full as a candidate, or a group whose
    // court is closed to the public would find no date to check against at all.
    const bookableStatuses = opts.throughGate ? ["available", "full"] : ["available"];
    const next = await one<{ id: string }>(
      `SELECT CAST(id AS CHAR) AS id FROM dtl_session_dates
        WHERE sessionId = ? AND status IN (${bookableStatuses.map(() => "?").join(",")})
          AND playDate >= ?
        ORDER BY playDate LIMIT 1`,
      [input.sessionId, ...bookableStatuses, today]
    );
    checkDateIds = next ? [next.id] : [];
  }

  if (checkDateIds.length > 0) {
    const placeholders = checkDateIds.map(() => "?").join(",");
    const dateRows = await q<{
      id: string;
      play_date: string;
      status: string;
      dink_and_dash: number;
    }>(
      // Constrained to this session and to nights still to come. The date ids
      // arrive from a public server action, and without these two clauses a
      // crafted list could book another session's nights, or nights already
      // played: the capacity check would pass trivially and the registration
      // would land on no roster anyone reads.
      `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status,
              isDinkAndDash AS dink_and_dash
         FROM dtl_session_dates
        WHERE id IN (${placeholders}) AND sessionId = ? AND playDate >= ?`,
      [...checkDateIds, input.sessionId, today]
    );
    if (
      dateRows.some((d) => !isBookableBy(d.status, Boolean(opts.throughGate))) ||
      dateRows.length !== checkDateIds.length
    )
      return { ok: false, error: "One of your chosen dates is no longer available." };

    // The tournament package books Dink & Dash nights only; the ordinary
    // drop-in books any night. The form shows the same rule; this enforces it.
    const pkg = { kind: priceOption.kind, dink_and_dash: Boolean(priceOption.dink_and_dash) };
    if (!dateRows.every((d) => packageCoversNight(pkg, { dinkAndDash: Boolean(d.dink_and_dash) })))
      return { ok: false, error: NOT_A_DINK_AND_DASH_NIGHT };

    // A Dink & Dash voucher buys a tournament entry, not a night of open play.
    // Checked here rather than in describeCodeError because it needs the dates.
    if (code?.kind === "dink_and_dash" && !dateRows.every((d) => d.dink_and_dash)) {
      return {
        ok: false,
        error: "That voucher is for a Dink & Dash night. Please pick one of those dates.",
      };
    }

    const regs = await loadCapacityRegs([input.sessionId]);
    // Other people's live holds occupy spots here exactly as registrations do.
    // This registrant's own hold is excluded, or they would be blocked by the
    // very spot being held for them - and if it has already expired, they simply
    // take their chances against whatever is left, which is the point of the
    // expiry. Nobody is turned away while the night still has room.
    const held = await heldByDate([input.sessionId], opts.holdToken ?? null);
    const spots = computeSpotsByDate(
      capacity,
      regs,
      dateRows.map((d) => ({ id: d.id, play_date: d.play_date })),
      held
    );
    for (const d of dateRows) {
      if ((spots.get(d.id) ?? 0) < 1)
        return { ok: false, error: "That date just filled up. Please pick another." };
    }
  }

  // Nothing left to pay means nothing left to chase: a fully discounted or free
  // package is booked as paid rather than sending someone an e-transfer for $0.
  const method: PaymentMethod = amountCents === 0 ? "manual" : opts.method;
  const status: RegistrationStatus = amountCents === 0 ? "paid" : opts.status;

  // Take the uses before writing the registration, so two people racing for the
  // last one can't both get it. Released again if anything below fails.
  if (code && !(await reserveCodeUse(code.id)))
    return { ok: false, error: "That code has been fully used." };
  if (promo && !(await reservePromoUse(promo.id))) {
    if (code) await releaseCodeUse(code.id);
    return { ok: false, error: "That promo code has been fully used." };
  }

  const dob = input.dob?.trim() || null;
  const ageBracket = (dob ? bracketFromDob(dob, today) : null) ?? input.ageBracket ?? "18-49";
  const etransferRef = method === "etransfer" ? newEtransferRef() : null;
  const confirmationToken = newConfirmationToken();

  // Rolled back by hand if a later step fails: a half-written registration
  // would hold a spot, show up in the admin list, and be charged for nothing.
  // Province and country, defaulted from the city when it was picked from the
  // suggestion list ("Milton, ON"). See src/lib/region.ts.
  const place = placeFor({
    city: input.city ?? "",
    region: input.region ?? "",
    country: input.country ?? "",
  });

  let insertedId: string | null = null;

  try {
    const res = await exec(
      `INSERT INTO dtl_registrations
         (confirmationToken, sessionId, priceOptionId, packageLabel, firstName, lastName, email, phone, dob, ageBracket,
          skillLevel, amountCents, paymentMethod, status, etransferRef, heardAbout, city, region,
          country, waiverAcceptedAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        confirmationToken,
        input.sessionId,
        input.priceOptionId,
        // The name as sold, so renaming the package later leaves this booking be.
        priceOption.label,
        input.firstName.trim(),
        input.lastName.trim(),
        input.email.trim().toLowerCase(),
        input.phone.trim(),
        dob,
        ageBracket,
        input.skillLevel,
        amountCents,
        method,
        status,
        etransferRef,
        input.heardAbout ?? "",
        (input.city ?? "").trim(),
        place.region,
        place.country,
        opts.waiverOnFile ? new Date() : null,
      ]
    );
    insertedId = String(res.insertId);
    const reg = await getRegistrationById(insertedId);
    if (!reg) throw new Error("registration row vanished after insert");

    if (priceOption.kind === "dropin" && input.selectedDateIds.length) {
      await getMysql().query(
        `INSERT INTO dtl_registration_dates (registrationId, sessionDateId) VALUES ?`,
        [input.selectedDateIds.map((id) => [Number(reg.id), Number(id)])]
      );
    }
    // Written in the same try as the registration, so the hand-rolled rollback
    // below takes it with them if a later step throws. Skipped entirely when the
    // caller had nothing to give - admin phone entry and the CSV importer both
    // land here - rather than writing a row of empty strings that would read on
    // the roster as a contact who exists and cannot be reached.
    const emergencyName = (input.emergencyName ?? "").trim();
    const emergencyPhone = (input.emergencyPhone ?? "").trim();
    const allergies = (input.allergies ?? "").trim();
    const medicalNotes = (input.medicalNotes ?? "").trim();
    // A contact needs both halves to be worth storing - a name with no number
    // cannot be dialled. Health answers stand on their own, so somebody who
    // declares an allergy and skips the contact still gets a row;
    // formatEmergencyContact() renders the empty contact as "Not on file".
    const hasContact = Boolean(emergencyName && emergencyPhone);
    // A youth court's parent. Dropped when the player ticked "contact me
    // directly", so a name typed and then un-needed is not kept.
    const guardianName = input.contactsSelf ? "" : (input.guardianName ?? "").trim();
    if (hasContact || allergies || medicalNotes || guardianName) {
      await exec(
        `INSERT INTO dtl_participant_details
           (registrationId, emergencyName, emergencyPhone, emergencyRelationship,
            allergies, medicalNotes, guardianName)
         VALUES (?,?,?,?,?,?,?)`,
        [
          reg.id,
          hasContact ? emergencyName : "",
          hasContact ? emergencyPhone : "",
          hasContact ? (input.emergencyRelationship ?? "").trim() : "",
          allergies || null,
          medicalNotes || null,
          guardianName || null,
        ]
      );
    }

    if (paddle !== "own") {
      await exec(
        `INSERT INTO dtl_registration_paddles (registrationId, choice, nights, rentalCents) VALUES (?,?,?,?)`,
        [reg.id, paddle, paddleNights, rentalCents]
      );
    }

    if (code) await recordRedemption(code.id, reg.id, code.free_nights);
    if (promo) await recordPromoRedemption(promo.id, reg.id, promoDiscount);

    // A booking born paid - a $0 package, a promo that covered the whole
    // price, staff ticking "paid" on phone entry - never passes through
    // markRegistrationPaid(), so it earns its bundle codes here, before the
    // caller sends the confirmation that prints them. Found the hard way: the
    // April pre-registrants redeemed their $250-off codes and got a
    // confirmation with no gift codes in it. Never throws.
    if (status === "paid") {
      await grantPromoCodes({
        registrationId: reg.id,
        email: reg.email,
        purchasedKind: priceOption.kind,
        today,
      });
    }

    // The registration row now occupies the spot the hold was standing in for,
    // so the hold has done its job. Left in place it would double-count against
    // capacity until it expired.
    if (opts.holdToken) {
      try {
        await releaseHold(opts.holdToken);
      } catch (e) {
        // Worst case it lingers for a few minutes and then expires on its own.
        console.error("releasing seat hold after registration failed", e);
      }
    }

    return {
      ok: true,
      registration: reg,
      confirmationToken,
      amountCents,
      redeemedCode: code ? { code: code.code, freeNights: code.free_nights } : null,
      redeemedPromo: promo ? { code: promo.code, discountCents: promoDiscount } : null,
      paddleRentalCents: rentalCents,
    };
  } catch (e) {
    console.error("registration insert failed", e);
    if (insertedId) {
      // Dates, redemptions and participant details cascade with the row.
      try {
        await exec(`DELETE FROM dtl_registrations WHERE id = ?`, [insertedId]);
      } catch (cleanup) {
        console.error("registration rollback failed", insertedId, cleanup);
      }
    }
    if (code) await releaseCodeUse(code.id);
    if (promo) await releasePromoUse(promo.id);
    return { ok: false, error: "Something went wrong saving your registration. Please try again." };
  }
}

export async function sessionSummaryFor(
  registration: Registration
): Promise<SessionSummary | null> {
  const s = await one<{
    weekday: number;
    start_time: string;
    end_time: string;
    name: string;
    address: string;
    entry_notes: string;
    program_slug: string;
    program_name: string;
  }>(
    `SELECT s.weekday, s.startTime AS start_time, s.endTime AS end_time,
            l.name, l.address, l.entryNotes AS entry_notes,
            p.slug AS program_slug, p.name AS program_name
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE s.id = ?`,
    [registration.session_id]
  );
  if (!s) return null;
  const po = await one<{ label: string }>(
    `SELECT COALESCE(r.packageLabel, po.label) AS label
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
      WHERE r.id = ?`,
    [registration.id]
  );
  // The nights a drop-in bought, so the email says which night they are
  // coming (Lillian, 2026-09-30: "I received notification but there is no
  // date"). Empty for a season or session, which covers its whole window.
  const nights = await q<{ play_date: string }>(
    `SELECT d.playDate AS play_date FROM dtl_registration_dates rd
       JOIN dtl_session_dates d ON d.id = rd.sessionDateId
      WHERE rd.registrationId = ? ORDER BY d.playDate`,
    [registration.id]
  );
  const paddle = await paddleForRegistration(registration.id);
  return {
    locationName: s.name,
    programSlug: s.program_slug,
    programName: s.program_name,
    address: `${s.address}`,
    entryNotes: s.entry_notes,
    dayLabel: DAY_LABELS[s.weekday],
    timeLabel: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
    packageLabel: po?.label ?? "",
    nights: nights.map((n) => formatDateLong(n.play_date)),
    paddleLine: paddle ? paddleNote(paddle.choice, paddle.rental_cents) : null,
  };
}

/**
 * The code line for the confirmation email. An ordinary code on the Dink &
 * Dash tournament took a dollar amount off, not a whole night, and the email
 * says so - "1 night free" on a booking that still cost $15 reads as an error.
 */
async function describeRedemption(
  registration: Registration,
  redemption: { code: string; kind: string; nights_free: number },
  nightCount: number
): Promise<{ code: string; nightsFree: number; offCents: number | null }> {
  const plain = { code: redemption.code, nightsFree: redemption.nights_free, offCents: null };
  const po = await one<{ kind: PriceKind; amount_cents: number; dink_and_dash: number }>(
    `SELECT kind, amountCents AS amount_cents, dinkAndDash AS dink_and_dash
       FROM dtl_price_options WHERE id = ?`,
    [registration.price_option_id]
  );
  if (!po || !po.dink_and_dash) return plain;
  const value = codeNightValueCents(
    redemption.kind,
    { kind: po.kind, dink_and_dash: true },
    await ordinaryDropinCents(registration.session_id)
  );
  if (value === null) return plain;
  const nights = Math.min(Math.max(0, redemption.nights_free), nightCount);
  return { ...plain, offCents: nights * Math.min(value, po.amount_cents) };
}

/** Fire the right emails for a registration in its current status. */
export async function sendRegistrationEmails(
  registration: Registration,
  { notifyAdmin = true }: { notifyAdmin?: boolean } = {}
): Promise<void> {
  const summary = await sessionSummaryFor(registration);
  if (!summary) return;

  const redemption = await getRedemptionForRegistration(registration.id);
  const redeemed = redemption ? await describeRedemption(registration, redemption, summary.nights?.length ?? redemption.nights_free) : null;

  if (registration.status === "paid") {
    // The codes this purchase earned, if any. Fetched here rather than passed
    // in because every caller of this function would otherwise have to know
    // about campaigns; a booking that earned none gets an empty list and the
    // email is unchanged. Never fatal - the confirmation matters more than the
    // block inside it.
    const giftCodes = await codesForRegistration(registration.id).catch((error) => {
      console.warn("gift codes unavailable for confirmation", registration.id, String(error));
      return [];
    });
    await sendEmail(
      registration.email,
      `You're registered: ${summary.locationName}`,
      confirmationHtml(registration, summary, redeemed, undefined, giftCodes)
    );
  } else if (registration.payment_method === "etransfer") {
    await sendEmail(
      registration.email,
      `Almost done: send your e-transfer (${registration.etransfer_ref})`,
      etransferInstructionsHtml(registration, summary, redeemed)
    );
  }

  // A resend is for the player, not the office: staff already heard about this
  // booking when it was taken, and a second "New registration" would read as a
  // second booking.
  const admin = notifyAdmin ? adminNotifyEmail() : null;
  if (admin) {
    const countRow = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_registrations WHERE sessionId = ? AND status <> 'cancelled'`,
      [registration.session_id]
    );
    const cap = await one<{ capacity: number | null; default_capacity: number }>(
      `SELECT s.capacity, l.defaultCapacity AS default_capacity
         FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId WHERE s.id = ?`,
      [registration.session_id]
    );
    const capacity = cap?.capacity ?? cap?.default_capacity ?? 0;
    await sendEmail(
      admin,
      `New registration: ${summary.locationName} (${registration.first_name} ${registration.last_name})`,
      adminNewRegistrationHtml(registration, summary, countRow?.c ?? 0, capacity)
    );
  }
}

/**
 * Records that a registrant has now accepted the waiver and media consent.
 *
 * Until this existed the column was written in exactly one place - the INSERT
 * in insertRegistration - so a row that started life without an acceptance
 * could never gain one. That made the "no waiver on file" count on the admin
 * list permanent by construction: the whole CSV-imported roster sat in it, the
 * banner could not be cleared by any action in the product, and staff learn
 * fast to ignore a compliance warning that never goes away.
 *
 * The acceptance itself happens off the site - Lillian emails the terms and
 * the member replies, or signs at the door - so this is staff attesting that it
 * happened, and the caller logs who attested.
 *
 * Deliberately `AND waiverAcceptedAt IS NULL`: the first acceptance is the
 * truthful one and a second click must not quietly restamp it with today's
 * date. Returns false when there was nothing to change, so the caller can say
 * so rather than claiming a record it did not write.
 */
export async function recordWaiverAcceptance(registrationId: string): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_registrations
        SET waiverAcceptedAt = UTC_TIMESTAMP()
      WHERE id = ? AND waiverAcceptedAt IS NULL`,
    [registrationId]
  );
  return (res.affectedRows ?? 0) > 0;
}

/**
 * Move a pending registration to paid and send its confirmation.
 *
 * The `status = 'pending_payment'` guard is what makes this safe to call more
 * than once for the same money: Stripe retries a webhook for three days, the
 * confirmation page reconciles the same checkout on every load, and staff may
 * press "Mark paid" beside either. Only the call that actually changed a row
 * sends the email, so nobody gets three of them.
 *
 * Returns true when this call is the one that marked it paid.
 */
export async function markRegistrationPaid(registrationId: string): Promise<boolean> {
  // Not `status <> 'paid'`: a cancelled booking must stay cancelled, or a late
  // webhook redelivery would quietly put a refunded player back on the roster.
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'paid'
      WHERE id = ? AND status = 'pending_payment'`,
    [registrationId]
  );
  if (res.affectedRows === 0) return false;

  const reg = await getRegistrationById(registrationId);
  if (!reg) return true;

  // A bundle purchase may earn the buyer codes to hand out. Here rather than in
  // the Stripe webhook because this is the one place a booking becomes paid -
  // the webhook, the confirmation page reconciling the same checkout, and a
  // staff "Mark paid" all arrive through it. grantPromoCodes() retries its
  // atomic write and never throws because the money is in either way.
  const kind = await purchasedKindFor(reg.price_option_id);
  if (kind) {
    await grantPromoCodes({
      registrationId,
      email: reg.email,
      purchasedKind: kind,
      today: todayToronto(),
    });
  }

  try {
    await sendRegistrationEmails(reg);
  } catch (e) {
    // The money is in and the row says paid. Throwing here would have Stripe
    // retry a payment that already succeeded, so the email is logged and lost.
    console.error("paid-confirmation email failed", registrationId, e);
  }
  return true;
}

/**
 * Cancels a booking and hands back any code use it was holding. The one place
 * a registration becomes cancelled by hand - staff's Cancel button and a card
 * checkout that failed to open both come through here, so neither can leave a
 * promo or drop-in use burned on a booking nobody is playing.
 *
 * Returns true when this call is the one that cancelled it.
 */
export async function cancelRegistrationById(registrationId: string): Promise<boolean> {
  const res = await exec(`UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ? AND status <> 'cancelled'`, [
    registrationId,
  ]);
  if (res.affectedRows === 0) return false;
  await releaseRedemptionForRegistration(registrationId);
  await releasePromoForRegistration(registrationId);
  return true;
}

/**
 * Whether this person already holds a live booking for the same nights on this
 * session: the public form's guard against a second submit (Gerard,
 * 2026-09-16: once on this site and again through PKLball+).
 *
 * Keyed on the address and the participant's name, never the address alone,
 * because a parent books each child under one email. A season or session
 * booking covers every night, so it clashes with anything; a drop-in clashes
 * only with a season booking or a drop-in on one of the same nights. Card
 * bookings still waiting on Stripe are ignored, or someone who backed out of
 * the card page could never try again.
 */
export async function isDuplicateBooking(
  input: Pick<RegistrationInput, "sessionId" | "email" | "firstName" | "lastName" | "selectedDateIds">,
  kind: string
): Promise<boolean> {
  const dateIds = kind === "dropin" ? input.selectedDateIds : [];
  const overlap = dateIds.length
    ? `OR EXISTS (SELECT 1 FROM dtl_registration_dates rd
                   WHERE rd.registrationId = r.id AND rd.sessionDateId IN (${dateIds.map(() => "?").join(",")}))`
    : "";
  const clash = kind === "dropin" ? `(po.kind <> 'dropin' ${overlap})` : `po.kind <> 'dropin'`;
  const row = await one<{ id: string }>(
    `SELECT CAST(r.id AS CHAR) AS id
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
      WHERE r.sessionId = ? AND r.email = ?
        AND LOWER(TRIM(r.firstName)) = ? AND LOWER(TRIM(r.lastName)) = ?
        AND (r.status = 'paid' OR (r.status = 'pending_payment' AND r.paymentMethod <> 'stripe'))
        AND ${clash}
      LIMIT 1`,
    [
      input.sessionId,
      input.email.trim().toLowerCase(),
      input.firstName.trim().toLowerCase(),
      input.lastName.trim().toLowerCase(),
      ...dateIds,
    ]
  );
  return Boolean(row);
}
