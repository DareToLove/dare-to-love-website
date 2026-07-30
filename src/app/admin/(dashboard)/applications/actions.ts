"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { deleteDraftById } from "@/lib/queries/application-drafts";

export async function discardDraft(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("draftId") ?? "");
  if (!/^\d+$/.test(id)) return;
  await deleteDraftById(id);
  revalidatePath("/admin/applications");
}
