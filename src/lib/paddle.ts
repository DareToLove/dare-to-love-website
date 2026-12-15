import { bookingCoversNight } from "./booking-dates";
import { formatCents } from "./money";

/**
 * The paddle question on a pickleball registration (Lillian, 2026-09-28).
 *
 * Renting can be paid now, with the booking - $5 for every night it covers - or
 * on the night at the court. "Buy" charges nothing: it tells the club, which
 * sends what it has for sale.
 */
export type PaddleChoice = "own" | "rent_online" | "rent_court" | "buy";

export const PADDLE_RENTAL_CENTS = 500;

export const PADDLE_CHOICES: readonly { id: PaddleChoice; label: string }[] = [
  { id: "own", label: "I have my own paddle" },
  { id: "rent_online", label: "Rent me a paddle - pay now ($5 a night)" },
  { id: "rent_court", label: "Rent me a paddle - I'll pay $5 at the court" },
  { id: "buy", label: "I'm interested in buying a paddle" },
];

export function isPaddleChoice(value: unknown): value is PaddleChoice {
  return PADDLE_CHOICES.some((c) => c.id === value);
}

/**
 * The answers the registration form offers today. Paddle rental was taken off
 * the form (2026-12-14); the two rent ids stay valid above so bookings that
 * already rented still read correctly on rosters and in emails.
 */
export const OFFERED_PADDLE_CHOICES = PADDLE_CHOICES.filter(
  (c) => c.id === "own" || c.id === "buy"
);

/** True only for an answer a new booking may still give. */
export function isOfferedPaddleChoice(value: unknown): value is PaddleChoice {
  return OFFERED_PADDLE_CHOICES.some((c) => c.id === value);
}

/** How the roster and emails name the answer. Null for "own", which needs no action. */
export function paddleNote(choice: PaddleChoice, rentalCents: number): string | null {
  if (choice === "rent_online") return `Paddle rental paid (${formatCents(rentalCents)})`;
  if (choice === "rent_court") return "Paddle rental - collect $5 at the court";
  if (choice === "buy") return "Wants to buy a paddle";
  return null;
}

export interface CoverableNight {
  id: string;
  /** YYYY-MM-DD. */
  play_date: string;
  status: string;
}

/**
 * How many nights a booking would rent a paddle for: the drop-in nights picked,
 * or every playing night left in a season or session window. Cancelled nights
 * are not played, so they are not rented. The caller passes only nights still
 * to come.
 */
export function nightsCovered(
  booking: { kind: string; window_start: string | null; window_end: string | null },
  nights: readonly CoverableNight[],
  selectedIds: readonly string[]
): number {
  if (booking.kind === "dropin") return selectedIds.length;
  return nights.filter(
    (n) => n.status !== "cancelled" && bookingCoversNight({ ...booking, date_ids: null }, n)
  ).length;
}

export function paddleRentalCents(choice: PaddleChoice, nights: number): number {
  return choice === "rent_online" ? PADDLE_RENTAL_CENTS * nights : 0;
}
