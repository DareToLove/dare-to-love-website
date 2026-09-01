import "server-only";
import { q, exec } from "@/lib/db/mysql";
import { normalizeEmail, normalizeName } from "@/lib/member-key";
import type { Sanction, SanctionLevel } from "@/lib/sanctions";

/**
 * Warnings and bans on members: the database half of src/lib/sanctions.ts.
 *
 * Keyed on the address plus the normalised name, the same pair
 * src/lib/queries/members.ts calls one member, so a household on one email can
 * carry a sanction on one person without it landing on everybody.
 */

const COLS = `CAST(id AS CHAR) AS id, memberEmail AS member_email,
  memberName AS member_name, level, reason, authorEmail AS author_email,
  createdAt AS created_at, liftedAt AS lifted_at, liftedBy AS lifted_by`;

/**
 * Every sanction touching one person, lifted ones included.
 *
 * A row with an empty `memberName` covers the whole address, so it is returned
 * for anybody booking on it - that is the escalation the empty name means.
 */
export async function sanctionsFor(email: string, name: string): Promise<Sanction[]> {
  return q<Sanction>(
    `SELECT ${COLS} FROM dtl_member_sanctions
      WHERE memberEmail = ? AND (memberName = '' OR memberName = ?)
      ORDER BY createdAt DESC`,
    [normalizeEmail(email), normalizeName(name)]
  );
}

/**
 * Sanctions on an address, whoever they name.
 *
 * Used by the registration guard, which knows the address and the name being
 * booked for but has no member row to look up yet.
 */
export async function sanctionsForEmail(email: string): Promise<Sanction[]> {
  return q<Sanction>(
    `SELECT ${COLS} FROM dtl_member_sanctions WHERE memberEmail = ? ORDER BY createdAt DESC`,
    [normalizeEmail(email)]
  );
}

/** Every member with something in force, for the admin list. */
export async function activeSanctionKeys(): Promise<Map<string, SanctionLevel>> {
  const rows = await q<{ member_email: string; member_name: string; level: SanctionLevel }>(
    `SELECT memberEmail AS member_email, memberName AS member_name, level
       FROM dtl_member_sanctions
      WHERE liftedAt IS NULL`
  );
  const out = new Map<string, SanctionLevel>();
  for (const row of rows) {
    const key = `${row.member_email}|${row.member_name}`;
    // A ban already recorded for this key must not be overwritten by a warning.
    if (out.get(key) === "banned") continue;
    out.set(key, row.level);
  }
  return out;
}

export async function addSanction(input: {
  email: string;
  /** The person, or "" for everyone on the address. */
  name: string;
  level: SanctionLevel;
  reason: string;
  authorEmail: string | null;
}): Promise<void> {
  await exec(
    `INSERT INTO dtl_member_sanctions (memberEmail, memberName, level, reason, authorEmail)
     VALUES (?,?,?,?,?)`,
    [
      normalizeEmail(input.email),
      input.name ? normalizeName(input.name) : "",
      input.level,
      input.reason.trim(),
      input.authorEmail,
    ]
  );
}

/**
 * Lift one sanction. The row stays, with who lifted it and when.
 *
 * Guarded on it still standing, so two staff pressing the button together do
 * not overwrite the first person's name with the second's.
 */
export async function liftSanction(id: string, liftedBy: string | null): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_member_sanctions
        SET liftedAt = UTC_TIMESTAMP(), liftedBy = ?
      WHERE id = ? AND liftedAt IS NULL`,
    [liftedBy, id]
  );
  return res.affectedRows > 0;
}
