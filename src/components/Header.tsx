"use client";

import Image from "next/image";
import { Icon } from "./Icon";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "./Button";
import { useHideOnScroll } from "@/lib/useHideOnScroll";

const NAV = [
  { href: "/pickleball", label: "Pickleball" },
  { href: "/basketball", label: "Basketball" },
  // SUMMER CAMP PAGE OFF - { href: "/summer-camp", label: "Summer Camp" },
  { href: "/lessons", label: "Lessons" },
  { href: "/events", label: "Events" },
  { href: "/who-we-are", label: "Our Story" },
  { href: "/volunteer", label: "Volunteer" },
  // PARTNERS PAGE OFF - { href: "/partners", label: "Partners" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

// Below this scroll depth the header may hide; above it stays put so the top of
// the page always shows the nav.
const HIDE_AFTER = 120;

export function Header() {
  const [open, setOpen] = useState(false);
  // Never hides while the mobile menu is open.
  const hidden = useHideOnScroll(HIDE_AFTER, open);

  // Sticky elements below the header offset by --header-h; collapse it to 0
  // while the header is hidden so they rise to the top instead of leaving a gap.
  useEffect(() => {
    document.documentElement.dataset.navHidden = hidden ? "true" : "false";
  }, [hidden]);

  return (
    <header
      className={`sticky top-0 z-40 border-b-2 border-ink bg-night text-white transition-transform duration-200 motion-reduce:transition-none ${
        hidden ? "-translate-y-full" : "translate-y-0"
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2">
        <Link href="/" className="flex shrink-0 items-center gap-3 rounded-none" onClick={() => setOpen(false)}>
          <Image
            src="/logo-white.png"
            alt="DARE to LOVE Sports Club"
            width={150}
            height={44}
            loading="eager"
            className="h-9 w-auto xl:h-11"
            style={{ width: "auto" }}
          />
        </Link>
        {/* Seven links plus the Register button only fit a 1024px laptop once the
            spacing and type step down; they go back up at xl. */}
        <nav className="hidden items-center gap-3 font-nav lg:flex xl:gap-5" aria-label="Main navigation">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="text-[0.95rem] font-semibold hover:text-sun xl:text-[1.02rem]">
              {item.label}
            </Link>
          ))}
          {/* The account door: /account/login signs an existing player in and
              creates the account on first use, so one button covers both. It
              stays a static link because that page redirects an already-signed-in
              player to /account on its own - reading the session here would make
              every public page render dynamically. Booking itself never requires
              an account; the Pickleball and Basketball links above are the way to
              a session. */}
          <Button href="/account/login" size="md">Login</Button>
        </nav>
        <button
          className="min-h-12 min-w-12 border-2 border-white px-3 text-lg font-bold lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="flex items-center gap-2">
            <Icon name={open ? "close" : "menu"} className="h-5 w-5" />
            {open ? "Close" : "Menu"}
          </span>
        </button>
      </div>
      {open && (
        <nav id="mobile-navigation" className="border-t-2 border-ink bg-white pb-5 text-ink lg:hidden" aria-label="Mobile navigation">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block rounded-none border-b border-ink/15 px-6 py-4 text-xl font-semibold"
            >
              {item.label}
            </Link>
          ))}
          <div className="space-y-3 px-6 pt-5">
            <Button href="/account/login" size="lg" className="w-full">Login</Button>
            {/* Booking stays one tap away, so the account is never in the way of
                a player who only wants a session. */}
            <Button href="/pickleball" variant="outline" size="lg" className="w-full">
              Find a game
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
}
