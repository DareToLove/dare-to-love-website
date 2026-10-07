import { PageHero } from "@/components/PageHero";
import { TURNSTILE_ERROR } from "@/lib/turnstile";
import { Turnstile } from "@/components/Turnstile";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/Button";
import { CLUB_SMS, pageMetadata } from "@/lib/seo";
import { MAX_COURTS, offerCourts } from "@/lib/queries/new-player-codes";
import { requestNewPlayerCodes } from "./actions";

export const metadata = pageMetadata({
  title: "Free first night",
  description:
    "New to DARE to LOVE? Your first drop-in night is free at up to three of our pickleball courts. Pick your courts and we email you the codes.",
  path: "/free-drop-in",
  image: "/og/pickleball.jpg",
  imageAlt: "Older adults enjoying a community pickleball game",
});
export const dynamic = "force-dynamic";

const inputCls = "w-full min-h-12 border-2 border-ink px-4 text-lg";
const labelCls = "block font-bold text-lg mb-1";

/**
 * The newcomer offer, self-serve. Up to three courts, one free night at each.
 * The club posts this on Playtime Scheduler; the page replaces the "email us
 * for a code" step that was going to be answered by hand.
 */
export default async function FreeDropInPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  const courts = await offerCourts();

  return (
    <>
      <Breadcrumbs trail={[{ name: "Free first night", href: "/free-drop-in" }]} />
      <PageHero
        compact
        eyebrow="New players"
        title="Your first night is on us"
        intro={`Never played with us before? Pick up to ${MAX_COURTS} courts and we will email you a free drop-in code for each one.`}
        image="/images/pickleball-friends.jpg"
        imageAlt="Friends laughing on a pickleball court"
      />

      <div className="mx-auto max-w-2xl px-4 py-12">
        {sent ? (
          <div className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
            <p>
              <strong>Check your inbox.</strong> Your codes are on their way, one per court, with
              a link to pick your night at each.
            </p>
            <p className="mt-3 text-lg">
              Nothing after a few minutes? Check spam, or text the club at {CLUB_SMS}.
            </p>
            <Button href="/pickleball" className="mt-5">
              Back to the courts
            </Button>
          </div>
        ) : (
          <>
            {error === "returning" && (
              <p role="alert" className="mb-6 rounded-xl border-2 border-brand p-5 text-lg">
                <strong>Looks like you have played with us before</strong> - this offer is for
                players new to the club. Head to{" "}
                <a className="font-bold text-brand underline decoration-2 underline-offset-4" href="/pickleball">
                  the courts
                </a>{" "}
                to book, or get in touch if you think this is wrong.
              </p>
            )}
            {error === "check" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                {TURNSTILE_ERROR}
              </p>
            )}
            {error === "busy" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                Too many requests from this connection just now. Try again in a few minutes.
              </p>
            )}
            {error === "details" && (
              <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-5 text-lg font-bold text-brand">
                Please give your name, a valid email, and pick at least one court.
              </p>
            )}

            <form action={requestNewPlayerCodes} className="space-y-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="firstName" className={labelCls}>First name</label>
                  <input id="firstName" name="firstName" required autoComplete="given-name" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="lastName" className={labelCls}>Last name</label>
                  <input id="lastName" name="lastName" required autoComplete="family-name" className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="email" className={labelCls}>Email</label>
                <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
                <p className="mt-1 text-base text-ink/70">
                  The codes are tied to this address - register with the same one.
                </p>
              </div>
              {/* Honeypot: hidden from people, filled by bots. */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company_url">Company website</label>
                <input id="company_url" name="company_url" tabIndex={-1} autoComplete="off" />
                <Turnstile />
              </div>

              <fieldset>
                <legend className={labelCls}>Which courts? (up to {MAX_COURTS})</legend>
                {courts.length === 0 ? (
                  <p className="text-lg">No courts are open for the offer right now.</p>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {courts.map((c) => (
                      <li key={c.session_id}>
                        <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border-2 border-ink p-3 text-lg has-[:checked]:bg-brand-tint">
                          <input type="checkbox" name="sessionId" value={c.session_id} className="mt-1 h-6 w-6 shrink-0" />
                          <span>
                            <strong>{c.location_name}</strong>, {c.city}
                            <span className="block text-base text-ink/70">{c.time_label}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>

              <Button type="submit" size="lg">Send my codes</Button>
              <p className="text-base text-ink/70">
                One free night per court, for players who have not registered with the club
                before. We check the name and email against our bookings.
              </p>
            </form>
          </>
        )}
      </div>
    </>
  );
}
