import { describe, expect, it } from "vitest";
import {
  CAMP_PACKAGES,
  EARLY_DROPOFF,
  LOCK_IN_DEADLINE_MS,
  bestSavingsTotalCents,
  campPricing,
  countdownParts,
  formatDollars,
  formatMoney,
  isLockInOpen,
  msRemaining,
} from "./camp-2027";

const byId = (id: string) => CAMP_PACKAGES.find((p) => p.id === id)!;

describe("CAMP_PACKAGES", () => {
  it("has the six packages from the flyer, three per length", () => {
    expect(CAMP_PACKAGES).toHaveLength(6);
    expect(CAMP_PACKAGES.filter((p) => p.weeks === 5)).toHaveLength(3);
    expect(CAMP_PACKAGES.filter((p) => p.weeks === 6)).toHaveLength(3);
  });

  it("uses unique ids", () => {
    expect(new Set(CAMP_PACKAGES.map((p) => p.id)).size).toBe(6);
  });

  it("prices every lock-in below its regular 2027 rate", () => {
    for (const pkg of CAMP_PACKAGES) {
      expect(pkg.lockInCents).toBeLessThan(pkg.regularCents);
    }
  });

  it("prices a longer day above a shorter one at the same length", () => {
    expect(byId("5wk-1500").lockInCents).toBeLessThan(byId("5wk-1600").lockInCents);
    expect(byId("5wk-1600").lockInCents).toBeLessThan(byId("5wk-1655").lockInCents);
    expect(byId("6wk-1500").lockInCents).toBeLessThan(byId("6wk-1600").lockInCents);
    expect(byId("6wk-1600").lockInCents).toBeLessThan(byId("6wk-1655").lockInCents);
  });
});

describe("campPricing", () => {
  // The flyer's own savings column, which is exact, is the check on these.
  it("matches the printed pre-tax savings", () => {
    expect(campPricing(byId("5wk-1500")).savingsCents).toBe(40_500);
    expect(campPricing(byId("5wk-1600")).savingsCents).toBe(43_000);
    expect(campPricing(byId("5wk-1655")).savingsCents).toBe(58_000);
    expect(campPricing(byId("6wk-1500")).savingsCents).toBe(57_000);
    expect(campPricing(byId("6wk-1600")).savingsCents).toBe(71_000);
    expect(campPricing(byId("6wk-1655")).savingsCents).toBe(76_500);
  });

  it("matches the printed with-tax savings", () => {
    expect(campPricing(byId("5wk-1500")).savingsTotalCents).toBe(45_765);
    expect(campPricing(byId("5wk-1600")).savingsTotalCents).toBe(48_590);
    expect(campPricing(byId("5wk-1655")).savingsTotalCents).toBe(65_540);
    expect(campPricing(byId("6wk-1500")).savingsTotalCents).toBe(64_410);
    expect(campPricing(byId("6wk-1600")).savingsTotalCents).toBe(80_230);
    expect(campPricing(byId("6wk-1655")).savingsTotalCents).toBe(86_445);
  });

  it("gives the cent-accurate total the flyer rounds to a whole dollar", () => {
    // Printed as "$1,011"; an e-transfer has to be for $1,011.35.
    expect(campPricing(byId("5wk-1500")).lockInTotalCents).toBe(101_135);
    expect(campPricing(byId("6wk-1500")).lockInTotalCents).toBe(111_870);
    expect(campPricing(byId("6wk-1655")).lockInTotalCents).toBe(134_470);
  });

  it("keeps the six-week refund difference from the policy intact", () => {
    // Policy clause 5: $1,190 six-week less $1,095 five-week = $95 plus tax.
    const six = byId("6wk-1655").lockInCents;
    const five = byId("5wk-1655").lockInCents;
    expect(six - five).toBe(9_500);
  });

  it("reports the largest with-tax saving for the headline", () => {
    expect(bestSavingsTotalCents()).toBe(86_445);
  });
});

describe("EARLY_DROPOFF", () => {
  it("discounts the bundle against paying week by week", () => {
    expect(EARLY_DROPOFF.fiveWeekCents).toBeLessThan(EARLY_DROPOFF.weeklyCents * 5);
    expect(EARLY_DROPOFF.sixWeekCents).toBeLessThan(EARLY_DROPOFF.weeklyCents * 6);
  });
});

describe("LOCK_IN_DEADLINE_MS", () => {
  it("is 11:00 am Toronto on Saturday, August 15, 2026", () => {
    const local = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Toronto",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(LOCK_IN_DEADLINE_MS));
    expect(local).toContain("Sat");
    expect(local).toContain("2026-08-15");
    expect(local).toContain("11:00");
  });
});

describe("isLockInOpen", () => {
  it("is open a minute before the deadline", () => {
    expect(isLockInOpen(new Date(LOCK_IN_DEADLINE_MS - 60_000))).toBe(true);
  });

  // 11:01 am on the 15th is the regular 2027 rate, per the flyer.
  it("is closed at the deadline and after it", () => {
    expect(isLockInOpen(new Date(LOCK_IN_DEADLINE_MS))).toBe(false);
    expect(isLockInOpen(new Date(LOCK_IN_DEADLINE_MS + 60_000))).toBe(false);
  });
});

describe("countdownParts", () => {
  it("splits the remaining window into hours, minutes and seconds", () => {
    const at = new Date(LOCK_IN_DEADLINE_MS - ((25 * 3600 + 7 * 60 + 9) * 1000));
    expect(countdownParts(at)).toEqual({ hours: 25, minutes: 7, seconds: 9 });
  });

  it("is all zeroes once the window has closed", () => {
    expect(msRemaining(new Date(LOCK_IN_DEADLINE_MS + 5_000))).toBe(0);
    expect(countdownParts(new Date(LOCK_IN_DEADLINE_MS + 5_000))).toEqual({
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });
});

describe("money formatting", () => {
  it("prints whole dollars with a thousands separator", () => {
    expect(formatDollars(89_500)).toBe("$895");
    expect(formatDollars(119_000)).toBe("$1,190");
  });

  it("prints cents for the amount someone has to send", () => {
    expect(formatMoney(101_135)).toBe("$1,011.35");
    expect(formatMoney(5_000)).toBe("$50.00");
  });
});
