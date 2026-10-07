// PARTNERS PAGE OFF - Link was only used by the partner-application line below.
// import Link from "next/link";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Who We Are",
  description:
    "A non-profit community sports club serving Mississauga, Brampton and Bolton since 1999, built on Discipline, Attitude, Respect and Effort.",
  path: "/who-we-are",
  image: "/og/who-we-are.jpg",
  imageAlt: "The DARE to LOVE Sports Club team together",
});

const MILESTONES = [
  { year: "1999", text: "Founded as Corporate Sports Inc., promoting team spirit and wellness through sports." },
  { year: "2001–04", text: "The DARE values (Discipline, Attitude, Respect, Effort) take shape through community basketball camps." },
  { year: "2011", text: "The program relaunches as The DARE Sports Academy." },
  { year: "2013", text: "DARE to LOVE Sports Club becomes an independent non-profit in Mississauga." },
  { year: "2015", text: "The club adopts the Steve Nash Youth Basketball Program." },
  { year: "2024–25", text: "Pickleball joins the club, followed by Canada’s first New Year’s Eve glow-in-the-dark pickleball tournament." },
];

export default function WhoWeArePage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "Who We Are", href: "/who-we-are" }]} />
      <PageHero
        eyebrow="Community first · Since 1999"
        title="Sport with purpose"
        intro="We use sport to build confidence, character, wellness, and a stronger sense of belonging for youth and adults."
        image="/images/our-story-team.jpg"
        imageAlt="A group gathered around a laptop, working together"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="eyebrow text-brand">Who we are</p>
            <h2 className="mt-3 font-display text-4xl uppercase leading-[1.05] md:text-5xl">A non-profit built on purpose</h2>
          </div>
          <div className="max-w-2xl space-y-5 text-xl">
            <p>
              Founded in 2013 by Lillian Mendoza, MBA, DARE to LOVE Sports Club is a non-profit
              organization based in Mississauga, Ontario, dedicated to promoting biblical principles,
              family values, and a relationship with God through sports.
            </p>
            <p>
              The work began in 1999 as Corporate Sports Inc., promoting team spirit, wellness, and fun.
              Today the club welcomes youth and adults across the Greater Toronto Area through pickleball,
              basketball, summer camp, and athlete development.
            </p>
          </div>
        </div>
        <div className="mx-auto mt-12 max-w-6xl rounded-2xl border-2 border-black bg-sun p-7 md:p-10">
          <p className="eyebrow text-ink/70">Our mission</p>
          <p className="mt-4 max-w-4xl font-display text-2xl leading-tight md:text-3xl">
            To instill virtues and values in youth and adults through engaging sports programs,
            fostering personal growth, community involvement, and a deeper relationship with God.
          </p>
        </div>
      </section>
      <section className="bg-court px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-5xl">
          <p className="eyebrow text-brand">Our story</p>
          <h2 className="mt-3 font-display text-4xl uppercase md:text-5xl">A club that keeps moving forward</h2>
          <ol className="mt-10 border-t-2 border-ink">
            {MILESTONES.map((milestone) => (
              <li key={milestone.year} className="grid gap-3 border-b-2 border-ink py-6 sm:grid-cols-[9rem_1fr] sm:gap-8">
                <span className="font-display text-2xl text-brand">{milestone.year}</span>
                <p className="text-lg">{milestone.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="bg-brand-tint px-5 py-16 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 rounded-2xl border-2 border-ink bg-white p-7 md:grid-cols-[1fr_auto] md:items-center md:p-10">
          <div>
            <p className="eyebrow text-brand">Founded by Lillian Mendoza, MBA</p>
            <h2 className="mt-3 font-display text-3xl uppercase">A lifelong belief in team spirit and wellness</h2>
            <p className="mt-4 max-w-3xl text-lg">Lillian founded the independent organization in 2013 after beginning this work with Corporate Sports Inc. in 1999.</p>
          </div>
          <Button href="/contact" variant="dark" size="lg">Connect with us</Button>
        </div>
        {/* PARTNERS PAGE OFF - applications are closed for now:
        <p className="mx-auto mt-6 max-w-6xl text-lg">
          Interested in becoming a partner?{" "}
          <Link href="/partners/join" className="font-bold underline decoration-2 underline-offset-4">
            Join our application
          </Link>{" "}
          and back community sport in Peel Region.
        </p> */}
      </section>
    </>
  );
}
