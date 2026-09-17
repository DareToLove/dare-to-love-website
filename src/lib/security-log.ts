import { parseUtcTimestamp } from "./dates";

/**
 * Turning the raw audit trail into something a club administrator can read.
 *
 * The rows in `dtl_security_events` are written by machines and named for
 * machines. Nobody scrolling this page is going to know what `login.wrong_role`
 * means, and a log nobody understands is a log nobody checks - so every event
 * gets plain English and a sense of how worried to be.
 */

/** One row as `recentSecurityEvents()` returns it. */
export interface SecurityLogEntry {
  id: string;
  at: string;
  event: string;
  actor_email: string | null;
  ip: string | null;
  detail: string | null;
}

/**
 * How much attention a line deserves at a glance.
 * `routine` happens all day, `watch` is worth noticing, `alert` means somebody
 * was either attacking us or badly confused.
 */
export type EventTone = "routine" | "watch" | "alert";

export interface EventDescription {
  label: string;
  tone: EventTone;
}

const EVENTS: Record<string, EventDescription> = {
  "login.success": { label: "Signed in", tone: "routine" },
  "login.failure": { label: "Wrong email or password", tone: "watch" },
  "login.wrong_role": { label: "Signed in at the wrong door", tone: "alert" },
  "login.throttled": { label: "Blocked - too many sign-in tries", tone: "alert" },
  "password.changed": { label: "Password changed", tone: "watch" },
  "player.code_requested": { label: "Player asked for a sign-in code", tone: "routine" },
  "player.signin": { label: "Player signed in", tone: "routine" },
  "player.signin_failed": { label: "Player sign-in code was wrong", tone: "watch" },
  "export.registrations": { label: "Downloaded the registration list", tone: "watch" },
  "export.attendance": { label: "Downloaded the attendance list", tone: "watch" },
  "member.details_edited": { label: "Edited a member's details", tone: "watch" },
  "code.throttled": { label: "Blocked - too many code guesses", tone: "alert" },
  "registration.throttled": { label: "Blocked - too many sign-up attempts", tone: "alert" },
  "waiver.recorded": { label: "Recorded a waiver on a member's behalf", tone: "watch" },
  "webhook.bad_signature": { label: "Rejected a forged payment notice", tone: "alert" },
};

/**
 * An event name in plain English.
 *
 * A name this file has never heard of still shows its raw name and counts as
 * `watch`. Rows outlive deployments: an event logged by a newer version, or one
 * whose name was retired, must never be quietly styled as routine just because
 * the lookup missed.
 */
export function describeEvent(event: string): EventDescription {
  return EVENTS[event] ?? { label: event, tone: "watch" };
}

/** Events that mean a limit stopped somebody. */
function isBlock(event: string): boolean {
  return event.endsWith(".throttled");
}

/** An address has to show up this many times before it is worth naming. */
export const REPEAT_THRESHOLD = 3;

export interface SecurityLogSummary {
  windowHours: number;
  total: number;
  failedLogins: number;
  blocked: number;
  exports: number;
  forgedWebhooks: number;
  /** Addresses that failed or were blocked repeatedly, busiest first. */
  repeatOffenders: { ip: string; n: number }[];
}

/**
 * The headline numbers for the last `windowHours`, so the page opens on "here
 * is what happened today" instead of a wall of rows.
 *
 * Rows whose timestamp cannot be parsed fall outside every window and are left
 * out of the counts. They are still listed in the table below the summary, so
 * nothing disappears - it just doesn't get counted twice as something it isn't.
 */
export function summarizeSecurityLog(
  rows: readonly SecurityLogEntry[],
  nowIso: string,
  windowHours = 24
): SecurityLogSummary {
  const cutoff = parseUtcTimestamp(nowIso).getTime() - windowHours * 3600_000;
  const recent = rows.filter((r) => parseUtcTimestamp(r.at).getTime() >= cutoff);

  const byIp = new Map<string, number>();
  for (const r of recent) {
    if (!r.ip) continue;
    if (r.event !== "login.failure" && !isBlock(r.event)) continue;
    byIp.set(r.ip, (byIp.get(r.ip) ?? 0) + 1);
  }

  return {
    windowHours,
    total: recent.length,
    failedLogins: recent.filter((r) => r.event === "login.failure").length,
    blocked: recent.filter((r) => isBlock(r.event)).length,
    exports: recent.filter((r) => r.event === "export.registrations" || r.event === "export.attendance").length,
    forgedWebhooks: recent.filter((r) => r.event === "webhook.bad_signature").length,
    repeatOffenders: [...byIp.entries()]
      .filter(([, n]) => n >= REPEAT_THRESHOLD)
      .map(([ip, n]) => ({ ip, n }))
      .sort((a, b) => b.n - a.n || a.ip.localeCompare(b.ip))
      .slice(0, 5),
  };
}

/**
 * One sentence for the top of the page, because a row of zeroes reads better as
 * a sentence than as a dashboard of empty boxes.
 */
export function summaryHeadline(s: SecurityLogSummary): string {
  const parts: string[] = [];
  if (s.failedLogins) parts.push(plural(s.failedLogins, "failed sign-in"));
  if (s.blocked) parts.push(plural(s.blocked, "blocked attempt"));
  if (s.forgedWebhooks) parts.push(plural(s.forgedWebhooks, "forged payment notice"));
  if (s.exports) parts.push(plural(s.exports, "list download"));
  const window = `in the last ${s.windowHours} hours`;
  if (parts.length === 0) return `Nothing out of the ordinary ${window}.`;
  return `${joinList(parts)} ${window}.`;
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** "a", "a and b", "a, b and c" - the way a person would say it. */
function joinList(items: string[]): string {
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
