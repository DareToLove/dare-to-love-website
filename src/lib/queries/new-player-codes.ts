import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { newPlayerCode } from "@/lib/dropin-code";
import { normalizeEmail } from "@/lib/member-key";
import { addDays, todayToronto } from "@/lib/dates";
import { getSetting } from "@/lib/queries/lessons";
import { formatTime } from "@/lib/queries/locations";

/**
 * The free first night for new players (tracker D-6).
 *
 * Lillian advertises "free drop-in for new players" on Playtime Scheduler and
 * was going to email a code by hand to everyone who asked. Now /free-drop-in
 * does it: a newcomer picks up to three courts and gets one single-use code
 * per court, good only there, so the offer is a first night at each gym and
 * not three nights at one. Everything the code needs to enforce that already
 * exists on dtl_dropin_codes (newPlayersOnly, issuedToEmail, one use); the
 * court binding is the sessionId column 0052 added.
 */

export const NEW_PLAYER_CODE_EXPIRY_SETTING = "new_player_code_expires_at";
/** With no date set by staff, a code lasts this long from the day it is sent. */
const DEFAULT_LIFETIME_DAYS = 60;
export const MAX_COURTS = 3;

export interface OfferCourt {
  session_id: string;
  location_name: string;
  city: string;
  weekday: number;
  time_label: string;
}

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** Every pickleball court currently on sale to the public, for the checkboxes. */
export async function offerCourts(): Promise<OfferCourt[]> {
  const rows = await q<{
    session_id: string;
    location_name: string;
    city: string;
    weekday: number;
    start_time: string;
    end_time: string;
  }>(
    `SELECT CAST(s.id AS CHAR) AS session_id, l.name AS location_name, l.city,
            s.weekday, s.startTime AS start_time, s.endTime AS end_time
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
       LEFT JOIN dtl_session_access a ON a.sessionId = s.id
      WHERE p.slug = 'pickleball' AND s.active = 1 AND s.status = 'open'
        AND a.id IS NULL
      ORDER BY l.name, s.weekday`
  );
  return rows.map((r) => ({
    session_id: r.session_id,
    location_name: r.location_name,
    city: r.city,
    weekday: r.weekday,
    time_label: `${DAY_LABELS[r.weekday]} ${formatTime(r.start_time)}–${formatTime(r.end_time)}`,
  }));
}

export interface IssuedCode {
  code: string;
  session_id: string;
  location_name: string;
  time_label: string;
  expires_at: string;
}

/** The date every code issued today will stop working. */
async function expiryForToday(): Promise<string> {
  const set = await getSetting(NEW_PLAYER_CODE_EXPIRY_SETTING);
  const today = todayToronto();
  if (set && set > today) return set;
  return addDays(today, DEFAULT_LIFETIME_DAYS);
}

/**
 * One code per court for this address, minted if missing. Asking twice
 * returns the same codes - a lost email is the ordinary reason to ask twice,
 * and a second set would double the gift.
 */
export async function issueNewPlayerCodes(
  email: string,
  courts: OfferCourt[]
): Promise<IssuedCode[]> {
  const address = normalizeEmail(email);
  const expiresAt = await expiryForToday();
  const issued: IssuedCode[] = [];
  for (const court of courts) {
    const existing = await one<{ code: string; expires_at: string }>(
      `SELECT code, DATE_FORMAT(expiresAt, '%Y-%m-%d') AS expires_at
         FROM dtl_dropin_codes
        WHERE issuedToEmail = ? AND sessionId = ? AND active = 1`,
      [address, court.session_id]
    );
    const row = existing ?? { code: await mint(address, court.session_id, expiresAt), expires_at: expiresAt };
    issued.push({
      code: row.code,
      session_id: court.session_id,
      location_name: court.location_name,
      time_label: court.time_label,
      expires_at: row.expires_at,
    });
  }
  return issued;
}

/** Inserts a fresh code, trying again on the rare collision of six random characters. */
async function mint(address: string, sessionId: string, expiresAt: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newPlayerCode();
    try {
      await exec(
        `INSERT INTO dtl_dropin_codes
           (code, kind, freeNights, newPlayersOnly, usesRemaining, totalUses, expiresAt,
            issuedToEmail, sessionId, note)
         VALUES (?, 'dropin', 1, 1, 1, 1, ?, ?, ?, 'New player - free first night')`,
        [code, expiresAt, address, sessionId]
      );
      return code;
    } catch (e) {
      if (!hasMysqlErrorCode(e, "ER_DUP_ENTRY")) throw e;
    }
  }
  throw new Error("could not mint a unique new-player code");
}
