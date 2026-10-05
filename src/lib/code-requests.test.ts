import { describe, expect, it } from "vitest";
import { describeCodeRequest, parseCodeRequest } from "./code-requests";

const base = { playerName: "Sam Lee", playerEmail: "Sam@Example.com ", kind: "free_nights", quantity: "2", reason: "Missed two nights" };

describe("parseCodeRequest", () => {
  it("reads free nights and dollars off", () => {
    expect(parseCodeRequest(base)).toEqual({
      ok: true,
      value: { playerName: "Sam Lee", playerEmail: "sam@example.com", kind: "free_nights", quantity: 2, reason: "Missed two nights" },
    });
    const off = parseCodeRequest({ ...base, kind: "amount_off", quantity: "10" });
    expect(off.ok && off.value.quantity).toBe(1000);
  });

  it("refuses what an ambassador should not be able to ask for", () => {
    expect(parseCodeRequest({ ...base, quantity: "13" }).ok).toBe(false);
    expect(parseCodeRequest({ ...base, kind: "amount_off", quantity: "500" }).ok).toBe(false);
    expect(parseCodeRequest({ ...base, reason: " " }).ok).toBe(false);
    expect(parseCodeRequest({ ...base, kind: "free_season" }).ok).toBe(false);
  });
});

describe("describeCodeRequest", () => {
  it("says what the code is worth", () => {
    expect(describeCodeRequest("free_nights", 1)).toBe("1 free night");
    expect(describeCodeRequest("amount_off", 1000)).toBe("$10.00 off");
  });
});
