/**
 * What a page shows while its data is still coming.
 *
 * Next.js renders the nearest `loading.tsx` the moment navigation starts, so
 * without one the layout paints and the page body stays empty - which is how
 * signing up for the first time ended on a blank screen with a footer under it,
 * long enough to look broken.
 *
 * A shaped skeleton rather than a spinner. The club's audience skews 50+ and a
 * bare spinner says only "something is happening"; blocks in the shape of the
 * page say what is coming and stop the layout jumping when it arrives.
 *
 * The pulse is CSS, and `globals.css` already turns every animation off under
 * `prefers-reduced-motion`, so this goes still for anyone who asked for that
 * without needing to know about it here.
 */
export function PageLoading({
  title = "Loading",
  rows = 3,
  className = "",
}: {
  /** Announced to screen readers, and the only text on screen. */
  title?: string;
  /** Roughly how many blocks the real page has. */
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`mx-auto max-w-4xl px-4 py-12 ${className}`}
    >
      <span className="sr-only">{title}…</span>

      {/* The heading every one of these pages opens with. */}
      <div aria-hidden="true" className="h-10 w-2/3 max-w-sm animate-pulse rounded bg-ink/10" />
      <div aria-hidden="true" className="mt-3 h-5 w-1/2 max-w-xs animate-pulse rounded bg-ink/10" />

      <div aria-hidden="true" className="mt-8 space-y-5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="rounded-xl border-2 border-ink/15 p-5">
            <div className="h-6 w-1/3 animate-pulse rounded bg-ink/10" />
            <div className="mt-3 h-5 w-full animate-pulse rounded bg-ink/10" />
            <div className="mt-2 h-5 w-4/5 animate-pulse rounded bg-ink/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
