"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { showsStickyCta } from "@/lib/sticky-cta";

/**
 * A permanent "find a game" bar across the bottom of a phone screen.
 *
 * Phone visitors read a long page and lose the header's Register button the
 * moment they scroll; this keeps one tap to the thing they came for. Desktop
 * never sees it - the header there is always in reach.
 *
 * The spacer below the bar is not decoration. A fixed element is out of the
 * document's flow, so without it the bar sits on top of the last few lines of
 * every page, and on the footer's contact details in particular. It carries
 * the same safe-area padding as the bar, because on a phone with a home
 * indicator the bar is about 34px taller than its content - a spacer without
 * it leaves the bar overhanging the footer by exactly that much, which is the
 * failure it was added to prevent.
 */
export function StickyMobileCta() {
  const pathname = usePathname();
  if (!showsStickyCta(pathname)) return null;

  return (
    <>
      <div aria-hidden="true" className="h-[4.75rem] pb-[env(safe-area-inset-bottom)] md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-white/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <p className="min-w-0 flex-1 text-base font-bold leading-tight">
            Ready to play?
            <span className="block font-normal text-muted">Sessions across Peel Region</span>
          </p>
          <Link
            href="/pickleball"
            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg border-2 border-brand bg-brand px-5 text-lg font-bold text-white shadow-[0_4px_0_var(--brand-deep)] focus-visible:outline focus-visible:outline-3 focus-visible:outline-ink focus-visible:outline-offset-2"
          >
            Find a game
          </Link>
        </div>
      </div>
    </>
  );
}
