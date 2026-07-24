"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";

export async function upsertCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (id) {
    await exec(`UPDATE dtl_coaches SET name = ?, email = ?, phone = ? WHERE id = ?`, [
      name,
      email,
      phone,
      id,
    ]);
  } else {
    await exec(`INSERT INTO dtl_coaches (name, email, phone) VALUES (?, ?, ?)`, [
      name,
      email,
      phone,
    ]);
  }
  revalidatePath("/admin/coaches");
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
