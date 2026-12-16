"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requestActor } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { exec, one, q } from "@/lib/db/mysql";
import { publicSiteOrigin } from "@/lib/site-url";
import { sendEmailWithStatus } from "@/lib/email/send";
import { consentRequestHtml } from "@/lib/email/templates";
import {
  cancelRegistrationById,
  getRegistrationById,
  insertRegistration,
  markRegistrationPaid,
  markConsentRequested,
  recordWaiverAcceptance,
  registrationsMissingConsent,
  sendRegistrationEmails,
} from "@/lib/queries/registrations";
import { reconcileStripePayment } from "@/lib/queries/stripe-reconcile";
import {
  reclaimPromoForRegistration,
  recordPromoRedemption,
  reservePromoUse,
  resolvePromoCode,
} from "@/lib/queries/promo-codes";
import { discountCents } from "@/lib/promo-code";
import {
  getRedemptionForRegistration,
  recordRedemption,
  releaseCodeUse,
  reserveCodeUse,
  resolveDropinCode,
} from "@/lib/queries/dropin-codes";
import { ordinaryDropinCents } from "@/lib/queries/dink-and-dash";
import { codeNightValueCents } from "@/lib/dink-and-dash";
import { dropinCodeDiscountCents } from "@/lib/pricing";
import { isValidDob } from "@/lib/dob";
import { todayToronto } from "@/lib/dates";
import { adjustRegistration, type RegistrationAdjustment } from "@/lib/queries/registration-adjustments";
import type { AgeBracket, PriceKind } from "@/lib/db/types";

export async function markPaid(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  await markRegistrationPaid(id);
  revalidatePath("/admin/registrations");
}

/**
 * Re-read a pending card booking from Stripe.
 *
 * Staff should never have to decide by hand whether a card was charged - if the
 * webhook has not landed, this asks Stripe directly and marks the row paid only
 * if Stripe says it was paid.
 */
export async function checkCardPayment(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  await reconcileStripePayment(id);
  revalidatePath("/admin/registrations");
}

/**
 * Send a registrant their confirmation again.
 *
 * For the booking that was paid before its confirmation could say something it
 * now says - the first bundler bought before the gift codes went into the email
 * and had no way to find the five codes sitting on his account - and for the
 * ordinary case of a player who deleted it.
 *
 * Only for a booking that is actually confirmed. Resending the e-transfer
 * instructions to somebody who has already paid would read as the club asking
 * for the money twice.
 *
 * The office copy is suppressed: staff heard about this booking when it was
 * taken, and a second "New registration" would look like a second booking.
 */
export async function resendConfirmation(formData: FormData) {
  const { userId, email } = await requireRole("admin");
  const id = String(formData.get("registrationId"));

  const reg = await getRegistrationById(id);
  if (!reg || reg.status !== "paid") {
    redirect("/admin/registrations?resent=notpaid");
  }

  try {
    await sendRegistrationEmails(reg, { notifyAdmin: false });
  } catch (error) {
    console.error("resend confirmation failed", id, String(error));
    redirect("/admin/registrations?resent=failed");
  }

  // Audited: staff are causing an email to be sent to somebody else, and the
  // only thing anyone can check afterwards is who asked for it.
  const actor = await requestActor();
  await recordSecurityEvent("registration.confirmation_resent", {
    actorUserId: userId,
    actorEmail: email,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: `registration ${id} to ${reg.email}`,
  });

  revalidatePath("/admin/registrations");
  redirect("/admin/registrations?resent=ok");
}

/**
 * Marks a registrant's waiver and media consent as received.
 *
 * The counterpart to the "not on file" column and the banner above the list.
 * Without it that count could only ever go up: every CSV-imported registrant
 * is missing an acceptance by design (see migration 0034), and nothing in the
 * product could record the one Lillian collects by email or at the door.
 *
 * Audited. Staff are attesting to something that happened off the site, on
 * behalf of somebody else, and the only thing anyone can check afterwards is
 * who said so and when.
 */
export async function recordWaiverAccepted(formData: FormData) {
  const { userId, email } = await requireRole("admin");
  const id = String(formData.get("registrationId"));
  const changed = await recordWaiverAcceptance(id);
  const actor = await requestActor();
  await recordSecurityEvent("waiver.recorded", {
    actorUserId: userId,
    actorEmail: email,
    ip: actor.ip,
    userAgent: actor.userAgent,
    // "no change" means it was already on file - a double click or two staff
    // working the same list, not a failure.
    detail: `registration ${id}${changed ? "" : " (already on file, no change)"}`,
  });
  revalidatePath("/admin/registrations");
}

/**
 * How long one run keeps sending before it stops and reports.
 *
 * The list is hundreds of people and the mailer takes a second or so each, so
 * this stops on its own terms while it can still record where it got to -
 * rather than being killed at the function's own limit with nothing written
 * down. Whatever is left is picked up by pressing the button again.
 */
const CONSENT_SEND_BUDGET_MS = 40_000;

/**
 * Emails the consent request to people with no waiver on file.
 *
 * Imported registrants, mostly: they paid the club in person and were entered
 * from a spreadsheet, so nobody ever put the terms in front of them. Media
 * consent is mandatory, so this is the list that stands between people and
 * playing.
 *
 * Each send is stamped on the registration, and the query hands back the
 * never-asked first, so pressing the button again continues the list rather
 * than starting it over. Anybody who has accepted in the meantime has already
 * dropped off it.
 */
export async function sendConsentRequests() {
  await requireRole("admin");
  const outstanding = await registrationsMissingConsent();
  const origin = publicSiteOrigin();
  const deadline = Date.now() + CONSENT_SEND_BUDGET_MS;

  let sent = 0;
  let attempted = 0;
  for (const person of outstanding) {
    if (Date.now() > deadline) break;
    attempted++;
    const ok = await sendEmailWithStatus(
      person.email,
      "Your waiver and media consent",
      consentRequestHtml({
        firstName: person.first_name || "there",
        location: person.location_name,
        link: `${origin}/consent/${person.confirmation_token}`,
      }),
    );
    // Stamped only on a message the mailer took, so a failure is retried on the
    // next run instead of being quietly dropped from the list.
    if (ok) {
      await markConsentRequested(person.id);
      sent++;
    }
  }

  const remaining = outstanding.length - attempted;
  revalidatePath("/admin/registrations");
  redirect(
    `/admin/registrations?waiver=missing&consent=${sent}&remaining=${remaining}`,
  );
}

export async function cancelRegistration(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  await cancelRegistrationById(id);
  revalidatePath("/admin/registrations");
}

async function saveAdjustment(formData: FormData, adjustment: RegistrationAdjustment) {
  const { userId, email } = await requireRole("admin");
  const id = String(formData.get("registrationId") ?? "");
  const result = await adjustRegistration(id, adjustment, email ?? userId);
  if (!result.ok) redirect(`/admin/registrations?adjustmentError=${encodeURIComponent(result.error ?? "Unable to update registration.")}`);
  const actor = await requestActor();
  await recordSecurityEvent("registration.adjusted", {
    actorUserId: userId, actorEmail: email, ip: actor.ip, userAgent: actor.userAgent,
    detail: `registration ${id}: ${adjustment.kind}`,
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/ambassador", "layout");
  revalidatePath("/account", "layout");
  redirect(`/admin/registrations?adjusted=${adjustment.kind}`);
}

export async function deleteRegistration(formData: FormData) {
  await requireRole("admin");
  await saveAdjustment(formData, { kind: "delete" });
}

export async function recoverRegistration(formData: FormData) {
  await requireRole("admin");
  await saveAdjustment(formData, { kind: "undelete" });
}

export async function recordRefundGiven(formData: FormData) {
  await requireRole("admin");
  if (formData.get("refundConfirmed") !== "on")
    redirect("/admin/registrations?adjustmentError=Confirm%20the%20refund%20has%20already%20been%20given.");
  await saveAdjustment(formData, {
    kind: "refund", amount: String(formData.get("refundAmount") ?? ""),
    givenOn: String(formData.get("refundGivenOn") ?? ""),
    reference: String(formData.get("refundReference") ?? ""),
  });
}

/**
 * Applies a promo code to a booking made without one.
 *
 * The April pre-registrants were each sent a code worth the whole season, and
 * some registered without typing it in. "Mark paid" would book $250 the club
 * never received this month; this records the code the way the form would
 * have - a use burned, the discount on the row - and when it covers the whole
 * amount the booking is marked paid through markRegistrationPaid(), so the
 * gift codes and the confirmation go out as usual.
 */
export async function applyPromoToRegistration(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  const raw = String(formData.get("promoCode") ?? "");
  const fail = (why: string) =>
    redirect(`/admin/registrations?promo=${encodeURIComponent(why)}`);

  const reg = await getRegistrationById(id);
  if (!reg || reg.status !== "pending_payment") return fail("Only a pending booking can take a code.");
  const program = await one<{ program_id: string }>(
    `SELECT CAST(programId AS CHAR) AS program_id FROM dtl_sessions WHERE id = ?`,
    [reg.session_id]
  );
  const resolved = await resolvePromoCode(
    raw,
    todayToronto(),
    reg.amount_cents,
    program?.program_id ?? null
  );
  if (!resolved.ok) return fail(resolved.error);
  const discount = discountCents(resolved.promo, reg.amount_cents);
  if (!(await reservePromoUse(resolved.promo.id))) return fail("That promo code has been fully used.");

  await exec(
    `UPDATE dtl_registrations SET amountCents = amountCents - ?
      WHERE id = ? AND status = 'pending_payment'`,
    [discount, id]
  );
  await recordPromoRedemption(resolved.promo.id, id, discount);
  if (reg.amount_cents - discount === 0) await markRegistrationPaid(id);

  revalidatePath("/admin/registrations");
  redirect(
    `/admin/registrations?promo=ok&name=${encodeURIComponent(`${reg.first_name} ${reg.last_name}`)}`
  );
}

/**
 * Applies a drop-in code to a drop-in booking made without one - the twin of
 * applyPromoToRegistration, for the player who had a birthday or free-night
 * code and registered without typing it in (client, 2026-12-16).
 *
 * Every rule the public form applies is applied here too: the code's own
 * checks (expiry, uses, who it was issued to, new players, which court), a
 * Dink & Dash voucher only on Dink & Dash nights, and an ordinary code worth
 * one ordinary drop-in night on the tournament. The use is reserved before the
 * amount changes, and a code that covers the rest marks the booking paid.
 */
export async function applyDropinCodeToRegistration(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  const raw = String(formData.get("dropinCode") ?? "");
  const fail = (why: string) =>
    redirect(`/admin/registrations?promo=${encodeURIComponent(why)}`);

  const reg = await getRegistrationById(id);
  if (!reg || reg.status !== "pending_payment") return fail("Only a pending booking can take a code.");
  if (await getRedemptionForRegistration(id)) return fail("This booking already has a drop-in code.");

  const po = await one<{ kind: PriceKind; amount_cents: number; dink_and_dash: number }>(
    `SELECT kind, amountCents AS amount_cents, dinkAndDash AS dink_and_dash
       FROM dtl_price_options WHERE id = ?`,
    [reg.price_option_id]
  );
  if (!po || po.kind !== "dropin") return fail("Drop-in codes only work on drop-in bookings.");
  const nights = await q<{ dink_and_dash: number }>(
    `SELECT d.isDinkAndDash AS dink_and_dash
       FROM dtl_registration_dates rd
       JOIN dtl_session_dates d ON d.id = rd.sessionDateId
      WHERE rd.registrationId = ?`,
    [id]
  );
  if (nights.length === 0) return fail("This booking has no nights for a code to cover.");

  const resolved = await resolveDropinCode(
    raw,
    todayToronto(),
    reg.email,
    { firstName: reg.first_name, lastName: reg.last_name },
    reg.session_id
  );
  if (!resolved.ok) return fail(resolved.error);
  const code = resolved.code;
  if (code.kind === "dink_and_dash" && !nights.every((n) => n.dink_and_dash))
    return fail("That voucher is for a Dink & Dash night, and this booking is not one.");

  const dinkAndDash = Boolean(po.dink_and_dash);
  const value = codeNightValueCents(
    code.kind,
    { kind: po.kind, dink_and_dash: dinkAndDash },
    dinkAndDash ? await ordinaryDropinCents(reg.session_id) : null
  );
  const off = dropinCodeDiscountCents(
    { kind: po.kind, amount_cents: Number(po.amount_cents) },
    nights.length,
    code.free_nights,
    value,
    reg.amount_cents
  );
  if (off <= 0) return fail("That code takes nothing off this booking.");
  if (!(await reserveCodeUse(code.id))) return fail("That code has been fully used.");

  const res = await exec(
    `UPDATE dtl_registrations SET amountCents = amountCents - ?
      WHERE id = ? AND status = 'pending_payment' AND amountCents >= ?`,
    [off, id, off]
  );
  if (res.affectedRows === 0) {
    await releaseCodeUse(code.id);
    return fail("That booking changed while the code was being applied. Please try again.");
  }
  await recordRedemption(code.id, id, code.free_nights);
  if (reg.amount_cents - off === 0) await markRegistrationPaid(id);

  revalidatePath("/admin/registrations");
  redirect(
    `/admin/registrations?promo=ok&name=${encodeURIComponent(`${reg.first_name} ${reg.last_name}`)}`
  );
}

/**
 * Puts a cancelled booking back to pending, so it can be marked paid.
 *
 * The sweep cancels unpaid e-transfer bookings after a fortnight (see
 * src/lib/reminders.ts), and the money sometimes arrives after that. The
 * promo use the cancellation handed back is taken again, since the amount on
 * the row still carries the discount; see reclaimPromoForRegistration.
 *
 * `reminderSentAt` is stamped with the restore time: it is what the sweep
 * measures its fortnight from, so a booking created three weeks ago and
 * revived today is not cancelled again tomorrow morning. It also means no
 * automated nudge goes out - staff restoring it are already in touch.
 */
export async function restoreRegistration(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'pending_payment', reminderSentAt = NOW()
      WHERE id = ? AND status = 'cancelled' AND deletedAt IS NULL AND refundedAt IS NULL`,
    [id]
  );
  if (res.affectedRows > 0) await reclaimPromoForRegistration(id);
  revalidatePath("/admin/registrations");
}

export async function createManualRegistration(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId"));
  const priceOptionId = String(formData.get("priceOptionId"));
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const ageBracket = String(formData.get("ageBracket") ?? "18-49") as AgeBracket;
  const dobRaw = String(formData.get("dob") ?? "").trim();
  const dob = dobRaw && isValidDob(dobRaw, todayToronto()) ? dobRaw : null;
  const skillLevel = String(formData.get("skillLevel") ?? "");
  const paid = formData.get("markPaid") === "on";

  if (!firstName || !lastName || !sessionId || !priceOptionId) {
    redirect("/admin/registrations/new?error=Please fill in name, session and package");
  }

  const result = await insertRegistration(
    {
      sessionId,
      priceOptionId,
      selectedDateIds: [],
      firstName,
      lastName,
      email: email || "unknown@daretolovesports.ca",
      phone,
      dob,
      ageBracket,
      skillLevel,
      waiverAccepted: true, // collected verbally for phone registrations
      paymentMethod: "etransfer",
    },
    {
      method: "manual",
      staffEntry: true,
      status: paid ? "paid" : "pending_payment",
      // Staff read the waiver out and took the answer on the phone, so this is
      // a real acceptance with a real time on it.
      waiverOnFile: true,
    }
  );

  if (!result.ok) {
    redirect(`/admin/registrations/new?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath("/admin/registrations");
  redirect("/admin/registrations");
}
