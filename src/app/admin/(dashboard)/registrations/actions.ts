"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { exec } from "@/lib/db/mysql";
import {
  insertRegistration,
  getRegistrationById,
  sendRegistrationEmails,
} from "@/lib/queries/registrations";
import type { AgeBracket } from "@/lib/db/types";

export async function markPaid(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'paid' WHERE id = ? AND status = 'pending_payment'`,
    [id]
  );
  if (res.affectedRows > 0) {
    const reg = await getRegistrationById(id);
    if (reg) {
      try {
        await sendRegistrationEmails(reg);
      } catch (e) {
        console.error("mark-paid email failed", e);
      }
    }
  }
  revalidatePath("/admin/registrations");
}

export async function cancelRegistration(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("registrationId"));
  await exec(`UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ?`, [id]);
  revalidatePath("/admin/registrations");
}

export async function createManualRegistration(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId"));
  const priceOptionId = String(formData.get("priceOptionId"));
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const ageBracket = String(formData.get("ageBracket") ?? "18-49") as AgeBracket;
  const skillLevel = String(formData.get("skillLevel") ?? "");
  const paid = formData.get("markPaid") === "on";

  if (!firstName || !lastName || !sessionId || !priceOptionId) {
    redirect("/admin/registrations/new?error=Please fill in name, session and package");
  }

  const result = await insertRegistration(
    {
      sessionId,
      priceOptionId,
      selectedDateIds: [],
      firstName,
      lastName,
      email: email || "unknown@daretolovesports.ca",
      phone,
      ageBracket,
      skillLevel,
      waiverAccepted: true, // collected verbally for phone registrations
      paymentMethod: "etransfer",
    },
    { method: "manual", status: paid ? "paid" : "pending_payment" }
  );

  if (!result.ok) {
    redirect(`/admin/registrations/new?error=${encodeURIComponent(result.error)}`);
  }
  revalidatePath("/admin/registrations");
  redirect("/admin/registrations");
}
