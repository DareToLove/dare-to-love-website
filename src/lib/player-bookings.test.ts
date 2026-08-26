import { describe, expect, it } from "vitest";
import { describeBooking, type BookingLike } from "./player-bookings";

function booking(over: Partial<BookingLike> = {}): BookingLike {
  return {
    status: "paid",
    payment_method: "stripe",
    etransfer_ref: null,
    dates: null,
    ...over,
  };
}

describe("describeBooking", () => {
  it("says paid in plain words", () => {
    expect(describeBooking(booking()).label).toBe("Paid");
    expect(describeBooking(booking()).tone).toBe("good");
  });

  it("shows the e-transfer reference while the club is still waiting on money", () => {
    const d = describeBooking(
      booking({ status: "pending_payment", payment_method: "etransfer", etransfer_ref: "DTL-7F3K2Q" })
    );

    expect(d.tone).toBe("owing");
    expect(d.reference).toBe("DTL-7F3K2Q");
    expect(d.label).toContain("Waiting");
  });

  it("hides the reference once the money has arrived", () => {
    // A reference on a paid booking reads as "still send this", and somebody
    // pays twice.
    const d = describeBooking(
      booking({ status: "paid", payment_method: "etransfer", etransfer_ref: "DTL-7F3K2Q" })
    );

    expect(d.reference).toBeNull();
  });

  it("has no reference to show when a card payment is still pending", () => {
    const d = describeBooking(booking({ status: "pending_payment", payment_method: "stripe" }));

    expect(d.reference).toBeNull();
    expect(d.tone).toBe("owing");
  });

  it("still lists a cancelled booking rather than pretending it never happened", () => {
    const d = describeBooking(booking({ status: "cancelled" }));

    expect(d.label).toBe("Cancelled");
    expect(d.tone).toBe("off");
  });

  it("shows an unrecognised status rather than styling it as fine", () => {
    const d = describeBooking(booking({ status: "refund_pending" }));

    expect(d.label).toBe("refund_pending");
    expect(d.tone).toBe("off");
  });

  it("splits the play dates a drop-in bought", () => {
    expect(describeBooking(booking({ dates: "2026-09-01,2026-09-08" })).dates).toEqual([
      "2026-09-01",
      "2026-09-08",
    ]);
  });

  it("has no dates for a season package, which is not tied to one night", () => {
    expect(describeBooking(booking({ dates: null })).dates).toEqual([]);
    expect(describeBooking(booking({ dates: "" })).dates).toEqual([]);
  });
});
