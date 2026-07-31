import { NextRequest, NextResponse } from "next/server";
import { sanitizeDraft, isDraftKey } from "@/lib/application-drafts";
import { saveDraft } from "@/lib/queries/application-drafts";

/**
 * Autosave for the partner application form: keeps what a visitor has typed so
 * staff can see applications that were started and abandoned.
 *
 * Public by necessity — the person filling it in has no account yet. What keeps
 * that bounded: the body is capped before it is parsed, only the ten known
 * fields are read (never the password), each is truncated, an empty payload
 * writes nothing, and saveDraft() trims the table to DRAFT_ROW_CAP rows so a
 * script posting fresh keys cannot grow the shared database without limit.
 */

/** Ten fields at their column limits come to ~2.5 KB; 16 KB is generous. */
const MAX_BODY_BYTES = 16_384;

export async function POST(req: NextRequest) {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too large" }, { status: 413 });
  }

  // content-length can be absent or lie, so the text is measured too.
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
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
