"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";

export async function toggleSessionDate(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionDateId"));
  const db = getSupabaseAdmin();
  const { data } = await db.from("session_dates").select("status").eq("id", id).single();
  if (!data) return;
  await db
    .from("session_dates")
    .update({ status: data.status === "available" ? "cancelled" : "available" })
    .eq("id", id);
  revalidatePath("/admin/calendar");
}

export async function updateSession(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionId"));
  const startTime = String(formData.get("startTime"));
  const endTime = String(formData.get("endTime"));
  const capacityRaw = String(formData.get("capacity") ?? "");
  const capacity = capacityRaw ? Number(capacityRaw) : null;
  const db = getSupabaseAdmin();
  await db
    .from("sessions")
    .update({ start_time: startTime, end_time: endTime, capacity })
    .eq("id", id);
  revalidatePath("/admin/calendar");
}

export async function updatePriceOption(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("priceOptionId"));
  const label = String(formData.get("label"));
  const amount = Math.round(Number(formData.get("amountDollars")) * 100);
  if (!Number.isFinite(amount) || amount < 0) return;
  const db = getSupabaseAdmin();
  await db.from("price_options").update({ label, amount_cents: amount }).eq("id", id);
  revalidatePath("/admin/calendar");
}
