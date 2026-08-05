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
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import { isValidDob } from "@/lib/dob";
import { todayToronto } from "@/lib/dates";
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
  const res = await exec(`UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ?`, [id]);
  // The night is no longer being played, so any code that paid for it is owed
  // back to whoever holds it.
  if (res.affectedRows > 0) {
    await releaseRedemptionForRegistration(id);
    await releasePromoForRegistration(id);
  }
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
  const dobRaw = String(formData.get("dob") ?? "").trim();
  const dob = dobRaw && isValidDob(dobRaw, todayToronto()) ? dobRaw : null;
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
      dob,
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
