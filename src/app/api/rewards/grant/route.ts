import { NextRequest, NextResponse } from "next/server";
import { grantReward } from "@/lib/queries/rewards";
import {
  REWARD_TERMS,
  REWARD_VALID_DAYS,
  isFresh,
  parseGrantRequest,
  verifySignature,
} from "@/lib/rewards";
import { sendEmail } from "@/lib/email/send";
import { rewardGrantedHtml } from "@/lib/email/templates";
import { addDays, formatDateLong, todayToronto } from "@/lib/dates";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { clientIp } from "@/lib/rate-limit";

/**
 * PKLball+ tells us someone earned a reward; we mint the code and mail it.
 *
 * This endpoint creates things worth money, so an unsigned request is treated as
 * hostile: 401 with no detail about why. Retries are safe - the grant is keyed
 * on PKLball+'s own event id and a redelivery returns the code already issued.
 *
 * Contract: docs/handoff/pklballplus-referral-program.md
 */
export async function POST(req: NextRequest) {
  const secret = process.env.PKL_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 503 });

  // Read the raw body: the signature covers exact bytes, and re-serialising
  // parsed JSON would not reproduce them.
  const raw = await req.text();
  const signature = req.headers.get("x-pkl-signature") ?? "";
  if (!verifySignature(raw, signature, secret)) {
    // This endpoint mints things worth money, so a rejected signature is worth
    // a durable record and not only a console line on an instance that will be
    // gone in minutes.
    const ip = clientIp(req.headers);
    console.warn("rewards.grant: bad signature from", ip);
    await recordSecurityEvent("webhook.bad_signature", { ip, detail: "pklball+ reward grant" });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = parseGrantRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const grant = parsed.value;

  // A valid signature never expires on its own, so freshness comes from the
  // body's timestamp. Without this, a captured request could be replayed for
  // codes indefinitely.
  if (!isFresh(grant.earnedAt, new Date())) {
    return NextResponse.json({ error: "stale request" }, { status: 400 });
  }

  const expiresAt = addDays(todayToronto(), REWARD_VALID_DAYS);

  try {
    const result = await grantReward(grant, expiresAt);

    // Only mail on the first grant. A redelivery must not re-send the email.
    if (!result.alreadyGranted) {
      try {
        await sendEmail(
          grant.email,
          `Your PKLball+ reward: ${REWARD_TERMS[grant.reward].label}`,
          rewardGrantedHtml(
            grant.firstName,
            result.code,
            REWARD_TERMS[grant.reward].label,
            formatDateLong(expiresAt)
          )
        );
      } catch (e) {
        // The code exists and is returned below; PKLball+ can show it. A failed
        // email is not worth making them retry a grant that succeeded.
        console.error("reward email failed", grant.email, e);
      }
    }

    return NextResponse.json({
      code: result.code,
      freeNights: result.freeNights,
      expiresAt: result.expiresAt,
    });
  } catch (e) {
    console.error("reward grant failed", grant.id, e);
    // 500 asks PKLball+ to retry, which is safe.
    return NextResponse.json({ error: "grant failed" }, { status: 500 });
  }
}
