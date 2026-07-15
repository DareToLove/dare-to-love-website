import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "FAITH over Fear Basketball | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function BasketballPage() {
  const sessions = await getSessionsByProgram("basketball");
  return (
    <>
      <section className="bg-ink text-white px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-4xl md:text-6xl uppercase">FAITH over Fear Basketball</h1>
          <p className="mt-4 text-xl md:text-2xl text-white/85 max-w-2xl">
            League play, skills, drills and basketball IQ development for grades 4–8. Skills and
            positioning first, then games — every night.
          </p>
        </div>
      </section>
      <section className="px-4 py-12">
        <div className="mx-auto max-w-6xl">
          {sessions.length > 0 ? (
            <LocationFinder sessions={sessions} itemLabel="court" />
          ) : (
            <div className="max-w-prose">
              <p className="text-xl">
                Fall registration opens soon. Get in touch and we&apos;ll let you know the moment
                it&apos;s live.
              </p>
              <div className="mt-6">
                <Button href="/contact" size="lg">Contact us</Button>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
