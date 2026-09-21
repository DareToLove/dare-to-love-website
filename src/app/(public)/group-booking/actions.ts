"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  parseRoster,
  validateGroupBooking,
  type GroupBookingInput,
  type GroupFormState,
} from "@/lib/group-booking";
import { createGroupBooking } from "@/lib/queries/group-bookings";
import { RATE_LIMITS, clientIp, retryMessage } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";
import { looksLikeBotSubmission } from "@/lib/form-spam";

/**
 * Booking a season for a group, as one act.
 *
 * The price is worked out from the roster that is stored, in the transaction
 * that stores it - never from a number the browser sent. A group of four asking
 * for the twenty-four rate gets the four rate, and finds that out here rather
 * than at the door.
 *
 * Nothing is charged. The organiser is called back with the total, because a
 * group booking is a conversation about who is actually coming.
 */
export async function submitGroupBooking(
  _state: GroupFormState,
  formData: FormData
): Promise<GroupFormState> {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const values = {
    organiserFirstName: field("organiserFirstName"),
    organiserLastName: field("organiserLastName"),
    organiserEmail: field("organiserEmail"),
    organiserPhone: field("organiserPhone"),
    sessionId: field("sessionId"),
    notes: field("notes"),
    roster: String(formData.get("roster") ?? ""),
  };

  const input: GroupBookingInput = {
    organiserFirstName: values.organiserFirstName,
    organiserLastName: values.organiserLastName,
    organiserEmail: values.organiserEmail,
    organiserPhone: values.organiserPhone,
    sessionId: values.sessionId,
    members: parseRoster(values.roster),
  };

  if (looksLikeBotSubmission(`${values.organiserFirstName} ${values.organiserLastName}`, [values.notes]))
    redirect(`/group-booking?sent=${input.members.length}`);

  const problems = validateGroupBooking(input);
  if (problems.length > 0) return { problems, values };

  const decision = await hitRateLimit(RATE_LIMITS.publicForm, clientIp(await headers()));
  if (!decision.allowed) return { problems: [retryMessage(decision.retryAfterSeconds)], values };

  const block = registrationBlock(await sanctionsForEmail(values.organiserEmail));
  if (block) return { problems: [block], values };

  const { quote } = await createGroupBooking({ ...input, notes: values.notes });

  revalidatePath("/group-booking");
  redirect(`/group-booking?sent=${quote.people}`);
}
