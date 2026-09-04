"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

type CopyState = "idle" | "copied" | "failed";

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Some browsers expose the Clipboard API but block it outside HTTPS. The
    // selection fallback below still works on those browsers and older phones.
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

/**
 * One consistent copy affordance for generated codes, payment references and
 * private links. The label changes in place so the result is both visible and
 * announced without adding a toast system to otherwise server-rendered pages.
 */
export function CopyButton({
  value,
  label = "Copy",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    },
    []
  );

  const copy = async () => {
    const copied = await copyText(value);
    setState(copied ? "copied" : "failed");
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setState("idle"), 2200);
  };

  const shownLabel = state === "copied" ? "Copied!" : state === "failed" ? "Copy failed" : label;

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!value}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-white px-4 text-base font-bold text-ink transition-colors hover:bg-court disabled:opacity-50 ${className}`}
      aria-label={state === "idle" ? label : shownLabel}
    >
      <Icon name={state === "copied" ? "check" : "copy"} className="h-5 w-5" />
      <span aria-live="polite">{shownLabel}</span>
    </button>
  );
}
