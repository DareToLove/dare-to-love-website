// PARTNERS PAGE OFF - Link was only used by the partner-application line below.
// import Link from "next/link";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";
import { submitVolunteerApplication } from "./actions";
import { AVAILABILITY_MAX, EXPERIENCE_MAX, VOLUNTEER_ROLES } from "@/lib/volunteer-application";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Volunteer",
  description:
    "Coach, referee, keep score or help behind the scenes. Tell us how you would like to help and the Volunteer Committee will be in touch.",
  path: "/volunteer",
  image: "/og/volunteer.jpg",
  imageAlt: "A coach working with young athletes in a gym",
});

const ROLES = VOLUNTEER_ROLES;
const STEPS = [
  ["01", "Say hello", "Email or text us and tell us how you’d like to help."],
  ["02", "Meet the team", "Our Volunteer Committee will arrange a short call or meeting."],
  ["03", "Get ready", "Complete free Safe Sport Training and provide a Vulnerable Sector Check."],
];

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg " +
  "focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

export default async function VolunteerPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; submitted?: string }>;
}) {
  const { error, submitted } = await searchParams;

  return (
    <>
      <Breadcrumbs trail={[{ name: "Volunteer", href: "/volunteer" }]} />
      <PageHero
        eyebrow="Your time makes play possible"
        title="Help your community move"
        intro="Coaching, keeping score, lending a hand. There are many ways to share your time and talents."
        image="/images/coach-gym.jpg"
        imageAlt="A volunteer coach working with young players in a gym"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow text-brand">Three simple steps</p>
          {/* "VOLUNTEERING" in the display face overruns a 320px phone at
              text-4xl, so it steps down and may break rather than scroll. */}
          <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl md:text-5xl">
            How volunteering works
          </h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map(([number, title, body]) => (
              <li key={number} className="rounded-xl border-2 border-ink bg-white p-6">
                <span className="font-display text-3xl text-brand">{number}</span>
                <h3 className="mt-5 text-2xl font-bold">{title}</h3>
                <p className="mt-2 text-lg">{body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-14 grid gap-8 rounded-2xl border-2 border-black bg-sun p-7 md:grid-cols-[0.75fr_1.25fr] md:p-10">
            <div>
              <p className="eyebrow">Where you can help</p>
              <h2 className="mt-3 font-display text-3xl uppercase">Bring what you do best</h2>
            </div>
            <ul className="flex flex-wrap content-start gap-3">
              {ROLES.map((role) => <li key={role} className="rounded-full border-2 border-ink bg-white px-4 py-2 font-bold">{role}</li>)}
            </ul>
          </div>
          {/* PARTNERS PAGE OFF - applications are closed for now:
          <p className="mt-10 text-lg">
            Giving time isn&rsquo;t the only way to help. Interested in becoming a partner?{" "}
            <Link href="/partners/join" className="font-bold underline decoration-2 underline-offset-4">
              Join our application
            </Link>
            .
          </p> */}

          <div id="signup" className="mt-14 scroll-mt-[var(--header-h)]">
            <p className="eyebrow text-brand">Sign up</p>
            <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl">
              Tell us how you&rsquo;d like to help
            </h2>

            {submitted ? (
              <div className="mt-6 max-w-3xl rounded-2xl border-2 border-black bg-sun p-7 md:p-8">
                <h3 className="font-display text-2xl uppercase">Thanks - we&rsquo;ve got it</h3>
                <p className="mt-4 text-xl">
                  Our Volunteer Committee reads every offer and will be in touch to arrange
                  a short call. We&rsquo;ve emailed you a copy of what you sent.
                </p>
              </div>
            ) : (
              <>
                {error && (
                  <p
                    role="alert"
                    className="mt-6 max-w-3xl rounded-xl border-2 border-brand bg-white p-5 text-lg font-bold text-brand"
                  >
                    {error}
                  </p>
                )}
                <form
                  action={submitVolunteerApplication}
                  data-clarity-mask="true"
                  className="mt-6 max-w-3xl space-y-6 rounded-2xl border-2 border-ink bg-white p-6 md:p-8"
                >
                  <div className="grid gap-6 sm:grid-cols-2">
                    <div>
                      <label className={labelCls} htmlFor="name">Your name</label>
                      <input id="name" name="name" required maxLength={200} autoComplete="name" className={inputCls} />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="phone">Phone</label>
                      <input id="phone" name="phone" type="tel" required autoComplete="tel" className={inputCls} />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="email">Email</label>
                    <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
                  </div>

                  <fieldset>
                    <legend className={labelCls}>Where you&rsquo;d like to help</legend>
                    <p className="mb-3 text-base text-ink/70">Choose as many as you like.</p>
                    <div className="flex flex-wrap gap-3">
                      {ROLES.map((role) => (
                        <label
                          key={role}
                          className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 border-ink px-4 py-2 font-bold has-checked:bg-sun"
                        >
                          <input type="checkbox" name="roles" value={role} className="size-5 accent-brand" />
                          {role}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div>
                    <label className={labelCls} htmlFor="availability">
                      When you&rsquo;re free <span className="font-normal text-ink/60">(optional)</span>
                    </label>
                    <input id="availability" name="availability" maxLength={AVAILABILITY_MAX}
                      placeholder="Tuesday and Thursday evenings" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="experience">
                      Anything else we should know? <span className="font-normal text-ink/60">(optional)</span>
                    </label>
                    <textarea id="experience" name="experience" rows={4} maxLength={EXPERIENCE_MAX}
                      className="w-full rounded-lg border-2 border-ink bg-white px-4 py-3 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2" />
                  </div>

                  {/* Honeypot: hidden from people, catnip for bots. */}
                  <input type="text" name="company_url" tabIndex={-1} autoComplete="off"
                    aria-hidden="true" className="hidden" />

                  <Button type="submit" size="lg" className="w-full sm:w-auto">
                    Send my offer to help
                  </Button>
                  <p className="text-base text-ink/70">
                    Volunteers working with our players complete free Safe Sport Training and a
                    Vulnerable Sector Check. We&rsquo;ll guide you through both.
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
      <section className="bg-brand px-5 py-14 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-7 md:flex-row md:items-center">
          <div><p className="eyebrow text-white/75">Ready to pitch in?</p><h2 className="mt-2 font-display text-4xl uppercase">We’d love to hear from you.</h2></div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="#signup" variant="ghost" size="lg">Sign up to volunteer</Button>
            <Button href="sms:4167129992" variant="ghost" size="lg">Text us</Button>
          </div>
        </div>
      </section>
    </>
  );
}
