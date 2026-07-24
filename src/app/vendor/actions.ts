"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";

async function vendorFor(userId: string): Promise<string | undefined> {
  const v = await one<{ id: string }>(
    `SELECT CAST(id AS CHAR) AS id FROM dtl_vendors WHERE supabaseUserId = ?`,
    [userId]
  );
  return v?.id;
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

  if (id) {
    // Edits re-enter approval; a vendor can only touch their own posts.
    await exec(
      `UPDATE dtl_vendor_posts
          SET title = ?, body = ?, imageUrl = ?, linkUrl = ?, status = 'pending_approval'
        WHERE id = ? AND vendorId = ?`,
      [title, body, imageUrl, linkUrl, id, vendorId]
    );
  } else {
    await exec(
      `INSERT INTO dtl_vendor_posts (vendorId, title, body, imageUrl, linkUrl, status)
       VALUES (?, ?, ?, ?, ?, 'pending_approval')`,
      [vendorId, title, body, imageUrl, linkUrl]
    );
  }
  revalidatePath("/vendor");
  redirect("/vendor");
}
