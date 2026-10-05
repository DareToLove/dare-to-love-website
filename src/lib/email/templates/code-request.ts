import { esc } from "../html";
import { wrap } from "../layout";
import { CLUB_CONTACT_LINE } from "@/lib/cancellation-notice";

export function codeGrantedHtml(g: {
  firstName: string;
  code: string;
  worth: string;
  expiresLabel: string;
}): string {
  return wrap(`
  <h2>A code from DARE to LOVE, ${esc(g.firstName)}</h2>
  <p>Your ambassador asked the club for this, and it is yours:
  <strong>${esc(g.worth)}</strong>.</p>
  <p style="font-size: 22px; font-weight: bold; letter-spacing: 1px;">${esc(g.code)}</p>
  <p>Type it into the registration form where it asks for a code. It works with this email
  address only, and expires on <strong>${esc(g.expiresLabel)}</strong>.</p>
  <p>${esc(CLUB_CONTACT_LINE)}</p>`);
}

export function adminCodeRequestHtml(r: {
  ambassador: string;
  playerName: string;
  playerEmail: string;
  worth: string;
  reason: string;
}): string {
  return wrap(`
  <h2>Code request: ${esc(r.worth)} for ${esc(r.playerName)}</h2>
  <p>From ambassador ${esc(r.ambassador)}.<br/>Player: ${esc(r.playerName)} &middot; ${esc(r.playerEmail)}</p>
  <p>Why: ${esc(r.reason)}</p>
  <p>Approve or decline it at /admin/code-requests. Nothing is sent to the player until you approve.</p>`);
}
