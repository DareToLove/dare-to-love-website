import { describe, it, expect } from "vitest";
import { showsStickyCta } from "./sticky-cta";

describe("showsStickyCta", () => {
  it("shows on the pages that have no primary action of their own", () => {
    for (const path of ["/", "/pickleball", "/basketball", "/who-we-are", "/faq", "/policies"]) {
      expect(showsStickyCta(path)).toBe(true);
    }
  });

  it("stays off any page with a form the bar could cover", () => {
    for (const path of [
      "/register",
      "/register/abc-123",
      "/contact",
      "/thank-you",
      "/volunteer",
      "/partners/join",
      "/account",
      "/account/login",
    ]) {
      expect(showsStickyCta(path)).toBe(false);
    }
  });

  it("does not hide a page that merely starts with the same letters", () => {
    expect(showsStickyCta("/registrations-explained")).toBe(true);
    expect(showsStickyCta("/contact-us-old")).toBe(true);
  });
});
