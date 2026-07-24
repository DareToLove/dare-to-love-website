import type { Metadata } from "next";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Play Pickleball | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PickleballPage() {
  const sessions = await getSessionsByProgram("pickleball");

  return (
    <>
      <PageHero
        eyebrow="Pickleball registration"
        title="Find a court and play"
        intro="Filter by city or day, choose a court, and register. New players are welcome."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />
      <section className="court-grid px-4 py-8 sm:px-8 md:py-10">
        <div className="mx-auto max-w-6xl">
          <LocationFinder sessions={sessions} itemLabel="court" />
        </div>
      </section>
    </>
  );
}
