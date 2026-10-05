import Link from "next/link";
import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/Button";
import { CLUB_EMAIL, CLUB_SMS, RESPONSE_TIME } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Page not found | DARE to LOVE Sports Club",
  // Next already sends noindex with the 404 status; this makes the intent
  // plain to anything reading the markup rather than the status line.
  robots: { index: false, follow: true },
};

/**
 * The 404 anyone reaches from a stale link.
 *
 * It renders the header and footer itself rather than inheriting them: this
 * file sits at the app root, above the (public) group, because it also answers
 * for URLs that match no route at all - including ones under /admin. Losing
 * the club's own navigation on the one page whose entire job is to send a lost
 * visitor somewhere useful would defeat the point.
 *
 * The links are the routes that are actually on. Summer camp, the partner
 * pages and the Lock It In offer all answer notFound() themselves right now,
 * so pointing at them from here would send someone from one 404 to another.
 */
const DESTINATIONS = [
  { href: "/pickleball", title: "Pickleball", body: "Find a court, a night, and an open spot near you." },
  { href: "/pickleball/schedule", title: "The schedule", body: "Every play date this season, by location." },
  { href: "/basketball", title: "FAITH over Fear", body: "Basketball for grades 7 and up." },
  { href: "/faq", title: "Common questions", body: "Payment, refunds, skill levels, and what to bring." },
  { href: "/who-we-are", title: "Our story", body: "Who runs the club, and why, since 1999." },
  { href: "/contact", title: "Contact us", body: `Ask a question. We reply within ${RESPONSE_TIME}.` },
];

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <section className="border-b-2 border-ink bg-night px-5 py-16 text-white sm:px-8 md:py-24">
          <div className="mx-auto max-w-4xl">
            <p className="eyebrow text-sun">Error 404</p>
            <h1 className="mt-4 font-display text-4xl uppercase leading-[1.05] sm:text-5xl md:text-6xl">
              That page has left the court
            </h1>
            <p className="mt-6 max-w-2xl text-xl leading-relaxed text-white/85">
              The link may be out of date, or the page may have been retired between seasons.
              Nothing is lost - here is where everything went.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button href="/" size="lg">
                Back to the home page
              </Button>
              <Button href="/pickleball" variant="ghost" size="lg">
                Find a game
              </Button>
            </div>
          </div>
        </section>

        <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
          <div className="mx-auto max-w-5xl">
            <h2 className="font-display text-3xl uppercase">Try one of these</h2>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2">
              {DESTINATIONS.map((d) => (
                <li key={d.href}>
                  <Link
                    href={d.href}
                    className="flex h-full flex-col rounded-xl border-2 border-ink bg-white p-6 transition-colors hover:bg-brand-tint focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
                  >
                    <span className="font-display text-2xl uppercase">{d.title}</span>
                    <span className="mt-2 text-lg text-body">{d.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-9 text-lg">
              Still stuck? Email{" "}
              <a
                href={`mailto:${CLUB_EMAIL}`}
                className="font-bold underline decoration-2 underline-offset-4"
              >
                {CLUB_EMAIL}
              </a>{" "}
              or text {CLUB_SMS}, and tell us which link brought you here so we can fix it.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
