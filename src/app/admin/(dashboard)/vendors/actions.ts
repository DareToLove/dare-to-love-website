"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";
import { exec } from "@/lib/db/mysql";
import { redirect } from "next/navigation";

export async function createVendor(formData: FormData) {
  await requireRole("admin");
  const businessName = String(formData.get("businessName") ?? "").trim();
  const contactEmail = String(formData.get("contactEmail") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!businessName || !contactEmail || password.length < 8) {
    redirect("/admin/vendors?error=Fill all fields; password needs 8+ characters");
  }

  // Vendor login stays on Supabase Auth; the vendor profile lives in the shared
  // MySQL DB (dtl_vendors), keyed by the Supabase user id.
  const db = getSupabaseAdmin();
  const { data: user, error: userErr } = await db.auth.admin.createUser({
    email: contactEmail,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true },
  });
  if (userErr || !user.user) {
    redirect(`/admin/vendors?error=${encodeURIComponent(userErr?.message ?? "could not create user")}`);
  }
  await db.from("profiles").insert({ user_id: user.user.id, role: "vendor" });
  await exec(
    `INSERT INTO dtl_vendors (supabaseUserId, businessName, contactEmail) VALUES (?, ?, ?)`,
    [user.user.id, businessName, contactEmail]
  );
  revalidatePath("/admin/vendors");
  redirect("/admin/vendors");
}

export async function setPostStatus(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("postId"));
  const status = String(formData.get("status"));
  if (!["approved", "archived", "pending_approval"].includes(status)) return;
  await exec(`UPDATE dtl_vendor_posts SET status = ? WHERE id = ?`, [status, id]);
  revalidatePath("/admin/vendors");
  revalidatePath("/partners");
}
