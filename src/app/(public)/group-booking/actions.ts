"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  parseRoster,
  validateGroupBooking,
  type GroupBookingInput,
} from "@/lib/group-booking";
import { createGroupBooking } from "@/lib/queries/group-bookings";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";

export interface GroupFormState {
  problems: string[];
  values: {
    organiserFirstName: string;
    organiserLastName: string;
    organiserEmail: string;
    organiserPhone: string;
    sessionId: string;
    notes: string;
    /** One name per line, "First Last, email" - how a roster is actually kept. */
    roster: string;
  };
}

export const initialGroupState: GroupFormState = {
  problems: [],
  values: {
    organiserFirstName: "",
    organiserLastName: "",
    organiserEmail: "",
    organiserPhone: "",
    sessionId: "",
    notes: "",
    roster: "",
  },
};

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

  const problems = validateGroupBooking(input);
  if (problems.length > 0) return { problems, values };

  const block = registrationBlock(await sanctionsForEmail(values.organiserEmail));
  if (block) return { problems: [block], values };

  const { quote } = await createGroupBooking({ ...input, notes: values.notes });

  revalidatePath("/group-booking");
  redirect(`/group-booking?sent=${quote.people}`);
}
