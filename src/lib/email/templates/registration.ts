import type { Registration } from "@/lib/db/types";
import { formatPriceForMethod, formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";
import { membershipOffer, type MembershipOffer } from "@/lib/pkl-membership";
import { formatDateLong } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { esc } from "../html";
import { wrap, sisterSite } from "../layout";
import { onSisterSite, whatToBring } from "@/lib/programs";

export interface SessionSummary {
  locationName: string;
  /** "pickleball", "basketball", ... - decides the kit line and the sister-site note. */
  programSlug: string;
  /** As the club names it, e.g. "FAITH over Fear Basketball", next to the venue. */
  programName: string;
  address: string;
  entryNotes: string;
  dayLabel: string;
  timeLabel: string;
  packageLabel: string;
  /** The drop-in nights booked, already formatted. Empty for a season or session. */
  nights?: string[];
  /** The paddle answer as staff and player read it, or null. */
  paddleLine?: string | null;
}

/** "Your night: Monday, October 12, 2026", when the booking named its nights. */
const nightsLine = (s: SessionSummary) =>
  s.nights?.length
    ? `<p><strong>Your night${s.nights.length === 1 ? "" : "s"}:</strong><br/>${s.nights.map(esc).join("<br/>")}</p>`
    : "";

const paddleLine = (s: SessionSummary) => (s.paddleLine ? `<p>${esc(s.paddleLine)}</p>` : "");

/**
 * The price line for a registration. Takes the row rather than the cents so a
 * card payment is quoted with the processing fee it actually carried - the
 * stored amount is the package alone, and a receipt that understates the charge
 * is worse than no receipt.
 */
const money = (reg: Registration) => formatPriceForMethod(reg.amount_cents, reg.payment_method);

/**
 * The free PKLball+ membership that comes with a paid DTL registration.
 *
 * The club is already advertising this, so the confirmation email has to hand
 * it over rather than only namecheck the sister site: what they get, the code
 * that identifies them, and both ways in - the website and the app.
 *
 * The end date is deliberately not written into this copy. It comes from
 * `membershipOffer()`, which counts six months from this member's own
 * registration - the club's decision of 2026-08-29 - or honours
 * `DTL_MEMBERSHIP_EXPIRES_AT` when an operator has pinned every membership to
 * one date. Either way it is configuration on both sites, not an edit to an
 * email template that has already gone out to people.
 *
 * Claiming works on the email address, not the code: PKLball+ matches
 * qualifying DTL registrations by address and applies the membership once that
 * mailbox is verified over there. So the address is stated as plainly as the
 * code, and the code is described as the reference it is.
 */
const membershipBlock = (m: MembershipOffer) => {
  const store = [
    m.app.ios ? `<a href="${m.app.ios}" style="color: #e22b2b; font-weight: bold;">iPhone</a>` : "",
    m.app.android
      ? `<a href="${m.app.android}" style="color: #e22b2b; font-weight: bold;">Android</a>`
      : "",
  ].filter(Boolean);
  // Store listings are not published yet. Until the URLs are configured the
  // email still names the app - it just does not link somewhere that 404s.
  const appLine = store.length
    ? `<strong>In the app:</strong> get PKLball+ for ${store.join(" or ")}, then sign in with the same email.`
    : `<strong>In the app:</strong> open the PKLball+ app on your phone and sign in with the same email.`;

  return `
  <div style="margin-top: 24px; padding: 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    <p style="margin: 0 0 12px;"><strong>Your registration includes a free PKLball+ membership</strong>,
    no charge, good through ${esc(m.endLabel)}.</p>
    <p style="margin: 0 0 12px;">Your member reference:<br/>
      <span style="font-size: 26px; font-weight: bold; letter-spacing: 2px;">${esc(m.code)}</span>
    </p>
    <p style="margin: 0 0 8px;"><strong>On the web:</strong> go to
      <a href="${m.siteUrl}" style="color: #e22b2b; font-weight: bold;">pklballplus.com</a>
      and sign in (or create an account) with <strong>${esc(m.email)}</strong>.</p>
    <p style="margin: 0 0 12px;">${appLine}</p>
    <p style="margin: 0; color: #555;">You will not be asked to type this code anywhere: the
    membership is attached to that email address and turns on by itself once you confirm it on
    PKLball+. The code is your reference - quote it if you ever need us to look your membership up.</p>
  </div>`;
};

/** A drop-in code that was redeemed, shown so a reduced price is explained. */
export interface RedeemedCode {
  code: string;
  nightsFree: number;
  /**
   * Set when the code took a dollar amount off rather than whole nights - an
   * ordinary code on a Dink & Dash night is worth one ordinary drop-in.
   */
  offCents?: number | null;
}

const codeLine = (r: RedeemedCode | null) =>
  r
    ? r.offCents != null
      ? `<p>Code <strong>${esc(r.code)}</strong> applied: ${esc(formatCents(r.offCents))} off.</p>`
      : `<p>Code <strong>${esc(r.code)}</strong> applied: ${r.nightsFree} night${
          r.nightsFree === 1 ? "" : "s"
        } free.</p>`
    : "";

/** One gift code a bundle purchase earned, for the buyer to hand out. */
export interface GiftCode {
  code: string;
  freeNights: number;
  /** YYYY-MM-DD, or null when the campaign set no expiry. */
  expiresAt: string | null;
  newPlayersOnly: boolean;
}

/**
 * The codes a bundle purchase earned, printed in the confirmation.
 *
 * They are minted the moment the booking is paid and listed on the buyer's
 * account page - but nobody thinks to go and look, so the first bundler to buy
 * one asked where their five codes were while the codes were sitting in the
 * database with his name on them. The email is where he was already looking.
 */
const giftCodesBlock = (codes: readonly GiftCode[]) => {
  if (codes.length === 0) return "";
  const first = codes[0];
  const expiry = first.expiresAt
    ? ` They expire on <strong>${esc(formatDateLong(first.expiresAt))}</strong>.`
    : "";
  const forNewPlayers = first.newPlayersOnly
    ? " Each one works for somebody who has never played with us before - that is what they are for."
    : "";
  return `
  <div style="border:2px solid #1b2a5e;border-radius:12px;padding:16px;margin:20px 0;">
    <p style="margin:0 0 8px;"><strong>Your ${codes.length} free night${
      codes.length === 1 ? "" : "s"
    } to give away</strong></p>
    <p style="margin:0 0 12px;">Give one to a friend and their first night is on the club. They
    type it into the registration form where it asks for a code.${forNewPlayers}${expiry}</p>
    <p style="margin:0;font-size:20px;font-weight:bold;letter-spacing:1px;">
      ${codes.map((c) => esc(c.code)).join("<br/>")}
    </p>
    <p style="margin:12px 0 0;font-size:14px;">
      These are also on your account page, with how many are left.
    </p>
  </div>`;
};

/**
 * The paid confirmation, and the one email that carries the free PKLball+
 * membership.
 *
 * It replaces the plain "also on PKLball+" note rather than sitting beside it:
 * two boxes about the same sister site in one email reads as a mistake, and the
 * membership block links there anyway.
 *
 * `offer` is injected so the template stays a pure function of its arguments -
 * the environment is read once, at the default, instead of in every test.
 */
export function confirmationHtml(
  reg: Registration,
  s: SessionSummary,
  redeemed: RedeemedCode | null = null,
  offer: MembershipOffer = membershipOffer(reg.email, reg.created_at),
  giftCodes: readonly GiftCode[] = []
): string {
  return wrap(`
  <h2>You're registered, ${esc(reg.first_name)}!</h2>
  <p><strong>${s.locationName} · ${esc(s.programName)}</strong><br/>
  ${s.dayLabel} · ${s.timeLabel}<br/>
  ${s.address}${s.entryNotes ? `<br/>${s.entryNotes}` : ""}</p>
  ${nightsLine(s)}
  <p>Package: <strong>${s.packageLabel}</strong>, ${money(reg)}</p>
  ${paddleLine(s)}
  ${codeLine(redeemed)}
  ${giftCodesBlock(giftCodes)}
  <p><strong>What to bring:</strong> ${whatToBring(s.programSlug)}</p>
  ${membershipBlock(offer)}`);
}

export function etransferInstructionsHtml(
  reg: Registration,
  s: SessionSummary,
  redeemed: RedeemedCode | null = null
): string {
  return wrap(`
  <h2>One step left, ${esc(reg.first_name)}: send your e-transfer</h2>
  <p>Your spot at <strong>${s.locationName} · ${esc(s.programName)}</strong> (${s.dayLabel} · ${s.timeLabel})
  is saved as <strong>pending</strong> and confirmed once your transfer arrives.</p>
  <ol>
    <li>Send an Interac e-Transfer of <strong>${formatTotalWithHst(reg.amount_cents)}</strong>
        (${formatSubtotalPlusHst(reg.amount_cents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.</li>
    <li>Put this code in the message field: <strong style="font-size: 22px;">${reg.etransfer_ref}</strong></li>
  </ol>
  ${nightsLine(s)}
  <p>Package: ${s.packageLabel}</p>
  ${paddleLine(s)}
  ${codeLine(redeemed)}
  ${onSisterSite(s.programSlug) ? sisterSite : ""}`);
}

/**
 * The one nudge an unpaid e-transfer registration gets, roughly a day later.
 *
 * Written as a reminder, not a demand: most people simply forgot, the club is
 * small enough that these land as neighbours writing to neighbours, and there is
 * no second email if this one goes unanswered. It repeats the reference code
 * because that is the part people lose.
 */
export function paymentReminderHtml(
  reg: Registration,
  s: SessionSummary
): string {
  return wrap(`
  <h2>Still want your spot, ${esc(reg.first_name)}?</h2>
  <p>You registered for <strong>${s.locationName} · ${esc(s.programName)}</strong> (${s.dayLabel} · ${s.timeLabel})
  but we haven't seen your e-transfer yet, so your spot is still marked pending.</p>
  <ol>
    <li>Send an Interac e-Transfer of <strong>${formatTotalWithHst(reg.amount_cents)}</strong>
        (${formatSubtotalPlusHst(reg.amount_cents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.</li>
    <li>Put this code in the message field: <strong style="font-size: 22px;">${reg.etransfer_ref}</strong></li>
  </ol>
  <p>Already sent it? Then nothing is wrong - transfers can take a day to land, and
  we'll confirm as soon as it does. You can ignore this note.</p>
  <p>Changed your mind? No need to reply; the spot is released on its own.</p>
  ${onSisterSite(s.programSlug) ? sisterSite : ""}`);
}

/** Sent when staff cancel a night people had already booked. */
/**
 * `reason` is whatever staff typed when they cancelled, and is usually nothing:
 * a night is often called off from a phone at the gym door. When there is one
 * it is the first thing the player wants, so it goes above the apology rather
 * than in a postscript.
 */
export function sessionCancelledHtml(
  firstName: string,
  locationName: string,
  dateLabel: string,
  timeLabel: string,
  reason = "",
  /** True when every night from `dateLabel` on is off - a court the club lost. */
  restOfSeason = false
): string {
  const why = reason.trim();
  const what = restOfSeason ? `every night from ${dateLabel} onward` : dateLabel;
  return wrap(`
  <h2>Cancelled: ${esc(locationName)}, ${esc(what)}</h2>
  <p>Hi ${esc(firstName)} - we've had to cancel <strong>${esc(what)}</strong>
  (${esc(timeLabel)}) at ${esc(locationName)}. Sorry for the short notice.</p>
  ${why ? `<p><strong>Why:</strong> ${esc(why)}</p>` : ""}
  ${
    restOfSeason
      ? `<p>Reply to this email and we'll move you to another court or refund what is
  left of your season, whichever you'd prefer.</p>`
      : `<p>Your other nights are unaffected. Reply to this email and we will gladly
  replace this date for you if you registered as a Drop-in. If you are a Season Bundler, no
  action is required.</p>`
  }`);
}

export function adminNewRegistrationHtml(
  reg: Registration,
  s: SessionSummary,
  headcount: number,
  capacity: number
): string {
  return wrap(`
  <h2>New registration: ${s.locationName} · ${esc(s.programName)}</h2>
  <p><strong>${esc(reg.first_name)} ${esc(reg.last_name)}</strong> (${reg.age_bracket}, ${esc(reg.skill_level)})<br/>
  ${esc(reg.email)} · ${esc(reg.phone)}</p>
  ${nightsLine(s)}
  ${paddleLine(s)}
  <p>Package: ${s.packageLabel}, ${money(reg)}<br/>
  Payment: ${reg.payment_method}, <strong>${reg.status === "paid" ? "PAID" : "PENDING"}</strong>
  ${reg.etransfer_ref ? `(ref ${reg.etransfer_ref})` : ""}</p>
  <p>Headcount: <strong>${headcount} / ${capacity}</strong></p>`);
}
