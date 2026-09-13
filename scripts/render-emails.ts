/**
 * Renders every email the site can send, with sample data, into one review
 * document: docs/email-review.html.
 *
 * Written for the 2026-09-13 review, after a spam bot's contact-form
 * submission came back to the club as a "Website question" notice and read,
 * to the person receiving it, like the site had started advertising. Every
 * template below is the real function the site calls, given plausible sample
 * values, so what is on the page is what a member or the club actually gets.
 *
 * Two notices are built inline in their route handlers rather than in
 * src/lib/email/templates (the daily roster and the card-dispute alert); those
 * are reproduced here from the same markup and say so.
 *
 *   npx tsx scripts/render-emails.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Registration } from "../src/lib/db/types";
import { membershipOffer } from "../src/lib/pkl-membership";
import {
  confirmationHtml,
  etransferInstructionsHtml,
  paymentReminderHtml,
  sessionCancelledHtml,
  adminNewRegistrationHtml,
  vendorApplicationReceivedHtml,
  adminNewVendorApplicationHtml,
  vendorApprovedHtml,
  volunteerThanksHtml,
  adminNewVolunteerHtml,
  contactReceivedHtml,
  adminNewContactHtml,
  lessonRequestReceivedHtml,
  adminNewLessonRequestHtml,
  coachApplicationReceivedHtml,
  adminNewCoachApplicationHtml,
  membershipStartedHtml,
  membershipCancelledHtml,
  membershipPaymentFailedHtml,
  rewardGrantedHtml,
  birthdayHtml,
  blastHtml,
  newPlayerCodesHtml,
  subConfirmationHtml,
  consentRequestHtml,
  subAppointedHtml,
  type SessionSummary,
} from "../src/lib/email/templates";
import { playerCodeEmailHtml } from "../src/lib/email/player-code-template";
import { esc } from "../src/lib/email/html";

const FROM = "DARE to LOVE Sports <notify@daretolovesports.ca>";
const REPLY_TO = "daretolovesportsclub@yahoo.com";
const CLUB = "the club inbox (ADMIN_NOTIFY_EMAIL)";
const SITE = "https://daretolovesports.ca";

interface Entry {
  group: string;
  name: string;
  trigger: string;
  to: string;
  subject: string;
  source: string;
  /** Why the sample values are what they are, and what varies in real life. */
  values: string;
  html: string;
}

// --- shared sample data -----------------------------------------------------

const reg: Registration = {
  id: "r1",
  session_id: "s1",
  price_option_id: "p1",
  first_name: "Maria",
  last_name: "Santos",
  email: "maria.santos@example.com",
  phone: "905-555-0142",
  dob: "1968-03-14",
  age_bracket: "50-64",
  skill_level: "3.0",
  amount_cents: 22000,
  payment_method: "stripe",
  status: "paid",
  stripe_checkout_id: "cs_sample",
  etransfer_ref: null,
  heard_about: "A friend",
  city: "Mississauga",
  region: "ON",
  country: "Canada",
  postal_code: "",
  waiver_accepted_at: "2026-09-13 10:12:00",
  created_at: "2026-09-13 10:12:00",
};
const etransferReg: Registration = {
  ...reg,
  payment_method: "etransfer",
  status: "pending_payment",
  stripe_checkout_id: null,
  etransfer_ref: "DTL-7K2M9Q",
};
const pickleball: SessionSummary = {
  locationName: "St. Francis Xavier",
  programSlug: "pickleball",
  programName: "Pickleball",
  address: "50 Bristol Rd. W., Mississauga",
  entryNotes: "Enter front door",
  dayLabel: "Mondays",
  timeLabel: "6:15–8 pm",
  packageLabel: "Full season (Sep–May)",
};
const basketball: SessionSummary = {
  ...pickleball,
  locationName: "St. Veronica",
  programSlug: "basketball",
  programName: "FAITH over Fear Basketball",
  address: "680 Novo Star Dr., Mississauga",
  dayLabel: "Thursdays",
  packageLabel: "Full season (Sep–May)",
};
// Membership terms come from configuration on both sites; `{}` renders the
// defaults exactly as the templates' own tests do.
const offer = membershipOffer(reg.email, reg.created_at, {});

const entries: Entry[] = [
  // --- registration & payment --------------------------------------------
  {
    group: "Registration and payment",
    name: "Registration confirmed (card)",
    trigger: "A registration is saved and paid by card, or marked paid by staff.",
    to: "the registrant",
    subject: "You're registered: St. Francis Xavier",
    source: "src/lib/email/templates/registration.ts · confirmationHtml",
    values:
      "Package, price and court come from the booking. The PKLball+ membership block appears on every paid registration; its dates come from DTL_MEMBERSHIP_* settings. The 'what to bring' line changes by sport - see the basketball version below.",
    html: confirmationHtml(reg, pickleball, null, offer),
  },
  {
    group: "Registration and payment",
    name: "Registration confirmed (basketball, with a drop-in code used)",
    trigger: "Same as above, for a basketball court, when a drop-in code paid for a night.",
    to: "the registrant",
    subject: "You're registered: St. Veronica",
    source: "src/lib/email/templates/registration.ts · confirmationHtml",
    values:
      "No paddle line and no PKLball+ court note for basketball (2026-09-12 change). The code line shows only when one was redeemed. Whether basketball registrants should still get the PKLball+ membership block is an open question for Lillian.",
    html: confirmationHtml(
      { ...reg, amount_cents: 1000 },
      { ...basketball, packageLabel: "Drop-in" },
      { code: "BDAY-7Q2X", nightsFree: 1 },
      offer
    ),
  },
  {
    group: "Registration and payment",
    name: "E-transfer instructions",
    trigger: "A registration is saved with Interac e-transfer as the payment method.",
    to: "the registrant",
    subject: "Almost done: send your e-transfer (DTL-7K2M9Q)",
    source: "src/lib/email/templates/registration.ts · etransferInstructionsHtml",
    values:
      "The DTL-XXXXXX code is generated per registration and is what the office matches the transfer against. The amount is the package plus HST. The PKLball+ note appears for pickleball only.",
    html: etransferInstructionsHtml(etransferReg, pickleball),
  },
  {
    group: "Registration and payment",
    name: "E-transfer reminder",
    trigger: "About a day after an e-transfer registration that is still unpaid. Sent once, by the daily cron.",
    to: "the registrant",
    subject: "Still want your spot? (DTL-7K2M9Q)",
    source: "src/lib/email/templates/registration.ts · paymentReminderHtml (src/lib/reminders-sweep.ts)",
    values: "Same code and amount as the instructions email. No second reminder is ever sent.",
    html: paymentReminderHtml(etransferReg, pickleball),
  },
  {
    group: "Registration and payment",
    name: "New registration (to the club)",
    trigger: "Every new registration, unless staff added it themselves.",
    to: CLUB,
    subject: "New registration: St. Francis Xavier (Maria Santos)",
    source: "src/lib/email/templates/registration.ts · adminNewRegistrationHtml",
    values: "Headcount and capacity are the court's live numbers at the moment of booking.",
    html: adminNewRegistrationHtml(reg, pickleball, 18, 30),
  },

  // --- nights ------------------------------------------------------------
  {
    group: "Nights, cancellations and subs",
    name: "Night cancelled",
    trigger: "Staff cancel a night in the admin calendar with 'Email the registered players' ticked.",
    to: "every player booked on that night",
    subject: "Cancelled: St. Francis Xavier, Monday, October 12, 2026",
    source: "src/lib/email/templates/registration.ts · sessionCancelledHtml",
    values: "The reason is whatever staff typed in the 'Why is it off?' box, and is left out when blank.",
    html: sessionCancelledHtml("Maria", "St. Francis Xavier", "Monday, October 12, 2026", "6:15–8 pm", "Thanksgiving - the school is closed"),
  },
  {
    group: "Nights, cancellations and subs",
    name: "Rest of season cancelled",
    trigger: "Staff cancel 'this night and every night after it' - one email per player, not one per night.",
    to: "every player booked on any of those nights, once",
    subject: "Cancelled: St. Augustine, from Friday, September 25, 2026",
    source: "src/lib/email/templates/registration.ts · sessionCancelledHtml (restOfSeason)",
    values: "The closing line offers a move or a refund of what is left, instead of 'your other nights are unaffected'.",
    html: sessionCancelledHtml("Maria", "St. Augustine", "Friday, September 25, 2026", "8:15–10 pm", "Gym repairs - expected start date Jan. 8, 2027", true),
  },
  {
    group: "Nights, cancellations and subs",
    name: "Sub confirmed",
    trigger: "Someone accepts a bundler's sub invitation and fills in the sub form.",
    to: "the sub",
    subject: "You're playing Monday, October 19, 2026 at St. Francis Xavier",
    source: "src/lib/email/templates/attendance.ts · subConfirmationHtml",
    values: "The seat belongs to the bundler named; nothing is charged.",
    html: subConfirmationHtml({
      firstName: "Dev",
      when: "Monday, October 19, 2026 · 6:15–8 pm",
      location: "St. Francis Xavier",
      address: "50 Bristol Rd. W., Mississauga",
      seatOf: "Maria Santos",
    }),
  },
  {
    group: "Nights, cancellations and subs",
    name: "Sub appointed (to the bundler)",
    trigger: "Same moment as above.",
    to: "the bundler whose seat is covered",
    subject: "Dev Patel is taking your spot on Monday, October 19, 2026",
    source: "src/lib/email/templates/attendance.ts · subAppointedHtml",
    values: "Confirms to the season holder who is using their seat that night.",
    html: subAppointedHtml({ subName: "Dev Patel", when: "Monday, October 19, 2026 · 6:15–8 pm", location: "St. Francis Xavier" }),
  },
  {
    group: "Nights, cancellations and subs",
    name: "Consent request",
    trigger: "Staff click 'Request consent' on a registration whose waiver is missing.",
    to: "the registrant (or parent)",
    subject: "Please sign the DARE to LOVE waiver",
    source: "src/lib/email/templates/attendance.ts · consentRequestHtml",
    values: "The link is a one-time signed URL to the consent page.",
    html: consentRequestHtml({ firstName: "Maria", location: "St. Francis Xavier", link: `${SITE}/consent/sample-token` }),
  },

  // --- forms -------------------------------------------------------------
  {
    group: "Public forms",
    name: "Contact form - receipt",
    trigger: "Anyone submits /contact.",
    to: "the sender",
    subject: "We got your message - DARE to LOVE Sports Club",
    source: "src/lib/email/templates/applications.ts · contactReceivedHtml",
    values:
      "Deliberately repeats none of the message: the address was typed by a stranger, so the receipt confirms only that something arrived, which topic (from a fixed list), and when to expect a reply.",
    html: contactReceivedHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", topic: "Registering for a program", message: "Is Lorne Park full on Tuesdays?", responseTime: "1-2 business days" }),
  },
  {
    group: "Public forms",
    name: "Contact form - to the club",
    trigger: "Same submission. This is the email Lillian forwarded on 2026-09-12: a bot had filled in the form.",
    to: CLUB,
    subject: "Website question (Registering for a program): Maria Santos",
    source: "src/lib/email/templates/applications.ts · adminNewContactHtml",
    values:
      "Name, email, phone and message are exactly what the visitor typed - the site adds only the frame. Messages containing a link are now dropped before this is sent.",
    html: adminNewContactHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", topic: "Registering for a program", message: "Is Lorne Park full on Tuesdays? I registered on Sept 2 and have not heard back.", responseTime: "1-2 business days" }),
  },
  {
    group: "Public forms",
    name: "Lesson request - receipt",
    trigger: "Anyone submits the form on /lessons.",
    to: "the sender",
    subject: "We got your lesson request - DARE to LOVE Sports Club",
    source: "src/lib/email/templates/applications.ts · lessonRequestReceivedHtml",
    values: "New on 2026-09-12; before that nothing was sent. Names the lesson option chosen; the club arranges the rest by phone.",
    html: lessonRequestReceivedHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", lesson: "Group of 8, six lessons", notes: "" }),
  },
  {
    group: "Public forms",
    name: "Lesson request - to the club",
    trigger: "Same submission.",
    to: CLUB,
    subject: "Lesson request: Maria Santos",
    source: "src/lib/email/templates/applications.ts · adminNewLessonRequestHtml",
    values: "Notes are the visitor's words; a coach picked on /coaches is named on the first line of the notes.",
    html: adminNewLessonRequestHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", lesson: "Free intro lesson", notes: "Coach requested: Ahmed Shehata\nTuesdays or Thursdays after 7 pm." }),
  },
  {
    group: "Public forms",
    name: "Free first night - codes",
    trigger: "A newcomer submits /free-drop-in and is not already in the registrations database.",
    to: "the sender",
    subject: "Your free first night - DARE to LOVE Sports Club",
    source: "src/lib/email/templates/community.ts · newPlayerCodesHtml",
    values: "One code per court chosen (max 3), each single-use and good only at that court. Expiry is the date staff set in dtl_settings (new_player_code_expires_at) or 60 days.",
    html: newPlayerCodesHtml("Maria", [
      { code: "NEW-K7P2QW", location_name: "Lorne Park", time_label: "Tuesdays 6–8 pm", register_url: `${SITE}/register/104`, expires_at: "2026-11-12" },
      { code: "NEW-M3RT8Z", location_name: "Ruth Thompson", time_label: "Tuesdays 6:15–8 pm", register_url: `${SITE}/register/105`, expires_at: "2026-11-12" },
    ]),
  },
  {
    group: "Public forms",
    name: "Volunteer - thanks",
    trigger: "Anyone submits /volunteer.",
    to: "the sender",
    subject: "Thanks for offering to help at DARE to LOVE",
    source: "src/lib/email/templates/applications.ts · volunteerThanksHtml",
    values: "Repeats the roles they ticked.",
    html: volunteerThanksHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", roles: "Court set-up, Welcome desk", availability: "Monday evenings", experience: "Ran the sign-in table at my church league." }),
  },
  {
    group: "Public forms",
    name: "Volunteer - to the club",
    trigger: "Same submission.",
    to: CLUB,
    subject: "Volunteer application: Maria Santos",
    source: "src/lib/email/templates/applications.ts · adminNewVolunteerHtml",
    values: "Everything the visitor typed.",
    html: adminNewVolunteerHtml({ name: "Maria Santos", email: "maria.santos@example.com", phone: "905-555-0142", roles: "Court set-up, Welcome desk", availability: "Monday evenings", experience: "Ran the sign-in table at my church league." }),
  },
  {
    group: "Public forms",
    name: "Partner application - receipt",
    trigger: "A business submits /partners/join.",
    to: "the applicant",
    subject: "We got your DARE to LOVE partner application",
    source: "src/lib/email/templates/applications.ts · vendorApplicationReceivedHtml",
    values: "",
    html: vendorApplicationReceivedHtml({ businessName: "Peel Physio", contactName: "Jordan Lee", email: "jordan@example.com", phone: "905-555-0199", website: "https://example.com", description: "Sports physiotherapy clinic.", serviceType: "Health", address: "1 Main St., Brampton", serviceArea: "Peel Region", businessNumber: null }),
  },
  {
    group: "Public forms",
    name: "Partner application - to the club",
    trigger: "Same submission.",
    to: CLUB,
    subject: "Partner application: Peel Physio",
    source: "src/lib/email/templates/applications.ts · adminNewVendorApplicationHtml",
    values: "",
    html: adminNewVendorApplicationHtml({ businessName: "Peel Physio", contactName: "Jordan Lee", email: "jordan@example.com", phone: "905-555-0199", website: "https://example.com", description: "Sports physiotherapy clinic.", serviceType: "Health", address: "1 Main St., Brampton", serviceArea: "Peel Region", businessNumber: null }),
  },
  {
    group: "Public forms",
    name: "Partner approved",
    trigger: "Staff approve a partner on /admin/vendors.",
    to: "the partner",
    subject: "You're approved as a DARE to LOVE partner",
    source: "src/lib/email/templates/applications.ts · vendorApprovedHtml",
    values: "",
    html: vendorApprovedHtml("Peel Physio", `${SITE}/vendor/login`),
  },
  {
    group: "Public forms",
    name: "Coach application - receipt",
    trigger: "A coach submits /coaches/apply.",
    to: "the coach",
    subject: "We have your coach application - DARE to LOVE Sports Club",
    source: "src/lib/email/templates/applications.ts · coachApplicationReceivedHtml",
    values: "New on 2026-09-13.",
    html: coachApplicationReceivedHtml("Ahmed"),
  },
  {
    group: "Public forms",
    name: "Coach application - to the club",
    trigger: "Same submission.",
    to: CLUB,
    subject: "Coach application: Ahmed Shehata",
    source: "src/lib/email/templates/applications.ts · adminNewCoachApplicationHtml",
    values: "",
    html: adminNewCoachApplicationHtml({ name: "Ahmed Shehata", email: "ahmed@example.com", phone: "647-555-0111", credentials: "Pickleball Canada Level 1", levels: "beginners to 3.5", availability: "St. Julia Wednesdays 7-8 pm" }),
  },

  // --- membership & community -------------------------------------------
  {
    group: "Membership, rewards and greetings",
    name: "Membership started",
    trigger: "Stripe confirms the first membership payment.",
    to: "the member",
    subject: "Your DARE to LOVE membership is active",
    source: "src/lib/email/templates/membership.ts · membershipStartedHtml",
    values: "Renewal date comes from Stripe.",
    html: membershipStartedHtml("Maria", "2027-09-13", SITE),
  },
  {
    group: "Membership, rewards and greetings",
    name: "Membership payment failed",
    trigger: "Stripe reports a failed renewal charge.",
    to: "the member",
    subject: "Your DARE to LOVE membership payment didn't go through",
    source: "src/lib/email/templates/membership.ts · membershipPaymentFailedHtml",
    values: "",
    html: membershipPaymentFailedHtml("Maria", SITE),
  },
  {
    group: "Membership, rewards and greetings",
    name: "Membership will not renew",
    trigger: "A member cancels from their account page.",
    to: "the member",
    subject: "Your DARE to LOVE membership will not renew",
    source: "src/lib/email/templates/membership.ts · membershipCancelledHtml",
    values: "",
    html: membershipCancelledHtml("2027-09-13"),
  },
  {
    group: "Membership, rewards and greetings",
    name: "PKLball+ reward",
    trigger: "PKLball+ grants a reward and calls this site's /api/rewards/grant with a signed request.",
    to: "the member",
    subject: "Your PKLball+ reward: Free drop-in night",
    source: "src/lib/email/templates/community.ts · rewardGrantedHtml",
    values: "Code and expiry are generated here; the reward label comes from PKLball+.",
    html: rewardGrantedHtml("Maria", "PKL-4H8N", "Free drop-in night", "2026-12-31"),
  },
  {
    group: "Membership, rewards and greetings",
    name: "Birthday",
    trigger: "Daily cron, on a member's birthday, once a year - members with a date of birth on file only.",
    to: "the member",
    subject: "Happy birthday, Maria! Here's a free drop-in night",
    source: "src/lib/email/templates/community.ts · birthdayHtml",
    values: "The BDAY- code is one free night, tied to that email, expiring in 30 days.",
    html: birthdayHtml("Maria", "BDAY-7Q2X", "Tuesday, October 13, 2026"),
  },
  {
    group: "Membership, rewards and greetings",
    name: "Club announcement (blast)",
    trigger: "Staff send from /admin/email. Goes only to addresses that have not unsubscribed.",
    to: "every opted-in member",
    subject: "(whatever staff type)",
    source: "src/lib/email/templates/community.ts · blastHtml",
    values: "Body is staff's plain text, paragraphed; the footer carries the CASL identity and an unsubscribe link.",
    html: blastHtml({ firstName: "Maria", body: "Dink & Dash is back on Monday November 16 at St. Francis Xavier.\n\nDoors at 6. Bring a friend.", unsubscribeUrl: `${SITE}/unsubscribe?t=sample` }),
  },

  // --- sign-in -----------------------------------------------------------
  {
    group: "Sign-in",
    name: "Member sign-in code",
    trigger: "A player asks for a code on /account/login.",
    to: "the address typed",
    subject: "Your DARE to LOVE sign-in code",
    source: "src/lib/email/player-code-template.ts · playerCodeEmailHtml",
    values: "Six digits, from Supabase, valid for a few minutes.",
    html: playerCodeEmailHtml("482913", SITE),
  },

  // --- staff-only, built inline ------------------------------------------
  {
    group: "Staff notices built in their routes",
    name: "Daily rosters",
    trigger: "Cron, every morning, for that day's courts.",
    to: CLUB,
    subject: "Rosters for Monday, September 14, 2026",
    source: "src/app/api/cron/daily-roster/route.ts (inline markup, reproduced here)",
    values: "Phone and emergency contact are included on purpose: the coach on site has this open and nothing else.",
    html: `
  <div style="font-family: Arial, sans-serif; font-size: 18px; color: #141414;">
    <h1 style="color:#e22b2b;">Today's rosters: Monday, September 14, 2026</h1>
      <h2 style="margin-top:24px;">St. Francis Xavier, 6:15–8 pm</h2>
      <p><strong>2 / 30</strong> · Coach: <strong>none assigned</strong></p>
      <table border="1" cellspacing="0" style="border-collapse:collapse;font-size:16px;">
        <tr><th style="padding:4px 8px;">Player</th><th style="padding:4px 8px;">Skill</th><th style="padding:4px 8px;">Paid</th><th style="padding:4px 8px;">Phone</th><th style="padding:4px 8px;">In an emergency, call</th></tr>
        <tr><td style="padding:4px 8px;">Maria Santos</td><td style="padding:4px 8px;">3.0</td><td style="padding:4px 8px;">Paid</td><td style="padding:4px 8px;">905-555-0142</td><td style="padding:4px 8px;">Luis Santos 905-555-0143</td></tr>
        <tr><td style="padding:4px 8px;">Dev Patel<br><span style="font-size:14px;">sub for Maria Santos</span></td><td style="padding:4px 8px;">3.5</td><td style="padding:4px 8px;">Pending (etransfer)</td><td style="padding:4px 8px;">647-555-0100</td><td style="padding:4px 8px;"><span style="color:#767676;">Not on file</span></td></tr>
      </table>
  </div>`,
  },
  {
    group: "Staff notices built in their routes",
    name: "Card payment disputed",
    trigger: "Stripe reports a chargeback.",
    to: CLUB,
    subject: "Card payment disputed: Maria Santos (maria.santos@example.com)",
    source: "src/app/api/stripe/webhook/route.ts (inline markup, reproduced here)",
    values: "",
    html: `<p>A card payment has been disputed with the bank.</p>
     <p><strong>Maria Santos (maria.santos@example.com)</strong> - $248.60, reason: fraudulent.</p>
     <p>The registration has been left as it is. Respond in the Stripe dashboard
     before the evidence deadline, then cancel the registration by hand if the
     dispute is lost.</p>`,
  },
];

// --- the document ------------------------------------------------------------

const groups = [...new Set(entries.map((e) => e.group))];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const nav = groups
  .map(
    (g) => `<li><span class="nav-group">${esc(g)}</span><ol>${entries
      .filter((e) => e.group === g)
      .map((e) => `<li><a href="#${slug(e.name)}">${esc(e.name)}</a></li>`)
      .join("")}</ol></li>`
  )
  .join("");

const sections = groups
  .map((g) => {
    const cards = entries
      .filter((e) => e.group === g)
      .map(
        (e, i) => `
<article class="email" id="${slug(e.name)}">
  <header>
    <p class="eyebrow">${esc(g)} · ${i + 1} of ${entries.filter((x) => x.group === g).length}</p>
    <h3>${esc(e.name)}</h3>
    <dl class="meta">
      <dt>When</dt><dd>${esc(e.trigger)}</dd>
      <dt>From</dt><dd><code>${esc(FROM)}</code> · replies go to <code>${esc(REPLY_TO)}</code></dd>
      <dt>To</dt><dd>${esc(e.to)}</dd>
      <dt>Subject</dt><dd><code>${esc(e.subject)}</code></dd>
      <dt>Code</dt><dd><code>${esc(e.source)}</code></dd>
      ${e.values ? `<dt>Notes</dt><dd>${esc(e.values)}</dd>` : ""}
    </dl>
  </header>
  <div class="envelope">${e.html}</div>
  <label class="reviewed"><input type="checkbox" id="ok-${slug(e.name)}"> Reviewed</label>
</article>`
      )
      .join("");
    return `<section class="group" id="${slug(g)}"><h2>${esc(g)}</h2>${cards}</section>`;
  })
  .join("");

const page = `<title>DTL Email Review</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Montserrat:wght@400;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
  :root {
    --paper: #f7f4ec; --ink: #1b2a5e; --text: #24232b; --muted: #6e6a66;
    --brand: #c70039; --sun: #e6b84f; --line: #d9d3c4; --white: #ffffff; --tint: #fae3ea;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --paper: #131a30; --ink: #cfd7f5; --text: #ece7db; --muted: #a9a49b;
      --line: #2b3557; --white: #ffffff; --tint: #3a1a27;
    }
  }
  :root[data-theme="dark"] {
    --paper: #131a30; --ink: #cfd7f5; --text: #ece7db; --muted: #a9a49b;
    --line: #2b3557; --white: #ffffff; --tint: #3a1a27;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--text); font-family: Montserrat, Arial, sans-serif; font-size: 16px; line-height: 1.5; padding-block: 0 4rem; padding-inline: 16px; }
  h1, h2, h3 { font-family: "Archivo Black", Impact, sans-serif; text-transform: uppercase; color: var(--ink); text-wrap: balance; letter-spacing: 0.01em; font-weight: 400; }
  h1 { font-size: clamp(1.8rem, 4vw, 2.6rem); margin: 0; }
  h2 { font-size: 1.35rem; margin: 3rem 0 1rem; padding-top: 1rem; border-top: 3px solid var(--ink); }
  h3 { font-size: 1.15rem; margin: 0.2rem 0 0.8rem; }
  code { font-family: "IBM Plex Mono", Consolas, monospace; font-size: 0.9em; }
  .top { max-width: 68rem; margin: 0 auto; padding-block: 2.5rem 1.5rem; border-bottom: 3px solid var(--ink); }
  .top p { max-width: 65ch; margin: 0.6rem 0 0; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem 2rem; margin-top: 1.5rem; }
  .facts div { padding-top: 0.4rem; border-top: 1px solid var(--line); }
  .facts b { display: block; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .layout { max-width: 68rem; margin: 0 auto; display: grid; grid-template-columns: 16rem 1fr; gap: 2.5rem; align-items: start; }
  nav { position: sticky; top: 1rem; font-size: 0.9rem; }
  nav > ol, nav ol ol { list-style: none; margin: 0; padding: 0; }
  nav ol ol { margin: 0.3rem 0 1rem; border-left: 2px solid var(--line); }
  nav ol ol li a { display: block; padding: 0.2rem 0 0.2rem 0.7rem; color: var(--text); text-decoration: none; }
  nav ol ol li a:hover, nav ol ol li a:focus-visible { color: var(--brand); outline: none; text-decoration: underline; }
  .nav-group { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); font-weight: 700; }
  .email { margin: 0 0 2.5rem; }
  .eyebrow { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--brand); font-weight: 700; margin: 0; }
  .meta { display: grid; grid-template-columns: 6rem 1fr; gap: 0.3rem 1rem; margin: 0 0 1rem; font-size: 0.92rem; }
  .meta dt { font-weight: 700; color: var(--muted); }
  .meta dd { margin: 0; }
  .envelope { background: var(--white); color: #141414; border: 2px solid var(--ink); border-radius: 12px; padding: 1.25rem 1.5rem; overflow-x: auto; box-shadow: 0 6px 0 var(--line); }
  .envelope a { color: #c70039; }
  .reviewed { display: inline-flex; align-items: center; gap: 0.5rem; margin-top: 0.7rem; font-size: 0.9rem; color: var(--muted); }
  .reviewed input { width: 1.1rem; height: 1.1rem; accent-color: var(--brand); }
  @media (max-width: 800px) { .layout { grid-template-columns: 1fr; } nav { position: static; } .meta { grid-template-columns: 1fr; gap: 0 } .meta dt { margin-top: 0.4rem } }
  @media print { nav, .reviewed { display: none; } .email { break-inside: avoid; } body { background: #fff; color: #000; } }
</style>
<header class="top">
  <p class="eyebrow">DARE to LOVE Sports Club · website</p>
  <h1>Every email the site sends</h1>
  <p>Rendered from the live templates with sample data on ${new Date().toISOString().slice(0, 10)}. What is shown is what a member or the club receives; only the names, dates and codes are invented. ${entries.length} emails in ${groups.length} groups.</p>
  <div class="facts">
    <div><b>Sender</b><code>${esc(FROM)}</code></div>
    <div><b>Replies go to</b><code>${esc(REPLY_TO)}</code></div>
    <div><b>Club notices go to</b>ADMIN_NOTIFY_EMAIL (set in Vercel)</div>
    <div><b>Sends via</b>Resend, from the verified daretolovesports.ca domain</div>
  </div>
</header>
<div class="layout">
  <nav aria-label="Emails"><ol>${nav}</ol></nav>
  <main>${sections}</main>
</div>`;

const out = resolve(process.cwd(), "docs/email-review.html");
mkdirSync(resolve(process.cwd(), "docs"), { recursive: true });
writeFileSync(out, page, "utf8");
console.log(`wrote ${out}: ${entries.length} emails`);
