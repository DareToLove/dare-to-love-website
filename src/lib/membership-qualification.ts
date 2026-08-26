import type { RegistrationStatus } from "./db/types";

/**
 * Who qualifies for the free PKLball+ membership the club is advertising.
 *
 * DTL cannot grant the membership. That record lives on the PKLball+ side -
 * `dtl_memberships` carries our prefix but belongs to them, and the rule in
 * AGENTS.md is that DTL never writes it. DTL's whole job here is to be the
 * source of truth for **who qualifies**, so that the rule is written once,
 * here, rather than twice in two repos by two people.
 *
 * The three club decisions in §11 of
 * docs/superpowers/plans/2026-07-23-dare-pklballplus-integration.md were still
 * unanswered when this was built. Each one is implemented as the plan's own
 * recommended default and exposed as an environment flag, so the club can flip
 * it without a code change - and so that neither repo has to guess.
 *
 * PKLball+ implements the mirror image of these three in its own variables
 * (`DTL_MEMBERSHIP_REQUIRE_PAID`, `DTL_MEMBERSHIP_REVOKE_ON_CANCEL`,
 * `DTL_MEMBERSHIP_EXPIRES_AT`). Keep the two sides in step: if the club changes
 * its mind, the value changes in both places or the systems disagree about who
 * is a member.
 */

export interface MembershipPolicy {
  /**
   * **Decision 1 - settled by default: a paid registration only.**
   *
   * `pending_payment` does not count. An abandoned checkout must not buy a
   * membership, and pending is exactly what an abandoned checkout looks like.
   * Flip with `DTL_MEMBERSHIP_REQUIRE_PAID=false` if the club decides the
   * intent to pay is enough.
   */
  requirePaid: boolean;

  /**
   * **Decision 2 - settled by default: granted once and kept.**
   *
   * A cancelled registration does not revoke a membership already granted.
   * Revocation would need a revoke path on the PKLball+ side that nobody has
   * asked for, and taking something back from a member who cancelled one night
   * is a decision the club should make deliberately rather than inherit from
   * code. Flip with `DTL_MEMBERSHIP_REVOKE_ON_CANCEL=true`.
   *
   * Either way, `still_active` is reported honestly on every row, so PKLball+
   * can see the state even while the default is not to act on it.
   */
  revokeOnCancel: boolean;

  /**
   * **Decision 3 - NOT settled. This one is genuinely open.**
   *
   * The club has said "through 2026" in some places and "the full 2026/27
   * season to June 2027" in others. Neither is more official than the other, so
   * the default here is the narrower reading - 2026 only - because handing out
   * six extra months by accident is harder to take back than adding them later.
   *
   * A registration qualifies when it was taken inside this window. Set
   * `DTL_MEMBERSHIP_SEASON_START` and `DTL_MEMBERSHIP_SEASON_END` (plain
   * `YYYY-MM-DD`) once somebody with the authority to say so has said so, and
   * set PKLball+'s `DTL_MEMBERSHIP_EXPIRES_AT` to match.
   */
  seasonStart: string;
  seasonEnd: string;
}

/** The plan's recommended answers, and what runs with nothing configured. */
export const MEMBERSHIP_DEFAULTS: MembershipPolicy = {
  requirePaid: true,
  revokeOnCancel: false,
  seasonStart: "2026-01-01",
  seasonEnd: "2026-12-31",
};

const TRUE_WORDS = new Set(["true", "1", "yes", "on"]);
const FALSE_WORDS = new Set(["false", "0", "no", "off"]);

/**
 * A flag the club can set, with the default kept for anything unreadable.
 *
 * A typo must not quietly change the rule: "yes please" is not a value this
 * understands, and the safe reading of a value nobody meant is the default that
 * was reviewed.
 */
function flag(raw: string | undefined, fallback: boolean): boolean {
  const value = (raw ?? "").trim().toLowerCase();
  if (TRUE_WORDS.has(value)) return true;
  if (FALSE_WORDS.has(value)) return false;
  return fallback;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isoDate(raw: string | undefined, fallback: string): string {
  const value = (raw ?? "").trim();
  return ISO_DATE.test(value) ? value : fallback;
}

/** The policy in force, read from the environment. Pure, so it can be tested. */
export function membershipPolicy(
  env: Record<string, string | undefined> = process.env
): MembershipPolicy {
  return {
    requirePaid: flag(env.DTL_MEMBERSHIP_REQUIRE_PAID, MEMBERSHIP_DEFAULTS.requirePaid),
    revokeOnCancel: flag(env.DTL_MEMBERSHIP_REVOKE_ON_CANCEL, MEMBERSHIP_DEFAULTS.revokeOnCancel),
    seasonStart: isoDate(env.DTL_MEMBERSHIP_SEASON_START, MEMBERSHIP_DEFAULTS.seasonStart),
    seasonEnd: isoDate(env.DTL_MEMBERSHIP_SEASON_END, MEMBERSHIP_DEFAULTS.seasonEnd),
  };
}

/**
 * The registration states that count as "a member".
 *
 * `cancelled` is never among them under any setting: a cancelled booking is the
 * one state that unambiguously is not a membership being earned.
 */
export function qualifyingStatuses(policy: MembershipPolicy): RegistrationStatus[] {
  return policy.requirePaid ? ["paid"] : ["paid", "pending_payment"];
}

/**
 * The contract PKLball+ reads, so it pulls a shape rather than inventing SQL
 * against our tables.
 *
 * Four fields, and deliberately only four. This crosses the boundary into
 * another repo: anything else added here is something somebody over there
 * starts depending on, and nothing about a phone number, a date of birth, an
 * amount or a health declaration belongs in a membership decision.
 */
export interface QualifyingMember {
  /** Lowercased, trimmed - the only join key the two systems share. */
  email: string;
  /** As last spelled, for display. */
  name: string;
  first_paid_at: string;
  /** False once every qualifying registration on the address is cancelled. */
  still_active: boolean;
}

/** One grouped row as the SQL hands it over. */
export interface QualifyingRow {
  email: string;
  name: string;
  first_paid_at: string;
  /** Qualifying registrations that are not cancelled. */
  active_count: number;
}

/** An address, rather than a CSV footer that landed in the column. */
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Turns grouped rows into the contract, applying decision 2.
 *
 * Sorted oldest first by when they first qualified, so an incremental pull and
 * a full one agree about order and a diff between two pulls is readable.
 */
export function toQualifyingMembers(
  rows: readonly QualifyingRow[],
  policy: MembershipPolicy
): QualifyingMember[] {
  const members: QualifyingMember[] = [];

  for (const row of rows) {
    const email = (row.email ?? "").trim().toLowerCase();
    // Some imported rows carry a CSV footer where an address should be. They
    // are not people, and they must not be handed across as a join key.
    if (!LOOKS_LIKE_EMAIL.test(email)) continue;

    const stillActive = Number(row.active_count) > 0;
    if (!stillActive && policy.revokeOnCancel) continue;

    members.push({
      email,
      name: (row.name ?? "").trim(),
      first_paid_at: row.first_paid_at,
      still_active: stillActive,
    });
  }

  return members.sort(
    (a, b) => a.first_paid_at.localeCompare(b.first_paid_at) || a.email.localeCompare(b.email)
  );
}
