import Image from "next/image";
import Link from "next/link";
import { CASE_STUDIES } from "@/lib/case-studies";

/**
 * Member stories.
 *
 * Renders nothing while src/lib/case-studies.ts is empty, which it is until
 * the club supplies real quotes with the members' permission. That is the
 * whole design: the section can ship now and go live the moment there is
 * something true to put in it, and there is never a moment where invented
 * praise is sitting on the public site waiting to be replaced.
 */
export function CaseStudies({
  heading = "Stories from the court",
  eyebrow = "Real members",
}: {
  heading?: string;
  eyebrow?: string;
}) {
  if (CASE_STUDIES.length === 0) return null;
  return (
    <section className="border-y-2 border-ink bg-court px-5 py-16 sm:px-8 md:py-20">
      <div className="mx-auto max-w-6xl">
        <p className="eyebrow text-brand">{eyebrow}</p>
        <h2 className="mt-3 max-w-2xl font-display text-4xl uppercase leading-none md:text-5xl">
          {heading}
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {CASE_STUDIES.map((study) => (
            <article
              key={study.name + study.context}
              className="flex flex-col overflow-hidden rounded-xl border-2 border-ink bg-white"
            >
              {study.image && (
                <div className="relative h-52">
                  <Image
                    src={study.image}
                    alt={study.imageAlt ?? ""}
                    fill
                    className="object-cover"
                    sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-7">
                <blockquote className="flex-1 text-lg leading-relaxed">
                  &ldquo;{study.quote}&rdquo;
                </blockquote>
                <footer className="mt-6 border-t-2 border-ink/15 pt-5">
                  <p className="font-display text-xl uppercase">{study.name}</p>
                  <p className="mt-1 text-base text-muted">{study.context}</p>
                  <p className="mt-3 font-bold text-brand">{study.outcome}</p>
                </footer>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-9 text-lg">
          Want to be in one of these?{" "}
          <Link
            href="/pickleball"
            className="font-bold underline decoration-2 underline-offset-4"
          >
            Find a session near you
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
