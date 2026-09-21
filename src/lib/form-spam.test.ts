import { describe, expect, it } from "vitest";
import { hasGibberishToken, looksLikeBotName, looksLikeBotSubmission } from "./form-spam";

describe("form spam", () => {
  it("catches the volunteer that got past the honeypot on 2026-09-16", () => {
    expect(
      looksLikeBotSubmission("bCoXPYgp5G", [
        "G8p0aUoP5f",
        "Y2sKZdldJAAWp2R87aLS5fp1XHCYpZ8Gz7zkjcrcNnzB7oV4Iqn6aK9",
      ])
    ).toBe(true);
    expect(looksLikeBotName("bCoXPYgp5G")).toBe(true);
    expect(hasGibberishToken("Available: G8p0aUoP5f")).toBe(true);
  });

  it("leaves real people alone", () => {
    expect(looksLikeBotName("Mary-Chris O'Neil")).toBe(false);
    expect(looksLikeBotName("Jean-Luc De La Cruz")).toBe(false);
    expect(
      looksLikeBotSubmission("Ahmed Shehata", [
        "Weeknights after 6, Saturdays. Postal code L5N 2K7, phone 4165550100.",
        "Coached U12 basketball 2019-2023, COVID19 season off. Email me at ahmed2020@example.com or see https://example.com/cv",
      ])
    ).toBe(false);
  });
});
