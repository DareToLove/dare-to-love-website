"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { validateLessonExpiry } from "@/lib/lessons";
import {
  BUNDLER_LESSON_EXPIRY_SETTING,
  setLessonRequestStatus,
  setSetting,
} from "@/lib/queries/lessons";
import { setGroupBookingStatus } from "@/lib/queries/group-bookings";

function fail(message: string): never {
  redirect(`/admin/lessons?error=${encodeURIComponent(message)}`);
}

/**
 * The deadline on the free bundler lesson.
 *
 * Blank is a real answer and means it never expires (decided 2026-08-31), so
 * clearing the box is how the club takes a deadline off - not a second button.
 */
export async function saveBundlerExpiry(formData: FormData) {
  await requireRole("admin");
  const parsed = validateLessonExpiry(String(formData.get("expiresAt") ?? ""));
  if ("problem" in parsed) fail(parsed.problem);

  await setSetting(BUNDLER_LESSON_EXPIRY_SETTING, parsed.value);
  revalidatePath("/admin/lessons");
  revalidatePath("/lessons");
  redirect("/admin/lessons");
}

export async function updateLessonRequest(formData: FormData) {
  await requireRole("admin");
  const status = String(formData.get("status") ?? "new");
  if (status !== "new" && status !== "booked" && status !== "closed") {
    fail("Choose a status for the request.");
  }
  await setLessonRequestStatus(
    String(formData.get("requestId")),
    status,
    String(formData.get("staffNote") ?? "").trim().slice(0, 500)
  );
  revalidatePath("/admin/lessons");
}

export async function updateGroupBooking(formData: FormData) {
  await requireRole("admin");
  const status = String(formData.get("status") ?? "new");
  if (status !== "new" && status !== "confirmed" && status !== "cancelled") {
    fail("Choose a status for the group.");
  }
  await setGroupBookingStatus(String(formData.get("bookingId")), status);
  revalidatePath("/admin/lessons");
}
