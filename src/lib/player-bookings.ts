/**
 * A booking as the player themselves should read it.
 *
 * The admin roster shows a status column full of machine words. The player's
 * own page has to answer three questions instead: is this booked, do I still
 * owe money, and what do I write on the e-transfer.
 */

/** The fields of a booking row this file needs. */
export interface BookingLike {
  status: string;
  payment_method: string;
  etransfer_ref: string | null;
  /** Comma-separated play dates for drop-ins, null or empty otherwise. */
  dates: string | null;
}

/** How the line should read at a glance. */
export type BookingTone = "good" | "owing" | "off";

export interface BookingDescription {
  label: string;
  tone: BookingTone;
  /**
   * The e-transfer reference, and only while the money is still outstanding.
   * A reference shown beside a booking already paid reads as "still send this",
   * and somebody pays twice.
   */
  reference: string | null;
  /** The nights a drop-in bought, oldest first as the query ordered them. */
  dates: string[];
}

export function describeBooking(booking: BookingLike): BookingDescription {
  const dates = (booking.dates ?? "").split(",").filter(Boolean);
  const owing = booking.status === "pending_payment";

  // An unknown status is shown as itself and toned down rather than being
  // quietly styled as fine: rows outlive deployments, and a state this file has
  // never heard of is the one worth looking at, not the one to wave through.
  const label =
    booking.status === "paid"
      ? "Paid"
      : booking.status === "cancelled"
        ? "Cancelled"
        : owing
          ? booking.payment_method === "etransfer"
            ? "Waiting for your e-transfer"
            : "Waiting for payment"
          : booking.status;

  const tone: BookingTone = booking.status === "paid" ? "good" : owing ? "owing" : "off";

  return {
    label,
    tone,
    reference: owing && booking.payment_method === "etransfer" ? booking.etransfer_ref : null,
    dates,
  };
}
