/**
 * Rules for nudging someone who started a registration and never paid.
 *
 * The club asked for this because e-transfer registrations sit in
 * `pending_payment` until the money arrives, and a fair number simply forget.
 * One reminder, never more: a second is a dunning letter, and these are
 * volunteers' neighbours.
 */

/** Wait this long before nudging - long enough that they haven't just walked to their banking app. */
export const REMINDER_AFTER_HOURS = 20;

/**
 * How long an unpaid e-transfer booking keeps its spot before the sweep
 * cancels it. Without an expiry, public e-transfer registrations consume
 * capacity forever.
 *
 * Two weeks, not two days. It was 48 hours until 2026-09-16, when the sweep
 * came back after an outage and cancelled every unpaid booking of the season's
 * opening fortnight in one morning - most of whom were paying the office by
 * e-transfer at their own pace, which is how this club works. Staff can cancel
 * a booking they have given up on by hand at any time.
 */
export const PENDING_ETRANSFER_EXPIRE_AFTER_HOURS = 14 * 24;

export interface ReminderCandidate {
  id: string;
  status: string;
  payment_method: string;
  /** ISO timestamp the registration row was written. */
  created_at: string;
  /** ISO timestamp of the nudge already sent, or null. */
  reminder_sent_at: string | null;
}

const HOUR_MS = 3600_000;

/**
 * A MySQL DATETIME string as the UTC instant it actually is.
 *
 * The pool runs `dateStrings: true` and `timezone: "Z"`, so `createdAt` arrives
 * as "2026-08-04 12:00:00" with no zone marker - and V8 reads that non-ISO form
 * as *local* time. On a UTC host the two agree by accident; anywhere else the
 * age of a registration comes out hours off and the nudge fires early or late.
 */
function parseUtcTimestamp(value: string): number {
  const s = value.replace(" ", "T");
  return Date.parse(s.endsWith("Z") ? s : `${s}Z`);
}

/**
 * Whether this registration should be nudged right now.
 *
 * Card registrations are excluded: an unpaid card row means the player
 * abandoned Stripe's checkout, and Stripe expires that session and tells us via
 * webhook. Mailing them about a payment they deliberately backed out of is
 * noise.
 */
export function shouldRemind(reg: ReminderCandidate, now: Date): boolean {
  if (reg.status !== "pending_payment") return false;
  if (reg.payment_method !== "etransfer") return false;
  if (reg.reminder_sent_at) return false;

  const createdMs = parseUtcTimestamp(reg.created_at);
  if (Number.isNaN(createdMs)) return false;

  const ageHours = (now.getTime() - createdMs) / HOUR_MS;
  return ageHours >= REMINDER_AFTER_HOURS && ageHours < PENDING_ETRANSFER_EXPIRE_AFTER_HOURS;
}

/**
 * Whether an unpaid e-transfer hold is old enough to release.
 *
 * Measured from the later of when it was made and when it was last touched -
 * a reminder, or staff putting it back after a cancellation. Restoring a
 * booking stamps `reminder_sent_at` with the restore time, so a row staff just
 * revived is not swept again a morning later because its `created_at` is
 * already a fortnight old.
 */
export function shouldExpirePendingEtransfer(reg: ReminderCandidate, now: Date): boolean {
  if (reg.status !== "pending_payment" || reg.payment_method !== "etransfer") return false;
  const createdMs = parseUtcTimestamp(reg.created_at);
  if (Number.isNaN(createdMs)) return false;
  const touchedMs = reg.reminder_sent_at ? parseUtcTimestamp(reg.reminder_sent_at) : NaN;
  const sinceMs = Math.max(createdMs, Number.isNaN(touchedMs) ? createdMs : touchedMs);
  return (now.getTime() - sinceMs) / HOUR_MS >= PENDING_ETRANSFER_EXPIRE_AFTER_HOURS;
}

/**
 * Toronto-local hour, so the job can hold a nudge until a civil time. The cron
 * fires on UTC and the club is in Eastern; without this a 9am schedule sends at
 * 4am in July.
 */
export function torontoHour(now: Date): number {
  const s = now.toLocaleString("en-CA", { timeZone: "America/Toronto", hour12: false, hour: "2-digit" });
  return Number(s);
}

/** Nobody gets club email before breakfast or after dinner. */
export const SEND_WINDOW = { startHour: 9, endHour: 20 } as const;

export function inSendWindow(now: Date): boolean {
  const h = torontoHour(now);
  return h >= SEND_WINDOW.startHour && h < SEND_WINDOW.endHour;
}
