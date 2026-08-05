"use client";

/**
 * Prints the current page. The admin sidebar already carries `no-print`, and
 * the button hides itself, so what comes out is the report and nothing else.
 *
 * A button rather than "press Ctrl+P": the club's board asks for these on paper
 * for grant reporting, and the people running them are not keyboard-shortcut
 * users.
 */
export function PrintButton({ label = "Print this report" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print min-h-12 rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-court"
    >
      {label}
    </button>
  );
}
