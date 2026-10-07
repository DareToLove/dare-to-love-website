"use client";

import { useState, useTransition } from "react";
import { runImport, type ImportSummary } from "@/app/admin/(dashboard)/import/actions";

export function ImportForm() {
  const [csv, setCsv] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <textarea
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        rows={12}
        placeholder="Paste CSV here…"
        className="w-full border-2 border-ink p-3 text-base font-mono"
        aria-label="CSV content"
      />
      <div className="mt-4 flex items-center gap-4">
        <button
          disabled={pending || !csv.trim()}
          onClick={() =>
            startTransition(async () => setSummary(await runImport(csv)))
          }
          className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg disabled:opacity-50"
        >
          {pending ? "Importing…" : "Import"}
        </button>
        <label className="rounded-lg min-h-12 px-4 inline-flex items-center border-2 border-ink font-bold text-lg cursor-pointer hover:bg-court">
          Load from file
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCsv(await f.text());
            }}
          />
        </label>
      </div>

      {summary && (
        <div className="mt-8 space-y-4 text-lg">
          <p className="font-bold text-go text-xl">Imported {summary.imported} registrations.</p>
          {summary.skipped.length > 0 && (
            <div>
              <p className="font-bold">Skipped ({summary.skipped.length}):</p>
              <ul className="list-disc list-inside">
                {summary.skipped.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          {summary.errors.length > 0 && (
            <div>
              <p className="font-bold text-brand">Rows with errors ({summary.errors.length}):</p>
              <ul className="list-disc list-inside">
                {summary.errors.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
