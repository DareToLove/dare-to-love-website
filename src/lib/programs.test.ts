import { describe, expect, it } from "vitest";
import { PROGRAM_CHIPS, programChip } from "./programs";

describe("programChip", () => {
  it("gives each seeded program its own colour", () => {
    const classes = PROGRAM_CHIPS.map((c) => c.classes);
    expect(new Set(classes).size).toBe(classes.length);
  });

  it("labels pickleball and basketball differently", () => {
    expect(programChip("pickleball").short).not.toBe(programChip("basketball").short);
  });

  it("falls back to the program name for an unseeded slug", () => {
    expect(programChip("volleyball", "Volleyball").label).toBe("Volleyball");
    expect(programChip("volleyball", "Volleyball").short).toBe("VOLL");
  });

  it("falls back to the slug when no name is given", () => {
    expect(programChip("volleyball").label).toBe("volleyball");
  });
});
