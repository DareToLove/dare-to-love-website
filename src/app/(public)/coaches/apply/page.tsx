import { PageHero } from "@/components/PageHero";
import { TURNSTILE_ERROR } from "@/lib/turnstile";
import { Turnstile } from "@/components/Turnstile";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/Button";
import { CoachProfileFields } from "@/components/CoachProfileFields";
import { pageMetadata } from "@/lib/seo";
import { applyAsCoach } from "./actions";

export const metadata = pageMetadata({
  title: "Coach with us",
  description:
    "Pickleball coaches: list yourself with DARE to LOVE for free for your first six months. Set your own courts, times and rates.",
  path: "/coaches/apply",
  image: "/og/pickleball.jpg",
  imageAlt: "A coach teaching a pickleball lesson on an indoor court",
});
export const dynamic = "force-dynamic";

const inputCls = "min-h-12 border-2 border-ink px-4 text-lg";
const labelCls = "block font-bold text-lg mb-1";

/**
 * Where a coach signs themselves up (Lillian's Goal 1, 2026-09-09). What they
 * write here is what the public card shows once staff switch them on - so the
 * form is the profile, not an enquiry about one.
 */
export default async function CoachApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  return (
    <>
      <Breadcrumbs trail={[{ name: "Coaches", href: "/coaches" }, { name: "Coach with us", href: "/coaches/apply" }]} />
      <PageHero
        compact
        eyebrow="For coaches"
        title="Coach with us"
        intro="List yourself on our coaches page free for your first six months. You choose the courts, the times and your rates; players book you through the club."
        image="/images/coach-gym.jpg"
        imageAlt="A coach on an indoor court with players"
      />

      <div className="mx-auto max-w-2xl px-4 py-12">
        {sent ? (
          <div className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
            <p>
              <strong>Thanks - we have your profile.</strong> The club reads every application
              and will be in touch. Once approved you appear on{" "}
              <a className="font-bold text-brand underline decoration-2 underline-offset-4" href="/coaches">
                the coaches page
              </a>{" "}
              exactly as you wrote it.
            </p>
          </div>
        ) : (
          <>
            {error === "details" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                Please give your name, a valid email, and a short bio.
              </p>
            )}
            {error === "check" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                {TURNSTILE_ERROR}
              </p>
            )}
            {error === "busy" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                Too many submissions from this connection just now. Try again in a few minutes.
              </p>
            )}
            <form action={applyAsCoach} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className={labelCls}>Your name</label>
                  <input id="name" name="name" required maxLength={200} autoComplete="name" className={`${inputCls} w-full`} />
                </div>
                <div>
                  <label htmlFor="phone" className={labelCls}>Phone</label>
                  <input id="phone" name="phone" maxLength={40} autoComplete="tel" className={`${inputCls} w-full`} />
                </div>
              </div>
              <div>
                <label htmlFor="email" className={labelCls}>Email</label>
                <input id="email" name="email" type="email" required autoComplete="email" className={`${inputCls} w-full`} />
              </div>
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company_url">Company website</label>
                <input id="company_url" name="company_url" tabIndex={-1} autoComplete="off" />
                <Turnstile />
              </div>
              <div>
                <label htmlFor="photoUrl" className={labelCls}>
                  Photo link <span className="font-normal text-ink/70">(optional - a public image URL)</span>
                </label>
                <input id="photoUrl" name="photoUrl" type="url" className={`${inputCls} w-full`} />
              </div>
              <div>
                <label htmlFor="bio" className={labelCls}>About you</label>
                <textarea id="bio" name="bio" required rows={4} maxLength={2000}
                  placeholder="What you teach, who you coach best, how long you have played."
                  className="w-full border-2 border-ink px-3 py-2 text-lg" />
              </div>
              <CoachProfileFields inputCls={inputCls} />
              <Button type="submit" size="lg">Send my profile</Button>
            </form>
          </>
        )}
      </div>
    </>
  );
}
