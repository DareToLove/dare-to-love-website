import "server-only";
import { q, exec } from "@/lib/db/mysql";
import {
  DRAFT_FIELD_ORDER,
  DRAFT_RETENTION_DAYS,
  DRAFT_ROW_CAP,
  type DraftValues,
} from "@/lib/application-drafts";
import type { ApplicationDraft } from "@/lib/db/types";

/**
 * Writes what a visitor has typed so far. One row per draft key, so a person
 * filling the form updates a single row rather than leaving a trail. Only the
 * fields present in this save are overwritten - a save that carries just the
 * phone number must not blank out the business name typed a minute ago.
 */
export async function saveDraft(draftKey: string, values: DraftValues): Promise<void> {
  const fields = DRAFT_FIELD_ORDER.filter((f) => values[f] !== undefined);
  if (fields.length === 0) return;

  const columns = ["draftKey", ...fields];
  // Timestamps are written as UTC rather than left to the column default, which
  // would use the session timezone: the reads, the purge, and torontoParts() all
  // treat the stored value as UTC, so the write has to agree with them.
  const placeholders = [...columns.map(() => "?"), "UTC_TIMESTAMP()", "UTC_TIMESTAMP()"].join(", ");
  // updatedAt is bumped explicitly: MySQL leaves ON UPDATE alone when the new
  // values match the old ones, and "they were still here" is the point of the log.
  const updates = [...fields.map((f) => `${f} = VALUES(${f})`), "updatedAt = UTC_TIMESTAMP()"];

  await exec(
    `INSERT INTO dtl_vendor_application_drafts (${columns.join(", ")}, createdAt, updatedAt)
     VALUES (${placeholders})
     ON DUPLICATE KEY UPDATE ${updates.join(", ")}`,
    [draftKey, ...fields.map((f) => values[f])]
  );
  await trimToCap();
}

/**
 * Hard ceiling on the table. The autosave endpoint is public, so without this a
 * script posting a new key per request could grow the database PKLball+ shares.
 * Oldest rows go first; a real abandoned application is only useful while it is
 * recent anyway.
 */
async function trimToCap(): Promise<void> {
  await exec(
    `DELETE d FROM dtl_vendor_application_drafts d
       JOIN (
         SELECT updatedAt FROM dtl_vendor_application_drafts
          ORDER BY updatedAt DESC LIMIT 1 OFFSET ?
       ) AS cutoff
      WHERE d.updatedAt <= cutoff.updatedAt`,
    [DRAFT_ROW_CAP]
  );
}

/** Called once an application actually goes through: it is no longer unfinished. */
export async function deleteDraft(draftKey: string): Promise<void> {
  await exec(`DELETE FROM dtl_vendor_application_drafts WHERE draftKey = ?`, [draftKey]);
}

export async function deleteDraftById(id: string): Promise<void> {
  await exec(`DELETE FROM dtl_vendor_application_drafts WHERE id = ?`, [id]);
}

/**
 * Every unfinished application still inside the retention window, newest first.
 * The time filtering happens in JS so the club's timezone rules live in one
 * tested place instead of depending on MySQL's timezone tables.
 */
export async function getDrafts(): Promise<ApplicationDraft[]> {
  return q<ApplicationDraft>(
    `SELECT CAST(id AS CHAR) AS id, draftKey AS draft_key, businessName AS business_name,
            serviceType AS service_type, contactName AS contact_name, email, phone, website,
            address, serviceArea AS service_area, businessNumber AS business_number, description,
            createdAt AS created_at, updatedAt AS updated_at
       FROM dtl_vendor_application_drafts
      WHERE updatedAt >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)
      ORDER BY updatedAt DESC
      LIMIT ?`,
    [DRAFT_RETENTION_DAYS, DRAFT_ROW_CAP]
  );
}

/** Drops drafts past the retention window. Returns how many went. */
export async function purgeOldDrafts(): Promise<number> {
  const res = await exec(
    `DELETE FROM dtl_vendor_application_drafts
      WHERE updatedAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`,
    [DRAFT_RETENTION_DAYS]
  );
  return res.affectedRows;
}
