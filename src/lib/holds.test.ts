import { describe, expect, it } from "vitest";
import {
  HOLD_MINUTES,
  describeHold,
  formatCountdown,
  holdExpiryFrom,
  holdPhase,
  secondsLeft,
} from "./holds";

const NOW = Date.UTC(2026, 7, 4, 18, 0, 0);

describe("holdExpiryFrom", () => {
  it("gives the player the whole window", () => {
    expect(holdExpiryFrom(NOW)).toBe(NOW + HOLD_MINUTES * 60_000);
  });
});

describe("secondsLeft", () => {
  it("counts down and stops at zero", () => {
    expect(secondsLeft(NOW + 90_000, NOW)).toBe(90);
    expect(secondsLeft(NOW, NOW)).toBe(0);
    expect(secondsLeft(NOW - 60_000, NOW)).toBe(0);
  });

  it("floors part-seconds rather than rounding up to a second that is gone", () => {
    expect(secondsLeft(NOW + 1_900, NOW)).toBe(1);
  });
});

describe("formatCountdown", () => {
  it("pads the seconds", () => {
    expect(formatCountdown(600)).toBe("10:00");
    expect(formatCountdown(65)).toBe("1:05");
    expect(formatCountdown(9)).toBe("0:09");
    expect(formatCountdown(0)).toBe("0:00");
  });
});

describe("holdPhase", () => {
  it("has no phase before a hold is taken", () => {
    expect(holdPhase(null, NOW)).toBe("none");
  });

  it("warns only in the last two minutes", () => {
    expect(holdPhase(NOW + 10 * 60_000, NOW)).toBe("holding");
    expect(holdPhase(NOW + 121_000, NOW)).toBe("holding");
    expect(holdPhase(NOW + 120_000, NOW)).toBe("ending");
    expect(holdPhase(NOW + 1_000, NOW)).toBe("ending");
  });

  it("expires on the tick, not a moment later", () => {
    expect(holdPhase(NOW, NOW)).toBe("expired");
    expect(holdPhase(NOW - 1, NOW)).toBe("expired");
  });
});

describe("describeHold", () => {
  it("says what is held and for how long, in one line", () => {
    expect(describeHold("holding", 545)).toBe("Your spot is being held for 9:05");
    expect(describeHold("ending", 45)).toBe("Your spot is being held for 0:45");
  });

  it("explains an expiry instead of just announcing it", () => {
    expect(describeHold("expired", 0)).toMatch(/still free/i);
  });

  it("says nothing when there is no hold", () => {
    expect(describeHold("none", 0)).toBe("");
  });
});
