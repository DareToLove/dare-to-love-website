"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, getSupabaseServer } from "@/lib/auth";
import { addMemberNote, deleteMemberNote, memberExists } from "@/lib/queries/members";
import type { MemberNoteKind } from "@/lib/db/types";

const KINDS: MemberNoteKind[] = ["note", "milestone", "issue"];

/** The signed-in staff email, so a note can be asked about months later. */
async function authorEmail(): Promise<string | null> {
  const supa = await getSupabaseServer();
  const {
    data: { user },
  } = await supa.auth.getUser();
  return user?.email ?? null;
}

export async function createMemberNote(formData: FormData) {
  await requireRole("admin");
  const email = String(formData.get("memberEmail") ?? "").trim().toLowerCase();
  const kindRaw = String(formData.get("kind") ?? "note") as MemberNoteKind;
  const kind = KINDS.includes(kindRaw) ? kindRaw : "note";
  const body = String(formData.get("body") ?? "").trim();
  const href = `/admin/members/${encodeURIComponent(email)}`;

  if (!body) redirect(`${href}?error=${encodeURIComponent("Write something before saving.")}`);
  if (!(await memberExists(email))) redirect("/admin/members");

  await addMemberNote(email, kind, body, await authorEmail());
  revalidatePath(href);
  redirect(href);
}

export async function removeMemberNote(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("noteId"));
  const email = String(formData.get("memberEmail") ?? "");
  await deleteMemberNote(id);
  revalidatePath(`/admin/members/${encodeURIComponent(email)}`);
}
