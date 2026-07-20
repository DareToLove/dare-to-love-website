import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Summer Camp | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function SummerCampPage() {
  const sessions = await getSessionsByProgram("summer-camp");
  return (
    <>
      <PageHero
        eyebrow="Discover · Learn · Play · Grow"
        title="Summer Camp"
        intro="STEAM, sports, trips, challenges, and fun for ages 4–15 at three Mississauga locations."
        image="/images/summer-camp-sports.jpg"
        imageAlt="Children playing basketball together outdoors"
      />
      <section className="court-grid px-4 py-16 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow text-brand">A full day of possibility</p>
              <h2 className="mt-3 font-display text-4xl uppercase leading-none">Move, make, explore, belong</h2>
            </div>
            <div className="max-w-2xl space-y-4 text-xl">
              <p>Our goal is to promote biblical principles, family values, and a relationship with God through sports—while improving your child&apos;s athletic abilities and confidence to succeed and progress.</p>
              <p>Kids enjoy sports, STEAM projects, water Wednesdays, trips and movie days, team challenges, and Fun Fridays.</p>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {["Sports", "STEAM projects", "Water Wednesdays", "Fun Fridays"].map((item) => (
              <div key={item} className="rounded-lg border-2 border-ink bg-white p-4 text-center font-bold">{item}</div>
            ))}
          </div>
          <div className="mt-12">
            {sessions.length > 0 ? (
              <LocationFinder sessions={sessions} itemLabel="session" />
            ) : (
              <div className="rounded-xl border-2 border-black bg-sun p-7">
                <h2 className="font-display text-3xl uppercase">Camp dates are coming soon</h2>
                <p className="mt-3 text-lg">Days run from 9:00 am–3:00 pm, with early drop-off available.</p>
                <div className="mt-6"><Button href="/contact" variant="dark" size="lg">Ask about camp registration</Button></div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
