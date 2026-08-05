import { describe, it, expect } from "vitest";
import { validateRegistrationInput } from "./registration-validate";
import type { RegistrationInput } from "./registration-validate";

const TODAY = "2026-08-01";

const valid: RegistrationInput = {
  sessionId: "s1",
  priceOptionId: "p1",
  selectedDateIds: [],
  firstName: "Rita",
  lastName: "Singh",
  email: "rita@example.com",
  phone: "416-555-0100",
  dob: "1955-04-19",
  skillLevel: "Novice (3.0 - 3.25)",
  waiverAccepted: true,
  paymentMethod: "etransfer",
};

describe("validateRegistrationInput", () => {
  it("accepts a valid season input", () => {
    expect(validateRegistrationInput(valid, "season", TODAY)).toBeNull();
  });
  it("rejects missing first name", () => {
    expect(validateRegistrationInput({ ...valid, firstName: " " }, "season", TODAY)).toMatch(/first name/i);
  });
  it("rejects bad email", () => {
    expect(validateRegistrationInput({ ...valid, email: "nope" }, "season", TODAY)).toMatch(/email/i);
  });
  it("rejects a missing date of birth", () => {
    expect(validateRegistrationInput({ ...valid, dob: null }, "season", TODAY)).toMatch(/date of birth/i);
  });
  it("rejects an impossible date of birth", () => {
    expect(validateRegistrationInput({ ...valid, dob: "2030-01-01" }, "season", TODAY)).toMatch(/date of birth/i);
  });
  it("rejects unaccepted waiver", () => {
    expect(validateRegistrationInput({ ...valid, waiverAccepted: false }, "season", TODAY)).toMatch(/waiver/i);
  });
  it("rejects dropin with no dates", () => {
    expect(validateRegistrationInput(valid, "dropin", TODAY)).toMatch(/date/i);
  });
  it("accepts dropin with dates", () => {
    expect(
      validateRegistrationInput({ ...valid, selectedDateIds: ["d1"] }, "dropin", TODAY)
    ).toBeNull();
  });
});
