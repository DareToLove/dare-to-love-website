import "server-only";
import {
  buildPrefillRequest,
  parsePrefillResponse,
  pklPrefillEndpoint,
  statusToFailure,
  type PklFailure,
  type PklProfile,
} from "./pkl-prefill";

/**
 * The token exchange, which happens **on the server and nowhere else**.
 *
 * `PKL_WEBHOOK_SECRET` signs requests that read a member's own details out of
 * PKLball+. Putting this in browser code would ship that secret to every
 * visitor, so this module is `server-only` and the secret is read from a
 * variable that must never carry a `NEXT_PUBLIC_` prefix. The register page
 * calls it while rendering on the server and passes only the resulting form
 * defaults down to the client component.
 *
 * Contract: PKL-Court-Connect/docs/dtl-integration.md
 */

/**
 * Long enough for a cold serverless function on the other side, short enough
 * that a hung partner never holds up a registration page. Whatever happens, the
 * player still gets the form.
 */
const TIMEOUT_MS = 6000;

export type PrefillResult =
  | { ok: true; profile: PklProfile }
  | { ok: false; failure: PklFailure };

/** Whether the integration is configured at all, for hiding the button. */
export function pklPrefillConfigured(): boolean {
  return Boolean(pklPrefillEndpoint(process.env.PKL_PREFILL_URL) && process.env.PKL_WEBHOOK_SECRET);
}

/**
 * Trades a single-use `pklToken` for the member's profile.
 *
 * Never throws. A registration page must render whatever happens here: the
 * worst outcome of a failed exchange is an empty form, which is the same form
 * every guest fills in today.
 */
export async function exchangePklToken(token: string): Promise<PrefillResult> {
  const endpoint = pklPrefillEndpoint(process.env.PKL_PREFILL_URL);
  const secret = process.env.PKL_WEBHOOK_SECRET;
  if (!endpoint || !secret) {
    // Same answer PKLball+ gives for its own unconfigured case, so both sides
    // of a half-finished setup say the same thing.
    return { ok: false, failure: "unavailable" };
  }

  const { body, signature } = buildPrefillRequest(token, secret, new Date());

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "x-pkl-signature": signature },
      body,
      // Nothing about this is cacheable: the token is single-use and the answer
      // is one member's own details.
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.error("pkl prefill: request failed", String(e));
    return { ok: false, failure: "error" };
  }

  if (!response.ok) {
    const failure = statusToFailure(response.status);
    // 401 is ours to fix, not the player's: it means the two sides disagree
    // about the secret or our clock has drifted outside the five-minute window.
    // It must be loud in the log even though the player sees the same sentence
    // as every other failure.
    if (failure === "unsigned") {
      console.error("pkl prefill: PKLball+ rejected our signature - check PKL_WEBHOOK_SECRET");
    } else {
      console.warn("pkl prefill: exchange failed", response.status, failure);
    }
    return { ok: false, failure };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    console.error("pkl prefill: 200 with a body that was not JSON");
    return { ok: false, failure: "error" };
  }

  const parsed = parsePrefillResponse(payload);
  if (!parsed.ok) {
    console.error("pkl prefill: unexpected body", parsed.error);
    return { ok: false, failure: "error" };
  }
  return { ok: true, profile: parsed.profile };
}
