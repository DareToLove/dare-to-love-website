"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requestActor, getSupabaseServer } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { addSanction, liftSanction, sanctionsFor } from "@/lib/queries/sanctions";
import { sanctionInputError, type Sanction, type SanctionLevel } from "@/lib/sanctions";
import {
  addMemberNote,
  deleteMemberNote,
  getMemberNotes,
  getMemberRegistrations,
  memberExists,
  updateMemberDetails,
  type MemberRegistration,
} from "@/lib/queries/members";
import { bracketFromDob, isValidDob } from "@/lib/dob";
import { todayToronto } from "@/lib/dates";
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
  /** Warnings and bans, newest first, lifted ones included. */
  sanctions: Sanction[];
}

/**
 * What opening a member row shows. Loaded on demand rather than with the list:
 * the list is one query however many members it holds, and most rows are never
 * opened.
 */
export async function getMemberDetail(email: string, name: string): Promise<MemberDetail> {
  await requireRole("admin");
  const [registrations, notes, sanctions] = await Promise.all([
    getMemberRegistrations(email, name),
    getMemberNotes(email, name),
    sanctionsFor(email, name),
  ]);
  return { registrations, notes, sanctions };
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

/**
 * Warn a member, or stop them booking.
 *
 * Audited, and required to carry a reason. This is the most disputable thing
 * staff can do to a member - the first question afterwards is always who did it
 * and why, sometimes months later - so both are recorded before anything else
 * happens, and lifting one keeps the row rather than deleting the history.
 */
export async function applySanction(formData: FormData) {
  const { userId, email: staffEmail } = await requireRole("admin");
  const email = normalizeEmail(String(formData.get("memberEmail") ?? ""));
  const name = normalizeName(String(formData.get("memberName") ?? ""));
  const level = String(formData.get("level") ?? "warning");
  const reason = String(formData.get("reason") ?? "");
  const href = memberHref(email, name);

  const problem = sanctionInputError(level, reason);
  if (problem) redirect(`${href}&error=${encodeURIComponent(problem)}`);
  if (!(await memberExists(email, name))) redirect("/admin/members");

  await addSanction({
    email,
    name,
    level: level as SanctionLevel,
    reason,
    authorEmail: staffEmail ?? null,
  });

  const actor = await requestActor();
  await recordSecurityEvent("member.sanctioned", {
    actorUserId: userId,
    actorEmail: staffEmail,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: `${level} on ${email} (${name || "whole address"})`,
  });

  revalidatePath(href);
  redirect(href);
}

/** Lift a sanction. The row stays, marked with who lifted it and when. */
export async function removeSanction(formData: FormData) {
  const { userId, email: staffEmail } = await requireRole("admin");
  const id = String(formData.get("sanctionId"));
  const email = String(formData.get("memberEmail") ?? "");
  const name = String(formData.get("memberName") ?? "");

  const lifted = await liftSanction(id, staffEmail ?? null);
  if (lifted) {
    const actor = await requestActor();
    await recordSecurityEvent("member.sanction_lifted", {
      actorUserId: userId,
      actorEmail: staffEmail,
      ip: actor.ip,
      userAgent: actor.userAgent,
      detail: `sanction ${id} on ${email}`,
    });
  }
  revalidatePath(memberHref(email, name));
}

export async function removeMemberNote(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("noteId"));
  const email = String(formData.get("memberEmail") ?? "");
  const name = String(formData.get("memberName") ?? "");
  await deleteMemberNote(id);
  revalidatePath(memberHref(email, name));
}

/**
 * Fixes a person's name, address, phone or birth date on every booking they
 * have. Audited: staff are rewriting what somebody else declared.
 */
export async function saveMemberDetails(formData: FormData) {
  const { userId, email: staffEmail } = await requireRole("admin");
  const email = normalizeEmail(String(formData.get("memberEmail") ?? ""));
  const name = normalizeName(String(formData.get("memberName") ?? ""));
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const newEmail = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const dobRaw = String(formData.get("dob") ?? "").trim();
  const today = todayToronto();
  const back = memberHref(email, name);

  if (!firstName || !lastName || !newEmail.includes("@"))
    redirect(`${back}&error=${encodeURIComponent("Name and email are needed.")}`);
  if (dobRaw && !isValidDob(dobRaw, today))
    redirect(`${back}&error=${encodeURIComponent("That birth date is not valid.")}`);

  await updateMemberDetails(email, name, {
    firstName,
    lastName,
    email: newEmail,
    phone,
    dob: dobRaw || null,
    ageBracket: dobRaw ? bracketFromDob(dobRaw, today) : null,
  });

  const actor = await requestActor();
  await recordSecurityEvent("member.details_edited", {
    actorUserId: userId,
    actorEmail: staffEmail,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: `${email} (${name}) -> ${normalizeEmail(newEmail)} (${firstName} ${lastName})${dobRaw ? ", dob set" : ""}`,
  });

  revalidatePath("/admin/members");
  revalidatePath("/admin/registrations");
  redirect(memberHref(newEmail, `${firstName} ${lastName}`));
}
