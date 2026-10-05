"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { parseProductForm } from "@/lib/shop";
import {
  cancelOrder,
  createProduct,
  markInterestHandled,
  markOrderPaid,
  markOrderPickedUp,
  updateProduct,
} from "@/lib/queries/shop";

function fail(message: string): never {
  redirect(`/admin/shop?error=${encodeURIComponent(message)}`);
}

function productFields(formData: FormData) {
  const field = (name: string) => String(formData.get(name) ?? "");
  const parsed = parseProductForm({
    name: field("name"),
    description: field("description"),
    price: field("price"),
    stock: field("stock"),
    imageUrl: field("imageUrl"),
  });
  if (!parsed.ok) fail(parsed.error);
  return parsed.value;
}

const id = (formData: FormData) => {
  const value = String(formData.get("id") ?? "");
  if (!/^\d+$/.test(value)) fail("That row was not found.");
  return value;
};

export async function addProduct(formData: FormData) {
  await requireRole("admin");
  await createProduct(productFields(formData));
  revalidatePath("/admin/shop");
  revalidatePath("/shop");
}

export async function saveProduct(formData: FormData) {
  await requireRole("admin");
  await updateProduct(id(formData), { ...productFields(formData), active: formData.get("active") === "on" });
  revalidatePath("/admin/shop");
  revalidatePath("/shop");
}

/** For e-transfer orders: staff saw the money arrive. Emails the buyer once. */
export async function markShopOrderPaid(formData: FormData) {
  await requireRole("admin");
  await markOrderPaid(id(formData));
  revalidatePath("/admin/shop");
}

export async function markShopOrderPickedUp(formData: FormData) {
  await requireRole("admin");
  await markOrderPickedUp(id(formData));
  revalidatePath("/admin/shop");
}

/** Cancels and restocks. Does not refund - a paid card order is refunded in Stripe. */
export async function cancelShopOrder(formData: FormData) {
  await requireRole("admin");
  await cancelOrder(id(formData));
  revalidatePath("/admin/shop");
  revalidatePath("/shop");
}

export async function markShopInterestHandled(formData: FormData) {
  await requireRole("admin");
  await markInterestHandled(id(formData));
  revalidatePath("/admin/shop");
}
