import { describe, it, expect } from "vitest";
import { formatEmergencyContact } from "./emergency-contact";

describe("formatEmergencyContact", () => {
  it("puts the relationship beside the name and the number last", () => {
    expect(
      formatEmergencyContact({
        name: "Amrit Singh",
        phone: "416-555-0199",
        relationship: "Husband",
      })
    ).toBe("Amrit Singh (Husband) · 416-555-0199");
  });
  it("drops the brackets when nobody said how they are related", () => {
    expect(
      formatEmergencyContact({ name: "Amrit Singh", phone: "416-555-0199", relationship: "" })
    ).toBe("Amrit Singh · 416-555-0199");
  });
  // Registrations taken before 2026-08-19, and everything the admin dashboard or
  // the CSV importer wrote, have no contact at all.
  it("returns null when there is no contact on file", () => {
    expect(formatEmergencyContact(null)).toBeNull();
    expect(formatEmergencyContact({ name: null, phone: null, relationship: null })).toBeNull();
  });
  // A name with no number cannot be phoned, so it is not a contact.
  it("returns null when the number is missing", () => {
    expect(
      formatEmergencyContact({ name: "Amrit Singh", phone: "  ", relationship: "Husband" })
    ).toBeNull();
  });
});
