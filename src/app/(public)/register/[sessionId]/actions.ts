"use server";

import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { one, exec } from "@/lib/db/mysql";
import { HOLD_COOKIE, HOLD_MINUTES } from "@/lib/holds";
import { acquireHold, newHoldToken, releaseHold } from "@/lib/queries/holds";
import { getStripe } from "@/lib/stripe";
import { cardFeeCents, hstCents } from "@/lib/tax";
import { validateRegistrationInput, type RegistrationInput } from "@/lib/registration-validate";
import { insertRegistration, sendRegistrationEmails } from "@/lib/queries/registrations";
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
  | { ok: true; code: string; freeNights: number }
  | { ok: false; error: string };

/**
 * Preview for the "have a code?" field. Advisory only - the use is reserved and
 * the price recomputed server-side at submit, so a code that runs out between
 * the two still can't be double-spent.
 *
 * `email` is whatever is in the form so far, so a birthday code sent to someone
 * else is caught here rather than at the very end. Empty is fine: the binding is
 * enforced again at submit, when the address is required.
 */
export async function checkDropinCode(raw: string, email: string): Promise<CodeCheckResult> {
  const wait = await throttled(RATE_LIMITS.codeCheck, "code.throttled");
  if (wait) return { ok: false, error: wait };

  const resolved = await resolveDropinCode(raw, todayToronto(), email.trim() || null);
  if (!resolved.ok) return resolved;
  return { ok: true, code: resolved.code.code, freeNights: resolved.code.free_nights };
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
  | { ok: false; error: string };

export async function submitRegistration(input: RegistrationInput): Promise<SubmitResult> {
  const wait = await throttled(RATE_LIMITS.registration, "registration.throttled");
  if (wait) return { ok: false, error: wait };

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

  // The page hides the form for a closed session, but the action is a public
  // endpoint - a stale tab or a replayed request must not slip past it. Staff
  // can still add people to a full session from the admin dashboard.
  const sessionStatus = await one<{ status: string }>(
    `SELECT status FROM dtl_sessions WHERE id = ?`,
    [input.sessionId]
  );
  if (sessionStatus?.status === "full") {
    return { ok: false, error: "This session is full for the season. Please choose another night." };
  }

  const invalid = validateRegistrationInput(input, priceOption.kind, todayToronto());
  if (invalid) return { ok: false, error: invalid };

  // An expired hold is not fatal: the capacity check below simply runs against
  // whatever is genuinely free, so someone who took eleven minutes still gets in
  // when nobody was waiting for their spot.
  const holdToken = (await cookies()).get(HOLD_COOKIE)?.value ?? null;

  const inserted = await insertRegistration(input, {
    method: input.paymentMethod,
    status: "pending_payment",
    holdToken,
  });
  if (!inserted.ok) return inserted;
  const { registration } = inserted;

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
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

    // Three lines rather than one total, so the Stripe page and the emailed
    // receipt break the charge down the same way the booking page did. HST is
    // computed here, not by Stripe Tax, so the card and e-transfer paths can
    // never quote different numbers.
    const amountCents = registration.amount_cents;
    const feeCents = cardFeeCents(amountCents);
    const taxCents = hstCents(amountCents + feeCents);
    const line = (name: string, unit_amount: number) => ({
      price_data: { currency: "cad", unit_amount, product_data: { name } },
      quantity: 1,
    });

    const checkout = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        line(`${locName}: ${priceOption.label}`, amountCents),
        line("Card processing fee (2.4%)", feeCents),
        line("HST (13%)", taxCents),
      ],
      customer_email: registration.email,
      metadata: { registration_id: registration.id },
      // Refunds and chargebacks arrive as charge.* events, which carry the
      // payment intent's metadata rather than the checkout session's - without
      // this the webhook cannot tell which registration was refunded.
      payment_intent_data: { metadata: { registration_id: registration.id } },
      success_url: `${site}/register/confirmed/${inserted.confirmationToken}`,
      cancel_url: `${site}/register/${input.sessionId}?cancelled=1`,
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
    // Registration exists as pending; fall back so the person isn't stuck.
    return {
      ok: false,
      error:
        "Card payment is unavailable right now. Please go back and choose e-transfer. Your details are saved.",
    };
  }
}
