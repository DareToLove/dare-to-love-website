import { describe, expect, it } from "vitest";
import { validateNewVenue, type NewVenueInput } from "@/lib/venue-validate";

const base: NewVenueInput = {
  programSlug: "pickleball",
  name: "St. Gregory",
  address: "2 Court Way, Mississauga",
  city: "Mississauga",
  entryNotes: "Enter front door",
  courtNotes: "Gym A; 4 courts",
  weekday: 1,
  startTime: "18:15",
  endTime: "20:00",
  seasonStart: "2027-01-04",
  seasonEnd: "2027-06-14",
  capacity: 30,
  skillLevel: "2.0-3.5",
  amountCents: 22000,
  priceKind: "season",
  dropinCents: 1000,
  status: "open",
  extraNights: [],
};

const withField = (over: Partial<NewVenueInput>): NewVenueInput => ({ ...base, ...over });
const errorOf = (over: Partial<NewVenueInput>) => {
  const result = validateNewVenue(withField(over));
  return result.ok ? "" : result.error;
};

describe("validateNewVenue", () => {
  it("accepts a complete venue", () => {
    expect(validateNewVenue(base).ok).toBe(true);
  });

  it("requires name, address and city", () => {
    expect(errorOf({ name: "  " })).toMatch(/name/);
    expect(errorOf({ address: "" })).toMatch(/address/);
    expect(errorOf({ city: "" })).toMatch(/city/);
  });

  it("refuses an end time at or before the start", () => {
    expect(errorOf({ endTime: "18:15" })).toMatch(/not after/);
    expect(errorOf({ endTime: "17:00" })).toMatch(/not after/);
  });

  it("refuses a malformed time", () => {
    expect(errorOf({ startTime: "6pm" })).toMatch(/Start and end time/);
    expect(errorOf({ endTime: "25:00" })).toMatch(/Start and end time/);
  });

  it("bounds capacity", () => {
    expect(errorOf({ capacity: 0 })).toMatch(/Capacity/);
    expect(errorOf({ capacity: 501 })).toMatch(/Capacity/);
    expect(validateNewVenue(withField({ capacity: 1 })).ok).toBe(true);
  });

  it("allows a free night but not a negative price", () => {
    expect(validateNewVenue(withField({ amountCents: 0 })).ok).toBe(true);
    expect(errorOf({ amountCents: -1 })).toMatch(/season price/);
  });

  it("allows a block with no drop-in rate", () => {
    expect(validateNewVenue(withField({ dropinCents: null, status: "training" })).ok).toBe(true);
  });

  it("passes the season-date errors through", () => {
    expect(errorOf({ seasonEnd: "2026-01-01" })).toMatch(/before season start/);
    expect(errorOf({ weekday: 6, seasonStart: "2027-01-04", seasonEnd: "2027-01-07" }))
      .toMatch(/No nights/);
  });
});

describe("validateNewVenue - extra nights", () => {
  it("accepts a venue with no extra nights, which is the ordinary case", () => {
    expect(validateNewVenue(base).ok).toBe(true);
  });

  it("accepts a hand-added make-up night", () => {
    expect(
      validateNewVenue(
        withField({ extraNights: [{ date: "2027-02-10", startTime: "", endTime: "" }] })
      ).ok
    ).toBe(true);
  });

  it("refuses an extra night whose times do not make sense", () => {
    expect(
      errorOf({ extraNights: [{ date: "2027-02-10", startTime: "20:00", endTime: "18:00" }] })
    ).toMatch(/not after/);
  });

  it("refuses an extra night that is not a real date", () => {
    expect(
      errorOf({ extraNights: [{ date: "2027-02-31", startTime: "", endTime: "" }] })
    ).toMatch(/not a real date/);
  });
});
