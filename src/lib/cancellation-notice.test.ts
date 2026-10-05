import { describe, expect, it } from "vitest";
import { audienceFor, dueTo, parseNoticeChoice } from "./cancellation-notice";

describe("audienceFor", () => {
  it("sorts a booking into the group that is emailed", () => {
    expect(audienceFor("dropin")).toBe("dropin");
    expect(audienceFor("session")).toBe("session");
    expect(audienceFor("season")).toBe("season");
  });
});

describe("parseNoticeChoice", () => {
  it("keeps the groups ticked, in a fixed order", () => {
    expect(parseNoticeChoice({ audiences: ["season", "dropin"], mode: "standard", customText: "" })).toEqual({
      ok: true,
      value: { audiences: ["dropin", "season"], mode: "standard", customText: "" },
    });
  });

  it("refuses nobody to email, and a blank custom message", () => {
    expect(parseNoticeChoice({ audiences: [], mode: "standard", customText: "" }).ok).toBe(false);
    expect(parseNoticeChoice({ audiences: ["dropin"], mode: "custom", customText: "  " }).ok).toBe(false);
    expect(parseNoticeChoice({ audiences: ["dropin"], mode: "custom", customText: "x".repeat(1501) }).ok).toBe(false);
  });
});

describe("dueTo", () => {
  it("reads the staff's reason inside a sentence", () => {
    expect(dueTo("School use.")).toBe(" due to school use");
    expect(dueTo("")).toBe("");
  });
});
