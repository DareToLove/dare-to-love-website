"use server";

import { verifyHuman } from "@/lib/turnstile";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { RATE_LIMITS, clientIp } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { isReturningPlayer } from "@/lib/queries/dropin-codes";
import { MAX_COURTS, issueNewPlayerCodes, offerCourts } from "@/lib/queries/new-player-codes";
import { sendEmail } from "@/lib/email/send";
import { looksLikeBotSubmission } from "@/lib/form-spam";
import { newPlayerCodesHtml } from "@/lib/email/templates";
import { publicSiteOrigin } from "@/lib/site-url";

/**
 * A newcomer asks for their free first night at up to three courts.
 *
 * "New" is decided the way every new-player code is decided at the till:
 * `isReturningPlayer`, by address and by name against dtl_registrations,
 * cancelled bookings included. Somebody the club already knows is told so and
 * pointed at the ordinary register page; nothing is minted for them.
 *
 * Nothing is written before the check and the codes are idempotent per
 * address, so a double submit or a lost email costs the club nothing.
 */
export async function requestNewPlayerCodes(formData: FormData) {
  const s = (key: string) => String(formData.get(key) ?? "").trim();
  const firstName = s("firstName");
  const lastName = s("lastName");
  const email = s("email");
  const chosen = formData.getAll("sessionId").map(String).slice(0, MAX_COURTS);

  // Honeypot: a hidden field only a bot fills in. Answered like a success.
  if (s("company_url")) redirect("/free-drop-in?sent=1");
  if (looksLikeBotSubmission(`${firstName} ${lastName}`, [])) redirect("/free-drop-in?sent=1");

  if (!firstName || !lastName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || chosen.length === 0) {
    redirect("/free-drop-in?error=details");
  }

  // Real browser, real person: see src/lib/turnstile.ts.
  if (!(await verifyHuman(formData, clientIp(await headers())))) { redirect("/free-drop-in?error=check"); }

  const decision = await hitRateLimit(RATE_LIMITS.publicForm, clientIp(await headers()));
  if (!decision.allowed) redirect("/free-drop-in?error=busy");

  if (await isReturningPlayer({ email, firstName, lastName })) {
    redirect("/free-drop-in?error=returning");
  }

  // Only courts on the offer today: a session id typed into the form for a
  // private or closed court is dropped, not honoured.
  const courts = (await offerCourts()).filter((c) => chosen.includes(c.session_id));
  if (courts.length === 0) redirect("/free-drop-in?error=details");

  const issued = await issueNewPlayerCodes(email, courts);
  const origin = publicSiteOrigin();
  after(async () => {
    await sendEmail(
      email,
      "Your free first night - DARE to LOVE Sports Club",
      newPlayerCodesHtml(
        firstName,
        issued.map((i) => ({
          code: i.code,
          location_name: i.location_name,
          time_label: i.time_label,
          register_url: `${origin}/register/${i.session_id}`,
          expires_at: i.expires_at,
        }))
      )
    );
  });

  redirect("/free-drop-in?sent=1");
}
