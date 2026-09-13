/**
 * The contact form. Pure validation and shaping; the send lives in the server
 * action at src/app/(public)/contact/actions.ts.
 *
 * Nothing here touches the database. A question from a visitor is not a record
 * the club needs to keep - it is an email to the club's inbox, where they
 * already answer everything else - so this path adds no table and needs no
 * migration to deploy.
 */

export const MESSAGE_MAX = 2000;
export const MESSAGE_MIN = 10;
export const NAME_MAX = 200;

/**
 * What the message is about. Kept as a fixed list so it can go in the email
 * subject line and be sorted on, and so a hand-crafted POST cannot put
 * arbitrary text there.
 */
export const INQUIRY_TOPICS = [
  "Registering for a program",
  "Pickleball sessions",
  "Basketball (FAITH over Fear)",
  "Payments or refunds",
  "Volunteering",
  "Partnership or sponsorship",
  "Something else",
] as const;

export type InquiryTopic = (typeof INQUIRY_TOPICS)[number];

export function isInquiryTopic(value: string): value is InquiryTopic {
  return (INQUIRY_TOPICS as readonly string[]).includes(value);
}

export interface ContactInquiryInput {
  name: string;
  email: string;
  /** Optional: plenty of people would rather be emailed back. */
  phone: string;
  topic: string;
  message: string;
}

export interface ContactInquiry {
  name: string;
  email: string;
  phone: string;
  topic: InquiryTopic;
  message: string;
}

/**
 * What the action hands back to the form: the problem to show, and everything
 * the visitor typed so it can go straight back into the fields. A validation
 * error must never cost someone a 2000-character message.
 */
export interface ContactFormState {
  error: string | null;
  values: ContactInquiryInput;
}

export function emptyContactFields(): ContactInquiryInput {
  return { name: "", email: "", phone: "", topic: "", message: "" };
}

/**
 * The state before anything is submitted. It lives here rather than beside the
 * action because a "use server" module may only export async functions - a
 * plain constant there is a build error, not a lint nit.
 */
export const initialContactState: ContactFormState = {
  error: null,
  values: emptyContactFields(),
};

/** Returns null when valid, otherwise a message written for the visitor. */
export function validateContactInquiry(i: ContactInquiryInput): string | null {
  if (!i.name.trim()) return "Please enter your name.";
  if (i.name.trim().length > NAME_MAX) return "Please shorten your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim()))
    return "Please enter a valid email address so we can reply.";
  // Optional, but a half-typed number is worse than none: it sends the club
  // chasing a wrong number instead of replying by email.
  if (i.phone.trim() && i.phone.replace(/\D/g, "").length < 10)
    return "That phone number looks incomplete. Leave it blank if you'd rather we emailed.";
  if (!isInquiryTopic(i.topic)) return "Please choose what your question is about.";
  if (i.message.trim().length < MESSAGE_MIN)
    return "Please tell us a little more so we can give you a useful answer.";
  if (i.message.trim().length > MESSAGE_MAX)
    return `Please keep your message under ${MESSAGE_MAX} characters.`;
  return null;
}

/**
 * Whether a message is form spam, as opposed to a question.
 *
 * The honeypot catches bots that fill every field. The ones that got through
 * on 2026-09-12 (TurboJot, "automates website form submissions across
 * millions of websites") fill only the visible ones, and every one of them is
 * a sales pitch with a link in it. Real questions to this club are about
 * registering, a night, a refund - from people who type a phone number, not
 * a URL. So a link in the message is the tell, and it costs nothing to check.
 *
 * Caught spam is dropped silently with the same thank-you page a real message
 * gets, so the bot has nothing to tune against. A person who genuinely pasted
 * a link is told nothing either - the price of the rule, and text is on the
 * page as the other way in.
 */
export function looksLikeFormSpam(message: string): boolean {
  return /https?:\/\/|www\.[a-z0-9-]+\.[a-z]{2,}/i.test(message);
}

/**
 * The validated, trimmed form. Call only after validateContactInquiry returned
 * null - the topic cast is sound exactly then, and not before.
 */
export function normalizeContactInquiry(i: ContactInquiryInput): ContactInquiry {
  return {
    name: i.name.trim(),
    email: i.email.trim().toLowerCase(),
    phone: i.phone.trim(),
    topic: i.topic as InquiryTopic,
    message: i.message.trim(),
  };
}
