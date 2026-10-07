import Link from "next/link";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PromotionNotice } from "@/components/PromotionNotice";
import { listLivePromotions } from "@/lib/queries/promotions";
import { todayToronto } from "@/lib/dates";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Pickleball in Mississauga, Brampton & Bolton",
  description:
    "Indoor drop-in pickleball near you in Mississauga, Brampton and Bolton (Caledon). Beginners and players 50+ welcome: see the nights, prices and open spots, and register in one short form.",
  path: "/pickleball",
  image: "/og/pickleball.jpg",
  imageAlt: "Older adults enjoying a community pickleball game",
});
export const dynamic = "force-dynamic";

export default async function PickleballPage() {
  const sessions = await getSessionsByProgram("pickleball");
  // What is on offer, before a court is even chosen. Empty most of the year,
  // and the component renders nothing when there is nothing running.
  const promotions = await listLivePromotions(todayToronto());

  return (
    <>
      {/* Compact: the finder is this page's whole point, so the banner stays
          short enough to leave the search and filter bar on screen. */}
      <Breadcrumbs trail={[{ name: "Play Pickleball", href: "/pickleball" }]} />
      <PageHero
        compact
        eyebrow="Pickleball registration"
        title="Find a court and play"
        intro="Filter by city or day, choose a court, and register. New players are welcome."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />
      <section className="court-grid px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <PromotionNotice promotions={promotions} className="mb-6" />
          {/* The newcomer offer, where a newcomer is already looking. */}
          <p className="mb-6 rounded-xl border-2 border-ink bg-court p-5 text-lg">
            <strong>New to the club?</strong> Your first night at up to three courts is free.{" "}
            <Link
              href="/free-drop-in"
              className="font-bold text-brand underline decoration-2 underline-offset-4"
            >
              Get your free drop-in codes
            </Link>
            .
          </p>
          {/* A button rather than a link inside a sentence, and beside the
              results count where the eye already is. As an underlined phrase in
              a paragraph above the finder it was being read straight past -
              Lillian could not find it while presenting the site on 2026-08-29. */}
          <LocationFinder
            sessions={sessions}
            itemLabel="court"
            leading={
              <Button href="/pickleball/schedule" variant="outline">
                <Icon name="calendar" className="h-6 w-6" aria-hidden="true" />
                See the full schedule
              </Button>
            }
          />
        </div>
      </section>
    </>
  );
}
