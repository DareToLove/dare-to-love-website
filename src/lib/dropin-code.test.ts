import { describe, it, expect } from "vitest";
import { batchCodes, describeCodeError, needsNewPlayerCheck, newBirthdayCode, newPlayerCode, normalizeCode } from "./dropin-code";

const good = {
  active: true,
  uses_remaining: 1,
  expires_at: "2026-09-30",
  free_nights: 1,
  issued_to_email: null,
  new_players_only: false,
};

describe("newBirthdayCode", () => {
  it("is BDAY- plus four unambiguous characters", () => {
    for (let i = 0; i < 50; i++) {
      expect(newBirthdayCode()).toMatch(/^BDAY-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    }
  });
});

describe("normalizeCode", () => {
  it("uppercases and trims", () => {
    expect(normalizeCode("  bday-7k2q ")).toBe("BDAY-7K2Q");
  });
});

describe("describeCodeError", () => {
  it("passes a live code", () => {
    expect(describeCodeError(good, "2026-08-01")).toBeNull();
    expect(describeCodeError({ ...good, expires_at: null }, "2026-08-01")).toBeNull();
    expect(describeCodeError(good, "2026-09-30")).toBeNull();
  });

  it("names each reason it can't be used", () => {
    expect(describeCodeError(null, "2026-08-01")).toMatch(/don't recognize/);
    expect(describeCodeError({ ...good, active: false }, "2026-08-01")).toMatch(/no longer active/);
    expect(describeCodeError(good, "2026-10-01")).toMatch(/expired/);
    expect(describeCodeError({ ...good, uses_remaining: 0 }, "2026-08-01")).toMatch(/fully used/);
    expect(describeCodeError({ ...good, free_nights: 0 }, "2026-08-01")).toMatch(/any nights/);
  });

  describe("codes issued to one person", () => {
    const mine = { ...good, issued_to_email: "Rita@Example.com" };

    it("lets the owner redeem it, whatever the casing", () => {
      expect(describeCodeError(mine, "2026-08-01", "rita@example.com")).toBeNull();
      expect(describeCodeError(mine, "2026-08-01", " RITA@example.com ")).toBeNull();
    });

    it("refuses a forwarded code", () => {
      expect(describeCodeError(mine, "2026-08-01", "someone@else.com")).toMatch(
        /different email/
      );
    });

    it("holds off while the address is still unknown", () => {
      expect(describeCodeError(mine, "2026-08-01", null)).toBeNull();
    });

    it("leaves club-wide codes open to anyone", () => {
      expect(describeCodeError(good, "2026-08-01", "someone@else.com")).toBeNull();
    });
  });

  describe("codes for new players only", () => {
    const perk = { ...good, new_players_only: true };

    it("lets somebody the club has never seen redeem it", () => {
      expect(describeCodeError(perk, "2026-08-01", "new@example.com", false)).toBeNull();
    });

    it("refuses a player the club already has on file", () => {
      expect(describeCodeError(perk, "2026-08-01", "rita@example.com", true)).toMatch(
        /new to the club/
      );
    });

    it("points a refused player at the club rather than accusing them", () => {
      // The name half of the check has false positives - two unrelated people
      // share a name - so the sentence has to leave a real new player somewhere
      // to go instead of telling them they have already used it.
      const message = describeCodeError(perk, "2026-08-01", "john@example.com", true)!;
      expect(message).toMatch(/get in touch/i);
      expect(message).not.toMatch(/already used|again/i);
    });

    it("holds off while it is not yet known who is registering", () => {
      // The code box sits above the name fields. Unknown is allowed through and
      // checked again at submit, exactly as the birthday-code rule does.
      expect(describeCodeError(perk, "2026-08-01", null, null)).toBeNull();
      expect(describeCodeError(perk, "2026-08-01", "new@example.com", null)).toBeNull();
    });

    it("leaves ordinary codes alone for a returning player", () => {
      expect(describeCodeError(good, "2026-08-01", "rita@example.com", true)).toBeNull();
    });
  });
});

describe("newPlayerCode", () => {
  it("is NEW- plus six unambiguous characters", () => {
    for (let i = 0; i < 50; i++) {
      expect(newPlayerCode()).toMatch(/^NEW-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    }
  });
});

describe("describeCodeError: a code bound to one court", () => {
  const bound = { ...good, session_id: "12" };

  it("refuses the code at any other court", () => {
    expect(describeCodeError(bound, "2026-08-01", null, null, "99")).toMatch(/different court/);
  });

  it("accepts it at its own court, and anywhere the court is not yet known", () => {
    expect(describeCodeError(bound, "2026-08-01", null, null, "12")).toBeNull();
    expect(describeCodeError(bound, "2026-08-01", null, null, null)).toBeNull();
  });

  it("leaves unbound codes good everywhere", () => {
    expect(describeCodeError(good, "2026-08-01", null, null, "99")).toBeNull();
  });
});

describe("batchCodes", () => {
  it("is the stem alone for one code", () => {
    expect(batchCodes("FAIR26", 1)).toEqual(["FAIR26"]);
  });
  it("is N distinct STEM-XXXX codes for a batch", () => {
    const codes = batchCodes("FAIR26", 20);
    expect(codes).toHaveLength(20);
    expect(new Set(codes).size).toBe(20);
    for (const c of codes) expect(c).toMatch(/^FAIR26-[A-HJ-NP-Z2-9]{4}$/);
  });
});

describe("needsNewPlayerCheck", () => {
  it("skips the re-check on a code already bound to the vetted address", () => {
    expect(needsNewPlayerCheck({ new_players_only: true, issued_to_email: "a@b.ca" })).toBe(false);
  });

  it("still checks a new-players code anybody may type", () => {
    expect(needsNewPlayerCheck({ new_players_only: true, issued_to_email: null })).toBe(true);
    expect(needsNewPlayerCheck({ new_players_only: false, issued_to_email: null })).toBe(false);
  });
});
