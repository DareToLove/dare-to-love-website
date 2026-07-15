"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "./Button";

/** Keep the header put through the hero; only start hiding past a screenful. */
const HIDE_AFTER = 120;

const NAV = [
  { href: "/pickleball", label: "Play Pickleball" },
  { href: "/basketball", label: "Basketball" },
  { href: "/summer-camp", label: "Summer Camp" },
  { href: "/who-we-are", label: "Who We Are" },
  { href: "/partners", label: "Partners" },
  { href: "/contact", label: "Contact" },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;

    function update() {
      const y = window.scrollY;
      // Ignore jitter and the rubber-band zone above the top of the page.
      if (Math.abs(y - last) > 8 && y > 0) {
        // Never hide the header while the mobile menu is open on top of it.
        setHidden(y > last && y > HIDE_AFTER && !open);
        last = y;
      }
      ticking = false;
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open]);

  // Sticky elements below the header offset by --header-h; collapse it to 0
  // while the header is away so they rise to the top instead of leaving a gap.
  useEffect(() => {
    document.documentElement.dataset.navHidden = hidden ? "true" : "false";
  }, [hidden]);

  return (
    <header
      className={`bg-ink text-white sticky top-0 z-40 font-nav transition-transform duration-200 motion-reduce:transition-none ${
        hidden ? "-translate-y-full" : "translate-y-0"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 flex items-center justify-between gap-4 py-3">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <Image src="/logo-white.png" alt="DARE to LOVE Sports Club" width={150} height={44} priority />
        </Link>
        <nav className="hidden lg:flex items-center gap-6" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-lg hover:underline underline-offset-4">
              {n.label}
            </Link>
          ))}
          <Button href="/pickleball" size="md">Register</Button>
        </nav>
        <button
          className="lg:hidden min-h-12 min-w-12 border-2 border-white px-3 text-lg font-bold"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? "✕ Close" : "☰ Menu"}
        </button>
      </div>
      {open && (
        <nav className="lg:hidden border-t-2 border-white/20 pb-4" aria-label="Mobile">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className="block px-6 py-4 text-xl border-b border-white/10"
            >
              {n.label}
            </Link>
          ))}
          <div className="px-6 pt-4">
            <Button href="/pickleball" size="lg" className="w-full">Register</Button>
          </div>
        </nav>
      )}
    </header>
  );
}
