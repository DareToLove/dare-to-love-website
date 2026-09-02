"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { todayToronto } from "@/lib/dates";
import {
  bundlerLessonState,
  canClaimBundlerLesson,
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
} from "@/lib/queries/lessons";
import { RATE_LIMITS, clientIp, retryMessage } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";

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
    firstName: field("firstName"),
    lastName: field("lastName"),
    email: field("email"),
    phone: field("phone"),
    notes: field("notes"),
  };

  const problems = validateLessonRequest(values);
  if (problems.length > 0) return { problems, values };

  const decision = await hitRateLimit(RATE_LIMITS.publicForm, clientIp(await headers()));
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

  const { alreadyClaimed } = await createLessonRequest(values, {
    claimBundlerLesson: wantsFreeLesson,
  });
  if (alreadyClaimed) {
    // Two submissions crossed. The request is recorded either way; what they
    // must not be told is that they have a second free lesson coming.
    return {
      problems: ["That free lesson has already been claimed on this email. The club will be in touch."],
      values,
    };
  }

  revalidatePath("/lessons");
  redirect("/lessons?sent=1");
}
