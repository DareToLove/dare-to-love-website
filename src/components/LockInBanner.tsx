"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isLockInOpen } from "@/lib/camp-2027";
import { useNow } from "@/lib/useNow";

const TARGET = "/lock-it-in";
/** Pages that already carry the offer; a second yellow strip is just noise. */
const SUPPRESSED = new Set([TARGET, "/summer-camp"]);

/**
 * Site-wide strip for the 48-hour 2027 camp special, above the header.
 *
 * Mounted-gated rather than server-rendered: the public pages are cached in
 * places, and a strip that says "48 hours left" has to be decided by the
 * reader's clock, not by whenever the HTML was produced. Renders nothing before
 * mount, after the deadline, or on the offer page itself.
 */
export function LockInBanner() {
  const pathname = usePathname();
  // A minute is fine; nobody needs the strip to vanish on the second.
  const now = useNow(60_000);

  if (!now || !isLockInOpen(now) || SUPPRESSED.has(pathname)) return null;

  return (
    <Link
      href={TARGET}
      className="flex min-h-12 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b-2 border-ink bg-sun px-4 py-2 text-center text-lg font-bold text-ink hover:bg-white"
    >
      <span className="font-display uppercase">48 hours only</span>
      <span className="font-normal">
        Returning campers: lock in 2027 camp rates by Sat, Aug 15 at 11:00 am
      </span>
      <span className="underline">See the rates</span>
    </Link>
  );
}
