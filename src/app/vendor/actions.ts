"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireVendor } from "@/lib/auth";
import { exec } from "@/lib/db/mysql";
import {
  normalizeBusinessNumber,
  normalizeWebsite,
  resolveServiceType,
  validateVendorProfile,
  type VendorProfileInput,
} from "@/lib/vendor-application";

export async function upsertPost(formData: FormData) {
  const vendor = await requireVendor();
  // Pending and rejected partners get no post form, but the action is still a
  // public endpoint - the status check has to live here too.
  if (!vendor.vendorId || vendor.status !== "approved") redirect("/vendor");
  const vendorId = vendor.vendorId;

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

/**
 * Takes a partner's own post down.
 *
 * Deleted rather than archived: archiving is the club's decision about a post
 * it once approved, and the record of that belongs to the club. This is the
 * partner withdrawing something they wrote, which is theirs to withdraw.
 *
 * `vendorId` is in the WHERE clause, not checked beforehand: the id comes off a
 * form, so the only safe version of "their own post" is one the database
 * enforces in the same statement that does the deleting.
 */
export async function deletePost(formData: FormData) {
  const vendor = await requireVendor();
  if (!vendor.vendorId || vendor.status !== "approved") redirect("/vendor");

  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/vendor");

  await exec(`DELETE FROM dtl_vendor_posts WHERE id = ? AND vendorId = ?`, [id, vendor.vendorId]);
  revalidatePath("/vendor");
  redirect("/vendor");
}

/**
 * Saves the partner's own business details.
 *
 * The same rules the application form uses, from the same function: a business
 * that could not have applied with these details cannot edit its way into them
 * either. What is deliberately not here is the email address, which is the
 * login, and the status, which is the club's to set.
 *
 * A pending partner may edit too. Their alternative is emailing the club to fix
 * a typo in their own phone number while they wait.
 */
export async function saveVendorProfile(formData: FormData) {
  const vendor = await requireVendor();
  if (!vendor.vendorId || vendor.status === "rejected") redirect("/vendor");

  const s = (key: string) => String(formData.get(key) ?? "");
  const input: VendorProfileInput = {
    businessName: s("businessName").trim(),
    serviceType: s("serviceType"),
    serviceTypeOther: s("serviceTypeOther"),
    contactName: s("contactName").trim(),
    phone: s("phone").trim(),
    website: s("website"),
    address: s("address").trim(),
    serviceArea: s("serviceArea").trim(),
    businessNumber: s("businessNumber"),
    description: s("description").trim(),
  };

  const problem = validateVendorProfile(input);
  if (problem) redirect(`/vendor?error=${encodeURIComponent(problem)}#business`);

  // validateVendorProfile has already rejected the unusable values; these calls
  // are for the normalized form the database should hold.
  const website = normalizeWebsite(input.website);
  const serviceType = resolveServiceType(input.serviceType, input.serviceTypeOther);
  const businessNumber = normalizeBusinessNumber(input.businessNumber);
  if (website === false || serviceType === false || businessNumber === false) {
    redirect("/vendor?error=Please check your business details#business");
  }

  await exec(
    `UPDATE dtl_vendors
        SET businessName = ?, contactName = ?, phone = ?, website = ?, description = ?,
            serviceType = ?, address = ?, serviceArea = ?, businessNumber = ?
      WHERE id = ?`,
    [
      input.businessName,
      input.contactName,
      input.phone,
      website,
      input.description,
      serviceType,
      input.address,
      input.serviceArea,
      businessNumber,
      vendor.vendorId,
    ]
  );

  revalidatePath("/vendor");
  revalidatePath("/partners");
  redirect("/vendor?saved=1#business");
}
