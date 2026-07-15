import Link from "next/link";
import { Button } from "@/components/Button";
import { SectionHeading } from "@/components/SectionHeading";

const PROGRAMS = [
  {
    href: "/pickleball",
    name: "Pickleball",
    blurb:
      "The social sport sweeping North America. Easy to learn, easy on the body, impossible not to laugh. Evening games across Mississauga, Brampton and Bolton.",
    tag: "Adults & 50+",
  },
  {
    href: "/basketball",
    name: "FAITH over Fear Basketball",
    blurb:
      "League play, skills, drills and basketball IQ development for grades 4–8, followed by games every night.",
    tag: "Grades 4–8",
  },
  {
    href: "/summer-camp",
    name: "Summer Camp",
    blurb:
      "Discover. Learn. Play. Grow. STEAM + sports + fun for ages 4–15 at three Mississauga locations.",
    tag: "Ages 4–15",
  },
];

const STEPS = [
  { n: "1", title: "Pick your location", body: "Tell us where you want to play and we'll show you the nearest courts." },
  { n: "2", title: "Register in 2 minutes", body: "One simple form. Pay by card or e-transfer." },
  { n: "3", title: "Show up and play", body: "We'll email you everything: address, entry door, and what to bring." },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="bg-ink text-white px-4 py-16 md:py-24">
        <div className="mx-auto max-w-6xl">
          <p className="text-brand font-bold text-xl uppercase tracking-widest mb-4">
            Mississauga · Brampton · Bolton
          </p>
          <h1 className="font-display text-5xl md:text-7xl uppercase leading-none max-w-3xl">
            Find your game. Join the fun.
          </h1>
          <p className="mt-6 text-xl md:text-2xl text-white/85 max-w-2xl">
            Community sports for adults 50+ and families — since 1999.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Button href="/pickleball" size="lg">Play Pickleball</Button>
            <Button href="#programs" variant="ghost" size="lg">See All Programs</Button>
          </div>
        </div>
      </section>

      {/* Programs */}
      <section id="programs" className="px-4 py-16">
        <div className="mx-auto max-w-6xl">
          <SectionHeading>Programs</SectionHeading>
          <div className="grid gap-6 md:grid-cols-3">
            {PROGRAMS.map((p) => (
              <div key={p.href} className="border-2 border-ink p-6 flex flex-col">
                <p className="text-brand font-bold uppercase tracking-wide">{p.tag}</p>
                <h3 className="font-display text-2xl uppercase mt-2">{p.name}</h3>
                <p className="mt-3 text-lg flex-1">{p.blurb}</p>
                <div className="mt-6">
                  <Button href={p.href} variant="outline">Learn more</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-court px-4 py-16">
        <div className="mx-auto max-w-6xl">
          <SectionHeading>How it works</SectionHeading>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="bg-white border-2 border-ink p-6">
                <span className="font-display text-4xl text-brand" aria-hidden="true">{s.n}</span>
                <h3 className="font-bold text-xl mt-2">{s.title}</h3>
                <p className="mt-2 text-lg">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* About strip */}
      <section className="px-4 py-16">
        <div className="mx-auto max-w-4xl text-center">
          <SectionHeading>Since 1999</SectionHeading>
          <p className="text-xl leading-relaxed">
            DARE to LOVE Sports Club is a non-profit promoting team spirit, wellness and fun
            through sports. DARE stands for Discipline, Attitude, Respect and Effort.
          </p>
          <div className="mt-8">
            <Link href="/who-we-are" className="text-xl underline underline-offset-4 font-bold">
              Read our story →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
