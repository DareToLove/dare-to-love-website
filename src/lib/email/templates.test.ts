import { describe, expect, it } from "vitest";
import type { Registration } from "@/lib/db/types";
import { membershipCode, membershipOffer } from "@/lib/pkl-membership";
import { confirmationHtml, etransferInstructionsHtml, type SessionSummary } from "./templates";

const reg: Registration = {
  id: "r1",
  session_id: "s1",
  price_option_id: "p1",
  first_name: "Jane",
  last_name: "Doe",
  email: "Jane.Doe@Example.com",
  phone: "416-555-0100",
  dob: "1970-04-02",
  age_bracket: "50-64",
  skill_level: "3.0",
  amount_cents: 12000,
  payment_method: "stripe",
  status: "paid",
  stripe_checkout_id: "cs_1",
  etransfer_ref: null,
  heard_about: "",
  city: "Brampton",
  region: "ON",
  country: "Canada",
  postal_code: "",
  waiver_accepted_at: "2026-09-01 12:00:00",
  created_at: "2026-09-01 12:00:00",
};

const summary: SessionSummary = {
  locationName: "St. Raymond",
  programSlug: "pickleball",
  programName: "Pickleball",
  address: "1 Court Way, Brampton",
  entryNotes: "Use the gym door",
  dayLabel: "Tuesdays",
  timeLabel: "7:00–9:00 pm",
  packageLabel: "Full season",
};

describe("confirmationHtml: the free PKLball+ membership", () => {
  const html = confirmationHtml(reg, summary, null, membershipOffer(reg.email, reg.created_at, {}));

  it("states plainly that the registration includes the membership", () => {
    expect(html).toContain("includes a free PKLball+ membership");
  });

  it("carries the member's code", () => {
    expect(html).toContain(membershipCode("jane.doe@example.com"));
  });

  it("gives both ways to redeem it: the website and the app", () => {
    expect(html).toContain("https://pklballplus.com");
    expect(html).toContain("On the web:");
    expect(html).toContain("In the app:");
  });

  it("names the address the membership is matched on", () => {
    expect(html).toContain("jane.doe@example.com");
  });

  it("counts six months from this member's own registration", () => {
    // reg.created_at is 2026-09-01, so the membership runs to 2027-03-01.
    expect(html).toContain("March 1, 2027");
  });

  it("takes the end date from config when one is pinned", () => {
    const later = confirmationHtml(reg, summary, null, {
      ...membershipOffer(reg.email, reg.created_at, { DTL_MEMBERSHIP_EXPIRES_AT: "2027-06-30" }),
    });
    expect(later).toContain("June 30, 2027");
    expect(later).not.toContain("December 31, 2026");
  });

  it("does not repeat the old sister-site note beside it", () => {
    // The membership block links pklballplus.com already; two boxes about the
    // same site in one email reads as a bug.
    expect(html).not.toContain("Also on PKLball+");
  });

  it("links the app stores only once their URLs are configured", () => {
    expect(html).toContain("open the PKLball+ app on your phone");
    const withStores = confirmationHtml(reg, summary, null, {
      ...membershipOffer(reg.email, reg.created_at, {}),
      app: { ios: "https://apps.apple.com/app/id123", android: "https://play.google.com/x" },
    });
    expect(withStores).toContain("https://apps.apple.com/app/id123");
    expect(withStores).toContain("https://play.google.com/x");
  });
});

describe("etransferInstructionsHtml", () => {
  it("does not promise the membership before the money has landed", () => {
    // PKLball+ grants on paid registrations (DTL_MEMBERSHIP_REQUIRE_PAID); a
    // pending e-transfer that never arrives must not have been told it earned
    // one. The paid confirmation fires later and carries the offer then.
    const html = etransferInstructionsHtml(
      { ...reg, payment_method: "etransfer", status: "pending_payment", etransfer_ref: "DTL-ABC123" },
      summary
    );
    expect(html).not.toContain("free PKLball+ membership");
  });
});

describe("confirmationHtml gift codes", () => {
  const codes = [
    { code: "GIFT-XVUTX", freeNights: 1, expiresAt: "2026-09-30", newPlayersOnly: true },
    { code: "GIFT-TGXUP", freeNights: 1, expiresAt: "2026-09-30", newPlayersOnly: true },
  ];

  it("prints every code a bundle earned", () => {
    const html = confirmationHtml(reg, summary, null, undefined, codes);

    expect(html).toContain("GIFT-XVUTX");
    expect(html).toContain("GIFT-TGXUP");
    expect(html).toContain("2 free nights to give away");
  });

  it("says when they expire and who they are for", () => {
    const html = confirmationHtml(reg, summary, null, undefined, codes);

    expect(html).toContain("Sep 30, 2026");
    expect(html).toMatch(/never played with us before/);
  });

  it("says nothing at all when the purchase earned none", () => {
    // Every ordinary drop-in confirmation goes through here; an empty box would
    // be worse than no box.
    const html = confirmationHtml(reg, summary, null, undefined, []);

    expect(html).not.toContain("give away");
  });

  it("leaves the expiry out rather than printing an empty date", () => {
    const html = confirmationHtml(reg, summary, null, undefined, [
      { code: "GIFT-AAAAA", freeNights: 1, expiresAt: null, newPlayersOnly: false },
    ]);

    expect(html).toContain("GIFT-AAAAA");
    expect(html).not.toContain("They expire on");
  });
});

describe("confirmation copy by sport", () => {
  it("does not tell a basketball player to bring a paddle or to look on PKLball+", () => {
    const basketball = { ...summary, programSlug: "basketball", programName: "FAITH over Fear Basketball" };
    const html = etransferInstructionsHtml(reg, basketball);
    expect(html).toContain("St. Raymond · FAITH over Fear Basketball");
    expect(html).not.toContain("Also on PKLball+");
    expect(confirmationHtml(reg, basketball)).not.toContain("paddle");
  });

  it("keeps both for pickleball", () => {
    expect(etransferInstructionsHtml(reg, summary)).toContain("Also on PKLball+");
    expect(confirmationHtml(reg, summary)).toContain("paddle");
  });
});
