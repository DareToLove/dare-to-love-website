import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/Button";
import { SectionHeading } from "@/components/SectionHeading";
import { Icon, type IconName } from "@/components/Icon";
import { PKLBALL_PLUS_URL } from "@/components/SisterSiteNote";
import { CaseStudies } from "@/components/CaseStudies";
import { FaqSection } from "@/components/FaqSection";
import { JsonLd } from "@/components/JsonLd";
import { TOP_FAQS } from "@/lib/faq";
import { RESPONSE_TIME, clubSchema, pageMetadata } from "@/lib/seo";

// The one page that can afford the club's own name as its title: everywhere
// else the suffix does that job, and here it *is* the page.
export const metadata = {
  ...pageMetadata({
    title: "Community Sports in Peel Region",
    description:
      "Community sports club in Mississauga, Brampton and Bolton: drop-in pickleball, lessons and youth basketball for adults 50+, families and young athletes. Running since 1999.",
    path: "/",
    image: "/og/home.jpg",
    imageAlt: "Young athletes cheering courtside during a lively basketball game",
  }),
  title: "DARE to LOVE Sports Club | Pickleball & Basketball in Peel Region",
};

const PROGRAMS: {
  href: string;
  name: string;
  blurb: string;
  tag: string;
  image: string;
  imageAlt: string;
  icon: IconName;
  accent: "brand" | "ink" | "sun";
}[] = [
  {
    href: "/pickleball",
    name: "Play Pickleball",
    blurb: "Friendly games for first-timers, regulars, and everyone in between.",
    tag: "Adults",
    image: "/images/pickleball-community-hero.png",
    imageAlt: "Older adults enjoying a community pickleball game",
    icon: "pin",
    accent: "brand",
  },
  {
    href: "/basketball",
    name: "FAITH over Fear Basketball",
    blurb: "Skills, confidence, basketball IQ, and game play for young athletes.",
    tag: "Grades 7+",
    image: "/images/youth-basketball.jpg",
    imageAlt: "A young basketball player dribbling on an outdoor court",
    icon: "whistle",
    accent: "ink",
  },
  /* SUMMER CAMP PAGE OFF - the card linked to a page now returning 404.
  {
    href: "/summer-camp",
    name: "Summer Camp",
    blurb: "Sports, STEAM, trips, challenges, and days full of discovery.",
    tag: "Ages 4–15",
    image: "/images/summer-camp-group.jpg",
    imageAlt: "Kids spending a summer day together outdoors at camp",
    icon: "sun",
    accent: "sun",
  }, */
];

const STEPS = [
  { n: "01", title: "Choose where to play", body: "Search nearby courts by city, day, or distance." },
  { n: "02", title: "Pick a date", body: "See the schedule, price, and open spots before you commit." },
  { n: "03", title: "Simple registration", body: "One short form. Pay securely by card or e-transfer." },
];

const tagAccent = { brand: "bg-brand text-white", ink: "bg-ink text-white", sun: "bg-sun text-ink" } as const;
const barAccent = { brand: "bg-brand", ink: "bg-ink", sun: "bg-sun" } as const;

export default function HomePage() {
  return (
    <>
      <JsonLd data={clubSchema()} />
      <section className="relative isolate min-h-[calc(100dvh-var(--header-h))] overflow-hidden bg-night text-white">
        <Image
          src="/images/home-hero.jpg"
          alt="Young athletes cheering courtside during a lively basketball game"
          fill
          priority
          quality={90}
          className="object-cover object-[60%_center]"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-linear-to-r from-night via-night/90 to-night/10" />
        <div className="absolute inset-0 bg-linear-to-t from-night/65 via-transparent to-transparent" />
        <div className="relative mx-auto flex min-h-[calc(100dvh-var(--header-h))] max-w-6xl items-center px-5 py-10 sm:px-8">
          <div className="max-w-2xl">
            <p className="eyebrow inline-flex rounded-full border border-white/40 bg-white/10 px-4 py-2 text-sun backdrop-blur-sm">
              Community sports since 1999
            </p>
            <h1 className="mt-5 font-display text-5xl uppercase leading-[1.05] sm:text-6xl md:text-7xl lg:text-[5.25rem]">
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

      <section aria-label="Club highlights" className="border-b-2 border-ink bg-sun">
        <div className="mx-auto grid max-w-6xl divide-y-2 divide-ink px-5 sm:grid-cols-3 sm:divide-x-2 sm:divide-y-0 sm:px-8">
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
              <h2 className="mt-3 max-w-2xl font-display text-4xl uppercase leading-[1.05] md:text-5xl">
                A place to play, connect, and grow
              </h2>
            </div>
            <p className="max-w-md text-lg">
              Choose a program and we’ll guide you to the right location, schedule, and registration.
            </p>
          </div>

          {/* SUMMER CAMP PAGE OFF - was lg:grid-cols-3; two cards in a three-column
              grid leave a hole on the right. Put it back with the camp card. */}
          <div className="grid gap-6 lg:grid-cols-2">
            {PROGRAMS.map((program) => (
              <article key={program.href} className="card-lift flex flex-col overflow-hidden rounded-xl border-2 border-ink bg-white">
                <span className={`h-1.5 w-full ${barAccent[program.accent]}`} aria-hidden="true" />
                <Link href={program.href} className="group flex flex-1 flex-col">
                  <div className="relative h-64 overflow-hidden border-b-2 border-ink">
                    <Image
                      src={program.image}
                      alt={program.imageAlt}
                      fill
                      quality={90}
                      className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                      sizes="(min-width: 1024px) 33vw, 100vw"
                    />
                    <span className={`absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border-2 border-ink px-3 py-1 font-bold ${tagAccent[program.accent]}`}>
                      <Icon name={program.icon} className="h-4 w-4" />
                      {program.tag}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col bg-white p-6">
                    <h3 className="font-display text-3xl uppercase leading-tight">{program.name}</h3>
                    <p className="mt-3 text-lg">{program.blurb}</p>
                    <p className="mt-6 inline-flex items-center gap-2 font-bold text-brand underline decoration-2 underline-offset-4">
                      View program
                      <Icon name="arrow" className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                    </p>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="bg-night px-5 py-20 text-white sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20">
            <div>
              <p className="eyebrow text-sun">Registration without the runaround</p>
              <h2 className="mt-4 font-display text-4xl uppercase leading-[1.05] md:text-5xl">From curious to court-ready</h2>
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

      {/* Sister site. PKLball+ shares this database, so the same courts and the
          same open spots show up there - worth saying right after the how-to-
          register steps, while booking is on the reader's mind. */}
      <section className="border-b-2 border-ink bg-white px-5 py-14 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="eyebrow text-brand">Our sister site</p>
            <h2 className="mt-3 font-display text-3xl uppercase leading-[1.05] md:text-4xl">
              You can book on PKLball+ too
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed">
              Same courts, same schedule, same open spots - pick whichever site you like.
              Book here or at pklballplus.com.
            </p>
          </div>
          <div className="shrink-0">
            <a
              href={PKLBALL_PLUS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-white px-7 text-xl font-bold transition-all hover:bg-court focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
            >
              Visit pklballplus.com <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      <section className="overflow-hidden bg-court px-5 py-20 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="relative min-h-[28rem] overflow-hidden rounded-xl border-2 border-ink lg:order-2">
            <Image
              src="/images/team-huddle.jpg"
              alt="A youth basketball team putting their hands together in a huddle"
              fill
              quality={90}
              className="object-cover object-[50%_30%]"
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

      {/* PARTNERS PAGE OFF - partner CTA hidden while /partners and /partners/join are down.
      <section className="border-t-2 border-ink bg-brand-tint px-5 py-20 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-[1.15fr_0.85fr] md:items-center">
          <div>
            <p className="eyebrow text-brand">Local business?</p>
            <h2 className="mt-3 font-display text-4xl uppercase leading-none md:text-5xl">
              Put your name on the court
            </h2>
            <p className="mt-5 max-w-xl text-xl leading-relaxed">
              Our partners keep community sport affordable for families across Peel Region,
              and get seen by every player who registers. Interested in becoming a partner?
              Applying takes about two minutes.
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <Button href="/partners/join" size="lg">Join our application →</Button>
            <Link
              href="/partners"
              className="min-h-12 content-center font-bold underline decoration-2 underline-offset-4"
            >
              See who already partners with us
            </Link>
          </div>
        </div>
      </section> */}

      {/* Renders nothing until src/lib/case-studies.ts holds real member
          stories - see the note at the top of that file. */}
      <CaseStudies />

      <FaqSection
        entries={TOP_FAQS}
        eyebrow="Before you register"
        heading="Questions we get a lot"
        intro="The four that come up most. The rest are on the questions page."
      />

      <section className="border-t-2 border-ink bg-white px-5 py-10 sm:px-8">
        <p className="mx-auto max-w-4xl text-center text-lg">
          More answers on the{" "}
          <Link href="/faq" className="font-bold underline decoration-2 underline-offset-4">
            common questions page
          </Link>
          , or{" "}
          <Link href="/contact" className="font-bold underline decoration-2 underline-offset-4">
            ask us directly
          </Link>{" "}
          - we reply within {RESPONSE_TIME}.
        </p>
      </section>

      <section className="px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl rounded-2xl border-2 border-ink bg-sun px-6 py-12 text-ink sm:px-10 md:flex md:items-center md:justify-between md:gap-10">
          <div>
            <p className="eyebrow text-ink/70">Ready when you are</p>
            <h2 className="mt-3 font-display text-4xl uppercase leading-[1.05] md:text-5xl">Your next game is closer than you think.</h2>
          </div>
          <div className="mt-7 shrink-0 md:mt-0">
            <Button href="/pickleball" variant="dark" size="lg">Find a place to play →</Button>
          </div>
        </div>
      </section>
    </>
  );
}
