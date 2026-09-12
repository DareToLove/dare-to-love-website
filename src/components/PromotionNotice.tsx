import { Icon } from "./Icon";
import { formatDateLong } from "@/lib/dates";
import { promotionOffer, type Promotion } from "@/lib/promotions";

/**
 * What the club is giving away right now, said before the money is spent.
 *
 * A campaign mints its codes on payment and drops them on the buyer's account
 * page, which meant the offer written to bring new players in was only ever
 * visible to people who had already bought. This is that offer, on the page
 * where the package is chosen.
 *
 * Everything shown comes off the promotion row - how many codes, what each is
 * worth, who may use them, when they expire - so a campaign the club edits in
 * the admin says something different here the moment it is saved, and a
 * campaign that ends stops being advertised without anybody editing a page.
 */
export function PromotionNotice({
  promotions,
  className = "",
}: {
  promotions: Promotion[];
  className?: string;
}) {
  if (promotions.length === 0) return null;

  return (
    <aside
      aria-label="What is on offer right now"
      className={`rounded-2xl border-2 border-ink bg-sun p-5 sm:p-6 ${className}`}
    >
      {promotions.map((promo, i) => {
        const offer = promotionOffer(promo, formatDateLong);
        return (
          <div key={promo.id} className={i > 0 ? "mt-5 border-t-2 border-ink/20 pt-5" : ""}>
            <p className="flex items-center gap-2 text-sm font-bold tracking-[0.16em] uppercase">
              <Icon name="spark" className="h-5 w-5 shrink-0" />
              On now
            </p>
            <h2 className="mt-2 font-display text-2xl uppercase leading-tight">{promo.name}</h2>
            <p className="mt-3 text-lg leading-relaxed">{offer.long}</p>
            {offer.terms.length > 0 && (
              <ul className="mt-3 space-y-1 text-base">
                {offer.terms.map((term) => (
                  <li key={term} className="flex items-start gap-2">
                    <Icon name="check" className="mt-1 h-4 w-4 shrink-0" />
                    <span>{term}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </aside>
  );
}
