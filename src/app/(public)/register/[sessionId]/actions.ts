"use server";

import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { one, exec } from "@/lib/db/mysql";
import { HOLD_COOKIE, HOLD_MINUTES } from "@/lib/holds";
import { acquireHold, newHoldToken, releaseHold } from "@/lib/queries/holds";
import { getStripe } from "@/lib/stripe";
import { publicSiteOrigin } from "@/lib/site-url";
import { cardFeeCents, hstCents } from "@/lib/tax";
import {
  validateRegistrationInput,
  type RegistrationInput,
  type RegistrationProblem,
} from "@/lib/registration-validate";
import {
  cancelRegistrationById,
  insertRegistration,
  isDuplicateBooking,
  sendRegistrationEmails,
} from "@/lib/queries/registrations";
import { asksParentContact } from "@/lib/programs";
import { resolveDropinCode } from "@/lib/queries/dropin-codes";
import { resolvePromoCode } from "@/lib/queries/promo-codes";
import { describePromo, discountCents, type PromoCode } from "@/lib/promo-code";
import { todayToronto } from "@/lib/dates";
import { isPriceOptionOnSale } from "@/lib/pricing";
import type { PriceOption } from "@/lib/db/types";
import {
  RATE_LIMITS,
  clientIp,
  retryMessage,
  type RateLimitPolicy,
} from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { recordSecurityEvent, type SecurityEventName } from "@/lib/queries/security-events";
import { assertGateAllows } from "@/lib/queries/session-access";
import { isGateToken } from "@/lib/session-gate";
import { notifyPaddleInterest } from "@/lib/queries/shop";
import { TURNSTILE_ERROR, verifyHumanToken } from "@/lib/turnstile";

/**
 * The throttle message for whoever is calling, or null if they may proceed.
 *
 * Everything below is a public endpoint that costs the club something real, and
 * none of it had a ceiling before: a code check answers a yes/no question about
 * something worth money, a hold takes a night off the market, a submit writes a
 * row. The limits live in src/lib/rate-limit.ts and are set wide enough that a
 * family signing several children up from one venue wi-fi never meets them.
 */
async function throttled(
  policy: RateLimitPolicy,
  event: SecurityEventName
): Promise<string | null> {
  const ip = clientIp(await headers());
  const decision = await hitRateLimit(policy, ip);
  if (decision.allowed) return null;
  await recordSecurityEvent(event, { ip, detail: policy.name });
  return retryMessage(decision.retryAfterSeconds);
}

export type CodeCheckResult =
  | { ok: true; code: string; freeNights: number; kind: string }
  | { ok: false; error: string };

/**
 * Preview for the "have a code?" field. Advisory only - the use is reserved and
 * the price recomputed server-side at submit, so a code that runs out between
 * the two still can't be double-spent.
 *
 * `email` and `person` are whatever is in the form so far, so a birthday code
 * sent to someone else - or a bundler's gift being spent on somebody the club
 * already knows - is caught here rather than at the very end. Empty is fine:
 * both bindings are enforced again at submit, when the fields are required.
 */
export async function checkDropinCode(
  raw: string,
  email: string,
  person: { firstName: string; lastName: string } | null = null,
  sessionId: string | null = null
): Promise<CodeCheckResult> {
  const wait = await throttled(RATE_LIMITS.codeCheck, "code.throttled");
  if (wait) return { ok: false, error: wait };

  const named = person && person.firstName.trim() && person.lastName.trim() ? person : null;
  const resolved = await resolveDropinCode(
    raw,
    todayToronto(),
    email.trim() || null,
    named,
    sessionId
  );
  if (!resolved.ok) return resolved;
  return {
    ok: true,
    code: resolved.code.code,
    freeNights: resolved.code.free_nights,
    kind: resolved.code.kind ?? "dropin",
  };
}

export type PromoCheckResult =
  | {
      ok: true;
      code: string;
      label: string;
      discountCents: number;
      /**
       * The terms themselves, so the form can re-derive the discount when the
       * night count changes. A cents figure alone goes stale the moment the
       * player adds or drops a night, and the page would then quote a total the
       * server does not agree with.
       */
      kind: PromoCode["kind"];
      value: number;
      minSpendCents: number;
    }
  | { ok: false; error: string };

/**
 * Preview for the promo box. Advisory only - the use is reserved and the price
 * recomputed server-side at submit, so a code that runs out between the two
 * still can't be double-spent.
 */
export async function checkPromoCode(
  raw: string,
  sessionId: string,
  subtotalCents: number
): Promise<PromoCheckResult> {
  const wait = await throttled(RATE_LIMITS.codeCheck, "code.throttled");
  if (wait) return { ok: false, error: wait };

  const programRow = await one<{ program_id: string }>(
    `SELECT CAST(programId AS CHAR) AS program_id FROM dtl_sessions WHERE id = ?`,
    [sessionId]
  );
  const resolved = await resolvePromoCode(
    raw,
    todayToronto(),
    subtotalCents,
    programRow?.program_id ?? null
  );
  if (!resolved.ok) return resolved;
  return {
    ok: true,
    code: resolved.promo.code,
    label: describePromo(resolved.promo),
    discountCents: discountCents(resolved.promo, subtotalCents),
    kind: resolved.promo.kind,
    value: resolved.promo.value,
    minSpendCents: resolved.promo.min_spend_cents,
  };
}

export type SeatHoldResult =
  | { ok: true; expiresAtMs: number }
  | { ok: false; error: string; fullDateIds: string[] };

/**
 * Claims the chosen nights for ten minutes.
 *
 * Called when someone commits to a night rather than when they merely open the
 * page: browsing a court should not take a spot off the market, and a form left
 * untouched in a background tab should not either. From here on the spot is
 * theirs to lose, and the clock is what stops "theirs" from meaning forever.
 *
 * Safe to call again as the selection changes - nights dropped are released,
 * nights kept keep the expiry they started with.
 */
export async function holdSeats(
  sessionId: string,
  dateIds: string[]
): Promise<SeatHoldResult> {
  // fullDateIds stays empty: nothing here was found to be full, the caller was
  // simply asking too often, and blanking dates they picked would be a lie.
  const wait = await throttled(RATE_LIMITS.seatHold, "registration.throttled");
  if (wait) return { ok: false, error: wait, fullDateIds: [] };

  const jar = await cookies();
  const token = jar.get(HOLD_COOKIE)?.value || newHoldToken();

  const res = await acquireHold(sessionId, dateIds, token);
  if (!res.ok) return { ok: false, error: res.error, fullDateIds: res.fullDateIds };

  // Outlives the hold itself so the same attempt is recognised on a reload, or
  // when Stripe sends someone back to the form.
  jar.set(HOLD_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: HOLD_MINUTES * 60 * 2,
  });
  return { ok: true, expiresAtMs: res.expiresAtMs };
}

/**
 * Gives every held night back for this attempt.
 *
 * Called from exactly one place: the moment the player unpicks their last
 * night, while they are still sitting on the page. `acquireHold` cannot cover
 * that case - it releases the nights missing from a selection, and an empty
 * selection never reaches it - so without this the night they just deselected
 * stays claimed for the rest of the ten minutes, turning the next person away
 * from a seat nobody wants.
 *
 * Deliberately NOT wired to unload: that fires on the way to Stripe too, and
 * would throw the seat away at the exact moment the player went to pay for it.
 * Abandoning the page is what the expiry is for.
 */
export async function releaseSeats(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(HOLD_COOKIE)?.value;
  if (!token) return;
  await releaseHold(token);
  jar.delete(HOLD_COOKIE);
}

export type SubmitResult =
  | { ok: true; mode: "etransfer"; confirmationToken: string }
  | { ok: true; mode: "free"; confirmationToken: string }
  | { ok: true; mode: "stripe"; checkoutUrl: string }
  | {
      ok: false;
      error: string;
      /**
       * Every question the form still has to fix, when the refusal came from
       * validation. Absent for every other refusal - a full session, a closed
       * gate, a spent code - because those name no field the player can edit.
       */
      problems?: RegistrationProblem[];
    };

export async function submitRegistration(
  input: RegistrationInput,
  turnstileToken = ""
): Promise<SubmitResult> {
  const wait = await throttled(RATE_LIMITS.registration, "registration.throttled");
  if (wait) return { ok: false, error: wait };
  // Real browser, real person: see src/lib/turnstile.ts. Before any seat,
  // code use or email is spent on the submission.
  if (!(await verifyHumanToken(turnstileToken, clientIp(await headers())))) {
    return { ok: false, error: TURNSTILE_ERROR };
  }

  const priceOption = await one<PriceOption>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, kind, label,
            amountCents AS amount_cents, windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE id = ?`,
    [input.priceOptionId]
  );
  if (!priceOption) return { ok: false, error: "That package is no longer available." };
  if (!isPriceOptionOnSale(priceOption, todayToronto())) {
    return { ok: false, error: "That package is not currently on sale." };
  }

  /**
   * The gate on a private group's location, checked here and not trusted from
   * the page: this action is reachable without ever loading that page.
   *
   * The allow list can only be enforced at this moment, because the address it
   * is about is the one being submitted right now - a page render does not know
   * it. Junk tokens are dropped before the query rather than looked up.
   */
  const gate = await assertGateAllows(input.sessionId, {
    presented: isGateToken(input.gateToken) ? input.gateToken : null,
    email: input.email,
    priceKind: priceOption.kind,
  });
  if (!gate.allowed) {
    await recordSecurityEvent("gate.rejected", {
      ip: clientIp(await headers()),
      actorEmail: input.email,
      detail: `submit to session ${input.sessionId}`,
    });
    return {
      ok: false,
      error:
        "This session is full. If you play here with a group, please use the sign-up link your organiser sent you.",
    };
  }

  // The page hides the form for a closed session, but the action is a public
  // endpoint - a stale tab or a replayed request must not slip past it. Staff
  // can still add people to a full session from the admin dashboard.
  //
  // A gated session is the exception, and the whole reason the gate exists: it
  // is marked full precisely so the public cannot book it, while the group who
  // arranged the court still must. Holding the link is what separates the two,
  // and `gate.allowed` above is what proved it.
  const sessionStatus = await one<{ status: string; program_slug: string }>(
    `SELECT s.status, p.slug AS program_slug
       FROM dtl_sessions s JOIN dtl_programs p ON p.id = s.programId
      WHERE s.id = ?`,
    [input.sessionId]
  );
  if (sessionStatus?.status === "full" && !gate.gated) {
    return { ok: false, error: "This session is full for the season. Please choose another night." };
  }

  const youthContact = asksParentContact(sessionStatus?.program_slug ?? "");
  // A parent's name is only kept where the form asks for one.
  if (!youthContact) input = { ...input, guardianName: null, contactsSelf: null };
  const problems = validateRegistrationInput(input, priceOption.kind, todayToronto(), {
    youthContact,
  });
  if (problems.length > 0) {
    // `error` stays the first message, so every caller that only knows how to
    // show one line keeps working; `problems` is what lets the form mark the
    // boxes themselves.
    return { ok: false, error: problems[0].message, problems };
  }

  // An expired hold is not fatal: the capacity check below simply runs against
  // whatever is genuinely free, so someone who took eleven minutes still gets in
  // when nobody was waiting for their spot.
  const holdToken = (await cookies()).get(HOLD_COOKIE)?.value ?? null;

  // Same person, same court, same nights, already booked: almost always a
  // second submit (Gerard, 2026-09-16: once here and once through PKLball+).
  if (await isDuplicateBooking(input, priceOption.kind)) {
    return {
      ok: false,
      error:
        "You are already registered for this. Your confirmation email has the details. To change a booking, please contact us.",
    };
  }

  const inserted = await insertRegistration(input, {
    method: input.paymentMethod,
    status: "pending_payment",
    holdToken,
    // The registrant ticked the waiver box themselves to get this far -
    // validation refuses the form without it.
    waiverOnFile: true,
    // Proved above by `assertGateAllows`, never taken from the form.
    throughGate: gate.gated,
  });
  if (!inserted.ok) return inserted;
  const { registration } = inserted;

  // "Interested in buying a paddle" goes to the club the moment it is asked,
  // and onto the shop's interest list, whatever happens with payment.
  if (input.paddle === "buy") {
    after(() =>
      notifyPaddleInterest({
        name: `${registration.first_name} ${registration.last_name}`.trim(),
        email: registration.email,
        phone: registration.phone,
        source: "registration",
        message: "Asked on a pickleball registration.",
      }).catch((e) => console.error("paddle interest not recorded", e))
    );
  }

  // A $0 package, or one a drop-in code covered outright, comes back already
  // marked paid - there is no e-transfer to ask for.
  if (registration.amount_cents === 0) {
    // The spot is already held, so the confirmation goes out after the
    // response instead of making the player wait on Resend.
    after(async () => {
      try {
        await sendRegistrationEmails(registration);
      } catch (e) {
        console.error("post-registration email failed", e);
      }
    });
    return { ok: true, mode: "free", confirmationToken: inserted.confirmationToken };
  }

  if (input.paymentMethod === "etransfer") {
    // The spot is already held, so the confirmation goes out after the
    // response instead of making the player wait on Resend.
    after(async () => {
      try {
        await sendRegistrationEmails(registration);
      } catch (e) {
        console.error("post-registration email failed", e);
      }
    });
    return { ok: true, mode: "etransfer", confirmationToken: inserted.confirmationToken };
  }

  // Card. No email yet: the registration is pending until Stripe says the money
  // arrived, and the webhook sends the confirmation then.
  try {
    const stripe = getStripe();
    const s = await one<{ name: string }>(
      `SELECT l.name FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId WHERE s.id = ?`,
      [input.sessionId]
    );
    const locName = s?.name ?? "DARE to LOVE Sports";
    const site = publicSiteOrigin();

    // Three lines rather than one total, so the Stripe page and the emailed
    // receipt break the charge down the same way the booking page did. HST is
    // computed here, not by Stripe Tax, so the card and e-transfer paths can
    // never quote different numbers.
    const amountCents = registration.amount_cents;
    const rentalCents = inserted.paddleRentalCents;
    const feeCents = cardFeeCents(amountCents);
    const taxCents = hstCents(amountCents + feeCents);
    const line = (name: string, unit_amount: number) => ({
      price_data: { currency: "cad", unit_amount, product_data: { name } },
      quantity: 1,
    });

    const checkout = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        line(`${locName}: ${priceOption.label}`, amountCents - rentalCents),
        ...(rentalCents > 0 ? [line("Paddle rental", rentalCents)] : []),
        line("Card processing fee (2.4%)", feeCents),
        line("HST (13%)", taxCents),
        // A code can make the nights free and leave only the rental to pay.
      ].filter((l) => l.price_data.unit_amount > 0),
      customer_email: registration.email,
      metadata: { registration_id: registration.id },
      // Refunds and chargebacks arrive as charge.* events, which carry the
      // payment intent's metadata rather than the checkout session's - without
      // this the webhook cannot tell which registration was refunded.
      payment_intent_data: { metadata: { registration_id: registration.id } },
      success_url: `${site}/register/confirmed/${inserted.confirmationToken}`,
      // The gate token rides along, or a private group's member who backs out
      // of the card page lands back on the notice telling them to ask their
      // organiser for a link they are already holding.
      cancel_url: `${site}/register/${input.sessionId}?cancelled=1${
        isGateToken(input.gateToken) ? `&k=${input.gateToken}` : ""
      }`,
    });

    await exec(`UPDATE dtl_registrations SET stripeCheckoutId = ? WHERE id = ?`, [
      checkout.id,
      registration.id,
    ]);

    if (!checkout.url)
      return { ok: false, error: "Card payment is unavailable right now. Please choose e-transfer." };
    return { ok: true, mode: "stripe", checkoutUrl: checkout.url };
  } catch (e) {
    console.error("stripe checkout failed", e);
    // The card page never opened, so this row can never be paid. Cancel it
    // before sending the person back to choose e-transfer, or their second
    // submit lands beside a pending card booking nobody can finish and staff
    // see them twice (Gerard, 2026-09-15).
    await cancelRegistrationById(registration.id).catch((err) =>
      console.error("orphan card booking not cancelled", registration.id, err)
    );
    return {
      ok: false,
      error:
        "Card payment is unavailable right now. Please go back and choose e-transfer. Your details are saved.",
    };
  }
}
