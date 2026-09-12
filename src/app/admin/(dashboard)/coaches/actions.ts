"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";
import { approveReview, deleteReview } from "@/lib/queries/coaches";

export async function upsertCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  // The public profile. A photo is a URL the club hosts elsewhere, as venue
  // photos are; an empty box clears it. An unchecked box sends nothing = off.
  const photoUrl = String(formData.get("photoUrl") ?? "").trim() || null;
  const bio = String(formData.get("bio") ?? "").trim().slice(0, 2000);
  const listed = formData.get("listed") !== null ? 1 : 0;
  if (id) {
    await exec(
      `UPDATE dtl_coaches SET name = ?, email = ?, phone = ?, photoUrl = ?, bio = ?, listed = ? WHERE id = ?`,
      [name, email, phone, photoUrl, bio, listed, id]
    );
  } else {
    await exec(
      `INSERT INTO dtl_coaches (name, email, phone, photoUrl, bio, listed) VALUES (?, ?, ?, ?, ?, ?)`,
      [name, email, phone, photoUrl, bio, listed]
    );
  }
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
