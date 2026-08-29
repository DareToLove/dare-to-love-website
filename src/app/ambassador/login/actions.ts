"use server";

import { signInAs } from "@/lib/auth";

export async function signIn(formData: FormData) {
  await signInAs(
    "ambassador",
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? "")
  );
}
