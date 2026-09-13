import { describe, it, expect } from "vitest";
import { seniorSplit } from "./reports-pure";

describe("seniorSplit", () => {
  it("splits 65+ by birth date and counts the rest as unknown", () => {
    const today = "2026-09-13";
    const rows = [
      { age_bracket: "65plus", status: "paid", dob: "1950-01-01" }, // 76
      { age_bracket: "65plus", status: "paid", dob: "1951-09-14" }, // 74, birthday tomorrow
      { age_bracket: "65plus", status: "paid", dob: "1951-09-13" }, // 75 today
      { age_bracket: "65plus", status: "paid", dob: null },
      { age_bracket: "50-64", status: "paid", dob: null },
      { age_bracket: "65plus", status: "cancelled", dob: "1940-01-01" },
    ];
    expect(seniorSplit(rows, today)).toEqual({ "65-74": 1, "75plus": 2, unknown: 1 });
  });
});
