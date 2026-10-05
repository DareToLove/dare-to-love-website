import { describe, expect, it } from "vitest";
import {
  bundlerLessonLine,
  bundlerLessonState,
  canClaimBundlerLesson,
  LESSON_OPTIONS,
  lessonNotesWithPaddle,
  lessonOption,
  lessonValue,
  PAID_LESSON_OPTIONS,
  perLessonCents,
  validateLessonExpiry,
  validateLessonRequest,
} from "./lessons";
import { formatPriceWithHst } from "./tax";

describe("the posted lesson prices", () => {
  it("matches what the club quotes", () => {
    // These are Lillian's figures of 2026-08-30. A change here is a price
    // change, and should be a deliberate edit to this test as well.
    expect(lessonOption("private-hour")!.priceCents).toBe(7_500);
    expect(lessonOption("group4-dropin")!.priceCents).toBe(3_900);
    expect(lessonOption("group4-6")!.priceCents).toBe(20_000);
    expect(lessonOption("group6-6")!.priceCents).toBe(16_000);
    expect(lessonOption("group8-6")!.priceCents).toBe(14_000);
  });

  it("prices every package per person, pre-tax", () => {
    expect(formatPriceWithHst(lessonOption("group4-6")!.priceCents)).toBe("$200.00 + HST = $226.00");
  });

  it("gets cheaper per lesson as the group gets bigger", () => {
    const four = perLessonCents(lessonOption("group4-6")!);
    const six = perLessonCents(lessonOption("group6-6")!);
    const eight = perLessonCents(lessonOption("group8-6")!);

    expect(four).toBeGreaterThan(six);
    expect(six).toBeGreaterThan(eight);
  });

  it("keeps the free bundler lesson out of the paid list", () => {
    expect(PAID_LESSON_OPTIONS.some((option) => option.id === "bundler-free")).toBe(false);
    expect(LESSON_OPTIONS.some((option) => option.id === "bundler-free")).toBe(true);
  });

  it("has no answer for a lesson nobody sells", () => {
    expect(lessonOption("group12-6")).toBeNull();
  });
});

describe("the free bundler lesson", () => {
  it("is available when nothing has been claimed and no expiry is set", () => {
    const state = bundlerLessonState(null, null, "2026-09-01");

    expect(state.kind).toBe("available");
    expect(canClaimBundlerLesson(state)).toBe(true);
    expect(bundlerLessonLine(state)).toBe(
      "You have a free bundler lesson to claim. There is no deadline on it."
    );
  });

  it("names the deadline when the club set one", () => {
    expect(bundlerLessonLine(bundlerLessonState(null, "2026-12-31", "2026-09-01"))).toBe(
      "You have a free bundler lesson to claim. It is good until 2026-12-31."
    );
  });

  it("cannot be claimed twice", () => {
    const state = bundlerLessonState({ claimed_at: "2026-03-04" }, null, "2026-09-01");

    expect(state.kind).toBe("claimed");
    expect(canClaimBundlerLesson(state)).toBe(false);
  });

  it("expires only when the club set a date and it has passed", () => {
    expect(bundlerLessonState(null, "2026-08-31", "2026-09-01").kind).toBe("expired");
    expect(bundlerLessonState(null, "2026-09-01", "2026-09-01").kind).toBe("available");
  });

  it("stays claimed after the expiry, because they took it", () => {
    const state = bundlerLessonState({ claimed_at: "2026-03-04" }, "2026-08-31", "2026-09-01");

    expect(state.kind).toBe("claimed");
  });
});

describe("validateLessonExpiry", () => {
  it("reads a blank box as 'never expires'", () => {
    expect(validateLessonExpiry("   ")).toEqual({ value: null });
  });

  it("takes a date", () => {
    expect(validateLessonExpiry("2026-12-31")).toEqual({ value: "2026-12-31" });
  });

  it("refuses anything that is not one", () => {
    expect(validateLessonExpiry("end of year")).toEqual({
      problem: "Enter the expiry as a date, or leave it blank.",
    });
  });
});

describe("validateLessonRequest", () => {
  const good = {
    optionId: "private-hour",
    coachId: "",
    firstName: "Sam",
    lastName: "Lee",
    email: "sam@example.com",
    phone: "905 555 0100",
    notes: "",
    paddle: "own",
  };

  it("passes a complete request", () => {
    expect(validateLessonRequest(good)).toEqual([]);
  });

  it("reports everything wrong at once", () => {
    expect(
      validateLessonRequest({
        optionId: "nope",
        coachId: "",
        firstName: "",
        lastName: "",
        email: "x",
        phone: "1",
        notes: "",
        paddle: "",
      })
    ).toHaveLength(6);
  });

  it("refuses an essay in the note", () => {
    expect(validateLessonRequest({ ...good, notes: "x".repeat(2001) })).toEqual([
      "Keep the note under 2000 characters.",
    ]);
  });

  it("puts a rent or buy answer on the first line of the notes the club reads", () => {
    expect(lessonNotesWithPaddle({ ...good, paddle: "rent", notes: "Tuesdays" })).toBe(
      "Paddle: wants to RENT one ($5 for the night)\nTuesdays"
    );
    expect(lessonNotesWithPaddle({ ...good, paddle: "buy" })).toMatch(/^Paddle: interested in BUYING/);
    expect(lessonNotesWithPaddle({ ...good, notes: "Tuesdays" })).toBe("Tuesdays");
  });
});

describe("lessonValue", () => {
  const option = (id: string) => lessonOption(id)!;

  it("measures a package against the same number of single lessons", () => {
    // Six lessons in a group of eight is $140; six singles is 6 x $39 = $234.
    expect(lessonValue(option("group8-6"))).toEqual({
      perLessonCents: 2_333,
      anchorCents: 23_400,
      savingCents: 9_400,
    });
  });

  it("saves more the bigger the group, which is the point of showing it", () => {
    const four = lessonValue(option("group4-6")).savingCents!;
    const six = lessonValue(option("group6-6")).savingCents!;
    const eight = lessonValue(option("group8-6")).savingCents!;
    expect(four).toBeLessThan(six);
    expect(six).toBeLessThan(eight);
  });

  it("does not put a saving on a single lesson", () => {
    expect(lessonValue(option("group4-dropin"))).toEqual({
      perLessonCents: 3_900,
      anchorCents: null,
      savingCents: null,
    });
  });

  it("does not compare one-to-one coaching with a group lesson", () => {
    // A different product, not a dearer version of the same one.
    expect(lessonValue(option("private-hour")).savingCents).toBeNull();
  });

  it("stays quiet about a package that costs more than the singles", () => {
    expect(
      lessonValue({ ...option("group4-6"), priceCents: 30_000 }).savingCents
    ).toBeNull();
  });
});
