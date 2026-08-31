import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { FaqSection } from "@/components/FaqSection";
import { JsonLd } from "@/components/JsonLd";
import { Button } from "@/components/Button";
import { FAQS } from "@/lib/faq";
import { RESPONSE_TIME, faqSchema, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Common Questions",
  description:
    "Answers about registering, paying, refunds, skill levels, cancelled nights and where we play. Community pickleball and basketball across Mississauga, Brampton and Bolton.",
  path: "/faq",
  image: "/og/faq.jpg",
  imageAlt: "Members of the DARE to LOVE Sports Club community together",
});

/**
 * The whole question list, and the only page that publishes FAQPage structured
 * data for it. Program pages show a short subset visibly but leave the schema
 * to this page - two pages claiming the same FAQPage entries compete for the
 * one rich result and Google picks neither.
 */
export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqSchema(FAQS)} />
      <Breadcrumbs trail={[{ name: "Common Questions", href: "/faq" }]} />
      <PageHero
        eyebrow="Everything you asked"
        title="Common questions"
        intro="Registration, payment, refunds, skill levels, and what to bring on your first night."
        image="/images/community-group.jpg"
        imageAlt="A group of community members together after a session"
      />

      <FaqSection entries={FAQS} eyebrow="Answers" heading="Before you register" />

      <section className="border-t-2 border-ink bg-night px-5 py-16 text-white sm:px-8 md:py-20">
        <div className="mx-auto max-w-4xl">
          <p className="eyebrow text-sun">Still wondering</p>
          <h2 className="mt-3 font-display text-4xl uppercase leading-none">
            Ask us directly
          </h2>
          <p className="mt-5 max-w-2xl text-xl text-white/85">
            If your question is not here, send it over. We reply within {RESPONSE_TIME}.
          </p>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <Button href="/contact" size="lg">
              Contact the club
            </Button>
            <Button href="/pickleball" variant="ghost" size="lg">
              Find a session
            </Button>
          </div>
          <p className="mt-8 text-lg text-white/75">
            You may also want the{" "}
            <Link href="/pickleball/schedule" className="font-bold text-sun underline underline-offset-4">
              season schedule
            </Link>
            , our{" "}
            <Link href="/policies" className="font-bold text-sun underline underline-offset-4">
              club policies
            </Link>
            , or the{" "}
            <Link href="/privacy" className="font-bold text-sun underline underline-offset-4">
              privacy policy
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
