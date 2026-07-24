"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";

export async function toggleSessionDate(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionDateId"));
  const row = await one<{ status: string }>(
    `SELECT status FROM dtl_session_dates WHERE id = ?`,
    [id]
  );
  if (!row) return;
  await exec(`UPDATE dtl_session_dates SET status = ? WHERE id = ?`, [
    row.status === "available" ? "cancelled" : "available",
    id,
  ]);
  revalidatePath("/admin/calendar");
}

export async function updateSession(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionId"));
  const startTime = String(formData.get("startTime"));
  const endTime = String(formData.get("endTime"));
  const capacityRaw = String(formData.get("capacity") ?? "");
  const capacity = capacityRaw ? Number(capacityRaw) : null;
  await exec(
    `UPDATE dtl_sessions SET startTime = ?, endTime = ?, capacity = ? WHERE id = ?`,
    [startTime, endTime, capacity, id]
  );
  revalidatePath("/admin/calendar");
}

export async function updatePriceOption(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("priceOptionId"));
  const label = String(formData.get("label"));
  const amount = Math.round(Number(formData.get("amountDollars")) * 100);
  const saleStart = String(formData.get("saleStart") ?? "").trim() || null;
  const saleEnd = String(formData.get("saleEnd") ?? "").trim() || null;
  if (!Number.isFinite(amount) || amount < 0) return;
  await exec(
    `UPDATE dtl_price_options SET label = ?, amountCents = ?, saleStart = ?, saleEnd = ? WHERE id = ?`,
    [label, amount, saleStart, saleEnd, id]
  );
  revalidatePath("/admin/calendar");
}
