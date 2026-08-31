import "server-only";
import { q } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";
import type { PrefillDefaults } from "@/lib/player-prefill";

/**
 * The details a player saved on their own account, read back as form defaults.
 *
 * Keyed on the address they signed in with, the club's member key - the same
 * join `src/lib/queries/players.ts` uses, with the same known limitation that
 * booking as one address and signing in as another makes two people.
 *
 * There are no health columns to select. Allergies and medical notes are asked
 * fresh at every booking and never shown back; see the note at the top of
 * src/lib/player-prefill.ts.
 */

/** One saved profile row, as the table stores it. */
interface ProfileRow {
  firstName: string;
  lastName: string;
  phone: string;
  dob: string | null;
  skillLevel: string;
  city: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelationship: string;
}

/** What the details form writes. Every field optional; blanks are stored blank. */
export interface PlayerProfileInput {
  firstName: string;
  lastName: string;
  phone: string;
  dob: string;
  skillLevel: string;
  city: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelationship: string;
}

/** The saved profile for an address, or null when there is not one. */
export async function getPlayerProfile(email: string): Promise<PrefillDefaults | null> {
  const rows = await q<ProfileRow>(
    `SELECT firstName, lastName, phone, DATE_FORMAT(dob, '%Y-%m-%d') AS dob,
            skillLevel, city, emergencyName, emergencyPhone, emergencyRelationship
       FROM dtl_player_profiles
      WHERE email = ?
      LIMIT 1`,
    [normalizeEmail(email)]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    dob: row.dob ?? "",
    skillLevel: row.skillLevel,
    city: row.city,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    emergencyRelationship: row.emergencyRelationship,
  };
}

/**
 * Create or replace the saved profile for an address.
 *
 * A full replace rather than a patch: the details page always posts every field,
 * so a cleared box has to clear the stored value or the player cannot correct a
 * wrong phone number by emptying it.
 */
export async function savePlayerProfile(email: string, input: PlayerProfileInput): Promise<void> {
  await q(
    `INSERT INTO dtl_player_profiles
       (email, firstName, lastName, phone, dob, skillLevel, city,
        emergencyName, emergencyPhone, emergencyRelationship)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       firstName = VALUES(firstName), lastName = VALUES(lastName),
       phone = VALUES(phone), dob = VALUES(dob), skillLevel = VALUES(skillLevel),
       city = VALUES(city), emergencyName = VALUES(emergencyName),
       emergencyPhone = VALUES(emergencyPhone),
       emergencyRelationship = VALUES(emergencyRelationship)`,
    [
      normalizeEmail(email),
      input.firstName.trim(),
      input.lastName.trim(),
      input.phone.trim(),
      input.dob.trim() || null,
      input.skillLevel.trim(),
      input.city.trim(),
      input.emergencyName.trim(),
      input.emergencyPhone.trim(),
      input.emergencyRelationship.trim(),
    ]
  );
}
