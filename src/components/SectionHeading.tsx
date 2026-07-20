/**
 * Signature heading: sits on a "court line" — a rule with a red service-box
 * square at the left, echoing gym floor markings.
 */
export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h2 className="font-display text-3xl uppercase tracking-wide text-ink md:text-4xl">
        {children}
      </h2>
      <div className="mt-3 flex items-center" aria-hidden="true">
        <span className="h-3 w-3 bg-brand" />
        <span className="h-0.5 flex-1 bg-ink" />
      </div>
    </div>
  );
}
