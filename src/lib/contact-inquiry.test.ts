import { describe, it, expect } from "vitest";
import {
  validateContactInquiry,
  normalizeContactInquiry,
  isInquiryTopic,
  MESSAGE_MAX,
  type ContactInquiryInput,
} from "./contact-inquiry";

const valid: ContactInquiryInput = {
  name: "Jane Doe",
  email: "Jane@Example.com",
  phone: "416-555-0134",
  topic: "Pickleball sessions",
  message: "Which nights are open for a beginner in Bolton?",
};

describe("validateContactInquiry", () => {
  it("accepts a complete inquiry", () => {
    expect(validateContactInquiry(valid)).toBeNull();
  });

  it("accepts a blank phone number", () => {
    expect(validateContactInquiry({ ...valid, phone: "  " })).toBeNull();
  });

  it("rejects a missing name", () => {
    expect(validateContactInquiry({ ...valid, name: "   " })).toMatch(/name/i);
  });

  it("rejects an address that is not an email", () => {
    expect(validateContactInquiry({ ...valid, email: "jane at example" })).toMatch(/email/i);
  });

  it("rejects a half-typed phone number", () => {
    expect(validateContactInquiry({ ...valid, phone: "416-555" })).toMatch(/phone/i);
  });

  it("rejects a topic that is not on the list", () => {
    expect(validateContactInquiry({ ...valid, topic: "<script>" })).toMatch(/about/i);
  });

  it("rejects a message too short to answer", () => {
    expect(validateContactInquiry({ ...valid, message: "hi" })).toMatch(/more/i);
  });

  it("rejects a message past the cap", () => {
    expect(validateContactInquiry({ ...valid, message: "x".repeat(MESSAGE_MAX + 1) })).toMatch(
      String(MESSAGE_MAX)
    );
  });
});

describe("normalizeContactInquiry", () => {
  it("trims and lowercases the address", () => {
    const out = normalizeContactInquiry({ ...valid, name: "  Jane Doe  " });
    expect(out.name).toBe("Jane Doe");
    expect(out.email).toBe("jane@example.com");
  });
});

describe("isInquiryTopic", () => {
  it("accepts a listed topic and rejects anything else", () => {
    expect(isInquiryTopic("Volunteering")).toBe(true);
    expect(isInquiryTopic("volunteering")).toBe(false);
  });
});
