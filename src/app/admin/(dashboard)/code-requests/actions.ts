"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { approveCodeRequest, declineCodeRequest } from "@/lib/queries/code-requests";

const idFrom = (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  return /^\d+$/.test(id) ? id : null;
};

/** Mints the code and emails the player. */
export async function approveRequest(formData: FormData) {
  const staff = await requireRole("admin");
  const id = idFrom(formData);
  if (id) await approveCodeRequest(id, staff.email ?? "staff");
  revalidatePath("/admin/code-requests");
}

export async function declineRequest(formData: FormData) {
  const staff = await requireRole("admin");
  const id = idFrom(formData);
  if (id) await declineCodeRequest(id, staff.email ?? "staff");
  revalidatePath("/admin/code-requests");
}
