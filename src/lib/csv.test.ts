import { describe, expect, it } from "vitest";
import { csvCell, csvRow } from "./csv";

describe("csvCell", () => {
  it("leaves ordinary text alone", () => {
    expect(csvCell("Marie Dubois")).toBe("Marie Dubois");
    expect(csvCell("paid")).toBe("paid");
  });

  it("renders null and undefined as empty rather than as words", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes cells containing a comma, a quote or a line break", () => {
    expect(csvCell("Doe, Jane")).toBe(`"Doe, Jane"`);
    expect(csvCell(`the "big" court`)).toBe(`"the ""big"" court"`);
    expect(csvCell("line one\nline two")).toBe(`"line one\nline two"`);
    expect(csvCell("line one\r\nline two")).toBe(`"line one\r\nline two"`);
  });

  it("stops a name that is really a formula from running in Excel", () => {
    // The whole reason this module exists: these arrive from a public form.
    expect(csvCell('=HYPERLINK("http://evil.example","Click")')).toBe(
      `"'=HYPERLINK(""http://evil.example"",""Click"")"`
    );
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+44 7700 900000")).toBe("'+44 7700 900000");
    expect(csvCell("@SUM(A1:A9)")).toBe("'@SUM(A1:A9)");
    // No comma, quote or newline in it, so it needs the apostrophe but no quoting.
    expect(csvCell("-2+3+cmd|' /C calc'!A0")).toBe("'-2+3+cmd|' /C calc'!A0");
  });

  it("neutralises a leading tab or carriage return, which some readers re-parse", () => {
    expect(csvCell("\t=1+1")).toBe("'\t=1+1");
  });

  it("keeps negative amounts as numbers, so the sheet can still add them up", () => {
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell("-5")).toBe("-5");
    expect(csvCell((-12.5).toFixed(2))).toBe("-12.50");
  });

  it("does not treat a formula lead in the middle of a value as one", () => {
    expect(csvCell("Jean-Luc")).toBe("Jean-Luc");
    expect(csvCell("a=b")).toBe("a=b");
  });
});

describe("csvRow", () => {
  it("joins guarded cells with commas", () => {
    expect(csvRow(["Ada", "Lovelace", "=cmd", null])).toBe("Ada,Lovelace,'=cmd,");
  });
});
