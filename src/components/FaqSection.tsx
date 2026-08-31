import type { FaqEntry } from "@/lib/seo";

/**
 * Questions and answers, open by default.
 *
 * Built on <details>, so it works with JavaScript off and every answer is
 * findable with the browser's own in-page search. They start open rather than
 * closed: the audience skews 50+, the list is short, and a page of collapsed
 * headings hides the very answers it exists to give. `open` is only the
 * initial state - the visitor can still fold any of them away.
 */
export function FaqSection({
  entries,
  heading = "Common questions",
  eyebrow = "Before you register",
  intro,
  id = "faq",
}: {
  entries: FaqEntry[];
  heading?: string;
  eyebrow?: string;
  intro?: string;
  id?: string;
}) {
  if (entries.length === 0) return null;
  return (
    <section id={id} className="court-grid px-5 py-16 sm:px-8 md:py-20">
      <div className="mx-auto max-w-4xl">
        <p className="eyebrow text-brand">{eyebrow}</p>
        <h2 className="mt-3 font-display text-4xl uppercase leading-none md:text-5xl">{heading}</h2>
        {intro && <p className="mt-4 max-w-2xl text-lg">{intro}</p>}
        <div className="mt-9 space-y-4">
          {entries.map((entry) => (
            <details
              key={entry.question}
              open
              className="group rounded-xl border-2 border-ink bg-white p-6 md:p-7"
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-display text-xl uppercase leading-tight focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-4">
                <h3 className="font-display text-xl uppercase leading-tight">{entry.question}</h3>
                <span
                  aria-hidden="true"
                  className="mt-1 shrink-0 text-brand transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-4 text-lg">{entry.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
