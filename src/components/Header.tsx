"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "./Button";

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
  return (
    <header className="bg-ink text-white sticky top-0 z-40 font-nav">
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
