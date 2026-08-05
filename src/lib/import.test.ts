import { describe, it, expect } from "vitest";
import { parseImportCsv } from "./import";

const HEADER = "first_name,last_name,email,phone,age_bracket,skill_level,location_name,package_label,amount_paid";

describe("parseImportCsv", () => {
  it("parses a valid row", () => {
    const { rows, errors } = parseImportCsv(
      `${HEADER}\nRita,Singh,rita@example.com,4165550100,65plus,Novice (3.0 - 3.25),Lorne Park SS,Full season (Sep–Jun),175`
    );
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0].firstName).toBe("Rita");
    expect(rows[0].amountCents).toBe(17500);
  });
  it("reports unknown age bracket with line number", () => {
    const { rows, errors } = parseImportCsv(
      `${HEADER}\nBob,Lee,bob@example.com,4165550101,ancient,Novice,Lorne Park SS,Full season,175`
    );
    expect(rows).toHaveLength(0);
    expect(errors[0]).toMatch(/line 2/i);
    expect(errors[0]).toMatch(/age/i);
  });
  it("reports missing email", () => {
    const { errors } = parseImportCsv(
      `${HEADER}\nBob,Lee,,4165550101,50-64,Novice,Lorne Park SS,Full season,175`
    );
    expect(errors[0]).toMatch(/email/i);
  });
  it("handles quoted commas", () => {
    const { rows } = parseImportCsv(
      `${HEADER}\n"Lee, Jr.",Park,lee@example.com,4165550102,50-64,Novice,"Lorne Park SS","Session 2 (Dec–Feb)",99`
    );
    expect(rows[0].firstName).toBe("Lee, Jr.");
    expect(rows[0].packageLabel).toBe("Session 2 (Dec–Feb)");
  });
  it("takes an optional dob column", () => {
    const { rows, errors } = parseImportCsv(
      `${HEADER},dob\nRita,Singh,rita@example.com,4165550100,65plus,Novice,Lorne Park SS,Full season,175,1955-04-19`,
      "2026-08-01"
    );
    expect(errors).toEqual([]);
    expect(rows[0].dob).toBe("1955-04-19");
  });
  it("rejects an unusable dob with its line number", () => {
    const { rows, errors } = parseImportCsv(
      `${HEADER},dob\nRita,Singh,rita@example.com,4165550100,65plus,Novice,Lorne Park SS,Full season,175,19-04-1955`,
      "2026-08-01"
    );
    expect(rows).toHaveLength(0);
    expect(errors[0]).toMatch(/line 2/i);
    expect(errors[0]).toMatch(/dob/i);
  });
  it("leaves dob null when the column is absent", () => {
    const { rows } = parseImportCsv(
      `${HEADER}\nRita,Singh,rita@example.com,4165550100,65plus,Novice,Lorne Park SS,Full season,175`
    );
    expect(rows[0].dob).toBeNull();
  });
  it("header-only file yields nothing", () => {
    const { rows, errors } = parseImportCsv(HEADER);
    expect(rows).toEqual([]);
    expect(errors).toEqual([]);
  });
});
