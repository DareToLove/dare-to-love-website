import { formatMoney } from "./money";
import { totalWithHstCents } from "./tax";

/**
 * The night's list, in the shape the club has always written it by hand.
 *
 * For years this has been a WhatsApp message: a numbered list of who is playing,
 * bundlers first, drop-ins after them continuing the same numbering, and a
 * waiting list starting again at 1. Everything here exists to produce that same
 * message from the bookings the club already holds, so nobody has to keep it up
 * to date twice.
 *
 * Lillian's rules, all of which are load-bearing:
 *
 * - **Bundlers first, then drop-ins, one run of numbers.** The list reads to a
 *   cap ("max. 20 players"), and where somebody sits in it is how they know
 *   whether they are in.
 * - **A bundler who pulls out with no sub leaves their number blank.** Not
 *   removed, not backfilled. Deliberate: an empty 22 on the list is what pushes
 *   the player to find their own sub, and a sub the player finds is revenue the
 *   club keeps. Filling the gap automatically would quietly remove that pressure.
 * - **A subbed seat keeps the bundler's name**, with the sub in brackets:
 *   `Kristine (sub Marco)`. The seat belongs to the bundler; the person on the
 *   court that night is the sub, and both facts have to survive.
 * - **Bundlers are asked to remove themselves when they cannot come**, which is
 *   what opens the seat to a drop-in in the first place.
 *
 * The list opens seven days before the night - see `nightListIsOpen` - because
 * that is when the WhatsApp message has always gone out.
 */

/** How many days before a night its list becomes visible. */
export const NIGHT_LIST_OPENS_DAYS_BEFORE = 7;

/** One booking on a night, as far as the list is concerned. */
export interface NightBooking {
  registration_id: string;
  first_name: string;
  last_name: string;
  /** A season or session package is a bundler; 'dropin' is a drop-in. */
  kind: "season" | "session" | "dropin";
  /** 'in', 'out', or null when they have not said. */
  rsvp: "in" | "out" | null;
  /** 'pending_payment' or 'paid'; a cancelled booking never reaches the list. */
  status: string;
  /** Who is covering this seat, when the bundler found a sub. */
  sub_name?: string | null;
  /** When the booking was taken. Decides the order within a block. */
  created_at: string;
}

/** One line of the list. */
export interface NightSlot {
  /** The number printed beside it. Continuous across bundlers and drop-ins. */
  number: number;
  /**
   * The name as it should read, already including any sub: `Kristine (sub
   * Marco)`. Empty string for a seat whose bundler pulled out without a sub -
   * the blank number that is the point of this whole rule.
   */
  label: string;
  /** True for the deliberately blank seat, so it can be rendered as a gap. */
  empty: boolean;
  /** Drop-ins pay per night; the list has always marked who has. */
  paid: boolean;
  /** Present so a row can link back to the booking; null on a blank seat. */
  registration_id: string | null;
}

export interface NightList {
  bundlers: NightSlot[];
  dropIns: NightSlot[];
  /** Numbered from 1 again, the way the handwritten list does it. */
  waiting: NightSlot[];
  /** The cap the header quotes: "max. 20 players". */
  capacity: number;
}

/**
 * Whether a night's list is open yet.
 *
 * Seven days, inclusive of the seventh: the list for a Monday night appears on
 * the Monday before. Both dates are YYYY-MM-DD in the club's timezone, which is
 * why they compare as strings.
 */
export function nightListIsOpen(playDate: string, today: string): boolean {
  if (today > playDate) return false;
  return daysBetween(today, playDate) <= NIGHT_LIST_OPENS_DAYS_BEFORE;
}

/** Whole days from `from` to `to`, both YYYY-MM-DD. Negative when `to` is earlier. */
function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/**
 * How a name reads on the list.
 *
 * A sub does not replace the bundler: the seat is still theirs, and the club
 * needs to see whose it is when the sub does not turn up either.
 */
export function nameOnList(booking: NightBooking): string {
  const name = `${booking.first_name} ${booking.last_name}`.trim().replace(/\s+/g, " ");
  const sub = (booking.sub_name ?? "").trim();
  return sub ? `${name} (sub ${sub})` : name;
}

/**
 * Whether a seat shows as blank rather than as a name.
 *
 * Only a bundler who said they are out and found nobody. A drop-in who pulls out
 * has not held a seat back from anyone - they simply are not on the list.
 */
function isBlankSeat(booking: NightBooking): boolean {
  return booking.rsvp === "out" && !(booking.sub_name ?? "").trim();
}

const isBundler = (b: NightBooking) => b.kind !== "dropin";

/**
 * Build the night's list.
 *
 * Bundlers keep their seats in booking order whether or not they are coming,
 * because the blank is the point. Drop-ins fill the remaining numbers up to
 * capacity in the order they booked, and anyone past the cap goes on the waiting
 * list - which is exactly how a list written by hand behaves when the twentieth
 * name is already taken.
 */
export function buildNightList(bookings: readonly NightBooking[], capacity: number): NightList {
  const byBooked = (a: NightBooking, b: NightBooking) =>
    a.created_at.localeCompare(b.created_at) || a.registration_id.localeCompare(b.registration_id);

  const bundlerBookings = bookings.filter(isBundler).sort(byBooked);
  const dropInBookings = bookings
    .filter((b) => !isBundler(b) && b.rsvp !== "out")
    .sort(byBooked);

  let next = 1;
  const slotFor = (b: NightBooking): NightSlot => {
    const blank = isBlankSeat(b);
    return {
      number: next++,
      label: blank ? "" : nameOnList(b),
      empty: blank,
      // A blank seat is nobody's, so it is not anybody's payment either.
      paid: !blank && b.status === "paid",
      registration_id: blank ? null : b.registration_id,
    };
  };

  const bundlers = bundlerBookings.map(slotFor);

  // Drop-ins take what is left of the cap. A bundler's blank seat is still a
  // held seat: it is not offered to the next drop-in automatically, because the
  // club would rather the bundler found their own sub for it.
  const roomForDropIns = Math.max(capacity - bundlers.length, 0);
  const dropIns = dropInBookings.slice(0, roomForDropIns).map(slotFor);

  // The waiting list starts again at 1, the way the handwritten one does.
  let waitingNumber = 1;
  const waiting = dropInBookings.slice(roomForDropIns).map((b) => ({
    number: waitingNumber++,
    label: nameOnList(b),
    empty: false,
    paid: b.status === "paid",
    registration_id: b.registration_id,
  }));

  return { bundlers, dropIns, waiting, capacity };
}

/** How many seats are genuinely free: the blanks bundlers left behind. */
export function blankSeats(list: NightList): number {
  return list.bundlers.filter((s) => s.empty).length;
}

/**
 * The header line the WhatsApp message has always opened with:
 * `Who's playing at SFX Mon., Sept. 21; 6:15-8:00 (max. 20 players)`
 *
 * Kept here so the page, a copyable message and anything printed all say the
 * same thing, rather than three places each formatting it slightly differently.
 */
export function nightListHeading({
  location,
  dayAndDate,
  time,
  capacity,
}: {
  location: string;
  dayAndDate: string;
  time: string | null;
  capacity: number;
}): string {
  const when = time ? `${dayAndDate}; ${time}` : dayAndDate;
  return `Who's playing at ${location} ${when} (max. ${capacity} players)`;
}

/**
 * The drop-in instruction under the list, as the club words it (2026-11-05):
 * register on the site first, then pay the with-tax amount by e-transfer or by
 * card online. The total comes from src/lib/tax.ts, never typed in, so the
 * WhatsApp list cannot quote a different figure from the booking page.
 */
export function dropInInstruction({
  priceCents,
  site,
  etransferTo,
}: {
  /** The pre-tax drop-in price, or null when the court has none on file. */
  priceCents: number | null;
  /** Bare host, e.g. "daretolovesports.ca". */
  site: string;
  etransferTo: string;
}): string {
  const amount =
    priceCents === null
      ? "the drop-in fee"
      : `${formatMoney(totalWithHstCents(priceCents))} (${formatMoney(priceCents)}+tax)`;
  return `please register at ${site}, and send ${amount} to ${etransferTo} or pay by credit card online`;
}
