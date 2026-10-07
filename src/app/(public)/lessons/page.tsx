import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { LESSON_OPTIONS, PAID_LESSON_OPTIONS, lessonOption, lessonValue } from "@/lib/lessons";
import { formatTotalWithHst } from "@/lib/tax";
import { formatMoney } from "@/lib/money";
import { LessonRequestForm } from "@/components/LessonRequestForm";
import { listListedCoaches } from "@/lib/queries/coaches";
import { PriceCard } from "@/components/PriceCard";
import { Icon } from "@/components/Icon";
import { listLivePromotions } from "@/lib/queries/promotions";
import { promotionOffer } from "@/lib/promotions";
import { formatDateLong, todayToronto } from "@/lib/dates";

export const metadata = pageMetadata({
  title: "Pickleball Lessons",
  description:
    "Pickleball lessons in Mississauga, Brampton and Bolton: $75 a lesson one to one, group lessons from $39, and six-lesson packages from $140 a person.",
  path: "/lessons",
  image: "/og/pickleball.jpg",
  imageAlt: "A coach teaching a pickleball lesson on an indoor court",
});
export const dynamic = "force-dynamic";

/**
 * What a lesson costs, and how to ask for one.
 *
 * Every price is per person and pre-tax, the way the club quotes them, with the
 * with-tax figure beside it because that is what somebody actually sends.
 *
 * The five options were one table, and the table was the problem: a $39 single
 * lesson sat in the same column as a $200 package of six, so the cheapest-
 * looking row was the dearest way to take six lessons. They are split here into
 * what they actually are - lessons bought one at a time, and packages of six -
 * and each package says what the same six lessons would cost singly. Eight
 * people at $140 is $23.33 a lesson against $39 one at a time, and that gap is
 * the reason to fill the group, but only if somebody reads it without doing
 * arithmetic first.
 */
/**
 * The one card that gets the badge: the biggest saving on the list.
 *
 * Named rather than computed. Which option the club wants pushed is theirs to
 * decide, and a badge that moves on its own the next time a price is edited is
 * a badge nobody chose.
 */
const BEST_VALUE_ID = "group8-6";

/**
 * The two things being sold, kept apart.
 *
 * Six lessons and one lesson are not two points on the same scale, and putting
 * them in one list is what made the old table read as though $39 undercut $140.
 */
const LESSON_GROUPS = [
  {
    heading: "One lesson at a time",
    blurb: "Book a single lesson, on its own.",
    options: PAID_LESSON_OPTIONS.filter((option) => option.lessons === 1),
  },
  {
    heading: "Packages of six",
    blurb: "Six lessons, paid for together. The bigger the group, the less each person pays.",
    options: PAID_LESSON_OPTIONS.filter((option) => option.lessons > 1),
  },
];

export default async function LessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; coach?: string; option?: string }>;
}) {
  const { sent, coach, option } = await searchParams;
  const coaches = (await listListedCoaches()).map((c) => ({ id: c.id, name: c.name }));
  const freeLesson = LESSON_OPTIONS.find((option) => option.format === "bundler-free")!;

  // What a bundler gets besides the lesson. Read live rather than written into
  // the copy: a campaign the club ends, or edits to four codes, changes this
  // paragraph the moment it is saved, and a page promising codes that are no
  // longer minted is a promise somebody will hold the club to.
  const bundlerPromotions = (await listLivePromotions(todayToronto())).filter(
    (promo) => promo.trigger_kind === "season" || promo.trigger_kind === "session"
  );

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

          {LESSON_GROUPS.map((group) => (
            <section key={group.heading} className="mb-10 last:mb-0">
              <h2 className="font-display text-2xl uppercase">{group.heading}</h2>
              <p className="mt-1 mb-6 text-lg text-ink/70">{group.blurb}</p>
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {group.options.map((option) => {
                  const value = lessonValue(option);
                  return (
                    <PriceCard
                      key={option.id}
                      name={option.label}
                      meta={option.groupSize ? `${option.groupSize} players` : "Just you and the coach"}
                      badge={option.id === BEST_VALUE_ID ? "Best value" : null}
                      price={formatMoney(option.priceCents)}
                      priceNote="per person + HST"
                      anchor={
                        value.anchorCents
                          ? `${formatMoney(value.anchorCents)} as ${option.lessons} single lessons`
                          : null
                      }
                      saving={
                        value.savingCents ? `Save ${formatMoney(value.savingCents)} a person` : null
                      }
                      features={[
                        option.includes,
                        ...(option.lessons > 1
                          ? [`${formatMoney(value.perLessonCents)} a lesson`]
                          : []),
                        `${formatTotalWithHst(option.priceCents)} with tax`,
                      ]}
                    />
                  );
                })}
              </ul>
            </section>
          ))}

          <p className="mt-3 text-lg">
            One to one is $75 a lesson: a 45&ndash;60 minute lesson and 45&ndash;60 minutes of play.
          </p>

          <div className="mt-8 rounded-xl border-2 border-ink bg-court p-5 sm:p-6">
            <h2 className="font-display text-2xl uppercase">What bundlers get</h2>
            <p className="mt-2 text-lg">
              A bundler is anybody who books a season or a session package instead of paying night
              by night.
            </p>
            <ul className="mt-4 space-y-4 text-lg">
              <li className="flex items-start gap-2.5">
                <Icon name="check" className="mt-1.5 h-5 w-5 shrink-0" />
                <span>
                  <strong>{freeLesson.label}, free.</strong> {freeLesson.includes}. Ask below using
                  the email you registered with and the club will arrange it. One per bundler.
                </span>
              </li>
              {bundlerPromotions.map((promo) => {
                const offer = promotionOffer(promo, formatDateLong);
                return (
                  <li key={promo.id} className="flex items-start gap-2.5">
                    <Icon name="spark" className="mt-1.5 h-5 w-5 shrink-0" />
                    <span>
                      <strong>{promo.name}.</strong> {offer.long}
                      {offer.terms.length > 0 && (
                        <span className="mt-1 block text-base text-ink/70">
                          {offer.terms.join(" ")}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <h2 id="request" className="mt-10 scroll-mt-24 font-display text-2xl uppercase">Ask about a lesson</h2>
          <p className="mt-2 text-lg">
            Nothing is paid here. Tell the club which lesson you want and they will call you to
            arrange the coach, the night and the group.
          </p>
          <LessonRequestForm
            coaches={coaches}
            defaultCoachId={coach}
            defaultOptionId={lessonOption(option ?? "") ? option : undefined}
          />
        </div>
      </section>
    </>
  );
}
