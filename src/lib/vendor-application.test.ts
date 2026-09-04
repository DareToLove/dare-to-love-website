import { describe, it, expect } from "vitest";
import {
  validateVendorApplication,
  validateVendorProfile,
  normalizeWebsite,
  normalizeBusinessNumber,
  resolveServiceType,
  OTHER_SERVICE_TYPE,
  type VendorApplicationInput,
} from "./vendor-application";

const valid: VendorApplicationInput = {
  businessName: "Bolton Paddle Co.",
  serviceType: "Sports equipment & apparel",
  serviceTypeOther: "",
  contactName: "Jamie Lee",
  email: "jamie@boltonpaddle.ca",
  phone: "905-555-0142",
  website: "boltonpaddle.ca",
  address: "12 King St W, Bolton, ON L7E 1C7",
  serviceArea: "Bolton, Brampton, Caledon",
  businessNumber: "123456789",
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

  it("accepts a blank business number", () => {
    expect(validateVendorApplication({ ...valid, businessNumber: "" })).toBeNull();
  });

  it("requires a business name", () => {
    expect(validateVendorApplication({ ...valid, businessName: "  " })).toMatch(/business name/i);
  });

  it("requires a service type", () => {
    expect(validateVendorApplication({ ...valid, serviceType: "" })).toMatch(/type of service/i);
  });

  it("requires the typed value when the service type is Other", () => {
    expect(
      validateVendorApplication({ ...valid, serviceType: OTHER_SERVICE_TYPE, serviceTypeOther: " " })
    ).toMatch(/type of service/i);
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

  it("requires a business address", () => {
    expect(validateVendorApplication({ ...valid, address: "  " })).toMatch(/address/i);
  });

  it("requires an area served", () => {
    expect(validateVendorApplication({ ...valid, serviceArea: "" })).toMatch(/areas you serve/i);
  });

  it("rejects a business number that is not a registry format", () => {
    expect(validateVendorApplication({ ...valid, businessNumber: "12345" })).toMatch(
      /business number/i
    );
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

describe("resolveServiceType", () => {
  it("returns a category straight from the list", () => {
    expect(resolveServiceType("Health & wellness", "")).toBe("Health & wellness");
  });

  it("stores what they typed instead of the word Other", () => {
    expect(resolveServiceType(OTHER_SERVICE_TYPE, " Physiotherapy ")).toBe("Physiotherapy");
  });

  it("rejects a category that is not on the list", () => {
    expect(resolveServiceType("Crypto mining", "")).toBe(false);
  });

  it("rejects Other with nothing typed", () => {
    expect(resolveServiceType(OTHER_SERVICE_TYPE, "")).toBe(false);
  });

  it("rejects an over-long typed category", () => {
    expect(resolveServiceType(OTHER_SERVICE_TYPE, "x".repeat(121))).toBe(false);
  });
});

describe("normalizeBusinessNumber", () => {
  it("returns null for blank input", () => {
    expect(normalizeBusinessNumber("")).toBeNull();
    expect(normalizeBusinessNumber("   ")).toBeNull();
  });

  it("accepts the 9-digit business number", () => {
    expect(normalizeBusinessNumber("123 456 789")).toBe("123456789");
  });

  it("accepts a full CRA program account", () => {
    expect(normalizeBusinessNumber("123456789-rt0001")).toBe("123456789RT0001");
  });

  it("rejects anything else", () => {
    expect(normalizeBusinessNumber("12345")).toBe(false);
    expect(normalizeBusinessNumber("ABCDEFGHI")).toBe(false);
    expect(normalizeBusinessNumber("123456789RT")).toBe(false);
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

describe("validateVendorProfile", () => {
  // The portal edits exactly these fields, so the profile input is the
  // application minus the two things only given once.
  const { email, password, confirm, ...profile } = valid;

  it("accepts the business half of a valid application", () => {
    expect(validateVendorProfile(profile)).toBeNull();
  });

  it("applies the same business rules the application does", () => {
    expect(validateVendorProfile({ ...profile, businessName: "  " })).toMatch(/business name/i);
    expect(validateVendorProfile({ ...profile, phone: "555-0142" })).toMatch(/area code/i);
    expect(validateVendorProfile({ ...profile, address: "" })).toMatch(/address/i);
    expect(validateVendorProfile({ ...profile, website: "not a url" })).toMatch(/website/i);
  });

  it("does not ask a partner editing their details for a password", () => {
    // The credential fields are absent from the type; this is the behavioural
    // half of that: nothing in here can fail for want of one.
    expect(validateVendorProfile(profile)).toBeNull();
    expect(email && password && confirm).toBeTruthy();
  });

  it("still refuses an unusable business number", () => {
    expect(validateVendorProfile({ ...profile, businessNumber: "12345" })).toMatch(/business number/i);
  });
});
