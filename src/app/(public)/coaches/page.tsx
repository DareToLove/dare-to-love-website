import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/Button";
import { pageMetadata } from "@/lib/seo";
import { formatMoney } from "@/lib/money";
import { currentPlayer } from "@/lib/auth";
import {
  approvedReviewsByCoach,
  listListedCoaches,
  type CoachReview,
  type ListedCoach,
} from "@/lib/queries/coaches";
import { leaveReview } from "./actions";

export const metadata = pageMetadata({
  title: "Pickleball Coaches",
  description:
    "Meet the DARE to LOVE pickleball coaches in Mississauga, Brampton and Bolton: who they are, what they teach, and what players say about them.",
  path: "/coaches",
  image: "/og/pickleball.jpg",
  imageAlt: "A coach teaching a pickleball lesson on an indoor court",
});
export const dynamic = "force-dynamic";

/**
 * The coaches, as a player choosing one sees them.
 *
 * Each card is what the club has on file - a face, a paragraph - plus what
 * players have said, once staff have read it. Ratings are the average of
 * approved reviews only; a coach with none shows none rather than a zero.
 */
export default async function CoachesPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  const [coaches, reviews, player] = await Promise.all([
    listListedCoaches(),
    approvedReviewsByCoach(),
    currentPlayer(),
  ]);

  return (
    <>
      <Breadcrumbs trail={[{ name: "Coaches", href: "/coaches" }]} />
      <PageHero
        eyebrow="Our coaches"
        title="Learn from people who play"
        intro="Every coach here runs our courts week in, week out. Read what players say, then book a lesson."
        image="/images/coach-gym.jpg"
        imageAlt="A coach on an indoor court with players"
      />

      <div className="mx-auto max-w-5xl px-4 py-12">
        <p className="mb-8 text-lg">
          Every listed coach gives new players a free first lesson.{" "}
          <a className="font-bold text-brand underline decoration-2 underline-offset-4" href="/coaches/apply">
            Coach with us
          </a>{" "}
          - list yourself free for six months.
        </p>
        {sent && (
          <p role="status" className="mb-8 rounded-xl border-2 border-ink bg-court p-5 text-lg">
            <strong>Thanks - your review is in.</strong> The club reads every review before it goes
            up, so it will appear here shortly.
          </p>
        )}
        {error === "rating" && (
          <p role="alert" className="mb-8 border-2 border-brand p-5 text-lg font-bold text-brand">
            Pick a rating from 1 to 5 stars.
          </p>
        )}

        {coaches.length === 0 ? (
          <p className="text-xl">
            Our coaches are being added. In the meantime,{" "}
            <a className="font-bold text-brand underline decoration-2 underline-offset-4" href="/lessons">
              ask for a lesson
            </a>{" "}
            and we will match you with one.
          </p>
        ) : (
          <ul className="grid gap-8 md:grid-cols-2">
            {coaches.map((c) => (
              <li key={c.id} id={`coach-${c.id}`} className="scroll-mt-24 rounded-xl border-2 border-ink bg-white">
                {c.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photo_url} alt="" className="h-64 w-full border-b-2 border-ink object-cover" />
                ) : (
                  <div className="flex h-40 items-center justify-center border-b-2 border-ink bg-court font-display text-5xl uppercase text-ink/40">
                    {c.name.slice(0, 1)}
                  </div>
                )}
                <div className="p-6">
                  <h2 className="font-display text-2xl uppercase">{c.name}</h2>
                  <Stars rating={c.rating} count={c.review_count} />
                  {(c.levels || c.years_experience || c.credentials) && (
                    <p className="mt-2 text-lg text-ink/70">
                      {[
                        c.levels && `Coaches ${c.levels}`,
                        c.years_experience && `${c.years_experience} years coaching`,
                        c.credentials,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {c.bio && <p className="mt-3 whitespace-pre-line text-lg">{c.bio}</p>}
                  <Rates coach={c} />
                  {c.availability && (
                    <p className="mt-3 text-lg">
                      <strong>When:</strong> {c.availability}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button href={`/lessons?coach=${c.id}&option=intro-free#request`}>
                      Book a free intro lesson
                    </Button>
                    <Button href={`/lessons?coach=${c.id}#request`} variant="outline">
                      Book a lesson
                    </Button>
                  </div>

                  <Reviews list={reviews.get(c.id) ?? []} />

                  {player ? (
                    <ReviewForm coachId={c.id} />
                  ) : (
                    <p className="mt-6 text-lg text-ink/70">
                      <a className="font-bold text-brand underline decoration-2 underline-offset-4" href="/account/login">
                        Sign in
                      </a>{" "}
                      to leave a review.
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** The coach's own rates, per person before tax. Nothing shown when they set none. */
function Rates({ coach: c }: { coach: ListedCoach }) {
  const rows = [
    ["One to one", c.rate_individual_cents],
    ["Small group (2-4)", c.rate_small_group_cents],
    ["Larger group (5+)", c.rate_large_group_cents],
  ].filter((r): r is [string, number] => typeof r[1] === "number");
  if (rows.length === 0) return null;
  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg">
      {rows.map(([label, cents]) => (
        <div key={label} className="contents">
          <dt className="text-ink/70">{label}</dt>
          <dd className="font-bold">{formatMoney(cents)} <span className="font-normal text-ink/70">+ tax</span></dd>
        </div>
      ))}
    </dl>
  );
}

/** Text carries the rating; the stars only draw it. */
function Stars({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null) return <p className="mt-1 text-lg text-ink/70">No reviews yet</p>;
  const full = Math.round(rating);
  return (
    <p className="mt-1 text-lg">
      <span aria-hidden="true" className="tracking-wide text-sun">
        {"★".repeat(full)}
        {"☆".repeat(5 - full)}
      </span>{" "}
      <strong>{rating.toFixed(1)}</strong>{" "}
      <span className="text-ink/70">
        ({count} {count === 1 ? "review" : "reviews"})
      </span>
    </p>
  );
}

function Reviews({ list }: { list: CoachReview[] }) {
  if (list.length === 0) return null;
  return (
    <ul className="mt-6 space-y-4 border-t-2 border-ink/20 pt-5">
      {list.map((r) => (
        <li key={r.id} className="text-lg">
          <p>
            <span aria-hidden="true" className="text-sun">
              {"★".repeat(r.rating)}
            </span>
            <span className="sr-only">{r.rating} out of 5 stars</span>{" "}
            <strong>{r.author_name}</strong>{" "}
            <span className="text-ink/70">{r.created_at}</span>
          </p>
          {r.body && <p className="mt-1 whitespace-pre-line">{r.body}</p>}
        </li>
      ))}
    </ul>
  );
}

function ReviewForm({ coachId }: { coachId: string }) {
  return (
    <details className="mt-6 rounded-xl border-2 border-ink">
      <summary className="cursor-pointer select-none px-4 py-3 text-lg font-bold">Leave a review</summary>
      <form action={leaveReview} className="space-y-4 border-t-2 border-ink p-4">
        <input type="hidden" name="coachId" value={coachId} />
        <fieldset>
          <legend className="mb-2 text-lg font-bold">Your rating</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-1 border-2 border-ink px-3 text-lg font-bold has-[:checked]:bg-brand has-[:checked]:text-white"
              >
                <input type="radio" name="rating" value={n} required className="sr-only" />
                {n}
                <span aria-hidden="true">★</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor={`body-${coachId}`} className="mb-1 block text-lg font-bold">
            What was it like? <span className="font-normal text-ink/70">(optional)</span>
          </label>
          <textarea
            id={`body-${coachId}`}
            name="body"
            maxLength={1000}
            rows={4}
            className="w-full border-2 border-ink px-4 py-3 text-lg"
          />
        </div>
        <Button type="submit" variant="outline">
          Send review
        </Button>
      </form>
    </details>
  );
}
