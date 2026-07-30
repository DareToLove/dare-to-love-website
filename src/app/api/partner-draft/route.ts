import { NextRequest, NextResponse } from "next/server";
import { sanitizeDraft, isDraftKey } from "@/lib/application-drafts";
import { saveDraft } from "@/lib/queries/application-drafts";

/**
 * Autosave for the partner application form: keeps what a visitor has typed so
 * staff can see applications that were started and abandoned.
 *
 * Public by necessity — the person filling it in has no account yet. What keeps
 * that safe: only the ten known fields are read (never the password), each is
 * truncated, an empty payload writes nothing, and one draft key owns one row,
 * so a browser can only ever churn its own.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const { draftKey, values } = (body ?? {}) as { draftKey?: unknown; values?: unknown };
  if (!isDraftKey(draftKey)) return NextResponse.json({ error: "bad key" }, { status: 400 });

  const clean = sanitizeDraft(values);
  if (!clean) return NextResponse.json({ saved: false });

  try {
    await saveDraft(draftKey, clean);
  } catch (error) {
    // A failed autosave must never interrupt someone filling in the form.
    console.error("draft save failed", String(error));
    return NextResponse.json({ saved: false }, { status: 202 });
  }
  return NextResponse.json({ saved: true });
}
