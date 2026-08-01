import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Button } from "@/components/Button";
import { submitVendorApplication } from "./actions";
import { ServiceTypeField } from "@/components/ServiceTypeField";
import { ApplicationDraftAutosave } from "@/components/ApplicationDraftAutosave";
import { ADDRESS_MAX, DESCRIPTION_MAX, SERVICE_AREA_MAX } from "@/lib/vendor-application";

export const metadata: Metadata = {
  title: "Become a partner | DARE to LOVE Sports Club",
  description:
    "Apply to become a DARE to LOVE Sports Club community partner and reach players across Mississauga, Brampton, and Bolton.",
};

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg " +
  "focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

export default async function PartnerJoinPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; submitted?: string }>;
}) {
  // PARTNERS PAGE OFF — the application is closed for now; form left intact.
  notFound();

  const { error, submitted } = await searchParams;

  if (submitted) {
    return (
      <>
        <PageHero
          eyebrow="Application received"
          title="Thanks for reaching out"
          intro="We review every partner application by hand, so give us a few days to get back to you."
          image="/images/community-group.jpg"
          imageAlt="A diverse group of community members together outdoors"
        />
        <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
          <div className="mx-auto max-w-3xl rounded-2xl border-2 border-ink bg-sun p-8 md:p-10">
            <h2 className="font-display text-3xl uppercase">What happens next</h2>
            <ol className="mt-5 space-y-4 text-xl">
              <li>
                <strong>1.</strong> Someone from the club reads your application and checks
                that you are a fit for our community.
              </li>
              <li>
                <strong>2.</strong> We email you when your partner account is approved.
              </li>
              <li>
                <strong>3.</strong> You sign in at the partner portal and submit posts for
                our Partners page.
              </li>
            </ol>
            <p className="mt-8 text-xl">
              Your sign-in already works with the password you chose.{" "}
              <Link href="/vendor/login" className="font-bold underline decoration-2 underline-offset-4">
                Partner sign in
              </Link>
            </p>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Local business, local players"
        title="Become a partner"
        intro="Tell us about your business. Approved partners post directly to our Partners page, in front of players across Mississauga, Brampton, and Bolton."
        image="/images/community-group.jpg"
        imageAlt="A diverse group of community members together outdoors"
      />

      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-3xl">
          {error && (
            <p
              role="alert"
              className="mb-8 rounded-xl border-2 border-brand bg-white p-5 text-lg font-bold text-brand"
            >
              {error}
            </p>
          )}

          {/* data-clarity-mask: session replay must never capture what someone
              types into this form. Keep it on any replacement. */}
          <form
            action={submitVendorApplication}
            data-clarity-mask="true"
            className="space-y-6 rounded-2xl border-2 border-ink bg-white p-6 md:p-10"
          >
            <div>
              <label className={labelCls} htmlFor="businessName">Business name</label>
              <input id="businessName" name="businessName" required maxLength={200} className={inputCls} />
            </div>
            <ServiceTypeField inputCls={inputCls} labelCls={labelCls} />
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="contactName">Your name</label>
                <input id="contactName" name="contactName" required maxLength={200} autoComplete="name" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="phone">Business phone</label>
                <input id="phone" name="phone" type="tel" required autoComplete="tel" className={inputCls} />
              </div>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="email">Email (this is your sign-in)</label>
                <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="website">
                  Website <span className="font-normal text-ink/60">(optional)</span>
                </label>
                <input id="website" name="website" placeholder="example.com" className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="address">Business address</label>
              <input id="address" name="address" required maxLength={ADDRESS_MAX}
                autoComplete="street-address" placeholder="12 King St W, Bolton, ON L7E 1C7"
                className={inputCls} />
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="serviceArea">Areas you serve</label>
                <input id="serviceArea" name="serviceArea" required maxLength={SERVICE_AREA_MAX}
                  placeholder="Mississauga, Brampton, Bolton" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="businessNumber">
                  Business number <span className="font-normal text-ink/60">(optional)</span>
                </label>
                <input id="businessNumber" name="businessNumber" maxLength={40}
                  placeholder="123456789" className={inputCls} />
                <p className="mt-2 text-base text-ink/70">
                  Your Ontario business number or HST number. It helps us confirm your
                  business quickly.
                </p>
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="description">What does your business do?</label>
              <textarea
                id="description"
                name="description"
                rows={5}
                required
                maxLength={DESCRIPTION_MAX}
                className="w-full rounded-lg border-2 border-ink bg-white px-4 py-3 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
              />
              <p className="mt-2 text-base text-ink/70">
                A couple of sentences is plenty. This helps us decide, and gives you a head
                start on your first post.
              </p>
            </div>

            <fieldset className="grid gap-6 sm:grid-cols-2">
              <legend className="mb-1 font-bold text-lg">Choose a password</legend>
              <div>
                <label className={labelCls} htmlFor="password">Password</label>
                <input id="password" name="password" type="password" required minLength={8}
                  autoComplete="new-password" className={inputCls} />
                <p className="mt-2 text-base text-ink/70">At least 8 characters.</p>
              </div>
              <div>
                <label className={labelCls} htmlFor="confirm">Confirm password</label>
                <input id="confirm" name="confirm" type="password" required minLength={8}
                  autoComplete="new-password" className={inputCls} />
              </div>
            </fieldset>

            <ApplicationDraftAutosave />

            {/* Honeypot: hidden from people, catnip for bots. */}
            <input
              type="text"
              name="company_url"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />

            <Button type="submit" size="lg" className="w-full sm:w-auto">
              Send application
            </Button>

            {/* The autosave above keeps partial answers, so say so here rather
                than only in the privacy policy. */}
            <p className="text-base text-ink/70">
              If you start this form and don&rsquo;t finish, we keep what you typed for 30
              days so we can follow up, then delete it. Your password is never saved this
              way.
            </p>
          </form>

          <p className="mt-8 text-lg">
            Already a partner?{" "}
            <Link href="/vendor/login" className="font-bold underline decoration-2 underline-offset-4">
              Sign in to the partner portal
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
