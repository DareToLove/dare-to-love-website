"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { exec } from "@/lib/db/mysql";
import { isVolunteerStatus } from "@/lib/volunteer-application";

export async function setVolunteerStatus(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("volunteerId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!/^\d+$/.test(id) || !isVolunteerStatus(status)) return;
  await exec(`UPDATE dtl_volunteer_applications SET status = ? WHERE id = ?`, [status, id]);
  revalidatePath("/admin/volunteers");
}

export async function saveVolunteerNotes(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("volunteerId") ?? "");
  if (!/^\d+$/.test(id)) return;
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 2000);
  await exec(`UPDATE dtl_volunteer_applications SET notes = ? WHERE id = ?`, [notes || null, id]);
  revalidatePath("/admin/volunteers");
}
