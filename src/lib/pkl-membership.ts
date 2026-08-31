import { createHash } from "crypto";
import { normalizeEmail } from "@/lib/member-key";
import { todayToronto, torontoDateOf } from "@/lib/dates";

/**
 * The free PKLball+ membership that comes with a DARE to LOVE registration.
 *
 * The club advertises it, so the confirmation email has to deliver it. What
 * this module owns is only the *telling*: the member's reference code, the
 * date the offer runs to, and where to go to claim it.
 *
 * It deliberately does not decide who qualifies. That policy is executable in
 * exactly one place - `server/dtlMembershipPolicy.ts` in the PKLball+ repo -
 * because PKLball+ pulls the qualifying emails out of `dtl_registrations`
 * itself and grants the membership on its own side (option 1 in section 5 of
 * docs/handoff/pklballplus-integration.md). A second copy of the rules here
 * would drift, and the copy in an email is the version players hold us to.
 *
 * Because this side only prints the offer, the confirmation email that carries
 * it is the *paid* one. PKLball+ grants on paid registrations by default
 * (`DTL_MEMBERSHIP_REQUIRE_PAID=true`), and an e-transfer that never lands must
 * not have been promised a membership it will not get.
 */

/**
 * How many months the membership runs for, when it is not pinned to a date.
 *
 * The club settled this on 2026-08-29: six months from the member's own
 * registration, ongoing, rather than a shared cutoff. PKLball+ grants on the
 * same rule (`server/dtlMembershipTerm.ts` there, default six), so
 * `DTL_MEMBERSHIP_TERM_MONTHS` has to carry the same value on both sides or the
 * email will promise a date the sister app does not honour.
 */
export const DEFAULT_TERM_MONTHS = 6;

/**
 * The end date used when `DTL_MEMBERSHIP_EXPIRES_AT` is set but unreadable, so
 * a typo in an environment variable renders a date rather than a blank.
 *
 * It is deliberately NOT the fallback for a missing registration date any
 * more: a fixed date in the past is a promise that was already broken when it
 * was made. See membershipEndForRegistration().
 */
export const DEFAULT_MEMBERSHIP_END = "2026-12-31";

/**
 * Environment as this module reads it. Deliberately not `NodeJS.ProcessEnv`,
 * which requires `NODE_ENV` and so cannot be satisfied by a small object in a
 * test without a cast.
 */
export type Env = Record<string, string | undefined>;

/** The public home of the sister site, where a membership is claimed. */
export const PKLBALL_PLUS_URL = "https://pklballplus.com";

/**
 * A calendar date out of an environment value, which may be a bare
 * `YYYY-MM-DD` or the full ISO timestamp PKLball+ uses
 * (`2026-12-31T23:59:59Z`). Only the date is kept: the copy says "through
 * December 31, 2026", never a time. Anything unparseable falls back rather
 * than throwing, because a typo in an environment variable must not take
 * registration confirmations down.
 */
export function membershipEndDate(env: Env = process.env): string {
  const raw = (env.DTL_MEMBERSHIP_EXPIRES_AT ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(raw);
  if (!m) return DEFAULT_MEMBERSHIP_END;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  // Guards against a real-looking but non-existent date like 2026-02-30, which
  // JavaScript would happily roll forward into March.
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    return DEFAULT_MEMBERSHIP_END;
  }
  return iso;
}

/** `DTL_MEMBERSHIP_TERM_MONTHS`, or six. Anything unusable falls back. */
export function membershipTermMonths(env: Env = process.env): number {
  const months = Number((env.DTL_MEMBERSHIP_TERM_MONTHS ?? "").trim());
  if (!Number.isInteger(months) || months < 1 || months > 120) return DEFAULT_TERM_MONTHS;
  return months;
}

/**
 * `iso` plus `months`, as a calendar date.
 *
 * The member registered on a day and the membership runs from that day, so this
 * is date arithmetic, not timestamp arithmetic. A day-of-month that does not
 * exist in the target month - 31 August plus six months - clamps to that
 * month's last day rather than rolling into the next one, which matches
 * `addMonthsUtc()` in PKLball+ so the two sides name the same date.
 */
export function addMonths(iso: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return DEFAULT_MEMBERSHIP_END;
  const year = Number(m[1]);
  const monthIndex = Number(m[2]) - 1 + months;
  const day = Number(m[3]);
  const lastDayOfTarget = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const end = new Date(Date.UTC(year, monthIndex, Math.min(day, lastDayOfTarget)));
  if (Number.isNaN(end.getTime())) return DEFAULT_MEMBERSHIP_END;
  return end.toISOString().slice(0, 10);
}

/**
 * When this member's membership ends: six months from the day they registered,
 * unless the operator has pinned every membership to one date.
 *
 * The day is the *Toronto* day. `createdAt` is stored UTC (the pool runs on
 * `timezone: "Z"`), so taking the first ten characters of it dates every
 * registration made after about 8pm to the following day - and PKLball+,
 * counting the same term from its own reading of the date, would name a
 * different end. Hence torontoDateOf().
 *
 * An unreadable timestamp counts from today rather than from a fixed date.
 * A constant floor was worse than it looked: the moment the calendar passes
 * it, the fallback promises a membership that expired before the email
 * arrived. Today plus the term is at worst a day generous and is never a date
 * in the past.
 *
 * @param registeredAt the registration's `created_at`, as stored
 */
export function membershipEndForRegistration(
  registeredAt: string | null | undefined,
  env: Env = process.env
): string {
  if ((env.DTL_MEMBERSHIP_EXPIRES_AT ?? "").trim()) return membershipEndDate(env);
  const iso = torontoDateOf(registeredAt) ?? todayToronto();
  return addMonths(iso, membershipTermMonths(env));
}

/** "December 31, 2026" - how the date reads inside a sentence in an email. */
export function formatMembershipEnd(iso: string): string {
  // Parsed as local midnight, like formatDateLong, so the day never slips by
  // one on a machine west of UTC.
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-CA", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// Same unambiguous alphabet as drop-in, reward and e-transfer codes: no I, O,
// 0 or 1, so a code read aloud or off a phone screen cannot be mistyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * The member's PKLball+ membership code.
 *
 * Derived from the member's own email address rather than stored, because
 * storing it would mean a column on the shared Aiven database, and the code
 * carries no state worth a migration: the same address always produces the
 * same code, on any deploy, in either repo.
 *
 * It is a **reference, not a credential**. Nothing is unlocked by presenting
 * it - PKLball+ grants the membership to whoever proves ownership of the email
 * address it was granted against. The code exists so a member has something
 * short to quote when they write in, and so staff can match a person to the
 * grant without asking them to read out an address over the phone. Anyone who
 * knows a member's email address can compute their code, and that is fine
 * precisely because the code opens nothing.
 */
export function membershipCode(email: string): string {
  const digest = createHash("sha256")
    .update(`dtl-pklball-plus-membership:${normalizeEmail(email)}`)
    .digest();
  let out = "";
  for (let i = 0; i < 6; i++) out += ALPHABET[digest[i] % ALPHABET.length];
  return `DTLM-${out}`;
}

/** Store links for the PKLball+ app, when this deployment has been given them. */
export interface AppLinks {
  ios: string | null;
  android: string | null;
}

/**
 * The app is real (PKLball+ ships a Capacitor build) but its store listings are
 * not published yet, so there is nothing to link to and nothing to invent. The
 * email names the app either way and links the stores only once the URLs are
 * configured; an https check keeps a half-filled variable from producing a
 * broken link in mail that cannot be edited after it is sent.
 */
export function appLinks(env: Env = process.env): AppLinks {
  const https = (v: string | undefined) => {
    const s = (v ?? "").trim();
    return s.startsWith("https://") ? s : null;
  };
  return { ios: https(env.PKL_APP_IOS_URL), android: https(env.PKL_APP_ANDROID_URL) };
}

/** Everything the confirmation email needs to state the offer. */
export interface MembershipOffer {
  code: string;
  /** The member's own address - the thing PKLball+ actually matches on. */
  email: string;
  endDate: string;
  endLabel: string;
  siteUrl: string;
  app: AppLinks;
}

/**
 * `registeredAt` is required on purpose. With a default, a call site that
 * forgot it still compiled and quietly produced a date counted from the wrong
 * day - the kind of mistake that only shows up in a member's inbox.
 */
export function membershipOffer(
  email: string,
  registeredAt: string | null | undefined,
  env: Env = process.env
): MembershipOffer {
  const endDate = membershipEndForRegistration(registeredAt, env);
  return {
    code: membershipCode(email),
    email: normalizeEmail(email),
    endDate,
    endLabel: formatMembershipEnd(endDate),
    siteUrl: PKLBALL_PLUS_URL,
    app: appLinks(env),
  };
}
