import { describe, it, expect } from "vitest";
import {
  validateRegistrationInput,
  ALLERGIES_MAX,
  MEDICAL_NOTES_MAX,
} from "./registration-validate";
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

  // Health answers, added 2026-08-24. Optional is the point: the club's own
  // worry was that asking would put people off registering at all.
  it("accepts a registration with no health answers at all", () => {
    expect(validateRegistrationInput(valid, "season", TODAY)).toBeNull();
  });
  it("accepts health answers within the column limits", () => {
    expect(
      validateRegistrationInput(
        { ...valid, allergies: "Peanuts", medicalNotes: "Asthma - inhaler in my bag." },
        "season",
        TODAY
      )
    ).toBeNull();
  });
  it("accepts an allergies list of exactly the maximum length", () => {
    expect(
      validateRegistrationInput({ ...valid, allergies: "a".repeat(ALLERGIES_MAX) }, "season", TODAY)
    ).toBeNull();
  });
  it("rejects an allergies list past the column width", () => {
    expect(
      validateRegistrationInput(
        { ...valid, allergies: "a".repeat(ALLERGIES_MAX + 1) },
        "season",
        TODAY
      )
    ).toMatch(/allergies/i);
  });
  it("rejects a medical note past the practical limit", () => {
    expect(
      validateRegistrationInput(
        { ...valid, medicalNotes: "m".repeat(MEDICAL_NOTES_MAX + 1) },
        "season",
        TODAY
      )
    ).toMatch(/medical note/i);
  });
  // Trailing whitespace is trimmed before it is stored, so it must not be the
  // difference between accepted and rejected.
  it("measures health answers after trimming", () => {
    expect(
      validateRegistrationInput(
        { ...valid, allergies: `${"a".repeat(ALLERGIES_MAX)}    ` },
        "season",
        TODAY
      )
    ).toBeNull();
  });
});
