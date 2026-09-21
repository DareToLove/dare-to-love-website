import "server-only";
import { exec, q } from "@/lib/db/mysql";

/**
 * The audit trail. See supabase/migrations/0020_security_events.sql for what
 * belongs in it and why the rows expire.
 */

/**
 * A closed set rather than free text, so a year-old row can still be grouped and
 * counted. Add a member here before logging it; a typo'd string would file
 * itself under a name no query looks for.
 */
export type SecurityEventName =
  | "login.success"
  | "login.failure"
  | "login.wrong_role"
  | "login.throttled"
  | "password.changed"
  // Player sign-in is deliberately logged less heavily than staff sign-in: a
  // staff password opens every member's file, a player's own account opens
  // their own bookings. Three names cover it - the code was asked for, it
  // worked, it did not.
  | "player.code_requested"
  | "player.signin"
  | "player.signin_failed"
  | "export.registrations"
  | "export.attendance"
  | "member.details_edited"
  | "code.throttled"
  | "registration.throttled"
  // A private group's location was asked for with the wrong link, or with none.
  // Worth a line because the alternative reading of a run of these is that an
  // ambassador's link has leaked and wants rotating.
  | "gate.rejected"
  // An ambassador moved a booking's payment state. They are volunteers, not
  // staff, and this is the only thing they can change about a member's record.
  | "ambassador.payment_marked"
  // Staff recorded a waiver and media consent on somebody else's behalf. The
  // acceptance itself happened off the site - on paper, by email, at the door -
  // so the row in dtl_registrations is a staff attestation, and who made it is
  // the only thing that can be checked afterwards.
  | "waiver.recorded"
  // Staff caused an email to be re-sent to a member. Worth a line because it is
  // an action taken on somebody else's inbox, and a run of them is either a
  // mail problem or somebody working through a list.
  | "registration.confirmation_resent"
  | "registration.adjusted"
  // Staff warned a member, or stopped them booking, or lifted one of those.
  // The most disputable thing staff can do to a member, so who and when is not
  // optional.
  | "member.sanctioned"
  | "member.sanction_lifted"
  | "webhook.bad_signature";

export interface SecurityEventContext {
  actorEmail?: string | null;
  actorUserId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  detail?: string | null;
}

/** Column widths, applied here so an over-long header can never fail a write. */
function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/**
 * Writes one event, and never throws.
 *
 * Audit logging must not be able to break the thing it is auditing: a failed
 * INSERT here must not turn a successful sign-in into an error page, and must
 * not stop a payment webhook from returning 200. A log that cannot be written is
 * a problem for the console; a login that cannot complete is a problem for the
 * club tonight.
 */
export async function recordSecurityEvent(
  event: SecurityEventName,
  context: SecurityEventContext = {}
): Promise<void> {
  try {
    await exec(
      `INSERT INTO dtl_security_events (event, actorEmail, actorUserId, ip, userAgent, detail)
            VALUES (?, ?, ?, ?, ?, ?)`,
      [
        event,
        clip(context.actorEmail, 254)?.toLowerCase() ?? null,
        clip(context.actorUserId, 36),
        clip(context.ip, 45),
        clip(context.userAgent, 255),
        clip(context.detail, 500),
      ]
    );
  } catch (error) {
    console.error("security event not recorded", event, String(error));
  }
}

export interface SecurityEventRow {
  id: string;
  at: string;
  event: string;
  actor_email: string | null;
  ip: string | null;
  detail: string | null;
}

/** Most recent first, for an admin view of the log. */
export async function recentSecurityEvents(limit = 200): Promise<SecurityEventRow[]> {
  return q<SecurityEventRow>(
    `SELECT CAST(id AS CHAR) AS id, at, event, actorEmail AS actor_email, ip, detail
       FROM dtl_security_events
      ORDER BY at DESC, id DESC
      LIMIT ?`,
    [Math.min(Math.max(limit, 1), 1000)]
  );
}

/** One year of history; the daily cron calls this. See the migration's note. */
export const SECURITY_EVENT_RETENTION_DAYS = 365;

export async function purgeOldSecurityEvents(): Promise<number> {
  const res = await exec(
    `DELETE FROM dtl_security_events WHERE at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`,
    [SECURITY_EVENT_RETENTION_DAYS]
  );
  return res.affectedRows ?? 0;
}
