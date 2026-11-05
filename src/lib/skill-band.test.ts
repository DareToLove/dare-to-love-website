import { describe, expect, it } from "vitest";
import { ageBand, bandFloor, publicSkillBand, skillLevelsForBand } from "./skill-band";

describe("bandFloor", () => {
  it("reads the low end of a range", () => {
    expect(bandFloor("2.0-3.5")).toBe(2);
    expect(bandFloor("2.5-3.75")).toBe(2.5);
    expect(bandFloor("3.5+")).toBe(3.5);
  });

  it("returns null for a wording-only band", () => {
    expect(bandFloor("All")).toBeNull();
    expect(bandFloor("Open")).toBeNull();
  });
});

describe("publicSkillBand", () => {
  it("calls an ungated night open", () => {
    // St. Francis Xavier Mondays - the band Lillian flagged as internal.
    expect(publicSkillBand("2.0-3.5")).toBe("Open - all levels welcome");
    expect(publicSkillBand("All")).toBe("Open - all levels welcome");
    expect(publicSkillBand("Open")).toBe("Open - all levels welcome");
    expect(publicSkillBand("2.5-3.5+")).toBe("Open - all levels welcome");
  });

  it("keeps a real floor visible", () => {
    expect(publicSkillBand("3.5+")).toBe("Open to 3.5+ players");
    expect(publicSkillBand("3.0-4.0")).toBe("Open to 3+ players");
  });

  it("says nothing when the band is blank", () => {
    expect(publicSkillBand("")).toBe("");
    expect(publicSkillBand("   ")).toBe("");
  });
});

describe("age bands on youth courts", () => {
  it("shows an age range as written, never as a rating floor", () => {
    expect(publicSkillBand("Ages 11-14")).toBe("Ages 11-14");
    expect(ageBand("ages 13-18")).toBe("ages 13-18");
    expect(ageBand("3.5+")).toBeNull();
    expect(ageBand("All")).toBeNull();
  });
});

describe("skillLevelsForBand", () => {
  it("offers every level on an open night", () => {
    for (const band of ["", "All", "Open", "2.0-3.5+", "2.5-3.75", "Open - all levels welcome", "Ages 11-14"]) {
      expect(skillLevelsForBand(band)).toHaveLength(6);
    }
  });

  it("starts at Intermediate on a 3.5+ night, raw or public wording", () => {
    const expected = ["Intermediate (3.5 - 3.75)", "Competitive (4.0+)", "Professional (5.0+)"];
    expect(skillLevelsForBand("3.5+")).toEqual(expected);
    expect(skillLevelsForBand("Open to 3.5+ players")).toEqual(expected);
  });

  it("starts at Novice on a 3.0 night and applies no ceiling", () => {
    expect(skillLevelsForBand("3.0-4.0")).toEqual([
      "Novice (3.0 - 3.25)",
      "Intermediate (3.5 - 3.75)",
      "Competitive (4.0+)",
      "Professional (5.0+)",
    ]);
    expect(skillLevelsForBand("Novice (3.0 - 3.25)")[0]).toBe("Novice (3.0 - 3.25)");
  });
});
