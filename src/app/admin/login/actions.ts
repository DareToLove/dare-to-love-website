"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer, currentUser } from "@/lib/auth";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const supa = await getSupabaseServer();
  const { error } = await supa.auth.signInWithPassword({ email, password });
  if (error) redirect("/admin/login?error=1");
  const u = await currentUser();
  if (u?.role === "vendor") redirect("/vendor");
  redirect("/admin");
}

export async function signOut() {
  const supa = await getSupabaseServer();
  await supa.auth.signOut();
  redirect("/admin/login");
}
