import "server-only";
import { q, exec } from "@/lib/db/mysql";
import { normaliseAddress, type BlastAudience, type Recipient } from "@/lib/email-blast";

/**
 * Email blasts: the database half of src/lib/email-blast.ts.
 *
 * Every rule about who may be written to, and what has to be in the message,
 * lives in that file and is tested without a database. This one fetches the
 * audience, reads the opt-out list, and records what was sent.
 */

/**
 * Everybody who has registered, optionally narrowed to a segment.
 *
 * One row per person, newest name first: a member with four bookings is one
 * person, and `blastRecipients` de-duplicates by address afterwards. Cancelled
 * bookings still count - somebody who cancelled a night is still a member of
 * the club and still wants to hear about the tournament.
 */
export async function blastAudience(audience: BlastAudience): Promise<Recipient[]> {
  let sql = `SELECT r.email, r.firstName AS first_name
               FROM dtl_registrations r
              WHERE r.email <> ''`;
  const params: unknown[] = [];
  if (audience.city) {
    // Loose, like the segment filter on the registrations list: the city is
    // typed by the player, so "Mississauga" and "mississauga, ON" are one place.
    sql += ` AND r.city LIKE ?`;
    params.push(`%${audience.city}%`);
  }
  if (audience.region) {
    sql += ` AND r.region = ?`;
    params.push(audience.region);
  }
  if (audience.country) {
    sql += ` AND r.country = ?`;
    params.push(audience.country);
  }
  if (audience.bracket) {
    sql += ` AND r.ageBracket = ?`;
    params.push(audience.bracket);
  }
  sql += ` ORDER BY r.createdAt DESC`;
  return q<Recipient>(sql, params);
}

/** Every address that has asked not to hear from the club. */
export async function optedOutAddresses(): Promise<string[]> {
  const rows = await q<{ email: string }>(`SELECT email FROM dtl_email_optouts`);
  return rows.map((row) => row.email);
}

export async function isOptedOut(email: string): Promise<boolean> {
  const rows = await q<{ email: string }>(`SELECT email FROM dtl_email_optouts WHERE email = ?`, [
    normaliseAddress(email),
  ]);
  return rows.length > 0;
}

/**
 * Records an opt-out.
 *
 * Idempotent on purpose: somebody clicking the unsubscribe link twice, or a
 * bounce arriving after a manual removal, must both end at "you are off the
 * list" rather than at an error. The first reason recorded is kept, because it
 * is the one the person actually gave.
 */
export async function recordOptOut(
  email: string,
  reason: string,
  source: "unsubscribe" | "bounce" | "complaint" | "staff" = "unsubscribe"
): Promise<void> {
  await exec(
    `INSERT INTO dtl_email_optouts (email, reason, source) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE email = email`,
    [normaliseAddress(email), reason.slice(0, 255), source]
  );
}

/** Puts an address back on the list, for staff undoing a mistake. */
export async function removeOptOut(email: string): Promise<void> {
  await exec(`DELETE FROM dtl_email_optouts WHERE email = ?`, [normaliseAddress(email)]);
}

export interface BlastRecord {
  id: string;
  subject: string;
  body: string;
  audience_city: string;
  audience_region: string;
  audience_country: string;
  audience_bracket: string;
  recipient_count: number;
  sent_count: number;
  sent_by: string;
  created_at: string;
}

export async function recentBlasts(limit = 20): Promise<BlastRecord[]> {
  return q<BlastRecord>(
    `SELECT CAST(id AS CHAR) AS id, subject, body,
            audienceCity AS audience_city, audienceRegion AS audience_region,
            audienceCountry AS audience_country, audienceBracket AS audience_bracket,
            recipientCount AS recipient_count, sentCount AS sent_count, sentBy AS sent_by,
            DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i') AS created_at
       FROM dtl_email_blasts ORDER BY createdAt DESC LIMIT ?`,
    [limit]
  );
}

/**
 * Opens a blast before a single message goes out.
 *
 * Written first, deliberately. A send of any size is killed by the function
 * timeout long before it finishes, and a record written only at the end is a
 * record that never exists for exactly the sends somebody later has to account
 * for. The counts are updated as it goes.
 */
export async function openBlast(input: {
  subject: string;
  body: string;
  audience: BlastAudience;
  recipientCount: number;
  sentBy: string;
}): Promise<string> {
  const result = await exec(
    `INSERT INTO dtl_email_blasts
       (subject, body, audienceCity, audienceRegion, audienceCountry, audienceBracket,
        recipientCount, sentCount, sentBy)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      input.subject,
      input.body,
      input.audience.city ?? "",
      input.audience.region ?? "",
      input.audience.country ?? "",
      input.audience.bracket ?? "",
      input.recipientCount,
      input.sentBy,
    ]
  );
  return String(result.insertId);
}

/** The addresses this blast has already reached, so a resume skips them. */
export async function blastSentAddresses(blastId: string): Promise<string[]> {
  const rows = await q<{ email: string }>(
    `SELECT email FROM dtl_email_blast_sends WHERE blastId = ?`,
    [blastId]
  );
  return rows.map((row) => row.email);
}

/**
 * Records one delivered message and moves the blast's count.
 *
 * `INSERT IGNORE` rather than a check: two runs of the same blast overlapping
 * is the situation this table exists for, and the primary key is what makes a
 * second attempt at the same address a no-op instead of a second email.
 */
export async function recordBlastSend(blastId: string, email: string): Promise<void> {
  const result = await exec(
    `INSERT IGNORE INTO dtl_email_blast_sends (blastId, email) VALUES (?, ?)`,
    [blastId, normaliseAddress(email)]
  );
  if (result.affectedRows > 0) {
    await exec(`UPDATE dtl_email_blasts SET sentCount = sentCount + 1 WHERE id = ?`, [blastId]);
  }
}

/** One blast, for the resume path. */
export async function blastById(blastId: string): Promise<BlastRecord | null> {
  const rows = await q<BlastRecord>(
    `SELECT CAST(id AS CHAR) AS id, subject, body,
            audienceCity AS audience_city, audienceRegion AS audience_region,
            audienceCountry AS audience_country, audienceBracket AS audience_bracket,
            recipientCount AS recipient_count, sentCount AS sent_count, sentBy AS sent_by,
            DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i') AS created_at
       FROM dtl_email_blasts WHERE id = ?`,
    [blastId]
  );
  return rows[0] ?? null;
}
