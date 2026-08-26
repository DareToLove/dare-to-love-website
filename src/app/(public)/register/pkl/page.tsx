import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { isValidPklState, pklFailureMessage } from "@/lib/pkl-prefill";

export const metadata: Metadata = {
  title: "Coming back from PKLball+ | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Where PKLball+ sends a player back to.
 *
 * `DTL_DROPIN_URL` on their side is one fixed address, so every return lands
 * here rather than on a particular night's page. The `state` we sent with the
 * player at the start is echoed back untouched, and it is the session id - so
 * this page's whole job is to put them back on the drop-in they were looking
 * at, still carrying the token.
 *
 * The token is not exchanged here. It is single-use and worth one exchange, and
 * it is spent on the page that can actually use the answer. Nothing is read out
 * of it on the way through.
 *
 * Contract: PKL-Court-Connect/docs/dtl-integration.md
 */
export default async function PklReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ pklToken?: string; state?: string; dtl?: string }>;
}) {
  const { pklToken, state, dtl } = await searchParams;

  // A session id, and nothing else. `state` is echoed from a query string the
  // player's browser carried, so it is caller-controlled: anything that is not
  // plainly one of our numeric ids never reaches a redirect. isValidPklState is
  // the contract's own shape; digits-only is the narrower rule this redirect
  // needs, because a path is being built out of it.
  const session = isValidPklState(state) && /^\d+$/.test(state as string) ? state : null;

  if (session) {
    const query = new URLSearchParams();
    if (pklToken) query.set("pklToken", pklToken);
    else if (dtl) query.set("dtl", dtl);
    const suffix = query.size ? `?${query}` : "";
    redirect(`/register/${session}${suffix}`);
  }

  // No usable state: PKLball+ dropped it, or the player reached this URL some
  // other way. The token cannot help without knowing which night they wanted,
  // so say so plainly and send them to pick one. Nothing is broken - they can
  // book exactly as any guest does.
  const message =
    pklFailureMessage(dtl) ??
    "We could not tell which night you were looking at, so nothing has been filled in. Please pick your night below and fill the form in - it takes about a minute.";

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-display text-3xl uppercase">Back from PKLball+</h1>
      <p role="alert" className="mt-6 rounded-xl border-2 border-brand bg-brand-tint p-5 text-lg">
        {message}
      </p>
      <Button href="/pickleball" size="lg" className="mt-8">
        Choose a night
      </Button>
    </div>
  );
}
