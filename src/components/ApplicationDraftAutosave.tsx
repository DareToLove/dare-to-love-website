"use client";

import { useEffect, useRef } from "react";
import { DRAFT_FIELD_ORDER } from "@/lib/application-drafts";

const STORAGE_KEY = "dtl-partner-draft-key";
const DEBOUNCE_MS = 1200;

/** UUID for the draft row. Falls back where crypto.randomUUID is unavailable. */
function newKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

/**
 * Saves the partner application as it is typed, so staff can see applications
 * that were started and never sent (/admin/applications). Render it inside the
 * form: it owns the hidden draftKey input, and the submit action deletes the
 * draft once a real application exists.
 *
 * The password fields are never read here, and the key lives in sessionStorage
 * so returning to the form in the same tab updates one row instead of piling up
 * new ones.
 */
export function ApplicationDraftAutosave() {
  const keyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = keyInput.current;
    const form = input?.form;
    if (!input || !form) return;

    // Everything here is best-effort: sessionStorage throws in old iOS private
    // mode, and crypto.randomUUID is missing on Safari before 15.4 and on any
    // page served over plain http. Autosave is a staff convenience, so a browser
    // that cannot do it must still get a working application form.
    let key: string;
    try {
      key = sessionStorage.getItem(STORAGE_KEY) ?? "";
      if (!key) {
        key = newKey();
        sessionStorage.setItem(STORAGE_KEY, key);
      }
    } catch {
      try {
        key = newKey();
      } catch {
        return;
      }
    }
    if (!key) return;
    input.value = key;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    // Once the application is on its way, the server deletes the draft. A late
    // autosave landing after that would resurrect it and show someone who did
    // apply as unfinished, so sending stops here.
    let done = false;

    const collect = () => {
      const data = new FormData(form);
      const values: Record<string, string> = {};
      for (const field of DRAFT_FIELD_ORDER) {
        const value = data.get(field);
        if (typeof value === "string" && value.trim()) values[field] = value;
      }
      // The dropdown posts "Other" while the real category sits in its own
      // field; the log should read the way the admin card does.
      const other = data.get("serviceTypeOther");
      if (values.serviceType === "Other" && typeof other === "string" && other.trim()) {
        values.serviceType = other;
      }
      return values;
    };

    const send = () => {
      const values = collect();
      pending = false;
      if (done || Object.keys(values).length === 0) return;
      void fetch("/api/partner-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftKey: key, values }),
        keepalive: true,
      }).catch(() => {
        // Autosave is best-effort; never surface it to the person applying.
      });
    };

    const onEdit = () => {
      if (done) return;
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(send, DEBOUNCE_MS);
    };

    const onSubmit = () => {
      done = true;
      pending = false;
      clearTimeout(timer);
    };

    // Leaving the page is exactly the case this feature exists for, so flush
    // whatever is outstanding before the tab goes away.
    const onLeave = () => {
      if (!pending) return;
      clearTimeout(timer);
      send();
    };

    const onHide = () => {
      if (document.visibilityState === "hidden") onLeave();
    };

    form.addEventListener("input", onEdit);
    form.addEventListener("change", onEdit);
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pagehide", onLeave);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      clearTimeout(timer);
      form.removeEventListener("input", onEdit);
      form.removeEventListener("change", onEdit);
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pagehide", onLeave);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return <input type="hidden" name="draftKey" ref={keyInput} />;
}
