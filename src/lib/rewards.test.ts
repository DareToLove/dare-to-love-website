import { describe, expect, it } from "vitest";
import {
  REWARDS,
  REWARD_TERMS,
  isFresh,
  isReward,
  parseGrantRequest,
  signBody,
  verifySignature,
} from "./rewards";

const SECRET = "test-secret";

describe("verifySignature", () => {
  it("accepts a body signed with the shared secret", () => {
    const body = JSON.stringify({ id: "a" });
    expect(verifySignature(body, signBody(body, SECRET), SECRET)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const body = JSON.stringify({ id: "a" });
    const sig = signBody(body, SECRET);
    expect(verifySignature(JSON.stringify({ id: "b" }), sig, SECRET)).toBe(false);
  });

  it("rejects the wrong secret", () => {
    const body = JSON.stringify({ id: "a" });
    expect(verifySignature(body, signBody(body, "other"), SECRET)).toBe(false);
  });

  it("rejects junk instead of throwing", () => {
    const body = JSON.stringify({ id: "a" });
    expect(verifySignature(body, "", SECRET)).toBe(false);
    expect(verifySignature(body, "zzzz", SECRET)).toBe(false);
    expect(verifySignature(body, "ab", SECRET)).toBe(false);
    expect(verifySignature(body, signBody(body, SECRET), "")).toBe(false);
  });
});

describe("isFresh", () => {
  const now = new Date("2026-09-15T12:00:00Z");

  it("accepts a request signed moments ago", () => {
    expect(isFresh("2026-09-15T11:58:00Z", now)).toBe(true);
  });

  it("rejects one captured and replayed later", () => {
    expect(isFresh("2026-09-15T11:00:00Z", now)).toBe(false);
  });

  it("rejects a clock running far ahead", () => {
    expect(isFresh("2026-09-15T13:00:00Z", now)).toBe(false);
  });

  it("rejects an unparseable timestamp", () => {
    expect(isFresh("not a date", now)).toBe(false);
  });
});

describe("parseGrantRequest", () => {
  const good = {
    id: "pkl_rwd_1",
    reward: "season_bonus",
    email: "Jane.Doe@Example.com",
    firstName: "Jane",
    earnedAt: "2026-09-15T12:00:00Z",
  };

  it("accepts a well-formed grant and lowercases the join key", () => {
    const res = parseGrantRequest(good);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.email).toBe("jane.doe@example.com");
  });

  it("refuses a reward it doesn't know", () => {
    const res = parseGrantRequest({ ...good, reward: "free_car" });
    expect(res).toEqual({ ok: false, error: "unknown reward" });
  });

  it("requires an id, since that is the idempotency key", () => {
    expect(parseGrantRequest({ ...good, id: "  " })).toEqual({ ok: false, error: "id is required" });
  });

  it("rejects a bad email", () => {
    expect(parseGrantRequest({ ...good, email: "nope" })).toEqual({ ok: false, error: "invalid email" });
  });

  it("keeps referral addresses when present, for auditing a disputed grant", () => {
    const res = parseGrantRequest({ ...good, reward: "referral_dropin", referrals: ["a@x.com", 5] });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.referrals).toEqual(["a@x.com"]);
  });

  it("survives junk input", () => {
    expect(parseGrantRequest(null).ok).toBe(false);
    expect(parseGrantRequest("string").ok).toBe(false);
    expect(parseGrantRequest(42).ok).toBe(false);
  });
});

describe("REWARD_TERMS", () => {
  it("matches what the club advertised", () => {
    expect(REWARD_TERMS.season_bonus.freeNights).toBe(3);
    expect(REWARD_TERMS.winter_bonus.freeNights).toBe(2);
    expect(REWARD_TERMS.referral_dropin.freeNights).toBe(1);
  });

  it("marks the tournament voucher as a different thing from open play", () => {
    expect(REWARD_TERMS.referral_tournament.kind).toBe("dink_and_dash");
    expect(REWARD_TERMS.season_bonus.kind).toBe("dropin");
  });

  it("covers every reward name", () => {
    for (const r of Object.keys(REWARD_TERMS)) expect(isReward(r)).toBe(true);
  });

  it("gives the registration Dink & Dash entries the same terms as the referral one", () => {
    // One entry each, and not a night of open play - the redemption rule keys
    // off `kind`, so getting this wrong would let a tournament voucher be spent
    // on an ordinary night.
    for (const r of ["season_dink_dash", "winter_dink_dash", "referral_tournament"] as const) {
      expect(REWARD_TERMS[r].kind).toBe("dink_and_dash");
      expect(REWARD_TERMS[r].freeNights).toBe(1);
    }
  });

  it("labels every Dink & Dash entry as a tournament entry, distinguishably", () => {
    const labels = ["season_dink_dash", "winter_dink_dash", "referral_tournament"].map(
      (r) => REWARD_TERMS[r as keyof typeof REWARD_TERMS].label
    );
    // A player can hold more than one of these at a time, so the email has to
    // say which registration earned which.
    for (const label of labels) expect(label).toMatch(/Dink & Dash/);
    expect(new Set(labels).size).toBe(labels.length);
    expect(REWARD_TERMS.season_dink_dash.label).toMatch(/season/i);
    expect(REWARD_TERMS.winter_dink_dash.label).toMatch(/winter/i);
  });

  it("is the one place the reward names are defined", () => {
    // The route, the query layer and the email all read these constants, so
    // adding a kind here is the whole change on this side - apart from the ENUM
    // in migration 0028, which cannot be inferred from code.
    expect(Object.keys(REWARD_TERMS).sort()).toEqual([...REWARDS].sort());
  });
});
