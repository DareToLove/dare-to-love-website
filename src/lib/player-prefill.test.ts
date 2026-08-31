import { describe, expect, it } from "vitest";
import {
  initialPrefill,
  mergeDefaults,
  peopleOnEmail,
  prefillIsComplete,
  prefillFrom,
  splitName,
  summaryLines,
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

describe("initialPrefill", () => {
  it("opens on the most recent person on the address", () => {
    // The whole point of the change: a signed-in player should not have to
    // click their own name before the form will fill itself in.
    const people = peopleOnEmail([
      booking({ name: "Sofia Rossi", last_registered: "2026-07-01 18:00:00" }),
      booking({ name: "Marco Rossi", last_registered: "2026-08-01 18:00:00" }),
    ]);

    const filled = initialPrefill({ people, accountEmail: "rossi@example.com" });

    expect(filled.bookingFor).toBe("marco rossi");
    expect(filled.firstName).toBe("Marco");
    expect(filled.email).toBe("rossi@example.com");
  });

  it("leaves a guest's form blank and nobody chosen", () => {
    const filled = initialPrefill({});

    expect(filled.bookingFor).toBeNull();
    expect(filled.firstName).toBe("");
    expect(filled.email).toBe("");
  });

  it("falls back to the PKLball+ defaults when the address has never booked here", () => {
    const filled = initialPrefill({
      people: [],
      defaults: { firstName: "Ana", lastName: "Souza", email: "ana@example.com", phone: "416-555-0100" },
    });

    expect(filled.bookingFor).toBeNull();
    expect(filled.firstName).toBe("Ana");
    expect(filled.phone).toBe("416-555-0100");
  });

  it("lets what they told this club beat what PKLball+ remembers", () => {
    // Their last booking here is what they typed on our own form. PKLball+ is
    // another club's copy, and can be older.
    const people = peopleOnEmail([booking({ phone: "905-555-0100" })]);

    const filled = initialPrefill({ people, defaults: { phone: "416-555-9999" } });

    expect(filled.phone).toBe("905-555-0100");
  });

  it("uses a PKLball+ default only for what the last booking left empty", () => {
    const people = peopleOnEmail([booking({ skill_level: null, city: null })]);

    const filled = initialPrefill({
      people,
      defaults: { skillLevel: "Intermediate (3.5 - 3.75)", city: "Mississauga" },
    });

    expect(filled.skillLevel).toBe("Intermediate (3.5 - 3.75)");
    expect(filled.city).toBe("Mississauga");
    expect(filled.firstName).toBe("Marco");
  });

  it("prefers the PKLball+ address over the signed-in one, as the form always has", () => {
    const filled = initialPrefill({
      defaults: { email: "pkl@example.com" },
      accountEmail: "account@example.com",
    });

    expect(filled.email).toBe("pkl@example.com");
  });

  it("never carries a health declaration into the opening form", () => {
    // Same rule, same enforcement as prefillFrom: the coach reads what the
    // player affirmed for this booking, never a note copied forward.
    const people = peopleOnEmail([booking()]);
    const filled = initialPrefill({
      people,
      defaults: { allergies: "Peanuts", medicalNotes: "Asthma" } as never,
    }) as unknown as Record<string, unknown>;

    expect(Object.keys(filled).some((k) => /allerg|medical|health/i.test(k))).toBe(false);
    expect(JSON.stringify(filled)).not.toMatch(/allerg|medical|peanut|asthma/i);
  });
});

describe("prefillIsComplete", () => {
  const complete = () =>
    initialPrefill({ people: peopleOnEmail([booking()]), accountEmail: "marco@example.com" });

  it("accepts a past booking that answered everything the form asks", () => {
    expect(prefillIsComplete(complete())).toBe(true);
  });

  it("refuses to hide a form that is still missing a date of birth", () => {
    // A collapsed summary over an empty required box means the player submits,
    // gets an error, and cannot see the field it is about.
    expect(prefillIsComplete({ ...complete(), dob: "" })).toBe(false);
  });

  it("refuses a date of birth that is not a real calendar date", () => {
    expect(prefillIsComplete({ ...complete(), dob: "1968-02-31" })).toBe(false);
  });

  it("refuses when the emergency contact's relationship was never recorded", () => {
    // PKLball+ never sends this one, so it is the field most likely to be blank
    // on an otherwise full-looking prefill.
    expect(prefillIsComplete({ ...complete(), emergencyRelationship: "" })).toBe(false);
  });

  it("refuses when the emergency number is the player's own", () => {
    expect(
      prefillIsComplete({ ...complete(), phone: "905-555-0100", emergencyPhone: "(905) 555-0100" })
    ).toBe(false);
  });

  it("refuses a phone number with no area code", () => {
    expect(prefillIsComplete({ ...complete(), phone: "555-0100" })).toBe(false);
  });

  it("refuses an address the form would reject", () => {
    expect(prefillIsComplete({ ...complete(), email: "" })).toBe(false);
    expect(prefillIsComplete({ ...complete(), email: "marco@example" })).toBe(false);
  });

  it("refuses when no skill level was ever chosen", () => {
    expect(prefillIsComplete({ ...complete(), skillLevel: "" })).toBe(false);
  });
});

describe("summaryLines", () => {
  it("says who the booking is for without making them read the boxes again", () => {
    const filled = initialPrefill({
      people: peopleOnEmail([booking()]),
      accountEmail: "marco@example.com",
    });

    expect(summaryLines(filled).person).toBe(
      "Marco Rossi · marco@example.com · 905-555-0100 · Brampton · born 2 April 1968"
    );
    expect(summaryLines(filled).emergency).toBe("Sofia Rossi · 905-555-0111 · Spouse");
  });

  it("leaves out what the club does not have rather than showing a gap", () => {
    const filled = initialPrefill({ people: peopleOnEmail([booking({ city: null, dob: null })]) });

    expect(summaryLines(filled).person).toBe("Marco Rossi · 905-555-0100");
  });

  it("has no emergency line when there is no emergency contact", () => {
    const filled = initialPrefill({
      people: peopleOnEmail([booking({ emergency_name: null, emergency_phone: null })]),
    });

    expect(summaryLines(filled).emergency).toBeNull();
  });
});

describe("mergeDefaults", () => {
  it("prefers the details saved on this site over PKLball+'s older copy", () => {
    const merged = mergeDefaults(
      { phone: "905-555-0100", city: "Brampton" },
      { phone: "416-555-0199", city: "Toronto", skillLevel: "3.0" }
    );

    expect(merged).toEqual({ phone: "905-555-0100", city: "Brampton", skillLevel: "3.0" });
  });

  it("lets a blank saved field fall through rather than shadowing an answer", () => {
    expect(mergeDefaults({ city: "  " }, { city: "Toronto" })).toEqual({ city: "Toronto" });
  });

  it("keeps whichever side exists when the other does not", () => {
    expect(mergeDefaults(null, { city: "Toronto" })).toEqual({ city: "Toronto" });
    expect(mergeDefaults({ city: "Brampton" }, null)).toEqual({ city: "Brampton" });
    expect(mergeDefaults(null, null)).toBeNull();
  });

  it("still loses to a booking taken here, which is the newest thing they typed", () => {
    const opening = initialPrefill({
      people: peopleOnEmail([booking()]),
      defaults: mergeDefaults({ city: "Saved City" }, { city: "PKL City" }),
    });

    expect(opening.city).toBe("Brampton");
  });
});
