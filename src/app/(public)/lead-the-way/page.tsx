import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Lead The Way",
  description:
    "Long-term athlete development at DARE to LOVE: how players grow through the club, from a first session to leading one.",
  path: "/lead-the-way",
  image: "/og/lead-the-way.jpg",
  imageAlt: "A youth team putting their hands together in a huddle",
});

export default function LeadTheWayPage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "Lead The Way", href: "/lead-the-way" }]} />
      <PageHero
        eyebrow="Long-term athlete development"
        title="Lead The Way"
        intro="Helping children, youth, and adults do the right things at the right time in their sport or activity."
        image="/images/coach-youth.jpg"
        imageAlt="A coach kneeling to talk with a group of young athletes"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
          <div className="rounded-2xl border-2 border-ink bg-white p-7 md:p-10">
            <p className="eyebrow text-brand">Develop with purpose</p>
            <h2 className="mt-3 font-display text-3xl uppercase">The right skills at the right stage</h2>
            <p className="mt-5 text-xl">Whether someone wants to be a hockey player, dancer, figure skater, gymnast, or lifelong recreational athlete, development should match their age and stage.</p>
          </div>
          <div className="rounded-2xl border-2 border-black bg-sun p-7 md:p-10">
            <p className="eyebrow">Built for the long game</p>
            <h2 className="mt-3 font-display text-3xl uppercase">Confidence that keeps growing</h2>
            <p className="mt-5 text-xl">Long-Term Athlete Development guides the activities athletes need at each stage. Lead The Way brings that thinking to the sports we offer.</p>
          </div>
          <div className="lg:col-span-2"><Button href="/contact" variant="dark" size="lg">Ask about Lead The Way</Button></div>
        </div>
      </section>
    </>
  );
}
