"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, getSupabaseServer } from "@/lib/auth";
import {
  addMemberNote,
  deleteMemberNote,
  getMemberNotes,
  getMemberRegistrations,
  memberExists,
  type MemberRegistration,
} from "@/lib/queries/members";
import { memberHref, normalizeEmail, normalizeName } from "@/lib/member-key";
import type { MemberNote, MemberNoteKind } from "@/lib/db/types";

const KINDS: MemberNoteKind[] = ["note", "milestone", "issue"];

/** The signed-in staff email, so a note can be asked about months later. */
async function authorEmail(): Promise<string | null> {
  const supa = await getSupabaseServer();
  const {
    data: { user },
  } = await supa.auth.getUser();
  return user?.email ?? null;
}

export interface MemberDetail {
  registrations: MemberRegistration[];
  notes: MemberNote[];
}

/**
 * What opening a member row shows. Loaded on demand rather than with the list:
 * the list is one query however many members it holds, and most rows are never
 * opened.
 */
export async function getMemberDetail(email: string, name: string): Promise<MemberDetail> {
  await requireRole("admin");
  const [registrations, notes] = await Promise.all([
    getMemberRegistrations(email, name),
    getMemberNotes(email, name),
  ]);
  return { registrations, notes };
}

export async function createMemberNote(formData: FormData) {
  await requireRole("admin");
  const email = normalizeEmail(String(formData.get("memberEmail") ?? ""));
  const name = normalizeName(String(formData.get("memberName") ?? ""));
  const kindRaw = String(formData.get("kind") ?? "note") as MemberNoteKind;
  const kind = KINDS.includes(kindRaw) ? kindRaw : "note";
  const body = String(formData.get("body") ?? "").trim();
  const href = memberHref(email, name);

  if (!body) redirect(`${href}&error=${encodeURIComponent("Write something before saving.")}`);
  if (!(await memberExists(email, name))) redirect("/admin/members");

  await addMemberNote(email, name, kind, body, await authorEmail());
  revalidatePath(href);
  redirect(href);
}

export async function removeMemberNote(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("noteId"));
  const email = String(formData.get("memberEmail") ?? "");
  const name = String(formData.get("memberName") ?? "");
  await deleteMemberNote(id);
  revalidatePath(memberHref(email, name));
}
