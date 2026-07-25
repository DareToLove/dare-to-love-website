"use server";

import { signInAs } from "@/lib/auth";

export async function signIn(formData: FormData) {
  await signInAs(
    "admin",
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? "")
  );
}
