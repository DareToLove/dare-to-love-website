"use client";

import { Button } from "@/components/Button";
import { CLUB_EMAIL, CLUB_SMS } from "@/lib/seo";

/**
 * What a visitor sees when a public page throws.
 *
 * The one this catches in practice is a form sent from a page that was open
 * across a deploy: the page's copy of the form no longer matches the server
 * ("Failed to find Server Action" - eight times on /contact since August,
 * from people who had the tab open a while). The fix on their side is a
 * reload, so the page says so and offers the button, rather than the bare
 * "Application error" Next prints - which a player reads as the site being
 * broken and reports as not being able to access it.
 */
export default function PublicError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="mx-auto max-w-2xl px-5 py-24 text-center sm:px-8">
      <h1 className="font-display text-4xl uppercase leading-[1.05] sm:text-5xl">
        This page needs a refresh
      </h1>
      <p className="mt-5 text-lg">
        The site was updated while this page was open, so what you just sent did not go through.
        Reload the page and try once more - if you were filling in a form, it only takes a moment.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
        <Button type="button" variant="outline" onClick={reset}>
          Try again
        </Button>
      </div>
      <p className="mt-8 text-base text-ink/70">
        Still stuck? Email {CLUB_EMAIL} or text {CLUB_SMS}.
      </p>
    </section>
  );
}
