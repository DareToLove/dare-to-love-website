import type { Registration } from "@/lib/db/types";
import { formatPriceForMethod, formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";

export interface SessionSummary {
  locationName: string;
  address: string;
  entryNotes: string;
  dayLabel: string;
  timeLabel: string;
  packageLabel: string;
}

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

/** PKLball+ is the club's sister booking site, sharing courts and spots with this one. */
const sisterSite = `
  <p style="margin-top: 24px; padding: 12px 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    <strong>Also on PKLball+.</strong> You can book these same courts on our sister site,
    <a href="https://pklballplus.com" style="color: #e22b2b; font-weight: bold;">pklballplus.com</a>.
  </p>`;

/** Escapes text typed by the public before it goes into an email body. */
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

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

export function confirmationHtml(
  reg: Registration,
  s: SessionSummary,
  redeemed: RedeemedCode | null = null
): string {
  return wrap(`
  <h2>You're registered, ${esc(reg.first_name)}!</h2>
  <p><strong>${s.locationName}</strong><br/>
  ${s.dayLabel} · ${s.timeLabel}<br/>
  ${s.address}${s.entryNotes ? `<br/>${s.entryNotes}` : ""}</p>
  <p>Package: <strong>${s.packageLabel}</strong>, ${money(reg)}</p>
  ${codeLine(redeemed)}
  <p><strong>What to bring:</strong> indoor court shoes, water, and a paddle if you have one
  (we have loaners).</p>
  ${sisterSite}`);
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
