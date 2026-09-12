import Link from "next/link";
import type { ReactNode } from "react";

type Variant = "primary" | "outline" | "ghost" | "dark" | "soft";
type Size = "md" | "lg";

const base =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-bold border-2 transition-all " +
  "focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white border-brand shadow-[0_4px_0_var(--brand-deep)] hover:-translate-y-0.5 hover:bg-brand-deep",
  outline: "bg-white text-ink border-ink hover:bg-court",
  ghost: "bg-transparent text-white border-white hover:bg-white/10",
  dark: "bg-ink text-white border-ink shadow-[0_4px_0_var(--night)] hover:-translate-y-0.5 hover:bg-night",
  soft: "bg-brand-tint text-ink border-ink hover:bg-white",
};

const sizes: Record<Size, string> = {
  md: "min-h-12 px-5 text-lg",
  lg: "min-h-14 px-7 text-xl",
};

export function Button({
  href,
  type,
  onClick,
  disabled,
  variant = "primary",
  size = "md",
  className = "",
  children,
}: {
  href?: string;
  type?: "submit" | "button";
  onClick?: () => void;
  disabled?: boolean;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  const cls = `${base} ${variants[variant]} ${sizes[size]} ${
    disabled ? "opacity-50 pointer-events-none" : ""
  } ${className}`;
  if (href) {
    // In-page jumps, mail, phone and off-site links are not route changes, and
    // routing them through Link drops the current query string from a bare
    // "#section" href - which on a page reached by an access code in the URL
    // would lock the visitor back out.
    const plain = /^(#|mailto:|tel:|https?:)/.test(href);
    if (plain) {
      return (
        <a href={href} className={cls} aria-disabled={disabled} tabIndex={disabled ? -1 : undefined}>
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={cls} aria-disabled={disabled} tabIndex={disabled ? -1 : undefined}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}
