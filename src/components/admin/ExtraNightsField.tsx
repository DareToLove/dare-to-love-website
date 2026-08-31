"use client";

import { useState } from "react";
import { Icon } from "../Icon";

/**
 * Extra play dates, added one at a time under the season range.
 *
 * The season above this generates "every Monday between two dates", which is
 * nearly every night a venue runs - but not all of them. A make-up night on a
 * Wednesday, a holiday Monday moved to the Tuesday, a finals evening after the
 * last week: those used to mean creating a second venue or editing the database
 * by hand.
 *
 * Each row can carry its own start and end time, because `dtl_session_dates`
 * stores per-occurrence overrides and everything downstream already reads times
 * as COALESCE(the night's, the session's). Left blank, the night runs at the
 * venue's usual hours - which is what an admin adding a straightforward make-up
 * night wants, so blank is the default rather than a prefilled copy they have
 * to check.
 *
 * Rows post as repeated `extraDate` / `extraStartTime` / `extraEndTime` fields;
 * FormData.getAll lines them up on the server.
 */
export function ExtraNightsField() {
  const [rows, setRows] = useState<number[]>([]);
  const [nextId, setNextId] = useState(1);

  const labelCls = "block font-bold text-lg mb-1";
  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";

  function addRow() {
    setRows((current) => [...current, nextId]);
    setNextId((id) => id + 1);
  }

  return (
    <div>
      {rows.length > 0 && (
        <ul className="mb-4 space-y-4">
          {rows.map((id, index) => (
            <li key={id} className="rounded-xl border-2 border-ink p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelCls} htmlFor={`extraDate-${id}`}>
                    Date
                  </label>
                  <input
                    id={`extraDate-${id}`}
                    name="extraDate"
                    type="date"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor={`extraStartTime-${id}`}>
                    Start time
                  </label>
                  <input
                    id={`extraStartTime-${id}`}
                    name="extraStartTime"
                    type="time"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor={`extraEndTime-${id}`}>
                    End time
                  </label>
                  <input
                    id={`extraEndTime-${id}`}
                    name="extraEndTime"
                    type="time"
                    className={inputCls}
                  />
                </div>
              </div>
              <p className="mt-2 text-base text-ink/70">
                Leave both times blank to use this venue&rsquo;s usual hours.
              </p>
              <button
                type="button"
                onClick={() => setRows((current) => current.filter((row) => row !== id))}
                className="mt-3 min-h-12 border-2 border-ink px-4 text-lg font-bold hover:bg-court"
              >
                Remove night {index + 1}
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={addRow}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-brand-tint"
      >
        <Icon name="plus" className="h-6 w-6" aria-hidden="true" />
        Add another date
      </button>
      <p className="mt-2 text-lg text-ink/70">
        For a night outside the weekly pattern &mdash; a make-up night, a moved holiday Monday, a
        finals evening.
      </p>
    </div>
  );
}
