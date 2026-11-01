import { describe, it, expect } from "vitest";
import {
  validateRegistrationInput,
  ALLERGIES_MAX,
  MEDICAL_NOTES_MAX,
} from "./registration-validate";
import type { RegistrationInput, RegistrationProblem } from "./registration-validate";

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

/** The fields a set of problems names, in the order they were reported. */
const fields = (problems: RegistrationProblem[]) => problems.map((p) => p.field);

/** The message for one field, or undefined when that field is not at fault. */
const messageFor = (problems: RegistrationProblem[], field: string) =>
  problems.find((p) => p.field === field)?.message;

describe("validateRegistrationInput", () => {
  it("accepts a valid season input", () => {
    expect(validateRegistrationInput(valid, "season", TODAY)).toEqual([]);
  });

  // The whole point of the array. A form that reports one problem at a time
  // makes the player submit, scroll, fix, and submit again once per empty box -
  // nine round trips on a form this long, each a full page scroll on a phone.
  it("reports every unanswered question at once, not the first one", () => {
    const problems = validateRegistrationInput(
      {
        ...valid,
        firstName: "",
        lastName: "",
        email: "nope",
        phone: "",
        dob: null,
        skillLevel: "",
        emergencyName: "",
        emergencyPhone: "",
        emergencyRelationship: "",
        waiverAccepted: false,
      },
      "season",
      TODAY
    );

    expect(fields(problems)).toEqual([
      "firstName",
      "lastName",
      "email",
      "phone",
      "dob",
      "skillLevel",
      "emergencyName",
      "emergencyPhone",
      "emergencyRelationship",
      "waiver",
    ]);
  });

  it("names each problem against the field the player has to go and fix", () => {
    const problems = validateRegistrationInput({ ...valid, firstName: " " }, "season", TODAY);

    expect(problems).toHaveLength(1);
    expect(problems[0].field).toBe("firstName");
    expect(problems[0].message).toMatch(/first name/i);
  });

  it("rejects a bad email", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, email: "nope" }, "season", TODAY), "email")).toMatch(/email/i);
  });

  it("requires a date of birth", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, dob: null }, "season", TODAY), "dob")).toMatch(/date of birth/i);
  });

  it("rejects a date of birth in the future", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, dob: "2030-01-01" }, "season", TODAY), "dob")).toMatch(/date of birth/i);
  });

  it("requires the waiver", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, waiverAccepted: false }, "season", TODAY), "waiver")).toMatch(/waiver/i);
  });

  it("requires an emergency contact name", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, emergencyName: " " }, "season", TODAY), "emergencyName")).toMatch(/emergency contact/i);
  });

  it("requires an emergency contact phone", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, emergencyPhone: "" }, "season", TODAY), "emergencyPhone")).toMatch(/phone/i);
  });

  it("rejects an emergency phone with no area code", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, emergencyPhone: "555-0199" }, "season", TODAY), "emergencyPhone")).toMatch(/area code/i);
  });

  it("requires the emergency contact's relationship", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, emergencyRelationship: "" }, "season", TODAY), "emergencyRelationship")).toMatch(/related/i);
  });

  // A contact reachable only on the phone in the player's own pocket is no
  // contact at all. It is the emergency number that has to change, so that is
  // the field the problem is filed against.
  it("rejects an emergency phone that is the player's own", () => {
    const problems = validateRegistrationInput({ ...valid, emergencyPhone: valid.phone }, "season", TODAY);

    expect(fields(problems)).toEqual(["emergencyPhone"]);
    expect(problems[0].message).toMatch(/different phone number/i);
  });

  it("compares phone numbers by digits, not by punctuation", () => {
    expect(validateRegistrationInput({ ...valid, emergencyPhone: "(416) 555 0100" }, "season", TODAY))
      .toEqual([{ field: "emergencyPhone", message: expect.stringMatching(/different phone number/i) }]);
  });

  it("requires at least one date for a drop-in", () => {
    expect(messageFor(validateRegistrationInput(valid, "dropin", TODAY), "selectedDates")).toMatch(/date/i);
  });

  it("accepts a drop-in with a date picked", () => {
    expect(validateRegistrationInput({ ...valid, selectedDateIds: ["d1"] }, "dropin", TODAY)).toEqual([]);
  });

  it("accepts an optional city and an optional heard-about answer", () => {
    expect(validateRegistrationInput(valid, "season", TODAY)).toEqual([]);
  });

  it("rejects a heard-about answer that is not one of the listed options", () => {
    expect(messageFor(
      validateRegistrationInput({ ...valid, heardAbout: "carrier pigeon" }, "season", TODAY),
      "heardAbout"
    )).toMatch(/listed options/i);
  });

  it("accepts an allergies note at the column limit", () => {
    expect(validateRegistrationInput({ ...valid, allergies: "a".repeat(ALLERGIES_MAX) }, "season", TODAY)).toEqual([]);
  });

  it("rejects an allergies note past the column limit", () => {
    expect(messageFor(
      validateRegistrationInput({ ...valid, allergies: "a".repeat(ALLERGIES_MAX + 1) }, "season", TODAY),
      "allergies"
    )).toMatch(new RegExp(String(ALLERGIES_MAX)));
  });

  it("rejects a medical note past the practical limit", () => {
    expect(messageFor(
      validateRegistrationInput(
        { ...valid, medicalNotes: "m".repeat(MEDICAL_NOTES_MAX + 1) },
        "season",
        TODAY
      ),
      "medicalNotes"
    )).toMatch(new RegExp(String(MEDICAL_NOTES_MAX)));
  });

  it("rejects a package that was never chosen", () => {
    expect(messageFor(validateRegistrationInput({ ...valid, priceOptionId: "" }, "season", TODAY), "priceOption")).toMatch(/package/i);
  });
});

describe("youth courts: parent's contact", () => {
  const kid: RegistrationInput = { ...valid, dob: "2013-05-01" };
  const youth = { youthContact: true };

  it("asks for the parent's name when the contact is a parent", () => {
    expect(fields(validateRegistrationInput(kid, "season", TODAY, youth))).toEqual(["guardianName"]);
    expect(
      validateRegistrationInput({ ...kid, guardianName: "Priya Singh" }, "season", TODAY, youth)
    ).toEqual([]);
  });

  it("lets the parent be the emergency contact on the same number", () => {
    const same = { ...kid, guardianName: "Priya Singh", emergencyPhone: kid.phone };
    expect(validateRegistrationInput(same, "season", TODAY, youth)).toEqual([]);
  });

  it("lets a player of 17 or more be contacted directly", () => {
    const teen = { ...valid, dob: "2009-07-31", contactsSelf: true };
    expect(validateRegistrationInput(teen, "season", TODAY, youth)).toEqual([]);
  });

  it("refuses direct contact for a player of 16", () => {
    const young = { ...valid, dob: "2009-08-02", contactsSelf: true };
    expect(fields(validateRegistrationInput(young, "season", TODAY, youth))).toEqual(["contactsSelf"]);
  });

  it("changes nothing off a youth court", () => {
    expect(validateRegistrationInput(kid, "season", TODAY)).toEqual([]);
  });
});
