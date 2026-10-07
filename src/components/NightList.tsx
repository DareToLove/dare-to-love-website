"use client";

import { useState } from "react";
import type { NightList as NightListData } from "@/lib/night-list";
import { blankSeats } from "@/lib/night-list";

/**
 * The night's list, on screen and as text to paste into WhatsApp.
 *
 * The club has written this message by hand for years. The point of showing it
 * here is that an ambassador can read it, then copy the exact same thing into
 * the group chat - so the list people are used to reading does not change shape
 * on them, and nobody has to keep two copies of it in step.
 *
 * A blank number is rendered as a gap on purpose. See src/lib/night-list.ts:
 * an empty 22 is what makes a bundler go and find their own sub.
 */
export function NightList({
  list,
  heading,
  dropInPrice,
  etransferTo,
}: {
  list: NightListData;
  heading: string;
  /** What a drop-in pays, already formatted. */
  dropInPrice: string;
  etransferTo: string;
}) {
  const [copied, setCopied] = useState(false);
  const blanks = blankSeats(list);

  const asText = [
    heading,
    "",
    "Bundlers:",
    ...list.bundlers.map((s) => `${s.number}. ${s.label}`),
    "",
    `Drop in - please send ${dropInPrice} to ${etransferTo}, list location in notes`,
    ...list.dropIns.map((s) => `${s.number}. ${s.label}${s.paid ? " - paid" : ""}`),
    ...(list.waiting.length > 0
      ? ["", "Waiting list", ...list.waiting.map((s) => `${s.number}. ${s.label}`)]
      : []),
  ].join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(asText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 4000);
    } catch {
      // A refused clipboard is not worth an error dialog: the text is on screen
      // already and can be selected by hand.
      setCopied(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border-2 border-ink p-6">
      <h3 className="font-display text-xl uppercase leading-[1.05]">Tonight&rsquo;s list</h3>
      <p className="mt-2 text-lg">{heading}</p>

      <Block title="Bundlers" slots={list.bundlers} />

      <div className="mt-6">
        <p className="font-bold text-lg">Drop ins</p>
        <p className="text-lg">
          Please send {dropInPrice} to <strong>{etransferTo}</strong>, list location in notes.
        </p>
        <Slots slots={list.dropIns} showPaid />
        {list.dropIns.length === 0 && (
          <p className="mt-2 text-lg text-ink/70">No drop-ins yet.</p>
        )}
      </div>

      {list.waiting.length > 0 && <Block title="Waiting list" slots={list.waiting} />}

      {blanks > 0 && (
        <p className="rounded-xl bg-brand-tint/40 mt-6 border-2 border-brand p-4 text-lg font-bold text-brand">
          {blanks} {blanks === 1 ? "spot is" : "spots are"} blank &mdash;{" "}
          {blanks === 1 ? "a bundler" : "bundlers"} pulled out without a sub. The spot stays theirs
          to fill.
        </p>
      )}

      <button
        type="button"
        onClick={copy}
        className="mt-6 min-h-12 border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-brand-tint"
      >
        {copied ? "Copied - paste it into WhatsApp" : "Copy this list"}
      </button>
    </section>
  );
}

function Block({ title, slots }: { title: string; slots: NightListData["bundlers"] }) {
  return (
    <div className="mt-6">
      <p className="font-bold text-lg">{title}</p>
      <Slots slots={slots} />
    </div>
  );
}

function Slots({
  slots,
  showPaid = false,
}: {
  slots: NightListData["bundlers"];
  showPaid?: boolean;
}) {
  if (slots.length === 0) return null;
  return (
    <ol className="mt-2 space-y-1">
      {slots.map((s) => (
        <li key={s.number} className="flex gap-3 text-lg">
          <span className="w-8 shrink-0 text-right font-bold tabular-nums">{s.number}.</span>
          {s.empty ? (
            <span className="text-ink/70">&mdash; open, needs a sub</span>
          ) : (
            <span>
              {s.label}
              {showPaid && s.paid && <span className="font-bold text-go"> &middot; paid</span>}
              {showPaid && !s.paid && <span className="text-ink/70"> &middot; still to pay</span>}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
