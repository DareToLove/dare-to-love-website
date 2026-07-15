"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";

async function vendorFor(userId: string) {
  const { data } = await getSupabaseAdmin()
    .from("vendors")
    .select("id")
    .eq("user_id", userId)
    .single();
  return data?.id as string | undefined;
}

export async function upsertPost(formData: FormData) {
  const { userId } = await requireRole("vendor");
  const vendorId = await vendorFor(userId);
  if (!vendorId) redirect("/admin/login");

  const id = String(formData.get("id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const imageUrl = String(formData.get("imageUrl") ?? "").trim() || null;
  const linkUrl = String(formData.get("linkUrl") ?? "").trim() || null;
  if (!title) redirect("/vendor?error=Please give your post a title");

  const db = getSupabaseAdmin();
  if (id) {
    // Edits re-enter approval; a vendor can only touch their own posts.
    await db
      .from("vendor_posts")
      .update({ title, body, image_url: imageUrl, link_url: linkUrl, status: "pending_approval" })
      .eq("id", id)
      .eq("vendor_id", vendorId);
  } else {
    await db.from("vendor_posts").insert({
      vendor_id: vendorId,
      title,
      body,
      image_url: imageUrl,
      link_url: linkUrl,
      status: "pending_approval",
    });
  }
  revalidatePath("/vendor");
  redirect("/vendor");
}
