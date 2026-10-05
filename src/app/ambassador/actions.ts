"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAmbassadorFor } from "@/lib/auth";
import { parseCodeRequest } from "@/lib/code-requests";
import { createCodeRequest } from "@/lib/queries/code-requests";
import { exec } from "@/lib/db/mysql";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import {
  addToAllowlist,
  removeFromAllowlist,
  rotateGateToken,
  setGateLabel,
  setGateRequirements,
} from "@/lib/queries/session-access";
import {
  clearAttendance,
  registrationCoversNight,
  setAttendance,
} from "@/lib/queries/night-roster";

/**
 * Everything an ambassador can change, and nothing they cannot.
 *
 * **Every action here begins with `requireAmbassadorFor(sessionId)`.** These are
 * public endpoints reachable with any session id somebody cares to submit, and
 * one of them marks a member's booking paid. That single call is what keeps an
 * ambassador inside their own location; there is no second check anywhere
 * below it.
 *
 * An ambassador cannot open or close a gate. Opening one takes a location off
 * public sale, which is the club's decision about its own courts, so it stays
 * in the admin dashboard. What an ambassador holds is the day-to-day: the link,
 * who is on the list, who turned up, and who has paid.
 */

function sessionIdFrom(formData: FormData): string {
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) redirect("/ambassador");
  return sessionId;
}

/** Issues a new link. Every copy of the old one stops working immediately. */
export async function rotateLink(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  await requireAmbassadorFor(sessionId);
  await rotateGateToken(sessionId);
  revalidatePath(`/ambassador/${sessionId}`);
}

export async function renameGroup(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  await requireAmbassadorFor(sessionId);
  await setGateLabel(sessionId, String(formData.get("label") ?? ""));
  revalidatePath(`/ambassador/${sessionId}`);
}

export async function updateRequirements(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  await requireAmbassadorFor(sessionId);
  await setGateRequirements(sessionId, {
    // An unchecked checkbox sends nothing at all, which is the "off" case.
    requireSignIn: formData.get("requireSignIn") !== null,
    requireAllowlist: formData.get("requireAllowlist") !== null,
  });
  revalidatePath(`/ambassador/${sessionId}`);
}

export async function allowEmail(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  await requireAmbassadorFor(sessionId);
  await addToAllowlist(sessionId, String(formData.get("email") ?? ""));
  revalidatePath(`/ambassador/${sessionId}`);
}

export async function disallowEmail(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  await requireAmbassadorFor(sessionId);
  await removeFromAllowlist(sessionId, String(formData.get("email") ?? ""));
  revalidatePath(`/ambassador/${sessionId}`);
}

/**
 * Takes the register for one person on one night.
 *
 * The registration is checked against the night as well as the ambassador
 * against the session: both ids come from a form, and a registration id from
 * another location would otherwise get an attendance row against a night it has
 * nothing to do with.
 */
export async function markAttendance(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const { userId } = await requireAmbassadorFor(sessionId);

  const registrationId = String(formData.get("registrationId") ?? "");
  const dateId = String(formData.get("dateId") ?? "");
  const mark = String(formData.get("mark") ?? "");
  if (!registrationId || !dateId) redirect(`/ambassador/${sessionId}`);
  if (!(await registrationCoversNight(registrationId, dateId))) {
    redirect(`/ambassador/${sessionId}?date=${dateId}`);
  }

  if (mark === "clear") await clearAttendance(registrationId, dateId);
  else await setAttendance(registrationId, dateId, mark === "present", userId);

  revalidatePath(`/ambassador/${sessionId}`);
  redirect(`/ambassador/${sessionId}?date=${dateId}`);
}

/**
 * Marks a booking paid, or puts back a mark this side made by mistake.
 *
 * The same write the admin dashboard makes - `paymentMethod = 'manual'` with
 * the status moved - because the money arrived somewhere this site cannot see:
 * cash at the door, or the group settling for the court in one go. It is the
 * one thing an ambassador does that touches a member's record, which is why the
 * session scoping above matters more here than anywhere else.
 *
 * Two clauses beyond that scoping, and they are what keep a volunteer's tap
 * away from real money:
 *
 * - Marking paid only moves a booking still waiting for payment, so a card
 *   payment Stripe already settled cannot be rewritten as a manual one.
 * - Undoing only moves a booking somebody marked manually - this side's own
 *   mistake. A Stripe payment or an e-transfer the office reconciled cannot be
 *   reopened from here, which would otherwise chase a member for money they
 *   have already paid.
 *
 * Recorded to dtl_security_events either way. Staff reading /admin/security
 * after a disputed night need to see who moved the money and when.
 */
export async function markPaid(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const { userId } = await requireAmbassadorFor(sessionId);

  const registrationId = String(formData.get("registrationId") ?? "");
  const dateId = String(formData.get("dateId") ?? "");
  const paid = String(formData.get("paid") ?? "") === "1";
  if (!registrationId) redirect(`/ambassador/${sessionId}`);

  const result = paid
    ? await exec(
        `UPDATE dtl_registrations SET status = 'paid', paymentMethod = 'manual'
          WHERE id = ? AND sessionId = ? AND status = 'pending_payment'`,
        [registrationId, sessionId]
      )
    : await exec(
        `UPDATE dtl_registrations SET status = 'pending_payment'
          WHERE id = ? AND sessionId = ? AND status = 'paid' AND paymentMethod = 'manual'`,
        [registrationId, sessionId]
      );

  await recordSecurityEvent("ambassador.payment_marked", {
    actorUserId: userId,
    detail: `registration ${registrationId} on session ${sessionId}: ${
      paid ? "paid" : "unpaid"
    }${result.affectedRows === 0 ? " (no change)" : ""}`,
  });

  revalidatePath(`/ambassador/${sessionId}`);
  redirect(`/ambassador/${sessionId}${dateId ? `?date=${dateId}` : ""}`);
}

/**
 * Asks staff for a code for one of this court's players. Nothing is minted
 * here: staff approve on /admin/code-requests, and only then is the player
 * emailed (Lillian, 2026-09-30).
 */
export async function requestCode(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const { email } = await requireAmbassadorFor(sessionId);
  const parsed = parseCodeRequest({
    playerName: String(formData.get("playerName") ?? ""),
    playerEmail: String(formData.get("playerEmail") ?? ""),
    kind: String(formData.get("kind") ?? ""),
    quantity: String(formData.get("quantity") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.ok) redirect(`/ambassador/${sessionId}?codeError=${encodeURIComponent(parsed.error)}#code-request`);
  await createCodeRequest({ sessionId, requestedBy: email ?? "ambassador", ...parsed.value });
  revalidatePath(`/ambassador/${sessionId}`);
  redirect(`/ambassador/${sessionId}?codeRequested=1#code-request`);
}
