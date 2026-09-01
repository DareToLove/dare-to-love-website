"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import {
  cancelClinicSignup,
  markClinicSignupPaid,
  saveClinic,
  setClinicCancelled,
} from "@/lib/queries/clinics";

function fail(message: string): never {
  redirect(`/admin/clinics?error=${encodeURIComponent(message)}`);
}

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function saveClinicAction(formData: FormData) {
  await requireRole("admin");

  const id = text(formData, "clinicId") || undefined;
  const sessionDateId = text(formData, "sessionDateId");
  const title = text(formData, "title");
  const rawCapacity = text(formData, "capacity");
  // Staff type dollars; the database stores cents, like every other price here.
  const feeCents = Math.round(Number(formData.get("fee") ?? 0) * 100);

  if (!title) fail("Give the clinic a name.");
  if (!id && !/^\d+$/.test(sessionDateId)) fail("Pick the night the clinic runs on.");
  if (!Number.isInteger(feeCents) || feeCents < 0) fail("The drop-in price has to be zero or more.");
  if (rawCapacity && !/^\d+$/.test(rawCapacity)) fail("A cap has to be a whole number, or blank for no cap.");

  await saveClinic({
    id,
    sessionDateId,
    title,
    coachId: text(formData, "coachId") || null,
    description: text(formData, "description"),
    room: text(formData, "room"),
    startTime: text(formData, "startTime") || null,
    endTime: text(formData, "endTime") || null,
    capacity: rawCapacity ? Number(rawCapacity) : null,
    feeCents,
  });

  revalidatePath("/admin/clinics");
  redirect("/admin/clinics");
}

export async function toggleClinicCancelled(formData: FormData) {
  await requireRole("admin");
  const clinicId = String(formData.get("clinicId"));
  await setClinicCancelled(clinicId, formData.get("cancel") === "1");
  revalidatePath("/admin/clinics");
  revalidatePath(`/clinic/${clinicId}`);
}

export async function markSignupPaid(formData: FormData) {
  await requireRole("admin");
  await markClinicSignupPaid(String(formData.get("signupId")));
  revalidatePath("/admin/clinics");
}

export async function removeSignup(formData: FormData) {
  await requireRole("admin");
  const clinicId = String(formData.get("clinicId"));
  await cancelClinicSignup(String(formData.get("signupId")));
  revalidatePath("/admin/clinics");
  revalidatePath(`/clinic/${clinicId}`);
}
