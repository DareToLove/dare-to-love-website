import type { ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * One priced option, as a card.
 *
 * Both places this is used were tables: lesson prices in four columns, and the
 * registration packages in full-width rows. A table asks somebody to hold a
 * column heading in their head while their eye travels sideways, which is the
 * one thing a phone makes impossible - and both tables had a column ("Per
 * lesson", "+tax") that was blank or a dash on half their rows.
 *
 * A card puts one option's whole story in one place, and the cards sit side by
 * side so the comparison is the layout rather than a sum the reader has to do.
 * The saving is stated in money, not as a percentage: the club quotes dollars
 * and the audience is not doing percentages on a phone in a gym car park.
 *
 * Purely presentational. It formats nothing and works nothing out - every
 * string arrives ready, because what a saving *is* differs between lessons and
 * a season and belongs in `src/lib/`, tested, not in a component.
 */
export function PriceCard({
  name,
  meta,
  badge,
  price,
  priceNote,
  anchor,
  saving,
  features,
  footer,
  selected,
  onSelect,
  inputName,
}: {
  name: string;
  /** A line under the name - dates, hours, group size. */
  meta?: string | null;
  /** "Best value", "Most wanted". Draws the eye; use it on at most one card. */
  badge?: string | null;
  /** The headline number, already formatted. */
  price: string;
  /** What the number is per, e.g. "per person + HST". */
  priceNote?: string | null;
  /** The higher price this is measured against, struck through. */
  anchor?: string | null;
  /** "Save $94 a person". Only ever set where the comparison is real. */
  saving?: string | null;
  features: string[];
  footer?: ReactNode;
  /** Selection state. Both are set together, or neither. */
  selected?: boolean;
  onSelect?: () => void;
  /** Radio group name, when the card is selectable. */
  inputName?: string;
}) {
  const selectable = typeof onSelect === "function";
  const chosen = selectable && selected;
  // The badged card is coloured in as well as labelled, so it is found from
  // across the room. Only when the card is not a choice: on a selectable
  // group a filled-in card reads as "already picked", and the radio's own
  // chosen colour has to stay the one thing that means that.
  const featured = Boolean(badge) && !selectable;

  const shell =
    "relative flex h-full flex-col rounded-xl border-2 p-5 text-lg transition duration-200 sm:p-6 " +
    (chosen
      ? "border-brand bg-brand-tint/50 shadow-[0_6px_18px_rgb(199_0_57_/_0.14)]"
      : featured
        ? "border-brand bg-sun/20 shadow-[0_6px_18px_rgb(199_0_57_/_0.14)]"
        : "border-ink bg-white") +
    (selectable
      ? " cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-3 " +
        "has-[:focus-visible]:outline-brand has-[:focus-visible]:outline-offset-2" +
        (chosen ? "" : " hover:-translate-y-0.5 hover:shadow-md")
      : "");

  const body = (
    <>
      {badge && (
        <span className="absolute -top-3.5 left-5 rounded-full border-2 border-ink bg-sun px-3 py-0.5 text-sm font-bold tracking-wide uppercase">
          {badge}
        </span>
      )}

      <div className="flex items-start gap-3">
        {selectable && (
          <input
            type="radio"
            name={inputName}
            checked={selected}
            onChange={onSelect}
            className="mt-1 h-6 w-6 shrink-0 accent-brand"
            aria-label={name}
          />
        )}
        <div className="min-w-0">
          <h3 className="font-display text-xl leading-tight uppercase">{name}</h3>
          {meta && <p className="mt-1 text-base text-ink/70">{meta}</p>}
        </div>
      </div>

      <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
        <span className="text-4xl font-bold">{price}</span>
        {priceNote && <span className="text-base text-ink/70">{priceNote}</span>}
      </p>

      {/* The anchor is a real price the club posts, never an inflated one to
          make the saving look bigger. Struck through and labelled for screen
          readers, which otherwise read the two numbers as one price. */}
      {anchor && (
        <p className="mt-1 text-base text-ink/70">
          <s>{anchor}</s> <span className="sr-only">is the price this is compared with</span>
        </p>
      )}
      {saving && (
        <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg bg-court px-2.5 py-1 text-base font-bold">
          <Icon name="spark" className="h-4 w-4 shrink-0" />
          {saving}
        </p>
      )}

      <ul className="mt-4 flex-1 space-y-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-base">
            <Icon name="check" className="mt-1 h-4 w-4 shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      {footer && <div className="mt-5">{footer}</div>}
    </>
  );

  if (selectable) {
    return <label className={shell}>{body}</label>;
  }
  return <li className={`${shell} list-none`}>{body}</li>;
}
