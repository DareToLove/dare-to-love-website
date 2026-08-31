import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEMBERSHIP_END,
  addMonths,
  appLinks,
  formatMembershipEnd,
  membershipCode,
  membershipEndDate,
  membershipEndForRegistration,
  membershipOffer,
} from "./pkl-membership";
import { todayToronto } from "./dates";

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
    const offer = membershipOffer(" Jane.Doe@Example.com ", "2026-09-01 12:00:00", {
      DTL_MEMBERSHIP_EXPIRES_AT: "2027-06-30",
    });
    expect(offer.email).toBe("jane.doe@example.com");
    expect(offer.code).toBe(membershipCode("jane.doe@example.com"));
    expect(offer.endDate).toBe("2027-06-30");
    expect(offer.endLabel).toBe("June 30, 2027");
    expect(offer.siteUrl).toBe("https://pklballplus.com");
  });
});

describe("membershipEndForRegistration", () => {
  it("runs six months from the day the member registered", () => {
    expect(membershipEndForRegistration("2027-01-01 09:30:00", {})).toBe("2027-07-01");
    expect(membershipEndForRegistration("2026-11-15", {})).toBe("2027-05-15");
  });

  it("gives two members registering months apart two different dates", () => {
    expect(membershipEndForRegistration("2027-01-05", {})).not.toBe(
      membershipEndForRegistration("2027-06-05", {})
    );
  });

  it("clamps a day the target month does not have", () => {
    // 31 August plus six months is February, which has no 31st.
    expect(membershipEndForRegistration("2026-08-31", {})).toBe("2027-02-28");
    expect(membershipEndForRegistration("2027-08-29", {})).toBe("2028-02-29");
  });

  it("honours a pinned end date for everybody", () => {
    expect(
      membershipEndForRegistration("2027-01-01", { DTL_MEMBERSHIP_EXPIRES_AT: "2027-06-30" })
    ).toBe("2027-06-30");
  });

  it("takes a configured term length", () => {
    expect(membershipEndForRegistration("2027-01-01", { DTL_MEMBERSHIP_TERM_MONTHS: "12" }))
      .toBe("2028-01-01");
  });

  it("dates the term by the Toronto day, not the stored UTC one", () => {
    // 20:30 Toronto on 2026-08-29 (EDT) is stored as 00:30 UTC on the 30th.
    // Reading the date off the front of that string moves the whole term a day
    // and puts this side out of step with PKLball+.
    expect(membershipEndForRegistration("2026-08-30 00:30:00", {})).toBe("2027-02-28");
    // The same boundary in winter, when Toronto is five hours behind.
    expect(membershipEndForRegistration("2027-01-16 01:30:00", {})).toBe("2027-07-15");
  });

  it("falls back to a date in the future, never a fixed one in the past", () => {
    // A constant floor expires. Counting from today is at worst a day generous
    // and can never promise a membership that already ended.
    const today = todayToronto();
    for (const unreadable of [null, undefined, "", "not a date"]) {
      const end = membershipEndForRegistration(unreadable, {});
      expect(end).toBe(addMonths(today, 6));
      expect(end > today).toBe(true);
    }
    // A nonsense term length must not become a nonsense promise.
    expect(membershipEndForRegistration("2027-01-01", { DTL_MEMBERSHIP_TERM_MONTHS: "abc" }))
      .toBe("2027-07-01");
  });
});
