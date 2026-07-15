"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";
import { redirect } from "next/navigation";

export async function createVendor(formData: FormData) {
  await requireRole("admin");
  const businessName = String(formData.get("businessName") ?? "").trim();
  const contactEmail = String(formData.get("contactEmail") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!businessName || !contactEmail || password.length < 8) {
    redirect("/admin/vendors?error=Fill all fields; password needs 8+ characters");
  }

  const db = getSupabaseAdmin();
  const { data: user, error: userErr } = await db.auth.admin.createUser({
    email: contactEmail,
    password,
    email_confirm: true,
  });
  if (userErr || !user.user) {
    redirect(`/admin/vendors?error=${encodeURIComponent(userErr?.message ?? "could not create user")}`);
  }
  await db.from("profiles").insert({ user_id: user.user.id, role: "vendor" });
  await db.from("vendors").insert({
    user_id: user.user.id,
    business_name: businessName,
    contact_email: contactEmail,
  });
  revalidatePath("/admin/vendors");
  redirect("/admin/vendors");
}

export async function setPostStatus(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("postId"));
  const status = String(formData.get("status"));
  if (!["approved", "archived", "pending_approval"].includes(status)) return;
  await getSupabaseAdmin().from("vendor_posts").update({ status }).eq("id", id);
  revalidatePath("/admin/vendors");
  revalidatePath("/partners");
}
