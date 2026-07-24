import Link from "next/link";
import { Icon, type IconName } from "./Icon";

type Accent = "brand" | "ink" | "sun" | "go";

const bar: Record<Accent, string> = {
  brand: "bg-brand",
  ink: "bg-ink",
  sun: "bg-sun",
  go: "bg-go",
};
const chip: Record<Accent, string> = {
  brand: "bg-brand text-white",
  ink: "bg-ink text-white",
  sun: "bg-sun text-ink",
  go: "bg-go text-white",
};

/**
 * Icon-forward quick-action card, the sister site's signature pattern, rendered
 * in Dare's light skin: hard ink border, colored top rule, icon chip, arrow that
 * nudges on hover. Whole card is a link.
 */
export function ActionCard({
  href,
  icon,
  title,
  blurb,
  accent = "brand",
}: {
  href: string;
  icon: IconName;
  title: string;
  blurb: string;
  accent?: Accent;
}) {
  return (
    <Link
      href={href}
      className="card-lift group relative flex flex-col overflow-hidden rounded-xl border-2 border-ink bg-white"
    >
      <span className={`h-1.5 w-full ${bar[accent]}`} aria-hidden="true" />
      <div className="flex flex-1 flex-col p-6">
        <span
          className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-ink ${chip[accent]}`}
        >
          <Icon name={icon} />
        </span>
        <h3 className="mt-4 font-display text-xl uppercase leading-tight">{title}</h3>
        <p className="mt-2 text-lg leading-snug">{blurb}</p>
        <span className="mt-auto inline-flex items-center gap-2 pt-5 font-bold text-brand">
          Go
          <Icon name="arrow" className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
        </span>
      </div>
    </Link>
  );
}
