import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEMBERSHIP_END,
  appLinks,
  formatMembershipEnd,
  membershipCode,
  membershipEndDate,
  membershipOffer,
} from "./pkl-membership";

describe("membershipEndDate", () => {
  it("defaults to the conservative end of 2026 when nothing is configured", () => {
    expect(membershipEndDate({})).toBe("2026-12-31");
    expect(DEFAULT_MEMBERSHIP_END).toBe("2026-12-31");
  });

  it("takes a bare calendar date", () => {
    expect(membershipEndDate({ DTL_MEMBERSHIP_EXPIRES_AT: "2027-06-30" })).toBe("2027-06-30");
  });

  it("takes the ISO timestamp PKLball+ is configured with, so one value serves both sides", () => {
    expect(membershipEndDate({ DTL_MEMBERSHIP_EXPIRES_AT: "2026-12-31T23:59:59Z" })).toBe(
      "2026-12-31"
    );
  });

  it("falls back rather than throwing on junk, so a typo cannot stop confirmations", () => {
    expect(membershipEndDate({ DTL_MEMBERSHIP_EXPIRES_AT: "end of the season" })).toBe(
      DEFAULT_MEMBERSHIP_END
    );
    expect(membershipEndDate({ DTL_MEMBERSHIP_EXPIRES_AT: "   " })).toBe(DEFAULT_MEMBERSHIP_END);
  });

  it("rejects a date that does not exist instead of rolling it forward", () => {
    expect(membershipEndDate({ DTL_MEMBERSHIP_EXPIRES_AT: "2026-02-30" })).toBe(
      DEFAULT_MEMBERSHIP_END
    );
  });
});

describe("formatMembershipEnd", () => {
  it("reads as a date inside a sentence, with no day slip", () => {
    expect(formatMembershipEnd("2026-12-31")).toBe("December 31, 2026");
    expect(formatMembershipEnd("2027-06-30")).toBe("June 30, 2027");
  });
});

describe("membershipCode", () => {
  it("is stable for the same person across registrations", () => {
    expect(membershipCode("jane@example.com")).toBe(membershipCode("jane@example.com"));
  });

  it("ignores the case and spacing a member types their address with", () => {
    expect(membershipCode("  Jane.Doe@Example.COM ")).toBe(membershipCode("jane.doe@example.com"));
  });

  it("uses the club's unambiguous alphabet so it survives being read aloud", () => {
    expect(membershipCode("jane@example.com")).toMatch(/^DTLM-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("does not collide with the DTL- drop-in codes typed into the booking form", () => {
    // A membership reference is not spendable at DTL. Sharing the DTL-XXXXXX
    // shape would invite someone to paste it into "Have a code?" and be told
    // their code is invalid.
    expect(membershipCode("jane@example.com")).not.toMatch(/^DTL-[A-Z0-9]{6}$/);
  });

  it("gives different people different codes", () => {
    expect(membershipCode("jane@example.com")).not.toBe(membershipCode("john@example.com"));
  });
});

describe("appLinks", () => {
  it("has nothing to link before the store listings exist", () => {
    expect(appLinks({})).toEqual({ ios: null, android: null });
  });

  it("uses configured store URLs", () => {
    expect(
      appLinks({
        PKL_APP_IOS_URL: "https://apps.apple.com/app/id123",
        PKL_APP_ANDROID_URL: "https://play.google.com/store/apps/details?id=x",
      })
    ).toEqual({
      ios: "https://apps.apple.com/app/id123",
      android: "https://play.google.com/store/apps/details?id=x",
    });
  });

  it("drops anything that is not https, so email never carries a broken link", () => {
    expect(appLinks({ PKL_APP_IOS_URL: "coming soon", PKL_APP_ANDROID_URL: "http://x.test" })).toEqual(
      { ios: null, android: null }
    );
  });
});

describe("membershipOffer", () => {
  it("carries the code, the normalized address and the configured end date", () => {
    const offer = membershipOffer(" Jane.Doe@Example.com ", {
      DTL_MEMBERSHIP_EXPIRES_AT: "2027-06-30",
    });
    expect(offer.email).toBe("jane.doe@example.com");
    expect(offer.code).toBe(membershipCode("jane.doe@example.com"));
    expect(offer.endDate).toBe("2027-06-30");
    expect(offer.endLabel).toBe("June 30, 2027");
    expect(offer.siteUrl).toBe("https://pklballplus.com");
  });
});
