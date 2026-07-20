import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/Button";
import { SectionHeading } from "@/components/SectionHeading";

const PROGRAMS = [
  {
    href: "/pickleball",
    name: "Play Pickleball",
    blurb: "Friendly games for first-timers, regulars, and everyone in between.",
    tag: "Adults & 50+",
    image: "/images/pickleball-community-hero.png",
    imageAlt: "Older adults enjoying a community pickleball game",
  },
  {
    href: "/basketball",
    name: "FAITH over Fear",
    blurb: "Skills, confidence, basketball IQ, and game play for young athletes.",
    tag: "Grades 4–8",
    image: "/images/faith-over-fear-basketball.jpg",
    imageAlt: "Young basketball players and supporters in a gym",
  },
  {
    href: "/summer-camp",
    name: "Summer Camp",
    blurb: "Sports, STEAM, trips, challenges, and days full of discovery.",
    tag: "Ages 4–15",
    image: "/images/summer-camp-sports.jpg",
    imageAlt: "Two children playing basketball together",
  },
];

const STEPS = [
  { n: "01", title: "Choose where to play", body: "Search nearby courts by city, day, or distance." },
  { n: "02", title: "Pick a date", body: "See the schedule, price, and open spots before you commit." },
  { n: "03", title: "Register simply", body: "One short form. Pay securely by card or e-transfer." },
];

export default function HomePage() {
  return (
    <>
      <section className="relative isolate min-h-[calc(100dvh-var(--header-h))] overflow-hidden bg-night text-white">
        <Image
          src="/images/pickleball-community-hero.png"
          alt="A welcoming group of older adults playing pickleball in a community gym"
          fill
          priority
          className="object-cover object-[64%_center]"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/90 to-night/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-night/65 via-transparent to-transparent" />
        <div className="relative mx-auto flex min-h-[calc(100dvh-var(--header-h))] max-w-6xl items-center px-5 py-10 sm:px-8">
          <div className="max-w-2xl">
            <p className="eyebrow inline-flex rounded-full border border-white/40 bg-white/10 px-4 py-2 text-sun backdrop-blur-sm">
              Community sports since 1999
            </p>
            <h1 className="mt-5 font-display text-5xl uppercase leading-[0.92] sm:text-6xl md:text-7xl lg:text-[5.25rem]">
              Find your game. <span className="text-sun">Love</span> the way you play.
            </h1>
            <p className="mt-5 max-w-xl text-xl leading-relaxed text-white/90 md:text-2xl">
              Welcoming local sports for adults 50+, families, and young athletes across Peel Region.
            </p>
            <div className="mt-7 flex flex-col gap-4 sm:flex-row">
              <Button href="/pickleball" size="lg">Find a pickleball game <span aria-hidden="true">→</span></Button>
              <Button href="#programs" variant="ghost" size="lg">Explore programs</Button>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Club highlights" className="border-y-2 border-black bg-sun">
        <div className="mx-auto grid max-w-6xl divide-y-2 divide-black px-5 sm:grid-cols-3 sm:divide-x-2 sm:divide-y-0 sm:px-8">
          {[
            ["3 communities", "Mississauga · Brampton · Bolton"],
            ["All levels welcome", "New players belong here"],
            ["Simple registration", "Card or e-transfer"],
          ].map(([title, body]) => (
            <div key={title} className="py-5 sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <p className="font-display text-xl uppercase">{title}</p>
              <p className="mt-1 text-base font-medium">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="programs" className="court-grid px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="eyebrow text-brand">Start here</p>
              <h2 className="mt-3 max-w-2xl font-display text-4xl uppercase leading-none md:text-5xl">
                A place to play, connect, and grow
              </h2>
            </div>
            <p className="max-w-md text-lg">
              Choose a program and we’ll guide you to the right location, schedule, and registration.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {PROGRAMS.map((program, index) => (
              <article key={program.href} className="card-lift overflow-hidden rounded-xl border-2 border-ink bg-white">
                <Link href={program.href} className="group block">
                  <div className="relative h-64 overflow-hidden border-b-2 border-ink">
                    <Image
                      src={program.image}
                      alt={program.imageAlt}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                      sizes="(min-width: 1024px) 33vw, 100vw"
                    />
                    <span className="absolute left-4 top-4 rounded-full border-2 border-black bg-sun px-3 py-1 font-bold text-ink">
                      {program.tag}
                    </span>
                  </div>
                  <div className="min-h-60 bg-white p-6">
                    <p className="eyebrow text-sm">Program 0{index + 1}</p>
                    <h3 className="mt-2 font-display text-3xl uppercase leading-tight">{program.name}</h3>
                    <p className="mt-3 text-lg">{program.blurb}</p>
                    <p className="mt-6 inline-flex items-center gap-2 font-bold underline decoration-2 underline-offset-4">
                      View program <span aria-hidden="true">→</span>
                    </p>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-night px-5 py-20 text-white sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20">
            <div>
              <p className="eyebrow text-sun">Registration without the runaround</p>
              <h2 className="mt-4 font-display text-4xl uppercase leading-none md:text-5xl">From curious to court-ready</h2>
              <p className="mt-6 text-xl text-white/75">
                No accounts, no long forms, and no guessing whether a session is full.
              </p>
            </div>
            <ol className="divide-y divide-white/20 border-y border-white/20">
              {STEPS.map((step) => (
                <li key={step.n} className="grid gap-3 py-7 sm:grid-cols-[4.5rem_1fr]">
                  <span className="font-display text-3xl text-sun" aria-hidden="true">{step.n}</span>
                  <div>
                    <h3 className="text-2xl font-bold">{step.title}</h3>
                    <p className="mt-1 text-lg text-white/75">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="overflow-hidden bg-court px-5 py-20 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="relative min-h-[28rem] overflow-hidden rounded-xl border-2 border-ink lg:order-2">
            <Image
              src="/images/pickleball-community-hero.png"
              alt="Adults sharing a lively pickleball game"
              fill
              className="object-cover object-[72%_center]"
              sizes="(min-width: 1024px) 48vw, 100vw"
            />
            <div className="absolute bottom-5 left-5 rounded-lg border-2 border-ink bg-white p-4 shadow-lg">
              <p className="font-display text-2xl uppercase">Your first game?</p>
              <p className="font-bold text-brand">You’re in the right place.</p>
            </div>
          </div>
          <div>
            <SectionHeading>More than a game</SectionHeading>
            <p className="max-w-xl text-xl leading-relaxed">
              DARE to LOVE Sports Club is a non-profit built on community, wellness, confidence, and fun. We make it easier to move your body and meet your people.
            </p>
            <div className="mt-8">
              <Button href="/who-we-are" variant="dark" size="lg">Meet the club</Button>
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl rounded-2xl border-2 border-black bg-sun px-6 py-12 text-ink sm:px-10 md:flex md:items-center md:justify-between md:gap-10">
          <div>
            <p className="eyebrow text-ink/70">Ready when you are</p>
            <h2 className="mt-3 font-display text-4xl uppercase leading-none md:text-5xl">Your next game is closer than you think.</h2>
          </div>
          <div className="mt-7 shrink-0 md:mt-0">
            <Button href="/pickleball" variant="dark" size="lg">Find a place to play →</Button>
          </div>
        </div>
      </section>
    </>
  );
}
