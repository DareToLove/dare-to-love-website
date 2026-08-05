"use client";

import { Icon } from "./Icon";

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="min-h-12 px-5 text-lg font-bold border-2 border-ink bg-white hover:bg-court no-print"
    >
      <span className="flex items-center gap-2">
        <Icon name="printer" className="h-5 w-5" />
        Print
      </span>
    </button>
  );
}
