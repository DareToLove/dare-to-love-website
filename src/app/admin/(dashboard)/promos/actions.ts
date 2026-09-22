"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { MAX_BATCH, batchCodes, normalizeCode } from "@/lib/dropin-code";
import { createPromoCode, setPromoActive, setPromoExpiry } from "@/lib/queries/promo-codes";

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
  const count = Number(formData.get("count") ?? 1);

  if (!/^[A-Z0-9-]{3,32}$/.test(code))
    fail("Codes are 3–32 characters: letters, numbers and dashes.");
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH)
    fail(`How many: 1 to ${MAX_BATCH}.`);
  if (count > 1 && code.length > 27) fail("A batch stem is 27 characters or fewer.");
  if (kind !== "percent" && kind !== "amount") fail("Choose a percentage or a dollar amount.");
  if (kind === "percent" && (!Number.isInteger(rawValue) || rawValue < 1 || rawValue > 100))
    fail("A percentage must be between 1 and 100.");
  if (kind === "amount" && !(rawValue > 0)) fail("A dollar amount must be more than zero.");
  if (!Number.isInteger(totalUses) || totalUses < 1) fail("Uses must be 1 or more.");
  if (!(minSpend >= 0)) fail("Minimum spend can't be negative.");

  // The form takes dollars because that's how staff think about a promo; the
  // database stores cents everywhere.
  const value = kind === "amount" ? Math.round(rawValue * 100) : rawValue;

  for (const c of batchCodes(code, count)) {
    const res = await createPromoCode({
      code: c,
      kind,
      value,
      expiresAt,
      totalUses,
      programId,
      minSpendCents: Math.round(minSpend * 100),
      note,
    });
    if (!res.ok) fail(res.error);
  }

  revalidatePath("/admin/promos");
  redirect(count > 1 ? `/admin/promos?made=${count}&stem=${encodeURIComponent(code)}` : "/admin/promos");
}

/**
 * Moves a promo's expiry, or clears it.
 *
 * Extending beats re-issuing: a code already handed to a group keeps working,
 * and the uses spent against it stay on the same row, so the count of who was
 * covered does not split across two codes.
 */
export async function updatePromoExpiry(formData: FormData) {
  await requireRole("admin");
  const raw = String(formData.get("expiresAt") ?? "").trim();
  if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) fail("Enter an expiry date, or leave it empty.");
  await setPromoExpiry(String(formData.get("promoId")), raw || null);
  revalidatePath("/admin/promos");
}

export async function togglePromo(formData: FormData) {
  await requireRole("admin");
  await setPromoActive(String(formData.get("promoId")), String(formData.get("active")) === "1");
  revalidatePath("/admin/promos");
}
