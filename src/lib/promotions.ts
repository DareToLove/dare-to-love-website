import { randomInt } from "crypto";
import type { PriceKind } from "./db/types";

/**
 * The rules a code promotion runs by.
 *
 * A promotion turns a purchase into codes the buyer can give away: buy a bundle,
 * get five free drop-in nights to hand to friends. Lillian's campaign is the
 * shape everything here is built for - 100 bundlers, five codes each, for new
 * players only, expiring Sept 30 - but every number in it is a column rather
 * than a constant, because the next campaign will use different ones.
 *
 * Everything in this file is pure. The database side lives in
 * src/lib/queries/promotions.ts; what is worth being sure about - who qualifies,
 * when a promotion is running, what a code is worth - is decided here, where it
 * can be tested without one.
 */

export const GIFT_PREFIX = "GIFT-";

// The same unambiguous alphabet the birthday codes and e-transfer references
// use: no I, O, 0 or 1, so a code read off a phone screen or over the phone
// cannot be mistyped into a different one.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * A code to give away: GIFT- plus five characters.
 *
 * Five, not the birthday code's four: a bundler campaign mints hundreds at once
 * and every collision costs a retry. 32^5 is about 34 million.
 */
export function newGiftCode(): string {
  let s = "";
  for (let i = 0; i < 5; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${GIFT_PREFIX}${s}`;
}

/** A promotion, as the table stores it. */
export interface Promotion {
  id: string;
  name: string;
  trigger_kind: PriceKind;
  codes_per_buyer: number;
  free_nights: number;
  uses_per_code: number;
  new_players_only: boolean;
  /** YYYY-MM-DD stamped on every code this mints, or null for no expiry. */
  codes_expire_at: string | null;
  /** When the promotion runs. Null on either side means unbounded. */
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
}

/**
 * Whether a promotion is running on a given day.
 *
 * Both ends are inclusive: a promotion that ends on Sept 30 still earns codes
 * for a bundle bought on Sept 30. Dates are YYYY-MM-DD in the club's timezone
 * and compare as strings, which is why they are stored that way.
 */
export function promotionIsLive(promo: Promotion, today: string): boolean {
  if (!promo.active) return false;
  if (promo.starts_at && today < promo.starts_at) return false;
  if (promo.ends_at && today > promo.ends_at) return false;
  // A campaign cannot keep minting codes after the date stamped on them.
  // `ends_at` is optional in the admin form, and the launch campaign leaves it
  // blank while giving every code a September 30 expiry. Without this guard an
  // October purchase earns a code that is already unusable when it is created.
  if (promo.codes_expire_at && today > promo.codes_expire_at) return false;
  return true;
}

/**
 * How many codes a purchase earns, or 0 for none.
 *
 * A purchase earns codes when the promotion is live and the thing bought is the
 * kind the promotion is for. A season package is the bundle; a drop-in night
 * earns nothing, or a player could buy one night and mint five.
 */
export function codesEarnedBy(
  promo: Promotion | null,
  purchasedKind: PriceKind,
  today: string
): number {
  if (!promo) return 0;
  if (!promotionIsLive(promo, today)) return 0;
  if (promo.trigger_kind !== purchasedKind) return 0;
  if (promo.codes_per_buyer < 1) return 0;
  return promo.codes_per_buyer;
}

/**
 * What one minted code looks like before it has a code string.
 *
 * `issuedToEmail` is deliberately absent, and must stay absent. On a birthday
 * code that column restricts redemption to one address; these codes exist to be
 * handed to somebody else, so binding them to the buyer would make every one of
 * them unusable by the person it was meant for. Ownership is recorded in
 * dtl_promo_grants instead.
 */
export interface MintedCode {
  freeNights: number;
  uses: number;
  newPlayersOnly: boolean;
  expiresAt: string | null;
  note: string;
}

/** The codes one qualifying purchase mints, ready to insert. */
export function mintFor(promo: Promotion, count: number): MintedCode[] {
  return Array.from({ length: count }, () => ({
    freeNights: promo.free_nights,
    uses: promo.uses_per_code,
    newPlayersOnly: promo.new_players_only,
    expiresAt: promo.codes_expire_at,
    note: promo.name,
  }));
}

/** What a promotion form posted, before it is trusted. */
export interface PromotionInput {
  name: string;
  triggerKind: string;
  codesPerBuyer: number;
  freeNights: number;
  usesPerCode: number;
  newPlayersOnly: boolean;
  codesExpireAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
}

const KINDS: PriceKind[] = ["season", "session", "dropin"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Why a promotion cannot be saved, phrased for the person filling the form in.
 * Null when it is good.
 *
 * The caps are not arbitrary. A promotion mints `codesPerBuyer` codes on every
 * qualifying purchase, so a typo of 500 where 5 was meant would mint 500 free
 * nights per bundle sold, and the club would find out from its bank. Fifty is
 * far above any campaign described and far below a disaster.
 */
export function promotionInputError(input: PromotionInput): string | null {
  if (!input.name.trim()) return "Give the promotion a name.";
  if (input.name.trim().length > 120) return "Keep the name under 120 characters.";
  if (!KINDS.includes(input.triggerKind as PriceKind))
    return "Choose which kind of purchase earns the codes.";
  if (!Number.isInteger(input.codesPerBuyer) || input.codesPerBuyer < 1 || input.codesPerBuyer > 50)
    return "Codes per buyer must be a whole number from 1 to 50.";
  if (!Number.isInteger(input.freeNights) || input.freeNights < 1 || input.freeNights > 20)
    return "Free nights must be a whole number from 1 to 20.";
  if (!Number.isInteger(input.usesPerCode) || input.usesPerCode < 1 || input.usesPerCode > 20)
    return "Uses per code must be a whole number from 1 to 20.";
  for (const [label, value] of [
    ["expiry date", input.codesExpireAt],
    ["start date", input.startsAt],
    ["end date", input.endsAt],
  ] as const) {
    if (value && !ISO_DATE.test(value)) return `Please check the ${label}.`;
  }
  if (input.startsAt && input.endsAt && input.endsAt < input.startsAt)
    return "The end date is before the start date.";
  // A code that expires before the promotion starts can never be useful.
  // Once its expiry passes, promotionIsLive()/livePromotionFor() treat that as
  // an effective campaign end even when the optional endsAt field is blank.
  if (input.codesExpireAt && input.startsAt && input.codesExpireAt < input.startsAt)
    return "The codes would expire before the promotion starts.";
  return null;
}

/** How a promotion reads to a player who has not bought anything yet. */
export interface PromotionOffer {
  /** One line for the package it hangs off, where space is tight. */
  short: string;
  /** The same offer said in full, for a notice at the top of the page. */
  long: string;
  /** The conditions, listed rather than buried in a sentence. */
  terms: string[];
}

/**
 * What a live promotion says to somebody deciding whether to buy.
 *
 * The club runs these to bring new players in, and until now the only place
 * they appeared was the buyer's own account page, after the money had changed
 * hands - so the offer that was meant to sell the bundle was invisible to
 * anybody choosing one. This is the same rules read forwards.
 *
 * Every number comes off the row. Nothing here assumes five codes, one night
 * each, or new players only, because the next campaign will not.
 *
 * `formatDate` is passed in rather than imported so this stays pure and the
 * caller keeps one way of writing dates.
 */
export function promotionOffer(
  promo: Promotion,
  formatDate: (iso: string) => string
): PromotionOffer {
  const codes = promo.codes_per_buyer;
  const nights = promo.free_nights;
  const uses = promo.uses_per_code;

  // "5 free drop-in nights" only reads right when a code is one night, one use.
  // Anything else has to say what a code is worth, or it overstates the offer.
  const perCode =
    nights === 1 && uses === 1
      ? "a free drop-in night"
      : `${nights} free drop-in ${nights === 1 ? "night" : "nights"}${
          uses > 1 ? `, usable ${uses} times` : ""
        }`;

  // The notice can sit above a page of packages, so it names the one that earns
  // the codes rather than saying "this".
  const bought =
    promo.trigger_kind === "season"
      ? "a season bundle"
      : promo.trigger_kind === "session"
        ? "a session package"
        : "a drop-in night";

  const short = `Comes with ${codes} ${codes === 1 ? "code" : "codes"} to give away - ${perCode} each.`;
  const long =
    `Buy ${bought} and you get ${codes} ${codes === 1 ? "code" : "codes"} to hand to friends, ` +
    `each worth ${perCode}. They land on your account page as soon as you have paid.`;

  const terms: string[] = [];
  if (promo.new_players_only) {
    terms.push("For players who have never registered with the club before.");
  }
  if (promo.codes_expire_at) {
    terms.push(`Codes must be used by ${formatDate(promo.codes_expire_at)}.`);
  }
  if (promo.ends_at) {
    terms.push(`Offer ends ${formatDate(promo.ends_at)}.`);
  }
  return { short, long, terms };
}
