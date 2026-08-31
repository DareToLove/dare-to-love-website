import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { CLUB_EMAIL, CLUB_SMS, RESPONSE_TIME, SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = {
  title: `Message sent | ${SITE_NAME}`,
  description: `Your message reached the club. We reply within ${RESPONSE_TIME}.`,
  // Nothing here is useful to a searcher, and a page that thanks you for
  // something you did not do is a confusing search result. noindex rather than
  // a robots.txt Disallow, for the reason given in next.config.ts: that file is
  // public and a Disallow line is an advertisement. `follow` stays on so the
  // links out of here still pass through.
  robots: { index: false, follow: true },
};

/**
 * Where the contact form lands.
 *
 * It has one job beyond saying thank you: stop the second submission. People
 * who are not sure a form worked send it again, and again, and the club ends up
 * answering the same question three times. So it names the promise, says the
 * confirmation email is already on its way, and gives somewhere else to go.
 */
const NEXT_STEPS = [
  {
    href: "/pickleball",
    title: "Find a session",
    body: "Courts near you, with the nights and prices, while you wait to hear back.",
  },
  {
    href: "/pickleball/schedule",
    title: "See the schedule",
    body: "Every play date this season, by location.",
  },
  {
    href: "/faq",
    title: "Read the answers",
    body: "Registration, payment, refunds and skill levels - your question may already be there.",
  },
];

export default function ThankYouPage() {
  return (
    <>
      <section className="border-b-2 border-ink bg-night px-5 py-16 text-white sm:px-8 md:py-24">
        <div className="mx-auto max-w-4xl">
          <p className="eyebrow inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-4 py-2 text-sun">
            <Icon name="check" className="h-5 w-5" aria-hidden="true" />
            Message sent
          </p>
          <h1 className="mt-5 font-display text-4xl uppercase leading-[1.05] sm:text-5xl md:text-6xl">
            Thanks - we have your message
          </h1>
          <p className="mt-6 max-w-2xl text-xl leading-relaxed text-white/85">
            A copy is on its way to your inbox so you know it arrived. Someone from the club will
            reply within <strong className="text-sun">{RESPONSE_TIME}</strong>. There is no need to
            send it twice.
          </p>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <Button href="/pickleball" size="lg">
              Find a game <span aria-hidden="true">&rarr;</span>
            </Button>
            <Button href="/" variant="ghost" size="lg">
              Back to the home page
            </Button>
          </div>
        </div>
      </section>

      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="font-display text-3xl uppercase">While you wait</h2>
          <ul className="mt-8 grid gap-5 md:grid-cols-3">
            {NEXT_STEPS.map((step) => (
              <li key={step.href}>
                <Link
                  href={step.href}
                  className="flex h-full flex-col rounded-xl border-2 border-ink bg-white p-6 transition-colors hover:bg-brand-tint focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
                >
                  <span className="font-display text-2xl uppercase">{step.title}</span>
                  <span className="mt-2 text-lg text-body">{step.body}</span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-10 rounded-xl border-2 border-black bg-sun p-7">
            <h2 className="font-display text-2xl uppercase">Need an answer sooner?</h2>
            <p className="mt-4 text-lg">
              Text <strong>{CLUB_SMS}</strong> - that number receives text messages only - or email{" "}
              <a
                href={`mailto:${CLUB_EMAIL}`}
                className="font-bold underline decoration-2 underline-offset-4"
              >
                {CLUB_EMAIL}
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
