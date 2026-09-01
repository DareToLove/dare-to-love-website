import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { LESSON_OPTIONS, PAID_LESSON_OPTIONS, perLessonCents } from "@/lib/lessons";
import { formatPriceWithHst } from "@/lib/tax";
import { formatMoney } from "@/lib/money";
import { LessonRequestForm } from "@/components/LessonRequestForm";

export const metadata = pageMetadata({
  title: "Lessons",
  description:
    "Pickleball lessons in Mississauga, Brampton and Bolton: $75 an hour one to one, group lessons from $39, and six-lesson packages from $140 a person.",
  path: "/lessons",
  image: "/og/pickleball.jpg",
  imageAlt: "A coach teaching a pickleball lesson on an indoor court",
});
export const dynamic = "force-dynamic";

/**
 * What a lesson costs, and how to ask for one.
 *
 * Every price is per person and pre-tax, the way the club quotes them, with the
 * with-tax figure beside it because that is what somebody actually sends. The
 * per-lesson column is there to make the group packages make sense: eight
 * people at $140 is $23.33 a lesson against $33.33 in a group of four, and that
 * gap is the reason to fill the group.
 */
export default async function LessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const { sent } = await searchParams;
  const freeLesson = LESSON_OPTIONS.find((option) => option.format === "bundler-free")!;

  return (
    <>
      <Breadcrumbs trail={[{ name: "Lessons", href: "/lessons" }]} />
      <PageHero
        compact
        eyebrow="Coaching"
        title="Lessons"
        intro="One to one, or with a group. Every lesson includes court time afterwards, because the point is to use what you just learned."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl">
          {sent && (
            <p
              role="status"
              className="mb-8 rounded-xl border-2 border-ink bg-sun px-4 py-3 text-lg font-bold"
            >
              Thanks - the club has your request and will be in touch to set a date.
            </p>
          )}

          <div className="overflow-x-auto rounded-xl border-2 border-ink bg-white">
            <table className="w-full text-lg">
              <caption className="sr-only">Lesson prices, per person, before tax</caption>
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="p-3">Lesson</th>
                  <th className="p-3">Price each</th>
                  <th className="p-3">Per lesson</th>
                  <th className="p-3">What you get</th>
                </tr>
              </thead>
              <tbody>
                {PAID_LESSON_OPTIONS.map((option) => (
                  <tr key={option.id} className="border-b border-ink/15 last:border-b-0">
                    <td className="p-3 font-bold">{option.label}</td>
                    <td className="p-3">{formatPriceWithHst(option.priceCents)}</td>
                    <td className="p-3">
                      {option.lessons > 1 ? formatMoney(perLessonCents(option)) : "—"}
                    </td>
                    <td className="p-3">{option.includes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-lg">
            Prices are per person. One to one is $75 an hour, which is a 45&ndash;60 minute lesson
            and 45&ndash;60 minutes of play.
          </p>

          <div className="mt-8 rounded-xl border-2 border-ink bg-court p-5">
            <h2 className="font-display text-2xl uppercase">{freeLesson.label}</h2>
            <p className="mt-2 text-lg">
              Bundlers get a group lesson free. {freeLesson.includes}. Ask below using the email you
              registered with, and the club will arrange it. One per bundler.
            </p>
          </div>

          <h2 className="mt-10 font-display text-2xl uppercase">Ask about a lesson</h2>
          <p className="mt-2 text-lg">
            Nothing is paid here. Tell the club which lesson you want and they will call you to
            arrange the coach, the night and the group.
          </p>
          <LessonRequestForm />
        </div>
      </section>
    </>
  );
}
