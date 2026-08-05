import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { birthdayMatch } from "@/lib/dob";
import { newBirthdayCode } from "@/lib/dropin-code";

export interface BirthdayPerson {
  email: string;
  first_name: string;
}

/**
 * Everyone with a birthday today who hasn't already been greeted this year.
 * One row per email: a regular who registered five times gets one card, and
 * the most recent registration supplies the name we greet them by.
 */
export async function getTodaysBirthdayPeople(today: string): Promise<BirthdayPerson[]> {
  const match = birthdayMatch(today);
  if (!match) return [];
  const year = Number(today.slice(0, 4));
  const placeholders = match.days.map(() => "?").join(",");

  return q<BirthdayPerson>(
    // Split on '~|~', not a comma: imported names can contain commas ("Lee, Jr.").
    `SELECT r.email,
            SUBSTRING_INDEX(
              GROUP_CONCAT(r.firstName ORDER BY r.createdAt DESC SEPARATOR '~|~'), '~|~', 1
            ) AS first_name
       FROM dtl_registrations r
      WHERE r.dob IS NOT NULL
        AND r.status <> 'cancelled'
        -- Some imported rows carry junk in the email column (CSV footers).
        AND r.email LIKE '%@%.%'
        AND MONTH(r.dob) = ?
        AND DAY(r.dob) IN (${placeholders})
        AND NOT EXISTS (
          SELECT 1 FROM dtl_birthday_sends b
           WHERE b.email = r.email AND b.sentYear = ?
        )
      GROUP BY r.email`,
    [match.month, ...match.days, year]
  );
}

/**
 * Claims this year's greeting for an email. False means someone (another cron
 * run, a retry) already has it, so nothing further should be sent.
 */
export async function claimBirthdaySend(email: string, year: number): Promise<boolean> {
  const res = await exec(
    `INSERT IGNORE INTO dtl_birthday_sends (email, sentYear) VALUES (?,?)`,
    [email, year]
  );
  return res.affectedRows > 0;
}

/**
 * Gives the claim back when the greeting never went out, so tomorrow's run
 * tries again instead of writing the person off for the year.
 */
export async function unclaimBirthdaySend(email: string, year: number): Promise<void> {
  await exec(`DELETE FROM dtl_birthday_sends WHERE email = ? AND sentYear = ?`, [email, year]);
}

/**
 * A fresh one-use drop-in code for a birthday. Retries on the (very unlikely)
 * collision with an existing code rather than failing the greeting.
 */
export async function createBirthdayCode(
  email: string,
  year: number,
  expiresAt: string
): Promise<{ id: string; code: string } | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newBirthdayCode();
    const exists = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_dropin_codes WHERE code = ?`,
      [code]
    );
    if ((exists?.c ?? 0) > 0) continue;
    const res = await exec(
      `INSERT INTO dtl_dropin_codes
         (code, freeNights, usesRemaining, totalUses, expiresAt, issuedToEmail, note)
       VALUES (?, 1, 1, 1, ?, ?, ?)`,
      [code, expiresAt, email, `Birthday ${year}`]
    );
    const id = String(res.insertId);
    await exec(`UPDATE dtl_birthday_sends SET codeId = ? WHERE email = ? AND sentYear = ?`, [
      id,
      email,
      year,
    ]);
    return { id, code };
  }
  return null;
}
