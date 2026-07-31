import { describe, it, expect } from "vitest";
import {
  cleanRoles,
  validateVolunteerApplication,
  isVolunteerStatus,
  type VolunteerApplicationInput,
} from "./volunteer-application";

const valid: VolunteerApplicationInput = {
  name: "Sam Rivera",
  email: "sam@example.ca",
  phone: "905-555-0142",
  roles: ["Coach", "Scorekeeper"],
  availability: "Tuesday and Thursday evenings",
  experience: "Coached house-league basketball for three seasons.",
};

describe("validateVolunteerApplication", () => {
  it("accepts a complete sign-up", () => {
    expect(validateVolunteerApplication(valid)).toBeNull();
  });

  it("accepts blank availability and experience", () => {
    expect(validateVolunteerApplication({ ...valid, availability: "", experience: "" })).toBeNull();
  });

  it("requires a name", () => {
    expect(validateVolunteerApplication({ ...valid, name: "  " })).toMatch(/name/i);
  });

  it("rejects a malformed email", () => {
    expect(validateVolunteerApplication({ ...valid, email: "sam@" })).toMatch(/email/i);
  });

  it("requires a 10-digit phone", () => {
    expect(validateVolunteerApplication({ ...valid, phone: "555-0142" })).toMatch(/phone/i);
  });

  it("requires at least one role", () => {
    expect(validateVolunteerApplication({ ...valid, roles: [] })).toMatch(/at least one/i);
  });

  it("treats unknown roles as no roles at all", () => {
    expect(validateVolunteerApplication({ ...valid, roles: ["Treasurer"] })).toMatch(/at least one/i);
  });

  it("rejects an over-long note", () => {
    expect(validateVolunteerApplication({ ...valid, experience: "x".repeat(1001) })).toMatch(
      /shorter/i
    );
  });
});

describe("cleanRoles", () => {
  it("keeps known roles in page order", () => {
    expect(cleanRoles(["Fundraising", "Coach"])).toEqual(["Coach", "Fundraising"]);
  });

  it("drops anything not on the list", () => {
    expect(cleanRoles(["Coach", "Treasurer", "<script>"])).toEqual(["Coach"]);
  });

  it("collapses duplicates", () => {
    expect(cleanRoles(["Coach", "Coach"])).toEqual(["Coach"]);
  });

  it("returns nothing for nothing", () => {
    expect(cleanRoles([])).toEqual([]);
  });
});

describe("isVolunteerStatus", () => {
  it("accepts the four statuses", () => {
    for (const s of ["new", "contacted", "approved", "declined"]) {
      expect(isVolunteerStatus(s)).toBe(true);
    }
  });

  it("rejects anything else", () => {
    expect(isVolunteerStatus("deleted")).toBe(false);
    expect(isVolunteerStatus("")).toBe(false);
  });
});
