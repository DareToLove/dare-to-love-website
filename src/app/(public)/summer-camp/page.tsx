import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Summer Camp | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function SummerCampPage() {
  const sessions = await getSessionsByProgram("summer-camp");
  return (
    <>
      <section className="bg-ink text-white px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-4xl md:text-6xl uppercase">Summer Camp</h1>
          <p className="mt-4 text-xl md:text-2xl text-white/85 max-w-2xl">
            Discover. Learn. Play. Grow. STEAM + sports + fun for ages 4–15, at three Mississauga
            locations, 9:00 am–3:00 pm with early drop-off available.
          </p>
        </div>
      </section>
      <section className="px-4 py-12">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-prose text-lg space-y-4">
            <p>
              Our goal is to promote biblical principles, family values, and a relationship with
              God through sports — while improving your child&apos;s athletic abilities and
              confidence to succeed and progress.
            </p>
            <p>
              Kids enjoy sports (basketball, soccer, dodgeball), STEAM projects, water Wednesdays,
              trips and movie days, team challenges, and Fun Fridays.
            </p>
          </div>
          <div className="mt-10">
            {sessions.length > 0 ? (
              <LocationFinder sessions={sessions} itemLabel="session" />
            ) : (
              <Button href="/contact" size="lg">Ask about camp registration</Button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
