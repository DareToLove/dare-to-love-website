"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { normalizeCode } from "@/lib/promo-code";
import { createPromoCode, setPromoActive } from "@/lib/queries/promo-codes";

function fail(message: string): never {
  redirect(`/admin/promos?error=${encodeURIComponent(message)}`);
}

export async function createPromo(formData: FormData) {
  await requireRole("admin");
  const code = normalizeCode(String(formData.get("code") ?? ""));
  const kind = String(formData.get("kind") ?? "percent");
  const rawValue = Number(formData.get("value") ?? 0);
  const totalUses = Number(formData.get("totalUses") ?? 1);
  const expiresAt = String(formData.get("expiresAt") ?? "").trim() || null;
  const programId = String(formData.get("programId") ?? "").trim() || null;
  const minSpend = Number(formData.get("minSpend") ?? 0);
  const note = String(formData.get("note") ?? "").trim();

  if (!/^[A-Z0-9-]{3,32}$/.test(code))
    fail("Codes are 3–32 characters: letters, numbers and dashes.");
  if (kind !== "percent" && kind !== "amount") fail("Choose a percentage or a dollar amount.");
  if (kind === "percent" && (!Number.isInteger(rawValue) || rawValue < 1 || rawValue > 100))
    fail("A percentage must be between 1 and 100.");
  if (kind === "amount" && !(rawValue > 0)) fail("A dollar amount must be more than zero.");
  if (!Number.isInteger(totalUses) || totalUses < 1) fail("Uses must be 1 or more.");
  if (!(minSpend >= 0)) fail("Minimum spend can't be negative.");

  // The form takes dollars because that's how staff think about a promo; the
  // database stores cents everywhere.
  const value = kind === "amount" ? Math.round(rawValue * 100) : rawValue;

  const res = await createPromoCode({
    code,
    kind,
    value,
    expiresAt,
    totalUses,
    programId,
    minSpendCents: Math.round(minSpend * 100),
    note,
  });
  if (!res.ok) fail(res.error);

  revalidatePath("/admin/promos");
  redirect("/admin/promos");
}

export async function togglePromo(formData: FormData) {
  await requireRole("admin");
  await setPromoActive(String(formData.get("promoId")), String(formData.get("active")) === "1");
  revalidatePath("/admin/promos");
}
