import { describe, it, expect } from "vitest";
import {
  validateVendorApplication,
  normalizeWebsite,
  type VendorApplicationInput,
} from "./vendor-application";

const valid: VendorApplicationInput = {
  businessName: "Bolton Paddle Co.",
  contactName: "Jamie Lee",
  email: "jamie@boltonpaddle.ca",
  phone: "905-555-0142",
  website: "boltonpaddle.ca",
  description: "We string paddles and sell court shoes in Bolton.",
  password: "goodpass1",
  confirm: "goodpass1",
};

describe("validateVendorApplication", () => {
  it("accepts a complete application", () => {
    expect(validateVendorApplication(valid)).toBeNull();
  });

  it("accepts a blank website", () => {
    expect(validateVendorApplication({ ...valid, website: "" })).toBeNull();
  });

  it("requires a business name", () => {
    expect(validateVendorApplication({ ...valid, businessName: "  " })).toMatch(/business name/i);
  });

  it("requires a contact name", () => {
    expect(validateVendorApplication({ ...valid, contactName: "" })).toMatch(/contact name/i);
  });

  it("rejects a malformed email", () => {
    expect(validateVendorApplication({ ...valid, email: "jamie@" })).toMatch(/email/i);
  });

  it("requires a 10-digit phone", () => {
    expect(validateVendorApplication({ ...valid, phone: "555-0142" })).toMatch(/phone/i);
  });

  it("requires a description", () => {
    expect(validateVendorApplication({ ...valid, description: " " })).toMatch(/describe/i);
  });

  it("rejects a description that is too long", () => {
    expect(validateVendorApplication({ ...valid, description: "x".repeat(1001) })).toMatch(
      /shorter/i
    );
  });

  it("rejects a short password", () => {
    expect(validateVendorApplication({ ...valid, password: "short1", confirm: "short1" })).toMatch(
      /8/
    );
  });

  it("rejects mismatched passwords", () => {
    expect(validateVendorApplication({ ...valid, confirm: "goodpass2" })).toMatch(/match/i);
  });

  it("rejects an unusable website", () => {
    expect(validateVendorApplication({ ...valid, website: "javascript:alert(1)" })).toMatch(
      /website/i
    );
  });
});

describe("normalizeWebsite", () => {
  it("returns null for blank input", () => {
    expect(normalizeWebsite("")).toBeNull();
    expect(normalizeWebsite("   ")).toBeNull();
  });

  it("adds https:// when the scheme is missing", () => {
    expect(normalizeWebsite("boltonpaddle.ca")).toBe("https://boltonpaddle.ca/");
  });

  it("keeps an existing http(s) scheme", () => {
    expect(normalizeWebsite("http://boltonpaddle.ca/shop")).toBe("http://boltonpaddle.ca/shop");
  });

  it("rejects non-http schemes", () => {
    expect(normalizeWebsite("javascript:alert(1)")).toBe(false);
    expect(normalizeWebsite("mailto:jamie@boltonpaddle.ca")).toBe(false);
  });

  it("rejects unparseable input", () => {
    expect(normalizeWebsite("not a url at all")).toBe(false);
  });
});
