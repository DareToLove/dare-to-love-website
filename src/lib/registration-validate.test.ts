import { describe, it, expect } from "vitest";
import { validateRegistrationInput } from "./registration-validate";
import type { RegistrationInput } from "./registration-validate";

const valid: RegistrationInput = {
  sessionId: "s1",
  priceOptionId: "p1",
  selectedDateIds: [],
  firstName: "Rita",
  lastName: "Singh",
  email: "rita@example.com",
  phone: "416-555-0100",
  ageBracket: "65plus",
  skillLevel: "Novice (3.0 - 3.25)",
  waiverAccepted: true,
  paymentMethod: "etransfer",
};

describe("validateRegistrationInput", () => {
  it("accepts a valid season input", () => {
    expect(validateRegistrationInput(valid, "season")).toBeNull();
  });
  it("rejects missing first name", () => {
    expect(validateRegistrationInput({ ...valid, firstName: " " }, "season")).toMatch(/first name/i);
  });
  it("rejects bad email", () => {
    expect(validateRegistrationInput({ ...valid, email: "nope" }, "season")).toMatch(/email/i);
  });
  it("rejects unaccepted waiver", () => {
    expect(validateRegistrationInput({ ...valid, waiverAccepted: false }, "season")).toMatch(/waiver/i);
  });
  it("rejects dropin with no dates", () => {
    expect(validateRegistrationInput(valid, "dropin")).toMatch(/date/i);
  });
  it("accepts dropin with dates", () => {
    expect(
      validateRegistrationInput({ ...valid, selectedDateIds: ["d1"] }, "dropin")
    ).toBeNull();
  });
});
