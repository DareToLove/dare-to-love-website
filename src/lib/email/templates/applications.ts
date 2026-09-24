import { CLUB_SMS } from "@/lib/seo";
import { esc } from "../html";
import { wrap } from "../layout";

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

// The recipient has not proved email ownership. Never reflect submitted names,
// business names or links into these receipts: mail clients can auto-link even
// escaped plain text, letting a bot send its own pitch from the club's domain.
export function vendorApplicationReceivedHtml(): string {
  return wrap(`
  <h2>We got your partner application</h2>
  <p>We've received a partner application using this email address.
  Someone from the club reviews these by hand, so give us a few days.</p>
  <p>Your sign-in is already set up with the password you chose. Once you're approved
  you can post to our Partners page from the partner portal.</p>
  <p>If you did not apply, ignore this email or contact the club.</p>`);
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

export function vendorApprovedHtml(businessName: string, loginUrl: string): string {
  return wrap(`
  <h2>${esc(businessName)} is now a DARE to LOVE partner</h2>
  <p>Your partner account is approved. Sign in with the email and password you chose
  when you applied:</p>
  <p><a href="${loginUrl}" style="color: #e22b2b; font-weight: bold;">${loginUrl}</a></p>
  <p>Posts you submit show up on our public Partners page once the club approves them.</p>`);
}

export interface VolunteerSummary {
  name: string;
  email: string;
  phone: string;
  roles: string;
  availability: string;
  experience: string;
}

export function volunteerThanksHtml(): string {
  return wrap(`
  <h2>Thanks - we got your offer to help</h2>
  <p>Our Volunteer Committee will be in touch to arrange a short call. Before you start
  we'll ask you to complete free Safe Sport Training and provide a Vulnerable Sector
  Check - we'll walk you through both.</p>
  <p>If you did not volunteer, ignore this email.</p>`);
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
  <h2>Thanks - we have your message</h2>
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

export interface LessonRequestSummary {
  name: string;
  email: string;
  phone: string;
  /** The option's label, from the fixed list - never free text. */
  lesson: string;
  notes: string;
}

/**
 * A lesson request used to go into the admin list and nowhere else: the person
 * asking heard nothing, and staff who live in the club inbox never saw it.
 * Same two-email shape as the contact form, for the same reasons written on
 * contactReceivedHtml - the receipt carries none of the free text.
 */
export function lessonRequestReceivedHtml(r: LessonRequestSummary): string {
  return wrap(`
  <h2>Thanks - we have your lesson request</h2>
  <p>You asked about <strong>${esc(r.lesson)}</strong>. The club arranges the date, the court
  and the coach by phone, so expect a call or a text at the number you gave.</p>
  <p>If you do not hear from us within a few days, text the club at <strong>${CLUB_SMS}</strong>
  - that number receives text messages only.</p>`);
}

export function adminNewLessonRequestHtml(r: LessonRequestSummary): string {
  return wrap(`
  <h2>Lesson request: ${esc(r.lesson)}</h2>
  <p><strong>${esc(r.name)}</strong><br/>
  ${esc(r.email)}${r.phone ? ` &middot; ${esc(r.phone)}` : ""}</p>
  ${
    r.notes
      ? `<p style="margin-top: 16px; padding: 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    ${esc(r.notes).replace(/\n/g, "<br/>")}
  </p>`
      : ""
  }
  <p>Every request is listed at /admin/lessons.</p>`);
}

export function coachApplicationReceivedHtml(): string {
  return wrap(`
  <h2>Thanks - we have your coach profile</h2>
  <p>The club reads every application. Once yours is approved it appears on the coaches
  page exactly as you wrote it, and players book you through the club.</p>
  <p>Questions in the meantime? Text <strong>${CLUB_SMS}</strong>.</p>`);
}

export function adminNewCoachApplicationHtml(c: {
  name: string;
  email: string;
  phone: string;
  credentials: string;
  levels: string;
  availability: string;
}): string {
  return wrap(`
  <h2>Coach application: ${esc(c.name)}</h2>
  <p>${esc(c.email)}${c.phone ? ` &middot; ${esc(c.phone)}` : ""}</p>
  ${c.credentials ? `<p><strong>Credentials:</strong> ${esc(c.credentials)}</p>` : ""}
  ${c.levels ? `<p><strong>Levels:</strong> ${esc(c.levels)}</p>` : ""}
  ${c.availability ? `<p><strong>Availability:</strong> ${esc(c.availability)}</p>` : ""}
  <p>Review and approve at /admin/coaches - tick "Show on the public coaches page".</p>`);
}
