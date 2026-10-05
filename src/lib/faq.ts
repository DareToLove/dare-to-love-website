import { RESPONSE_TIME, type FaqEntry } from "./seo";

/**
 * The questions the club is actually asked, with answers that match what the
 * rest of the site does.
 *
 * These are load-bearing: they are rendered on the page *and* published as
 * FAQPage structured data, so a wrong answer here is a wrong answer Google
 * quotes. When a policy changes - the refund window, the payment methods, the
 * membership offer - change it here in the same commit.
 *
 * Sources for the answers, so a later reader can check them rather than guess:
 * refund wording is REFUND_POLICY_TEXT in src/lib/waiver.ts; payment methods
 * are the two paths in the registration action; the PKLball+ membership is
 * src/lib/pkl-membership.ts.
 */
export const FAQS: FaqEntry[] = [
  {
    question: "Do I need to be a member to play?",
    answer:
      "No. Anyone can register for a session, a drop-in night, or a full season. There is no separate club membership fee to pay first.",
  },
  {
    question: "I have never played pickleball. Am I going to be out of place?",
    answer:
      "No. Sessions are grouped by skill level, and beginners are expected - most of our players started with us. Paddles and balls are available to rent or buy - say so when you register or ask for a lesson. Wear indoor court shoes and bring water.",
  },
  {
    question: "How do I pay?",
    answer:
      "Two ways: by credit or debit card through Stripe at the end of registration, or by Interac e-transfer using the DTL reference code we send you. Both quote the same total, including HST.",
  },
  {
    question: "Why is there a card processing fee?",
    answer:
      "Card payments carry a processing fee, capped at 2.4% and shown before you pay. Paying by e-transfer avoids it. The fee is charged before HST because the fee itself is taxable.",
  },
  {
    question: "Can I get a refund if I cannot make it?",
    answer:
      "Refunds requested 15 or more days before a program starts carry a $15 administration fee; there are no refunds within 14 days of the start. You may find a substitute player, and they can pay you for the days you miss. Drop-in players who give 15 or more days' notice can move their night to another date or location instead.",
  },
  {
    question: "What if a night is cancelled?",
    answer:
      "Schools occasionally close a gym at short notice. We email everyone registered for that night as soon as we know. A school cancellation is not refunded for bundlers: most 2026-2027 bundles guarantee at least 24 game nights, unless the court's listing says otherwise. If a court falls short of its guaranteed nights, make-up nights included, the missing nights may be refunded pro rata.",
  },
  {
    question: "Can I register more than one person?",
    answer:
      "Yes. Complete one registration per player so each person's date of birth, skill level and waiver are recorded against the right name. You can pay for them from the same card.",
  },
  {
    question: "Do you run programs for kids?",
    answer:
      "Yes. Basketball is for grades 7 and up. Summer camp is for ages 4 to 13. Leadership camps and programs run for ages 12-14, 15-17, 18-25 and 26+ (post-graduate), and we also run leadership workshops for small business owners and corporate teams.",
  },
  {
    question: "Where do you play?",
    answer:
      "In school and community gyms across Mississauga, Brampton and Bolton. Every session on the site shows its venue, and each court card links straight to driving directions.",
  },
  {
    question: "How quickly do you reply to questions?",
    answer:
      `Within ${RESPONSE_TIME}. Email is best for anything with details; the club's number takes text messages only.`,
  },
];

/**
 * A short subset for a program page, where a full list would bury the
 * registration button. The page-level FAQ page publishes the structured data
 * for the whole set, so these repeat visibly without competing for the rich
 * result.
 */
export const TOP_FAQS: FaqEntry[] = FAQS.slice(0, 4);
