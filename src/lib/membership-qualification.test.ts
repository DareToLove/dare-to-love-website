import { describe, expect, it } from "vitest";
import {
  MEMBERSHIP_DEFAULTS,
  membershipPolicy,
  qualifyingStatuses,
  toQualifyingMembers,
  type MembershipPolicy,
  type QualifyingRow,
} from "./membership-qualification";

const POLICY = membershipPolicy({});

function row(over: Partial<QualifyingRow> = {}): QualifyingRow {
  return {
    email: "Marco.Rossi@Example.com ",
    name: "Marco Rossi",
    first_paid_at: "2026-03-01 18:00:00",
    active_count: 2,
    ...over,
  };
}

describe("MEMBERSHIP_DEFAULTS", () => {
  it("counts a paid registration only, so an abandoned checkout buys nothing", () => {
    expect(MEMBERSHIP_DEFAULTS.requirePaid).toBe(true);
  });

  it("grants once and keeps it - cancelling does not revoke", () => {
    expect(MEMBERSHIP_DEFAULTS.revokeOnCancel).toBe(false);
  });

  it("covers 2026, the narrower of the two things the club has said", () => {
    expect(MEMBERSHIP_DEFAULTS.seasonStart).toBe("2026-01-01");
    expect(MEMBERSHIP_DEFAULTS.seasonEnd).toBe("2026-12-31");
  });
});

describe("membershipPolicy", () => {
  it("uses the recommended defaults when nothing is set", () => {
    expect(membershipPolicy({})).toEqual(MEMBERSHIP_DEFAULTS);
  });

  it("lets the club flip each decision without a code change", () => {
    const policy = membershipPolicy({
      DTL_MEMBERSHIP_REQUIRE_PAID: "false",
      DTL_MEMBERSHIP_REVOKE_ON_CANCEL: "true",
      DTL_MEMBERSHIP_SEASON_START: "2026-09-01",
      DTL_MEMBERSHIP_SEASON_END: "2027-06-30",
    });

    expect(policy).toEqual({
      requirePaid: false,
      revokeOnCancel: true,
      seasonStart: "2026-09-01",
      seasonEnd: "2027-06-30",
    });
  });

  it("reads the flags the way a person would write them", () => {
    expect(membershipPolicy({ DTL_MEMBERSHIP_REVOKE_ON_CANCEL: "TRUE" }).revokeOnCancel).toBe(true);
    expect(membershipPolicy({ DTL_MEMBERSHIP_REVOKE_ON_CANCEL: "1" }).revokeOnCancel).toBe(true);
    expect(membershipPolicy({ DTL_MEMBERSHIP_REQUIRE_PAID: "no" }).requirePaid).toBe(false);
    expect(membershipPolicy({ DTL_MEMBERSHIP_REQUIRE_PAID: "0" }).requirePaid).toBe(false);
  });

  it("ignores a value it cannot read rather than guessing the club's mind", () => {
    // A typo must not quietly hand memberships to abandoned checkouts.
    expect(membershipPolicy({ DTL_MEMBERSHIP_REQUIRE_PAID: "yes please" }).requirePaid).toBe(true);
    expect(membershipPolicy({ DTL_MEMBERSHIP_REQUIRE_PAID: "" }).requirePaid).toBe(true);
  });

  it("refuses a season date that is not a plain ISO date", () => {
    expect(membershipPolicy({ DTL_MEMBERSHIP_SEASON_END: "next June" }).seasonEnd).toBe("2026-12-31");
  });
});

describe("qualifyingStatuses", () => {
  it("is paid alone by default", () => {
    expect(qualifyingStatuses(POLICY)).toEqual(["paid"]);
  });

  it("adds pending_payment only if the club ever says so", () => {
    expect(qualifyingStatuses({ ...POLICY, requirePaid: false })).toEqual([
      "paid",
      "pending_payment",
    ]);
  });

  it("never includes cancelled, whatever else is set", () => {
    for (const requirePaid of [true, false]) {
      expect(qualifyingStatuses({ ...POLICY, requirePaid })).not.toContain("cancelled");
    }
  });
});

describe("toQualifyingMembers", () => {
  it("lowercases and trims the join key, because that is all the two systems share", () => {
    const [member] = toQualifyingMembers([row()], POLICY);
    expect(member.email).toBe("marco.rossi@example.com");
  });

  it("keeps the name as last spelled, for display", () => {
    const [member] = toQualifyingMembers([row({ name: "Marco Rossi" })], POLICY);
    expect(member.name).toBe("Marco Rossi");
  });

  it("marks somebody whose every registration is cancelled as no longer active", () => {
    const [member] = toQualifyingMembers([row({ active_count: 0 })], POLICY);
    expect(member.still_active).toBe(false);
  });

  it("keeps them on the list anyway, because a membership is granted once and kept", () => {
    // Decision 2. Revocation would need a revoke path on the PKLball+ side that
    // nobody has asked for, so the flag exists and defaults to off.
    expect(toQualifyingMembers([row({ active_count: 0 })], POLICY)).toHaveLength(1);
  });

  it("drops them once the club turns revocation on", () => {
    const revoking: MembershipPolicy = { ...POLICY, revokeOnCancel: true };
    expect(toQualifyingMembers([row({ active_count: 0 })], revoking)).toEqual([]);
    expect(toQualifyingMembers([row({ active_count: 1 })], revoking)).toHaveLength(1);
  });

  it("drops a row with no usable address rather than joining on junk", () => {
    // Some imported rows carry a CSV footer where an address should be.
    expect(toQualifyingMembers([row({ email: "   " })], POLICY)).toEqual([]);
    expect(toQualifyingMembers([row({ email: "Total: 14 rows" })], POLICY)).toEqual([]);
  });

  it("returns the four documented fields and nothing else", () => {
    // This is a contract another repo reads. An extra field here is a field
    // somebody over there starts depending on.
    const [member] = toQualifyingMembers([row()], POLICY);
    expect(Object.keys(member).sort()).toEqual([
      "email",
      "first_paid_at",
      "name",
      "still_active",
    ]);
  });

  it("carries no health or payment detail across the boundary", () => {
    const [member] = toQualifyingMembers([row()], POLICY);
    expect(JSON.stringify(member)).not.toMatch(/allerg|medical|phone|dob|amount/i);
  });

  it("orders by when they first qualified, oldest first, so a pull is stable", () => {
    const members = toQualifyingMembers(
      [
        row({ email: "b@x.com", first_paid_at: "2026-05-01 10:00:00" }),
        row({ email: "a@x.com", first_paid_at: "2026-02-01 10:00:00" }),
      ],
      POLICY
    );
    expect(members.map((m) => m.email)).toEqual(["a@x.com", "b@x.com"]);
  });
});
