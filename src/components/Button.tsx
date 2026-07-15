import Link from "next/link";
import type { ReactNode } from "react";

type Variant = "primary" | "outline" | "ghost";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 font-bold border-2 transition-colors " +
  "focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white border-ink hover:bg-[#c21f1f]",
  outline: "bg-white text-ink border-ink hover:bg-court",
  ghost: "bg-transparent text-white border-white hover:bg-white/10",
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
    return (
      <Link href={href} className={cls} aria-disabled={disabled}>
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
