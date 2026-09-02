import { createHmac, timingSafeEqual } from "crypto";

/**
 * Sending one message to a lot of members, legally.
 *
 * Canada's anti-spam law is the constraint here, not a nicety. A commercial
 * message - a tournament announcement, a vendor promo, an event - has to
 * identify who sent it, give a working address, and carry an unsubscribe that
 * works in one click and is honoured within ten days. The penalty for getting
 * it wrong is measured in millions, and the club is one person with a mailing
 * list.
 *
 * So: **nothing sends without an unsubscribe link**, and the opt-out list is
 * checked at send time rather than at compose time.
 *
 * What is deliberately *not* here: booking confirmations, payment reminders,
 * roster emails and birthday greetings. Those are transactional - they are
 * about something the member asked for - and are exempt. Adding an unsubscribe
 * to a confirmation would invite somebody to opt out of being told where to
 * turn up.
 *
 * ## The unsubscribe link
 *
 * A signed address rather than a row: the link is `/unsubscribe?e=...&t=...`
 * where `t` is an HMAC of the address. Nothing is minted before a send, nothing
 * expires, and a link from a message sent last year still works - which is what
 * the law requires and what a stored token quietly stops doing when the table
 * is pruned.
 */

export const UNSUBSCRIBE_SECRET_ENV = "EMAIL_UNSUBSCRIBE_SECRET";

/** Signature over one address, so a link cannot be edited into somebody else's. */
export function unsubscribeSignature(email: string, secret: string): string {
  return createHmac("sha256", secret).update(normaliseAddress(email)).digest("hex");
}

/** Lowercased and trimmed - the club's member key, everywhere. */
export function normaliseAddress(email: string): string {
  return String(email ?? "").trim().toLowerCase();
}

/**
 * Constant-time check, so the signature cannot be guessed a byte at a time.
 *
 * The shape is checked before the bytes are decoded: `Buffer.from` stops at the
 * first character that is not hex and hands back a short buffer, and
 * `timingSafeEqual` throws on a length mismatch - which would turn an edited
 * link into a 500 on a public page rather than into "that link is not ours".
 */
export function unsubscribeSignatureValid(
  email: string,
  signature: string,
  secret: string
): boolean {
  const given = String(signature ?? "");
  if (!/^[0-9a-f]{64}$/.test(given)) return false;
  const expected = unsubscribeSignature(email, secret);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(given, "hex"));
}

/** The one-click link that goes in every blast. */
export function unsubscribeLink(origin: string, email: string, secret: string): string {
  const address = normaliseAddress(email);
  const query = new URLSearchParams({
    e: address,
    t: unsubscribeSignature(address, secret),
  });
  return `${origin}/unsubscribe?${query}`;
}

export interface BlastInput {
  subject: string;
  body: string;
}

/** Everything wrong with a draft, so it is fixed in one pass. */
export function validateBlast(input: BlastInput): string[] {
  const problems: string[] = [];
  const subject = input.subject.trim();
  const body = input.body.trim();
  if (subject.length < 3) problems.push("Give the message a subject line.");
  if (subject.length > 160) problems.push("Keep the subject under 160 characters.");
  if (body.length < 20) problems.push("Write the message.");
  if (body.length > 20_000) problems.push("That message is too long to send as an email.");
  return problems;
}

export interface Recipient {
  email: string;
  first_name: string;
}

/**
 * Who a blast actually goes to.
 *
 * Three things happen here and all three matter: opted-out addresses are
 * dropped, the list is de-duplicated (a member with four bookings is one
 * person), and the order is stable so a half-finished send can be reasoned
 * about. The opt-out check is by normalised address, because that is the only
 * key the club has.
 */
export function blastRecipients(
  people: readonly Recipient[],
  optedOut: readonly string[]
): Recipient[] {
  const blocked = new Set(optedOut.map(normaliseAddress));
  const seen = new Set<string>();
  const list: Recipient[] = [];
  for (const person of people) {
    const email = normaliseAddress(person.email);
    if (!email || blocked.has(email) || seen.has(email)) continue;
    seen.add(email);
    list.push({ email, first_name: person.first_name });
  }
  return list;
}

export interface ClubIdentity {
  name: string;
  address: string;
  email: string;
}

/**
 * The footer CASL requires: who sent this, where they are, how to stop it.
 *
 * Built here rather than typed into each message, because a footer somebody
 * has to remember is a footer that is eventually forgotten.
 */
export function blastFooterHtml(club: ClubIdentity, unsubscribeUrl: string): string {
  const esc = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `
  <hr style="margin:32px 0;border:none;border-top:1px solid #ddd">
  <p style="font-size:13px;color:#555">
    You are receiving this because you registered with ${esc(club.name)}.<br>
    ${esc(club.address)} · <a href="mailto:${esc(club.email)}">${esc(club.email)}</a>
  </p>
  <p style="font-size:13px;color:#555">
    <a href="${esc(unsubscribeUrl)}">Unsubscribe from club announcements</a>. You will still get
    emails about bookings you have made.
  </p>`;
}

/** Plain text a person typed, as paragraphs, with nothing else let through. */
export function blastBodyHtml(body: string): string {
  return String(body ?? "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p>${paragraph
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br>")}</p>`
    )
    .join("\n");
}

export interface BlastAudience {
  region?: string;
  country?: string;
  city?: string;
  bracket?: string;
}

/** How the audience reads on screen, so nobody sends to the wrong list. */
export function audienceLabel(audience: BlastAudience): string {
  const parts = [
    audience.city ? `in ${audience.city}` : null,
    audience.region ? `in ${audience.region}` : null,
    audience.country ? `in ${audience.country}` : null,
    audience.bracket ? `aged ${audience.bracket}` : null,
  ].filter(Boolean);
  return parts.length === 0 ? "Everyone who has registered" : `Everyone ${parts.join(", ")}`;
}
