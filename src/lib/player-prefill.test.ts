import { describe, expect, it } from "vitest";
import {
  peopleOnEmail,
  prefillFrom,
  splitName,
  type PastBooking,
} from "./player-prefill";

function booking(over: Partial<PastBooking> = {}): PastBooking {
  return {
    name: "Marco Rossi",
    phone: "905-555-0100",
    dob: "1968-04-02",
    skill_level: "Novice (3.0 - 3.25)",
    city: "Brampton",
    emergency_name: "Sofia Rossi",
    emergency_phone: "905-555-0111",
    emergency_relationship: "Spouse",
    last_registered: "2026-08-01 18:00:00",
    ...over,
  };
}

describe("peopleOnEmail", () => {
  it("returns nobody for an address that has never booked", () => {
    expect(peopleOnEmail([])).toEqual([]);
  });

  it("keeps the household's people apart", () => {
    const people = peopleOnEmail([
      booking({ name: "Marco Rossi", last_registered: "2026-08-01 18:00:00" }),
      booking({ name: "Sofia Rossi", last_registered: "2026-07-01 18:00:00" }),
    ]);

    expect(people.map((p) => p.name)).toEqual(["Marco Rossi", "Sofia Rossi"]);
  });

  it("treats the same name spelled differently as one person", () => {
    // The whole point of the normalisation: a household picker that offered
    // "Mike Chen" and "mike  chen" as two people would be worse than no picker.
    const people = peopleOnEmail([
      booking({ name: "Mike  Chen", last_registered: "2026-08-01 18:00:00" }),
      booking({ name: "mike chen", last_registered: "2026-07-01 18:00:00" }),
    ]);

    expect(people).toHaveLength(1);
    expect(people[0].nameKey).toBe("mike chen");
  });

  it("shows the most recent spelling and the most recent details", () => {
    const people = peopleOnEmail([
      booking({ name: "mike chen", phone: "905-555-0999", last_registered: "2026-07-01 18:00:00" }),
      booking({ name: "Mike Chen", phone: "905-555-0100", last_registered: "2026-08-01 18:00:00" }),
    ]);

    expect(people[0].name).toBe("Mike Chen");
    expect(people[0].phone).toBe("905-555-0100");
  });

  it("puts the most recently seen person first, whatever order the rows arrive in", () => {
    const people = peopleOnEmail([
      booking({ name: "Sofia Rossi", last_registered: "2026-07-01 18:00:00" }),
      booking({ name: "Marco Rossi", last_registered: "2026-08-01 18:00:00" }),
    ]);

    expect(people.map((p) => p.name)).toEqual(["Marco Rossi", "Sofia Rossi"]);
  });

  it("ignores a booking with no name on it", () => {
    expect(peopleOnEmail([booking({ name: "   " })])).toEqual([]);
  });
});

describe("splitName", () => {
  it("splits a first and last name", () => {
    expect(splitName("Marco Rossi")).toEqual({ firstName: "Marco", lastName: "Rossi" });
  });

  it("keeps a multi-part surname whole", () => {
    expect(splitName("Ana Maria de Souza")).toEqual({
      firstName: "Ana",
      lastName: "Maria de Souza",
    });
  });

  it("survives a single name", () => {
    expect(splitName("Cher")).toEqual({ firstName: "Cher", lastName: "" });
    expect(splitName("  ")).toEqual({ firstName: "", lastName: "" });
  });
});

describe("prefillFrom", () => {
  it("fills in everything the player already told us", () => {
    const [person] = peopleOnEmail([booking()]);

    expect(prefillFrom(person)).toEqual({
      firstName: "Marco",
      lastName: "Rossi",
      phone: "905-555-0100",
      dob: "1968-04-02",
      skillLevel: "Novice (3.0 - 3.25)",
      city: "Brampton",
      emergencyName: "Sofia Rossi",
      emergencyPhone: "905-555-0111",
      emergencyRelationship: "Spouse",
    });
  });

  it("turns a missing value into an empty field rather than the word null", () => {
    const [person] = peopleOnEmail([
      booking({ phone: null, dob: null, skill_level: null, city: null }),
    ]);
    const filled = prefillFrom(person);

    expect(filled.phone).toBe("");
    expect(filled.dob).toBe("");
    expect(filled.skillLevel).toBe("");
    expect(filled.city).toBe("");
  });

  it("never carries a health declaration forward", () => {
    // This assertion is the enforcement of the club's rule, not a nicety.
    // Allergies and medical notes are asked fresh at every booking so a coach
    // reads what the player affirmed this season, never a nine-month-old answer
    // they have no reason to distrust. Without this test the omission is one
    // careless spread away from being undone.
    const [person] = peopleOnEmail([booking()]);
    const filled = prefillFrom(person) as unknown as Record<string, unknown>;

    expect(Object.keys(filled)).not.toContain("allergies");
    expect(Object.keys(filled)).not.toContain("medicalNotes");
    expect(Object.keys(filled).some((k) => /allerg|medical|health/i.test(k))).toBe(false);
    expect(JSON.stringify(filled)).not.toMatch(/allerg|medical/i);
  });

  it("carries no health field on the person either, so nothing can leak through", () => {
    const [person] = peopleOnEmail([booking()]);

    expect(Object.keys(person).some((k) => /allerg|medical|health/i.test(k))).toBe(false);
  });
});
