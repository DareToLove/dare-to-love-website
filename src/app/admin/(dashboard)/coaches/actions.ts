"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";

export async function upsertCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const db = getSupabaseAdmin();
  if (id) await db.from("coaches").update({ name, email, phone }).eq("id", id);
  else await db.from("coaches").insert({ name, email, phone });
  revalidatePath("/admin/coaches");
}

export async function deleteCoach(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id"));
  await getSupabaseAdmin().from("coaches").delete().eq("id", id);
  revalidatePath("/admin/coaches");
}

export async function toggleAssignment(formData: FormData) {
  await requireRole("admin");
  const coachId = String(formData.get("coachId"));
  const sessionDateId = String(formData.get("sessionDateId"));
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("coach_assignments")
    .select("coach_id")
    .eq("coach_id", coachId)
    .eq("session_date_id", sessionDateId)
    .maybeSingle();
  if (data) {
    await db
      .from("coach_assignments")
      .delete()
      .eq("coach_id", coachId)
      .eq("session_date_id", sessionDateId);
  } else {
    await db.from("coach_assignments").insert({ coach_id: coachId, session_date_id: sessionDateId });
  }
  revalidatePath("/admin/coaches");
}
