"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { exec } from "@/lib/db/mysql";
import { normalizeCode } from "@/lib/dropin-code";
import { findDropinCode } from "@/lib/queries/dropin-codes";

function fail(message: string): never {
  redirect(`/admin/codes?error=${encodeURIComponent(message)}`);
}

export async function createDropinCode(formData: FormData) {
  await requireRole("admin");
  const code = normalizeCode(String(formData.get("code") ?? ""));
  const freeNights = Number(formData.get("freeNights") ?? 1);
  const totalUses = Number(formData.get("totalUses") ?? 1);
  const expiresAt = String(formData.get("expiresAt") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;
  // An unchecked box sends nothing at all, which is the "anyone may use it" case
  // every code has had until now.
  const newPlayersOnly = formData.get("newPlayersOnly") !== null;

  if (!/^[A-Z0-9-]{3,32}$/.test(code))
    fail("Codes are 3–32 characters: letters, numbers and dashes.");
  if (!Number.isInteger(freeNights) || freeNights < 1) fail("Free nights must be 1 or more.");
  if (!Number.isInteger(totalUses) || totalUses < 1) fail("Uses must be 1 or more.");
  if (await findDropinCode(code)) fail(`${code} already exists.`);

  await exec(
    `INSERT INTO dtl_dropin_codes
       (code, freeNights, usesRemaining, totalUses, expiresAt, note, newPlayersOnly)
     VALUES (?,?,?,?,?,?,?)`,
    [code, freeNights, totalUses, totalUses, expiresAt, note, newPlayersOnly ? 1 : 0]
  );
  revalidatePath("/admin/codes");
  redirect("/admin/codes");
}

export async function setDropinCodeActive(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("codeId"));
  const active = String(formData.get("active")) === "1";
  await exec(`UPDATE dtl_dropin_codes SET active = ? WHERE id = ?`, [active ? 1 : 0, id]);
  revalidatePath("/admin/codes");
}

/** Tops a code back up without changing what it's worth. */
export async function addDropinCodeUses(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("codeId"));
  const add = Number(formData.get("addUses") ?? 0);
  if (!Number.isInteger(add) || add < 1) fail("Add a whole number of uses.");
  await exec(
    `UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining + ?, totalUses = totalUses + ?
      WHERE id = ?`,
    [add, add, id]
  );
  revalidatePath("/admin/codes");
}
