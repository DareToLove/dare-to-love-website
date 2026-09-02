"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requestActor } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { exec } from "@/lib/db/mysql";
import { publicSiteOrigin } from "@/lib/site-url";
import { sendEmailWithStatus } from "@/lib/email/send";
import { consentRequestHtml } from "@/lib/email/templates";
import {
  getRegistrationById,
  insertRegistration,
  markRegistrationPaid,
  markConsentRequested,
  recordWaiverAcceptance,
  registrationsMissingConsent,
  sendRegistrationEmails,
} from "@/lib/queries/registrations";
import { reconcileStripePayment } from "@/lib/queries/stripe-reconcile";
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import { isValidDob } from "@/lib/dob";
import { todayToronto } from "@/lib/dates";
import type { AgeBracket } from "@/lib/db/types";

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
  const res = await exec(`UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ?`, [id]);
  // The night is no longer being played, so any code that paid for it is owed
  // back to whoever holds it.
  if (res.affectedRows > 0) {
    await releaseRedemptionForRegistration(id);
    await releasePromoForRegistration(id);
  }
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
