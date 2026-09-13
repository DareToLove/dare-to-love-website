"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";
import { approveReview, coachProfileFromForm, deleteReview, saveCoach } from "@/lib/queries/coaches";

export async function upsertCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const profile = coachProfileFromForm(formData);
  if (!profile.name) return;
  // An unchecked box sends nothing = off. Ticking it on a self-registered
  // coach is the approval: they appear on /coaches with what they wrote.
  await saveCoach(id || null, profile, formData.get("listed") !== null);
  revalidatePath("/admin/coaches");
  revalidatePath("/coaches");
}

export async function approveCoachReview(formData: FormData) {
  await requireRole("admin");
  await approveReview(String(formData.get("id")));
  revalidatePath("/admin/coaches");
  revalidatePath("/coaches");
}

export async function deleteCoachReview(formData: FormData) {
  await requireRole("admin");
  await deleteReview(String(formData.get("id")));
  revalidatePath("/admin/coaches");
  revalidatePath("/coaches");
}

export async function deleteCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id"));
  await exec(`DELETE FROM dtl_coaches WHERE id = ?`, [id]);
  revalidatePath("/admin/coaches");
}

export async function toggleAssignment(formData: FormData) {
  await requireRole("admin");
  const coachId = String(formData.get("coachId"));
  const sessionDateId = String(formData.get("sessionDateId"));
  const existing = await one<{ coachId: number }>(
    `SELECT coachId FROM dtl_coach_assignments WHERE coachId = ? AND sessionDateId = ?`,
    [coachId, sessionDateId]
  );
  if (existing) {
    await exec(
      `DELETE FROM dtl_coach_assignments WHERE coachId = ? AND sessionDateId = ?`,
      [coachId, sessionDateId]
    );
  } else {
    await exec(
      `INSERT INTO dtl_coach_assignments (coachId, sessionDateId) VALUES (?, ?)`,
      [coachId, sessionDateId]
    );
  }
  revalidatePath("/admin/coaches");
}
