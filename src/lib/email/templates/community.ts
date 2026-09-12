import { CLUB_EMAIL } from "@/lib/seo";
import { blastBodyHtml, blastFooterHtml, type ClubIdentity } from "@/lib/email-blast";
import { esc } from "../html";
import { wrap, sisterSite } from "../layout";

/**
 * Who the club is, in the words CASL wants on a commercial email: a name and a
 * mailing address somebody could actually write to.
 */
const CLUB_IDENTITY: ClubIdentity = {
  name: "DARE to LOVE Sports Club",
  address: "Mississauga, Brampton and Bolton, Ontario",
  email: CLUB_EMAIL,
};

/**
 * A reward earned on PKLball+ and spendable here. Like the birthday note, the
 * code is the whole point, so it gets the biggest type on the page.
 */
export function rewardGrantedHtml(
  firstName: string,
  code: string,
  rewardLabel: string,
  expiresAt: string
): string {
  return wrap(`
  <h2>You've earned ${rewardLabel}, ${esc(firstName)}!</h2>
  <p>Thanks for being part of the PKLball+ community. Here's your code:</p>
  <p style="font-size: 32px; font-weight: bold; letter-spacing: 2px;">${esc(code)}</p>
  <p>Enter it in the <strong>&ldquo;Have a code?&rdquo;</strong> box when you register for a night
  at DARE to LOVE Sports. It's yours alone - it only works with this email address.</p>
  <p>Good until <strong>${expiresAt}</strong>.</p>
  ${sisterSite}`);
}

/**
 * The birthday greeting, carrying a one-use drop-in code. The code is the whole
 * point of the email, so it gets the biggest type on the page.
 */
export function birthdayHtml(firstName: string, code: string, expiresAt: string): string {
  return wrap(`
  <h2>Happy birthday, ${esc(firstName)}!</h2>
  <p>Everyone at the club hopes you have a great one. Here's a little something:
  <strong>one free drop-in night</strong>, on us.</p>
  <p style="margin: 24px 0; padding: 16px; border: 2px solid #141414; border-radius: 10px; text-align: center;">
    <span style="font-size: 30px; font-weight: bold; letter-spacing: 1px;">${esc(code)}</span><br/>
    <span style="color: #555;">Good for one drop-in night until ${esc(expiresAt)}</span>
  </p>
  <p>Type it into the <strong>"Have a code?"</strong> box when you pick your drop-in night at
  <a href="https://daretolovesports.ca" style="color: #e22b2b; font-weight: bold;">daretolovesports.ca</a>.</p>
  ${sisterSite}`);
}

/**
 * A club announcement: a tournament, an event, a partner offer.
 *
 * The only template that carries an unsubscribe link, because it is the only
 * one that is commercial. Everything else here is transactional - about a
 * booking the member made - and exempt from that requirement; adding an
 * unsubscribe to a confirmation would invite somebody to opt out of being told
 * where to turn up. See src/lib/email-blast.ts.
 */
export function blastHtml({
  firstName,
  body,
  unsubscribeUrl,
}: {
  firstName: string;
  /** Plain text the club typed. Escaped and paragraphed, never interpreted. */
  body: string;
  unsubscribeUrl: string;
}): string {
  return wrap(`
  <p>Hi ${esc(firstName || "there")},</p>
  ${blastBodyHtml(body)}
  ${blastFooterHtml(CLUB_IDENTITY, unsubscribeUrl)}`);
}
