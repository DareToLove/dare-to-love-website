"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer, currentUser } from "@/lib/auth";

export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) redirect("/admin/change-password?error=short");
  if (password !== confirm) redirect("/admin/change-password?error=mismatch");

  const supa = await getSupabaseServer();
  // Clears the temporary-password flag at the same time it sets the new password.
  const { error } = await supa.auth.updateUser({
    password,
    data: { must_change_password: false },
  });
  if (error) redirect("/admin/change-password?error=weak");

  const u = await currentUser();
  redirect(u?.role === "vendor" ? "/vendor" : "/admin");
}
