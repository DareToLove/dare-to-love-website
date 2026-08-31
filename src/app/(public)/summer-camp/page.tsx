// ─── SUMMER CAMP PAGE OFF 2026-08-24 ────────────────────────────────────────
// Everything this page showed about camp sessions was invented. Camp has never
// been transcribed from a master schedule the way pickleball, basketball and
// badminton were (`scripts/data/schedule-2026-27.ts`); `scripts/seed.ts` makes
// up three camp locations, a $300 week and a $65 day, and generates Monday-only
// dates from a weekday rule. The club's real rates live in `src/lib/camp-2027.ts`
// and describe a different product entirely - the summer sold in five- or
// six-week packages, $1,300 to $1,955, ending at 3:00, 4:00 or 4:55.
//
// So a visitor could see camp "courts" that do not exist, at prices the club
// does not charge, on days camp does not run - and click through to register.
// The activity photos and copy above are real club material and are kept.
//
// To put it back:
//   1. Delete the notFound() line in the component below.
//   2. Restore the nav and footer links and the home-page card, all tagged
//      SUMMER CAMP PAGE OFF.
//   3. Make sure real camp sessions and the six real packages are in the
//      database first. That is the whole reason this is off.
//
// See docs/superpowers/specs/2026-08-22-youth-camp-registration-design.md.
// ────────────────────────────────────────────────────────────────────────────
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Summer Camp | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

const ACTIVITIES = [
  { label: "Sports", image: "/images/camp-sports.jpg", alt: "Children playing soccer outdoors at camp" },
  { label: "STEAM projects", image: "/images/camp-steam.jpg", alt: "Kids building a STEAM project together" },
  { label: "Water Wednesdays", image: "/images/camp-water.jpg", alt: "Campers cooling off during a water activity" },
  { label: "Fun Fridays", image: "/images/camp-fun-friday.jpg", alt: "Campers celebrating on a Fun Friday" },
  { label: "Trips & movie days", image: "/images/camp-trips.jpg", alt: "Campers on a group trip day" },
  { label: "Creative projects", image: "/images/camp-creative.jpg", alt: "Children making a hands-on craft" },
];

export default async function SummerCampPage() {
  // SUMMER CAMP PAGE OFF - the camp sessions this page renders are seeded
  // placeholders, not the club's schedule. See the notice at the top of the file.
  notFound();

  const sessions = await getSessionsByProgram("summer-camp");
  return (
    <>
      <PageHero
        eyebrow="Discover · Learn · Play · Grow"
        title="Summer Camp"
        intro="STEAM, sports, trips, challenges, and fun for ages 4–15 at three Mississauga locations."
        image="/images/summer-camp-hero.jpg"
        imageAlt="DARE to LOVE summer campers together during a day of activities"
      />
      <section className="court-grid px-4 py-16 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow text-brand">A full day of possibility</p>
              <h2 className="mt-3 font-display text-4xl uppercase leading-[1.05]">Move, make, explore, belong</h2>
            </div>
            <div className="max-w-2xl space-y-4 text-xl">
              <p>Our goal is to promote biblical principles, family values, and a relationship with God through sports, while improving your child&apos;s athletic abilities and confidence to succeed and progress.</p>
              <p>Kids enjoy sports, STEAM projects, water Wednesdays, trips and movie days, team challenges, and Fun Fridays.</p>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3">
            {ACTIVITIES.map((item) => (
              <figure key={item.label} className="card-lift overflow-hidden rounded-xl border-2 border-ink bg-white">
                <div className="relative aspect-[4/3] border-b-2 border-ink">
                  <Image
                    src={item.image}
                    alt={item.alt}
                    fill
                    className="object-cover"
                    sizes="(min-width: 768px) 33vw, 50vw"
                  />
                </div>
                <figcaption className="p-3 text-center font-bold sm:text-lg">{item.label}</figcaption>
              </figure>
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
