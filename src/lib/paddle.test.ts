import { describe, expect, it } from "vitest";
import { OFFERED_PADDLE_CHOICES, isOfferedPaddleChoice, isPaddleChoice, nightsCovered, paddleNote, paddleRentalCents } from "./paddle";

const nights = [
  { id: "1", play_date: "2026-10-01", status: "available" },
  { id: "2", play_date: "2026-10-08", status: "cancelled" },
  { id: "3", play_date: "2026-10-15", status: "full" },
  { id: "4", play_date: "2027-01-07", status: "available" },
];

describe("nightsCovered", () => {
  it("counts the drop-in nights picked", () => {
    expect(nightsCovered({ kind: "dropin", window_start: null, window_end: null }, nights, ["1", "3"])).toBe(2);
  });

  it("counts a season's played nights inside its window, skipping cancelled ones", () => {
    expect(
      nightsCovered({ kind: "season", window_start: "2026-09-01", window_end: "2026-12-31" }, nights, [])
    ).toBe(2);
    expect(nightsCovered({ kind: "season", window_start: null, window_end: null }, nights, [])).toBe(3);
  });
});

describe("paddleRentalCents", () => {
  it("charges $5 a night only when paying online", () => {
    expect(paddleRentalCents("rent_online", 3)).toBe(1500);
    expect(paddleRentalCents("rent_court", 3)).toBe(0);
    expect(paddleRentalCents("buy", 3)).toBe(0);
    expect(paddleRentalCents("own", 3)).toBe(0);
  });
});

describe("paddle answers", () => {
  it("accepts only the four choices", () => {
    expect(isPaddleChoice("rent_court")).toBe(true);
    expect(isPaddleChoice("rent")).toBe(false);
  });

  it("says nothing on the roster for a player with their own", () => {
    expect(paddleNote("own", 0)).toBeNull();
    expect(paddleNote("rent_online", 1500)).toBe("Paddle rental paid ($15.00)");
  });
});

describe("what the registration form offers", () => {
  it("no longer offers paddle rental", () => {
    expect(OFFERED_PADDLE_CHOICES.map((c) => c.id)).toEqual(["own", "buy"]);
    expect(isOfferedPaddleChoice("rent_online")).toBe(false);
    expect(isOfferedPaddleChoice("rent_court")).toBe(false);
    expect(isOfferedPaddleChoice("buy")).toBe(true);
  });
});
