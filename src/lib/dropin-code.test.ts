import { describe, it, expect } from "vitest";
import { describeCodeError, newBirthdayCode, normalizeCode } from "./dropin-code";

const good = {
  active: true,
  uses_remaining: 1,
  expires_at: "2026-09-30",
  free_nights: 1,
  issued_to_email: null,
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
});
