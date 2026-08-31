"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { promotionInputError, type PromotionInput } from "@/lib/promotions";
import { createPromotion, setPromotionActive } from "@/lib/queries/promotions";

function fail(message: string): never {
  redirect(`/admin/campaigns?error=${encodeURIComponent(message)}`);
}

/** A blank date box posts "", which means "no date" rather than a bad one. */
function dateOrNull(formData: FormData, name: string): string | null {
  return String(formData.get(name) ?? "").trim() || null;
}

export async function addPromotion(formData: FormData) {
  await requireRole("admin");

  const input: PromotionInput = {
    name: String(formData.get("name") ?? ""),
    triggerKind: String(formData.get("triggerKind") ?? "season"),
    codesPerBuyer: Number(formData.get("codesPerBuyer") ?? 5),
    freeNights: Number(formData.get("freeNights") ?? 1),
    usesPerCode: Number(formData.get("usesPerCode") ?? 1),
    // An unchecked box posts nothing at all.
    newPlayersOnly: formData.get("newPlayersOnly") !== null,
    codesExpireAt: dateOrNull(formData, "codesExpireAt"),
    startsAt: dateOrNull(formData, "startsAt"),
    endsAt: dateOrNull(formData, "endsAt"),
  };

  // Every rule lives in src/lib/promotions.ts, where it is tested without a
  // database. This action only decides what to do about a refusal.
  const error = promotionInputError(input);
  if (error) fail(error);

  await createPromotion(input);
  revalidatePath("/admin/campaigns");
  redirect("/admin/campaigns");
}

/**
 * Switching a promotion off stops it minting anything more. Codes it already
 * minted keep working - they are in the hands of people who were promised them,
 * and are turned off one at a time from /admin/codes if it ever comes to that.
 */
export async function togglePromotion(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("promotionId"));
  const active = String(formData.get("active")) === "1";
  await setPromotionActive(id, active);
  revalidatePath("/admin/campaigns");
}
