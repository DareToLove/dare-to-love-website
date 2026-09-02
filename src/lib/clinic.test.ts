import { describe, expect, it } from "vitest";
import {
  CLINIC_DROPIN_CENTS,
  clinicFeeFor,
  clinicLists,
  clinicPriceLabel,
  clinicPricingLine,
  clinicSignupError,
  clinicSpotsLeft,
  validateClinicSignup,
  type Clinic,
  type ClinicSignup,
} from "./clinic";

const clinic = (over: Partial<Clinic> = {}): Clinic => ({
  id: "1",
  session_date_id: "10",
  title: "Third shot drop with Coach Neil",
  coach_id: null,
  coach_name: "Neil",
  description: null,
  room: "Gym C",
  start_time: null,
  end_time: null,
  capacity: null,
  fee_cents: CLINIC_DROPIN_CENTS,
  cancelled_at: null,
  ...over,
});

const signup = (over: Partial<ClinicSignup> & { id: string }): ClinicSignup => ({
  clinic_id: "1",
  registration_id: null,
  first_name: "Sam",
  last_name: "Lee",
  email: `sam${over.id}@example.com`,
  phone: "9055550100",
  is_free: false,
  amount_cents: CLINIC_DROPIN_CENTS,
  status: "reserved",
  created_at: "2026-09-01 18:00:00",
  ...over,
});

describe("clinicLists", () => {
  it("keeps the season players and the drop-ins as two lists", () => {
    const lists = clinicLists([
      signup({ id: "1", is_free: true, registration_id: "77" }),
      signup({ id: "2" }),
    ]);

    expect(lists.seasonPlayers.map((s) => s.id)).toEqual(["1"]);
    expect(lists.dropIns.map((s) => s.id)).toEqual(["2"]);
  });

  it("leaves a cancelled sign-up off both", () => {
    const lists = clinicLists([signup({ id: "1", status: "cancelled", is_free: true })]);

    expect(lists.seasonPlayers).toEqual([]);
    expect(lists.dropIns).toEqual([]);
  });
});

describe("clinicSpotsLeft", () => {
  it("counts both lists against one cap", () => {
    const left = clinicSpotsLeft(clinic({ capacity: 8 }), [
      signup({ id: "1", is_free: true }),
      signup({ id: "2" }),
    ]);

    expect(left).toBe(6);
  });

  it("does not count a cancelled sign-up against the cap", () => {
    expect(clinicSpotsLeft(clinic({ capacity: 2 }), [signup({ id: "1", status: "cancelled" })])).toBe(2);
  });

  it("is null when the clinic has no cap", () => {
    expect(clinicSpotsLeft(clinic(), [signup({ id: "1" })])).toBeNull();
  });

  it("never goes negative when staff lower the cap after sign-ups", () => {
    expect(clinicSpotsLeft(clinic({ capacity: 1 }), [signup({ id: "1" }), signup({ id: "2" })])).toBe(0);
  });
});

describe("clinicFeeFor", () => {
  it("is free for a season player at that location", () => {
    expect(clinicFeeFor(clinic(), true)).toBe(0);
  });

  it("is the drop-in price for everybody else", () => {
    expect(clinicFeeFor(clinic(), false)).toBe(1130);
  });

  it("honours a clinic the club priced differently", () => {
    expect(clinicFeeFor(clinic({ fee_cents: 2000 }), false)).toBe(2000);
  });
});

describe("clinicSignupError", () => {
  const night = { play_date: "2026-09-10", night_status: "available" };

  it("lets an ordinary clinic through", () => {
    expect(clinicSignupError(clinic(), night, [], clinic(), "2026-09-01")).toBeNull();
  });

  it("closes a cancelled clinic", () => {
    expect(clinicSignupError(clinic({ cancelled_at: "2026-09-02 10:00:00" }), night, [], clinic(), "2026-09-01"))
      .toBe("This clinic has been cancelled.");
  });

  it("closes when the night itself is cancelled, because the building is shut", () => {
    expect(clinicSignupError(clinic(), { ...night, night_status: "cancelled" }, [], clinic(), "2026-09-01"))
      .toBe("That night has been cancelled.");
  });

  it("closes after the night has passed", () => {
    expect(clinicSignupError(clinic(), night, [], clinic(), "2026-09-11")).toBe("That clinic has already run.");
  });

  it("closes when it is full", () => {
    const full = clinic({ capacity: 1 });
    expect(clinicSignupError(full, night, [signup({ id: "1" })], full, "2026-09-01")).toBe("This clinic is full.");
  });

  it("stays open on the day it runs", () => {
    expect(clinicSignupError(clinic(), night, [], clinic(), "2026-09-10")).toBeNull();
  });
});

describe("validateClinicSignup", () => {
  const good = { firstName: "Sam", lastName: "Lee", email: "sam@example.com", phone: "905 555 0100" };

  it("passes a complete sign-up", () => {
    expect(validateClinicSignup(good)).toEqual([]);
  });

  it("reports everything wrong at once", () => {
    expect(validateClinicSignup({ firstName: "", lastName: "", email: "nope", phone: "123" })).toHaveLength(4);
  });

  it("accepts a phone number written with brackets and dashes", () => {
    expect(validateClinicSignup({ ...good, phone: "(905) 555-0100" })).toEqual([]);
  });
});

describe("what the player is told", () => {
  it("writes free as free", () => {
    expect(clinicPriceLabel(0)).toBe("Free");
    expect(clinicPriceLabel(1130)).toBe("$11.30");
  });

  it("spells out both lists in one line", () => {
    expect(clinicPricingLine(clinic(), "St. Francis Xavier")).toBe(
      "Free if you are registered for the season at St. Francis Xavier. $11.30 for everybody else, paid at the door."
    );
  });

  it("says so plainly when the clinic is free to everybody", () => {
    expect(clinicPricingLine(clinic({ fee_cents: 0 }), "St. Francis Xavier")).toBe("Free for everybody.");
  });
});
