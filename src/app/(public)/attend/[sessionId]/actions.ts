"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { RATE_LIMITS, clientIp } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { courtForCheckin, markPresent } from "@/lib/queries/checkin";

/**
 * Marks whoever is at the door present for tonight.
 *
 * Nothing here needs an account. The QR is on the gym door and the person
 * scanning it is standing in the gym; the token in the link is what says so.
 * An address with bookings at this court is marked on each of them (a household
 * on one inbox all arrived together); an address with none is kept as a
 * walk-in, name and all, because at an ambassador's court that is a real
 * player, not a mistake.
 *
 * `markedBy` is "self" - the column otherwise holds the Supabase id of the
 * ambassador or admin who ticked the box, and a night disputed afterwards
 * needs to know the player ticked it themselves.
 */
export async function checkIn(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "");
  const token = String(formData.get("k") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const back = `/attend/${sessionId}?k=${token}`;

  if (!name || !email.includes("@")) redirect(`${back}&error=details`);

  // One poster, one gym, a queue of phones at 8pm: the limit has to let a
  // full court through and still stop a script marking a thousand strangers.
  const decision = await hitRateLimit(RATE_LIMITS.checkin, clientIp(await headers()));
  if (!decision.allowed) redirect(`${back}&error=busy`);

  const court = await courtForCheckin(sessionId, token);
  if (!court?.night || court.night.status === "cancelled") redirect(back);

  await markPresent(court.session_id, court.night, name, email, "self");
  redirect(`${back}&done=1`);
}
