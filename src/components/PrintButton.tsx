"use client";

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="min-h-12 px-5 text-lg font-bold border-2 border-ink bg-white hover:bg-court no-print"
    >
      🖨 Print
    </button>
  );
}
