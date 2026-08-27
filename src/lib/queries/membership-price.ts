import "server-only";
import { getStripe } from "@/lib/stripe";
import { membershipPriceId } from "@/lib/membership";
import { formatMoney } from "@/lib/money";

/**
 * What the membership costs, read from Stripe rather than written down here.
 *
 * The rest of this codebase computes money itself and never lets Stripe decide
 * (see src/lib/tax.ts) - because the card and e-transfer paths have to quote
 * the same total for the same booking. A subscription has no e-transfer twin:
 * there is exactly one number, it lives on the Stripe Price, and it is the
 * number the member's card is charged. Copying it into config would create the
 * one thing that rule exists to prevent - two places claiming to know a price,
 * with the customer charged by the one nobody reads.
 *
 * ** HST is not added here. ** For one-off bookings tax is computed in
 * src/lib/tax.ts and shown as its own checkout line. A subscription is billed
 * straight off the Price, so whatever the club sets in the Stripe dashboard is
 * what gets charged, tax included or not. Whether the membership fee is taxable
 * is a question for the club's bookkeeper, and the answer belongs in how the
 * Price is configured - not in code that would then disagree with the invoice
 * Stripe sends. See docs/handoff/stripe-membership-setup.md.
 */
export interface MembershipPrice {
  /** The Stripe product's name, so the club can rename the plan without a deploy. */
  name: string;
  /** "$40.00" */
  amount: string;
  /** "month", "year", "3 months" - or null for a price with no recurrence. */
  interval: string | null;
}

export async function getMembershipPrice(): Promise<MembershipPrice | null> {
  const id = membershipPriceId();
  if (!id) return null;

  try {
    const price = await getStripe().prices.retrieve(id, { expand: ["product"] });
    if (price.unit_amount == null) return null;

    const product = price.product;
    const name =
      typeof product === "object" && product && !("deleted" in product && product.deleted)
        ? product.name
        : "Club membership";

    const r = price.recurring;
    const interval = r
      ? r.interval_count > 1
        ? `${r.interval_count} ${r.interval}s`
        : r.interval
      : null;

    return { name, amount: formatMoney(price.unit_amount), interval };
  } catch (e) {
    // Showing no price is recoverable; showing a wrong one is not. A member who
    // sees nothing asks the club - a member who sees $20 and is charged $40
    // disputes the charge.
    console.error("could not read the membership price from stripe", e);
    return null;
  }
}
