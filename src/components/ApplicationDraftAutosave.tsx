"use client";

import { useEffect, useRef } from "react";
import { DRAFT_FIELD_ORDER } from "@/lib/application-drafts";

const STORAGE_KEY = "dtl-partner-draft-key";
const DEBOUNCE_MS = 1200;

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

    let key = sessionStorage.getItem(STORAGE_KEY);
    if (!key) {
      key = crypto.randomUUID();
      sessionStorage.setItem(STORAGE_KEY, key);
    }
    input.value = key;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;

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
      if (Object.keys(values).length === 0) return;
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
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(send, DEBOUNCE_MS);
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
    window.addEventListener("pagehide", onLeave);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      clearTimeout(timer);
      form.removeEventListener("input", onEdit);
      form.removeEventListener("change", onEdit);
      window.removeEventListener("pagehide", onLeave);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return <input type="hidden" name="draftKey" ref={keyInput} />;
}
