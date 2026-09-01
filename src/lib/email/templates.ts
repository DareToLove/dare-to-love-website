import type { Registration } from "@/lib/db/types";
import { CLUB_EMAIL, CLUB_SMS } from "@/lib/seo";
import { blastBodyHtml, blastFooterHtml, type ClubIdentity } from "@/lib/email-blast";
import { formatPriceForMethod, formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";
import { membershipOffer, type MembershipOffer } from "@/lib/pkl-membership";
import { formatDateLong } from "@/lib/dates";

export interface SessionSummary {
  locationName: string;
  address: string;
  entryNotes: string;
  dayLabel: string;
  timeLabel: string;
  packageLabel: string;
}

/**
 * Who the club is, in the words CASL wants on a commercial email: a name and a
 * mailing address somebody could actually write to.
 */
const CLUB_IDENTITY: ClubIdentity = {
  name: "DARE to LOVE Sports Club",
  address: "Mississauga, Brampton and Bolton, Ontario",
  email: CLUB_EMAIL,
};

const wrap = (body: string) => `
<div style="font-family: Arial, Helvetica, sans-serif; font-size: 18px; color: #141414; line-height: 1.5; max-width: 560px;">
  <h1 style="color: #e22b2b; font-size: 26px;">DARE to LOVE Sports Club</h1>
  ${body}
  <p style="margin-top: 32px; color: #555;">Questions? Reply to this email or text 416-712-9992.</p>
</div>`;

/**
 * The price line for a registration. Takes the row rather than the cents so a
 * card payment is quoted with the processing fee it actually carried - the
 * stored amount is the package alone, and a receipt that understates the charge
 * is worse than no receipt.
 */
const money = (reg: Registration) => formatPriceForMethod(reg.amount_cents, reg.payment_method);

/** Escapes text typed by the public before it goes into an email body. */
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** PKLball+ is the club's sister booking site, sharing courts and spots with this one. */
const sisterSite = `
  <p style="margin-top: 24px; padding: 12px 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    <strong>Also on PKLball+.</strong> You can book these same courts on our sister site,
    <a href="https://pklballplus.com" style="color: #e22b2b; font-weight: bold;">pklballplus.com</a>.
  </p>`;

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
    <p style="margin: 0 0 12px;">Your member code:<br/>
      <span style="font-size: 26px; font-weight: bold; letter-spacing: 2px;">${esc(m.code)}</span>
    </p>
    <p style="margin: 0 0 8px;"><strong>On the web:</strong> go to
      <a href="${m.siteUrl}" style="color: #e22b2b; font-weight: bold;">pklballplus.com</a>
      and sign in (or create an account) with <strong>${esc(m.email)}</strong>.</p>
    <p style="margin: 0 0 12px;">${appLine}</p>
    <p style="margin: 0; color: #555;">Your membership is attached to that email address, so it
    turns on by itself once you confirm it. Keep the code handy, and quote it if you ever need
    us to look your membership up.</p>
  </div>`;
};

/** A drop-in code that was redeemed, shown so a reduced price is explained. */
export interface RedeemedCode {
  code: string;
  nightsFree: number;
}

const codeLine = (r: RedeemedCode | null) =>
  r
    ? `<p>Code <strong>${esc(r.code)}</strong> applied: ${r.nightsFree} night${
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
  <p><strong>${s.locationName}</strong><br/>
  ${s.dayLabel} · ${s.timeLabel}<br/>
  ${s.address}${s.entryNotes ? `<br/>${s.entryNotes}` : ""}</p>
  <p>Package: <strong>${s.packageLabel}</strong>, ${money(reg)}</p>
  ${codeLine(redeemed)}
  ${giftCodesBlock(giftCodes)}
  <p><strong>What to bring:</strong> indoor court shoes, water, and a paddle if you have one
  (we have loaners).</p>
  ${membershipBlock(offer)}`);
}

export function etransferInstructionsHtml(
  reg: Registration,
  s: SessionSummary,
  redeemed: RedeemedCode | null = null
): string {
  return wrap(`
  <h2>One step left, ${esc(reg.first_name)}: send your e-transfer</h2>
  <p>Your spot at <strong>${s.locationName}</strong> (${s.dayLabel} · ${s.timeLabel}) is saved
  as <strong>pending</strong> and confirmed once your transfer arrives.</p>
  <ol>
    <li>Send an Interac e-Transfer of <strong>${formatTotalWithHst(reg.amount_cents)}</strong>
        (${formatSubtotalPlusHst(reg.amount_cents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.</li>
    <li>Put this code in the message field: <strong style="font-size: 22px;">${reg.etransfer_ref}</strong></li>
  </ol>
  <p>Package: ${s.packageLabel}</p>
  ${codeLine(redeemed)}
  ${sisterSite}`);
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
  <p>You registered for <strong>${s.locationName}</strong> (${s.dayLabel} · ${s.timeLabel})
  but we haven't seen your e-transfer yet, so your spot is still marked pending.</p>
  <ol>
    <li>Send an Interac e-Transfer of <strong>${formatTotalWithHst(reg.amount_cents)}</strong>
        (${formatSubtotalPlusHst(reg.amount_cents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.</li>
    <li>Put this code in the message field: <strong style="font-size: 22px;">${reg.etransfer_ref}</strong></li>
  </ol>
  <p>Already sent it? Then nothing is wrong - transfers can take a day to land, and
  we'll confirm as soon as it does. You can ignore this note.</p>
  <p>Changed your mind? No need to reply; the spot is released on its own.</p>
  ${sisterSite}`);
}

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

/** Sent when staff cancel a night people had already booked. */
export function sessionCancelledHtml(
  firstName: string,
  locationName: string,
  dateLabel: string,
  timeLabel: string
): string {
  return wrap(`
  <h2>Cancelled: ${esc(locationName)}, ${esc(dateLabel)}</h2>
  <p>Hi ${esc(firstName)} - we've had to cancel <strong>${esc(dateLabel)}</strong>
  (${esc(timeLabel)}) at ${esc(locationName)}. Sorry for the short notice.</p>
  <p>Your other nights are unaffected. Reply to this email and we'll sort out a
  replacement night or a refund, whichever you'd prefer.</p>`);
}

export interface VendorApplicationSummary {
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  website: string | null;
  description: string;
  serviceType: string;
  address: string;
  serviceArea: string;
  businessNumber: string | null;
}

export function vendorApplicationReceivedHtml(v: VendorApplicationSummary): string {
  return wrap(`
  <h2>Thanks, ${esc(v.contactName)} - we got your application</h2>
  <p>We've received the partner application for <strong>${esc(v.businessName)}</strong>.
  Someone from the club reviews these by hand, so give us a few days.</p>
  <p>Your sign-in is already set up with the password you chose. Once you're approved
  you can post to our Partners page from the partner portal.</p>`);
}

export function adminNewVendorApplicationHtml(v: VendorApplicationSummary): string {
  return wrap(`
  <h2>New partner application: ${esc(v.businessName)}</h2>
  <p><strong>${esc(v.serviceType)}</strong></p>
  <p><strong>${esc(v.contactName)}</strong><br/>
  ${esc(v.email)} · ${esc(v.phone)}${v.website ? `<br/>${esc(v.website)}` : ""}</p>
  <p>${esc(v.address)}<br/>
  Serves: ${esc(v.serviceArea)}<br/>
  Business number: ${v.businessNumber ? esc(v.businessNumber) : "<em>not given</em>"}</p>
  <p>${esc(v.description)}</p>
  <p>Approve or decline it under Vendors in the admin dashboard.</p>`);
}

export interface VolunteerSummary {
  name: string;
  email: string;
  phone: string;
  roles: string;
  availability: string;
  experience: string;
}

export function volunteerThanksHtml(v: VolunteerSummary): string {
  return wrap(`
  <h2>Thanks, ${esc(v.name)} - we got your offer to help</h2>
  <p>You told us you'd like to help with: <strong>${esc(v.roles)}</strong>.</p>
  <p>Our Volunteer Committee will be in touch to arrange a short call. Before you start
  we'll ask you to complete free Safe Sport Training and provide a Vulnerable Sector
  Check - we'll walk you through both.</p>`);
}

export function adminNewVolunteerHtml(v: VolunteerSummary): string {
  return wrap(`
  <h2>New volunteer: ${esc(v.name)}</h2>
  <p>${esc(v.email)} · ${esc(v.phone)}</p>
  <p><strong>Wants to help with:</strong> ${esc(v.roles)}</p>
  ${v.availability ? `<p><strong>Available:</strong> ${esc(v.availability)}</p>` : ""}
  ${v.experience ? `<p>${esc(v.experience)}</p>` : ""}
  <p>Work through it under Volunteers in the admin dashboard.</p>`);
}

export function vendorApprovedHtml(businessName: string, loginUrl: string): string {
  return wrap(`
  <h2>${esc(businessName)} is now a DARE to LOVE partner</h2>
  <p>Your partner account is approved. Sign in with the email and password you chose
  when you applied:</p>
  <p><a href="${loginUrl}" style="color: #e22b2b; font-weight: bold;">${loginUrl}</a></p>
  <p>Posts you submit show up on our public Partners page once the club approves them.</p>`);
}

export function adminNewRegistrationHtml(
  reg: Registration,
  s: SessionSummary,
  headcount: number,
  capacity: number
): string {
  return wrap(`
  <h2>New registration: ${s.locationName}</h2>
  <p><strong>${esc(reg.first_name)} ${esc(reg.last_name)}</strong> (${reg.age_bracket}, ${esc(reg.skill_level)})<br/>
  ${esc(reg.email)} · ${esc(reg.phone)}</p>
  <p>Package: ${s.packageLabel}, ${money(reg)}<br/>
  Payment: ${reg.payment_method}, <strong>${reg.status === "paid" ? "PAID" : "PENDING"}</strong>
  ${reg.etransfer_ref ? `(ref ${reg.etransfer_ref})` : ""}</p>
  <p>Headcount: <strong>${headcount} / ${capacity}</strong></p>`);
}

/* ------------------------------------------------------------------------- *
 * Recurring membership
 *
 * A charge that repeats needs a paper trail the member can find later, so each
 * turn of the subscription that changes what they will be billed gets its own
 * note. All three say where the opt-out lives, because the whole point of the
 * account page is that stopping does not require asking a person.
 * ------------------------------------------------------------------------- */

const accountLink = (site: string) =>
  `<p>Manage or stop your membership any time at
  <a href="${site}/account" style="color: #e22b2b; font-weight: bold;">${site}/account</a>.</p>`;

/** Sent once, when a membership first goes live. */
export function membershipStartedHtml(
  firstName: string,
  renewsOn: string | null,
  site: string
): string {
  return wrap(`
  <h2>You're a member${firstName ? `, ${esc(firstName)}` : ""}!</h2>
  <p>Your DARE to LOVE Sports Club membership is active. Thank you for backing
  community sport in Peel Region.</p>
  ${
    renewsOn
      ? `<p>It renews automatically on <strong>${esc(renewsOn)}</strong>, and we will
         charge the card you used. You can opt out any time before then and keep
         your membership until that date.</p>`
      : `<p>It renews automatically. You can opt out any time and keep your
         membership until the end of the period you have paid for.</p>`
  }
  ${accountLink(site)}`);
}

/** Sent when the member opts out. Confirms what they still have. */
export function membershipCancelledHtml(endsOn: string | null): string {
  return wrap(`
  <h2>Your membership will not renew</h2>
  <p>You've opted out, and <strong>you will not be charged again</strong>.</p>
  ${
    endsOn
      ? `<p>Your membership stays active until <strong>${esc(endsOn)}</strong> - you have
         paid through to then, so nothing changes before that date.</p>`
      : `<p>Your membership stays active until the end of the period you have already
         paid for.</p>`
  }
  <p>Changed your mind? You can turn it back on from your account page before it ends.</p>`);
}

/**
 * Sent when a renewal payment fails. Deliberately not written as a threat: the
 * usual cause is an expired card, the membership is still on while Stripe
 * retries, and the member has done nothing wrong.
 */
export function membershipPaymentFailedHtml(firstName: string, site: string): string {
  return wrap(`
  <h2>We couldn't take your membership payment${firstName ? `, ${esc(firstName)}` : ""}</h2>
  <p>Your card was declined when your membership last renewed. This is usually an
  expired or replaced card, and nothing has been cancelled - your membership is
  still active while we retry.</p>
  <p>Updating the card sorts it out. If you would rather stop instead, you can opt
  out on the same page and you will not be charged again.</p>
  ${accountLink(site)}`);
}

/**
 * The sub's own confirmation. They are doing somebody a favour at short notice
 * and have never been on the club's list before, so this carries the two things
 * they do not already know: where, and when.
 */
export function subConfirmationHtml({
  firstName,
  when,
  location,
  address,
  seatOf,
}: {
  firstName: string;
  when: string;
  location: string;
  address: string;
  /** The bundler whose seat they are covering. */
  seatOf: string;
}): string {
  return wrap(`
  <h2>You're on the list, ${esc(firstName)}</h2>
  <p>You're covering <strong>${esc(seatOf)}</strong>'s spot:</p>
  <p style="font-size: 22px; font-weight: bold;">${esc(when)}</p>
  <p><strong>${esc(location)}</strong><br>${esc(address)}</p>
  <p>Nothing to pay - the spot is already paid for. Just turn up. Bring indoor
  shoes with non-marking soles; we have paddles and balls if you need them.</p>
  <p>Cannot make it after all? Reply to this email and let us know, so the spot
  can go back to the person who gave it to you.</p>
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

/**
 * The consent request, for somebody the club has on a roster who never saw the
 * waiver.
 *
 * Mostly imported registrants: they paid the club in person or by transfer and
 * were entered from a spreadsheet, so nobody ever put the terms in front of
 * them. Media consent is mandatory, so this is not a formality - it is the
 * difference between being able to play and not.
 */
export function consentRequestHtml({
  firstName,
  location,
  link,
}: {
  firstName: string;
  location: string;
  link: string;
}): string {
  return wrap(`
  <h2>One thing left, ${esc(firstName)}</h2>
  <p>You are registered to play at <strong>${esc(location)}</strong>, but we do
  not have your waiver and media consent on file. Everyone who plays has to
  accept them, and it takes a minute:</p>
  <p><a href="${esc(link)}" style="font-size: 20px; font-weight: bold;">Read and accept</a></p>
  <p>If you have already done this, nothing is wrong - the link will simply tell
  you so.</p>
  ${sisterSite}`);
}

/** Told to the bundler, who asked somebody to cover and then heard nothing. */
export function subAppointedHtml({
  subName,
  when,
  location,
}: {
  subName: string;
  when: string;
  location: string;
}): string {
  return wrap(`
  <h2>Your spot is covered</h2>
  <p><strong>${esc(subName)}</strong> has taken your spot for
  <strong>${esc(when)}</strong> at ${esc(location)}, and given us their details.</p>
  <p>Nothing else for you to do. You'll show on the night's list with their name
  beside yours, the way it has always been written.</p>
  <p>If they can no longer come, open your account page and take them off the
  spot - then you can send a new link to somebody else.</p>
  ${sisterSite}`);
}

export interface ContactInquirySummary {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  /** What the site promises on the contact page, passed in so it is written once. */
  responseTime: string;
}

/**
 * The visitor's own copy, deliberately carrying none of what they typed.
 *
 * Nothing verifies that the address on the form belongs to the person filling
 * it in, and this email leaves the club's Resend-verified domain. Echoing the
 * submitted message back would turn a contact form into an open relay: anyone
 * could address 2000 characters of their own text to any inbox, signed by
 * daretolovesports.ca, and the club would wear the domain reputation for it.
 * The rate limit is a brake on volume, not a fix for that - it fails open by
 * design, and a whole gym shares one address.
 *
 * So the receipt confirms only facts the club chose: that a message arrived,
 * which topic was picked (a value from a fixed list, never free text), and
 * when to expect an answer. The club's own copy below carries the full text.
 */
export function contactReceivedHtml(c: ContactInquirySummary): string {
  return wrap(`
  <h2>Thanks, ${esc(c.name)} - we have your message</h2>
  <p>Your question about <strong>${esc(c.topic)}</strong> is with the club.</p>
  <p>We reply to everything within <strong>${esc(c.responseTime)}</strong>. If it is urgent,
  text the club at <strong>${CLUB_SMS}</strong> - that number receives text messages only.</p>
  <p>No need to send it again - a second copy just puts you further down the same list.</p>`);
}

/** The club's copy. Reply-to on the send is the club inbox, so the visitor's
 *  address is stated in the body where staff can see and copy it. */
export function adminNewContactHtml(c: ContactInquirySummary): string {
  return wrap(`
  <h2>New question: ${esc(c.topic)}</h2>
  <p><strong>${esc(c.name)}</strong><br/>
  ${esc(c.email)}${c.phone ? ` &middot; ${esc(c.phone)}` : ""}</p>
  <p style="margin-top: 16px; padding: 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    ${esc(c.message).replace(/\n/g, "<br/>")}
  </p>
  <p>Promised turnaround: ${esc(c.responseTime)}.</p>`);
}
