import { describe, expect, it } from "vitest";
import {
  activeSub,
  appointSubError,
  emptySubFields,
  subIsFilled,
  subNameForList,
  validateSubInput,
  type NightSub,
  type SubInput,
} from "./night-sub";

const TODAY = "2026-09-14";

const good = (over: Partial<SubInput> = {}): SubInput => ({
  ...emptySubFields(),
  firstName: "Marco",
  lastName: "Rossi",
  email: "marco@example.com",
  phone: "416-555-0100",
  dob: "1979-04-02",
  skillLevel: "Intermediate",
  emergencyName: "Ana Rossi",
  emergencyPhone: "416-555-0199",
  emergencyRelationship: "Wife",
  waiverAccepted: true,
  ...over,
});

let seq = 0;
const sub = (over: Partial<NightSub> = {}): NightSub => {
  seq += 1;
  return {
    id: String(seq),
    registration_id: "500",
    session_date_id: "88",
    token: "a".repeat(64),
    first_name: "Marco",
    last_name: "Rossi",
    email: "marco@example.com",
    phone: "4165550100",
    dob: "1979-04-02",
    skill_level: "Intermediate",
    emergency_name: "Ana Rossi",
    emergency_phone: "4165550199",
    emergency_relationship: "Wife",
    allergies: null,
    medical_notes: null,
    filled_at: "2026-09-15T18:00:00Z",
    cancelled_at: null,
    created_at: `2026-09-0${seq}T10:00:00Z`,
    ...over,
  };
};

const fields = (i: SubInput) => validateSubInput(i, TODAY).map((p) => p.field);

describe("validateSubInput", () => {
  it("accepts a complete answer", () => {
    expect(validateSubInput(good(), TODAY)).toEqual([]);
  });

  it("reports every unanswered question at once, not just the first", () => {
    // The whole reason this returns an array: one message at a time turns the
    // form into several rounds of scrolling on a phone.
    const problems = validateSubInput(emptySubFields(), TODAY);

    expect(problems.length).toBeGreaterThan(5);
    expect(problems.map((p) => p.field)).toContain("firstName");
    expect(problems.map((p) => p.field)).toContain("waiver");
  });

  it("requires the waiver, because a sub has never given one", () => {
    expect(fields(good({ waiverAccepted: false }))).toEqual(["waiver"]);
  });

  it("requires a date of birth and checks it is a real one", () => {
    expect(fields(good({ dob: "" }))).toEqual(["dob"]);
    expect(fields(good({ dob: "2030-01-01" }))).toEqual(["dob"]);
  });

  it("refuses an emergency contact on the player's own phone", () => {
    expect(fields(good({ emergencyPhone: "(416) 555-0100" }))).toEqual(["emergencyPhone"]);
  });

  it("does not also accuse a blank emergency number of matching", () => {
    const problems = validateSubInput(good({ emergencyPhone: "" }), TODAY);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toMatch(/area code/);
  });

  it("treats blank health answers as answered - they are optional", () => {
    expect(validateSubInput(good({ allergies: "", medicalNotes: "" }), TODAY)).toEqual([]);
  });

  it("refuses a health answer too long for the column", () => {
    expect(fields(good({ allergies: "x".repeat(501) }))).toEqual(["allergies"]);
  });
});

describe("activeSub", () => {
  it("is null when nobody was ever invited", () => {
    expect(activeSub([])).toBeNull();
  });

  it("ignores a cancelled invitation", () => {
    expect(activeSub([sub({ cancelled_at: "2026-09-10T10:00:00Z" })])).toBeNull();
  });

  it("takes the newest live invitation, so appointing again replaces the first", () => {
    const first = sub({ created_at: "2026-09-01T10:00:00Z", first_name: "Marco" });
    const second = sub({ created_at: "2026-09-05T10:00:00Z", first_name: "Luigi" });

    expect(activeSub([first, second])?.first_name).toBe("Luigi");
  });
});

describe("subNameForList", () => {
  it("gives the first name, the way the handwritten list writes it", () => {
    expect(subNameForList([sub()])).toBe("Marco");
  });

  it("is null while the invitation is unfilled, so the seat stays blank", () => {
    // A link nobody took up is not a sub. Showing a name here would tell the
    // ambassador the seat is covered when it is not.
    expect(subNameForList([sub({ filled_at: null })])).toBeNull();
    expect(subIsFilled(sub({ filled_at: null }))).toBe(false);
  });

  it("is null once the sub is cancelled", () => {
    expect(subNameForList([sub({ cancelled_at: "2026-09-10T10:00:00Z" })])).toBeNull();
  });
});

describe("appointSubError", () => {
  const night = { kind: "season", playDate: "2026-09-21", nightStatus: "available" };

  it("lets a bundler hand on their seat", () => {
    expect(appointSubError(night, TODAY)).toBeNull();
    expect(appointSubError({ ...night, kind: "session" }, TODAY)).toBeNull();
  });

  it("refuses a drop-in, who is holding nothing back from anyone", () => {
    expect(appointSubError({ ...night, kind: "dropin" }, TODAY)).toMatch(/cannot be subbed/);
  });

  it("refuses a night that is off", () => {
    expect(appointSubError({ ...night, nightStatus: "cancelled" }, TODAY)).toMatch(/night is off/);
  });

  it("refuses a night already played", () => {
    expect(appointSubError({ ...night, playDate: "2026-09-13" }, TODAY)).toMatch(/already been/);
  });

  it("still allows the night being played today", () => {
    expect(appointSubError({ ...night, playDate: TODAY }, TODAY)).toBeNull();
  });
});
