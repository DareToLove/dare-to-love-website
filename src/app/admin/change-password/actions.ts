"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer, currentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";

export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) redirect("/admin/change-password?error=short");
  if (password !== confirm) redirect("/admin/change-password?error=mismatch");

  const supa = await getSupabaseServer();
  const { data: userData, error: userError } = await supa.auth.getUser();
  if (userError || !userData.user) redirect("/admin/login");

  const { error } = await supa.auth.updateUser({ password });
  if (error) redirect("/admin/change-password?error=weak");

  // app_metadata is writable only through the service-role admin API, so the
  // user cannot bypass the forced password change from a browser client.
  const { error: metadataError } = await getSupabaseAdmin().auth.admin.updateUserById(
    userData.user.id,
    {
      app_metadata: {
        ...userData.user.app_metadata,
        must_change_password: false,
      },
    }
  );
  if (metadataError) redirect("/admin/change-password?error=save");

  const u = await currentUser();
  redirect(u?.role === "vendor" ? "/vendor" : "/admin");
}
