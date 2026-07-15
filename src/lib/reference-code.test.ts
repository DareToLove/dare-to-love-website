import { describe, it, expect } from "vitest";
import { newEtransferRef } from "./reference-code";

describe("newEtransferRef", () => {
  it("matches DTL-XXXXXX with safe alphabet", () => {
    for (let i = 0; i < 50; i++) expect(newEtransferRef()).toMatch(/^DTL-[A-HJ-NP-Z2-9]{6}$/);
  });
  it("is not constant", () => {
    expect(new Set(Array.from({ length: 50 }, newEtransferRef)).size).toBeGreaterThan(1);
  });
});
