"use server";

import { TURNSTILE_ERROR, verifyHuman } from "@/lib/turnstile";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  adminNewLessonRequestHtml,
  lessonRequestReceivedHtml,
  type LessonRequestSummary,
} from "@/lib/email/templates";
import { todayToronto } from "@/lib/dates";
import {
  bundlerLessonState,
  canClaimBundlerLesson,
  lessonNotesWithPaddle,
  lessonOption,
  validateLessonRequest,
  type LessonFormState,
  type LessonRequestInput,
} from "@/lib/lessons";
import {
  bundlerLessonExpiry,
  bundlerLessonFor,
  createLessonRequest,
  hasSeasonBooking,
  introLessonTaken,
} from "@/lib/queries/lessons";
import { clientIp, retryMessage } from "@/lib/rate-limit";
import { hitPublicFormRateLimit } from "@/lib/queries/rate-limit";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";
import { looksLikeBotSubmission } from "@/lib/form-spam";

/**
 * Asking for a lesson.
 *
 * Nothing is charged here. A lesson is arranged by phone - which coach, which
 * night, who else is in the group - and the price is settled when the date is,
 * exactly as the club does it now. What this replaces is the club finding out
 * about the request through three different WhatsApp threads.
 *
 * The free bundler lesson is the one branch with rules, and all three are
 * checked on the server: they have to be a bundler, they must not have taken it
 * already, and the club's expiry - if it set one - must not have passed.
 */
export async function submitLessonRequest(
  _state: LessonFormState,
  formData: FormData
): Promise<LessonFormState> {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const values: LessonRequestInput = {
    optionId: field("optionId"),
    coachId: field("coachId"),
    firstName: field("firstName"),
    lastName: field("lastName"),
    email: field("email"),
    phone: field("phone"),
    notes: field("notes"),
    paddle: field("paddle") || "own",
  };

  if (looksLikeBotSubmission(`${values.firstName} ${values.lastName}`, [values.notes])) redirect("/lessons?sent=1");

  // Real browser, real person: see src/lib/turnstile.ts.
  if (!(await verifyHuman(formData, clientIp(await headers())))) { return { problems: [TURNSTILE_ERROR], values }; }

  const problems = validateLessonRequest(values);
  if (problems.length > 0) return { problems, values };

  const decision = await hitPublicFormRateLimit(clientIp(await headers()), values.email);
  if (!decision.allowed) return { problems: [retryMessage(decision.retryAfterSeconds)], values };

  const block = registrationBlock(await sanctionsForEmail(values.email));
  if (block) return { problems: [block], values };

  const wantsFreeLesson = lessonOption(values.optionId)?.format === "bundler-free";
  if (wantsFreeLesson) {
    if (!(await hasSeasonBooking(values.email))) {
      return {
        problems: [
          "The free lesson is for bundlers - players who have bought a season or a session. We could not find one under that email. Pick one of the other lessons, or use the address you registered with.",
        ],
        values,
      };
    }
    const state = bundlerLessonState(
      await bundlerLessonFor(values.email),
      await bundlerLessonExpiry(),
      todayToronto()
    );
    if (!canClaimBundlerLesson(state)) {
      return {
        problems: [
          state.kind === "claimed"
            ? `Our records show the free lesson was taken on ${state.claimedAt}. Pick one of the other lessons, or call the club if that looks wrong.`
            : `The free bundler lesson expired on ${state.expiresAt}.`,
        ],
        values,
      };
    }
  }

  // The intro lesson: one per address, no other rule. Checked here so the
  // player is told before a row is written; the claim table catches the race.
  const wantsIntroLesson = lessonOption(values.optionId)?.format === "intro-free";
  if (wantsIntroLesson && (await introLessonTaken(values.email))) {
    return {
      problems: [
        "Our records show this email has already had its free intro lesson. Pick one of the other lessons, or call the club if that looks wrong.",
      ],
      values,
    };
  }

  const notes = lessonNotesWithPaddle(values);
  const { alreadyClaimed, coachName } = await createLessonRequest({ ...values, notes }, {
    claimBundlerLesson: wantsFreeLesson,
    claimIntroLesson: wantsIntroLesson,
  });
  if (alreadyClaimed) {
    // Two submissions crossed. The request is recorded either way; what they
    // must not be told is that they have a second free lesson coming.
    return {
      problems: ["That free lesson has already been claimed on this email. The club will be in touch."],
      values,
    };
  }

  // The request is saved above, so a failed send loses nothing - but until
  // 2026-09-12 nothing was sent at all, and the club's first sign of a request
  // was somebody asking why nobody called. Off the visitor's wait, as the
  // contact form does it.
  const summary: LessonRequestSummary = {
    name: `${values.firstName} ${values.lastName}`.trim(),
    email: values.email,
    phone: values.phone,
    lesson: lessonOption(values.optionId)?.label ?? values.optionId,
    notes: coachName ? `Coach requested: ${coachName}\n${notes}`.trim() : notes,
  };
  after(async () => {
    const notify = adminNotifyEmail();
    if (notify) {
      await sendEmail(notify, `Lesson request: ${summary.name}`, adminNewLessonRequestHtml(summary));
    } else {
      console.error("lesson request: ADMIN_NOTIFY_EMAIL not set, club not notified", {
        from: summary.email,
      });
    }
    await sendEmail(
      summary.email,
      "We got your lesson request - DARE to LOVE Sports Club",
      lessonRequestReceivedHtml(summary)
    );
  });

  revalidatePath("/lessons");
  redirect("/lessons?sent=1");
}
