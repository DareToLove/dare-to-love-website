"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { exec } from "@/lib/db/mysql";
import { MAX_BATCH, MAX_CODE_NOTE, batchCodes, normalizeCode } from "@/lib/dropin-code";
import { findDropinCode } from "@/lib/queries/dropin-codes";
import { normalizeEmail } from "@/lib/member-key";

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
  const count = Number(formData.get("count") ?? 1);
  // Stored the way the registration form's address is compared, so a code
  // issued to "Jay@Example.com" still opens for jay@example.com.
  const issuedTo = normalizeEmail(String(formData.get("issuedToEmail") ?? "")) || null;

  if (!/^[A-Z0-9-]{3,32}$/.test(code))
    fail("Codes are 3–32 characters: letters, numbers and dashes.");
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH)
    fail(`How many: 1 to ${MAX_BATCH}.`);
  if (count > 1 && code.length > 27) fail("A batch stem is 27 characters or fewer.");
  if (!Number.isInteger(freeNights) || freeNights < 1) fail("Free nights must be 1 or more.");
  if (!Number.isInteger(totalUses) || totalUses < 1) fail("Uses must be 1 or more.");
  // One code is checked before it is written; a batch's suffixes are random
  // enough that a clash is left to the unique index, which one retry clears.
  if (count === 1 && (await findDropinCode(code))) fail(`${code} already exists.`);
  if (issuedTo && !issuedTo.includes("@")) fail("Only for: that is not an email address.");
  if (issuedTo && count > 1) fail("A code for one person is one code, not a batch.");
  // The database refuses an over-long value outright (strict mode), and that
  // used to surface as a bare "This page couldn't load" (Marie, 2026-12-09).
  if (note && note.length > MAX_CODE_NOTE)
    fail(`The note is ${note.length} characters; keep it to ${MAX_CODE_NOTE}.`);
  if (issuedTo && issuedTo.length > 320) fail("Only for: that email address is too long.");
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) fail("Enter an expiry date, or leave it empty.");

  // A double-click, or a batch suffix that clashes, lands on the unique index.
  // Say so instead of crashing; the codes before it in a batch are kept.
  let made = 0;

  for (const c of batchCodes(code, count)) {
    try {
      await exec(
        `INSERT INTO dtl_dropin_codes
           (code, freeNights, usesRemaining, totalUses, expiresAt, note, newPlayersOnly, issuedToEmail)
         VALUES (?,?,?,?,?,?,?,?)`,
        [c, freeNights, totalUses, totalUses, expiresAt, note, newPlayersOnly ? 1 : 0, issuedTo]
      );
      made++;
    } catch (e) {
      if ((e as { code?: string }).code !== "ER_DUP_ENTRY") throw e;
      revalidatePath("/admin/codes");
      fail(
        count === 1
          ? `${c} already exists.`
          : `Made ${made} of ${count}; ${c} clashed with an existing code. Create the rest again.`
      );
    }
  }
  revalidatePath("/admin/codes");
  redirect(count > 1 ? `/admin/codes?made=${count}&stem=${encodeURIComponent(code)}` : "/admin/codes");
}

export async function setDropinCodeActive(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("codeId"));
  const active = String(formData.get("active")) === "1";
  await exec(`UPDATE dtl_dropin_codes SET active = ? WHERE id = ?`, [active ? 1 : 0, id]);
  revalidatePath("/admin/codes");
}

/**
 * Moves a code's expiry, or clears it.
 *
 * Extending is the point: a pass sold for "up to 12 nights before December 18"
 * gets pushed out when the club loses nights to gym repairs, and re-issuing the
 * code would strand the uses already spent against the old one.
 */
export async function setDropinCodeExpiry(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("codeId"));
  const raw = String(formData.get("expiresAt") ?? "").trim();
  if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) fail("Enter an expiry date, or leave it empty.");
  await exec(`UPDATE dtl_dropin_codes SET expiresAt = ? WHERE id = ?`, [raw || null, id]);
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
