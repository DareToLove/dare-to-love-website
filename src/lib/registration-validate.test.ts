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
  emergencyName: "Amrit Singh",
  emergencyPhone: "416-555-0199",
  emergencyRelationship: "Husband",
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
  it("rejects a missing emergency contact name", () => {
    expect(validateRegistrationInput({ ...valid, emergencyName: " " }, "season", TODAY)).toMatch(
      /emergency contact.*name/i
    );
  });
  it("rejects a missing emergency contact phone", () => {
    expect(validateRegistrationInput({ ...valid, emergencyPhone: "" }, "season", TODAY)).toMatch(
      /emergency contact.*(phone|number)/i
    );
  });
  it("rejects an emergency contact phone with no area code", () => {
    expect(
      validateRegistrationInput({ ...valid, emergencyPhone: "555-0199" }, "season", TODAY)
    ).toMatch(/emergency contact.*(phone|number)/i);
  });
  it("rejects a missing emergency contact relationship", () => {
    expect(
      validateRegistrationInput({ ...valid, emergencyRelationship: "" }, "season", TODAY)
    ).toMatch(/related|relationship/i);
  });
  // The player is their own emergency contact only by mistake - most often by
  // tabbing through and re-typing their own number without reading the label.
  it("rejects an emergency contact phone identical to the player's own", () => {
    expect(
      validateRegistrationInput({ ...valid, emergencyPhone: valid.phone }, "season", TODAY)
    ).toMatch(/different|someone else|your own/i);
  });
  it("ignores punctuation when comparing the two phone numbers", () => {
    expect(
      validateRegistrationInput({ ...valid, emergencyPhone: "(416) 555 0100" }, "season", TODAY)
    ).toMatch(/different|someone else|your own/i);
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
