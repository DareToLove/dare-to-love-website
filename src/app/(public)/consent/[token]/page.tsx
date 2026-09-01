import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRegistrationByConfirmationToken } from "@/lib/queries/registrations";
import { isConfirmationToken } from "@/lib/confirmation-token";
import { formatTimestampToronto } from "@/lib/dates";
import { WAIVER_TEXT, MEDIA_CONSENT_TEXT, REFUND_POLICY_TEXT, WAIVER_SUMMARY } from "@/lib/waiver";
import { acceptConsent } from "./actions";

export const metadata: Metadata = {
  title: "Waiver and media consent | DARE to LOVE Sports Club",
  // A link sent to one person is nobody else's business, least of all a
  // search engine's.
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Where somebody accepts the waiver they were never shown.
 *
 * Registrants entered from a spreadsheet paid the club in person and were put
 * on a roster without ever meeting the terms - the club had a mandatory consent
 * it could not produce for anybody. This is the page that fixes that, one
 * person at a time.
 *
 * The link is the registration's own confirmation token: the same secret their
 * receipt already uses, sent to the same address, so there is no second token
 * to mint, expire or explain.
 */
export default async function ConsentPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ accepted?: string }>;
}) {
  const { token } = await params;
  const { accepted } = await searchParams;
  if (!isConfirmationToken(token)) notFound();

  const registration = await getRegistrationByConfirmationToken(token);
  if (!registration) notFound();

  const onFile = registration.waiver_accepted_at;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase md:text-4xl">Waiver and media consent</h1>
      <p className="mt-3 text-lg">
        For {registration.first_name} {registration.last_name}.
      </p>

      {accepted === "1" && (
        <p role="status" className="mt-6 rounded-xl border-2 border-ink bg-sun px-4 py-3 text-lg font-bold">
          Thank you - that is on file now. Nothing else to do.
        </p>
      )}

      {onFile ? (
        <p className="mt-6 rounded-xl border-2 border-ink bg-white p-5 text-lg">
          We already have your acceptance, recorded {formatTimestampToronto(onFile)}. There is
          nothing left to sign.
        </p>
      ) : registration.status === "cancelled" ? (
        <p className="mt-6 rounded-xl border-2 border-ink bg-white p-5 text-lg">
          This booking was cancelled, so there is nothing to accept. If that is wrong, please
          contact the club.
        </p>
      ) : (
        <>
          <p className="mt-6 text-lg">{WAIVER_SUMMARY}</p>

          <div className="mt-6 space-y-5 rounded-xl border-2 border-ink bg-white p-5">
            <section>
              <h2 className="font-display text-xl uppercase">Waiver and liability</h2>
              <p className="mt-2 whitespace-pre-line text-lg">{WAIVER_TEXT}</p>
            </section>
            <section>
              <h2 className="font-display text-xl uppercase">Media consent</h2>
              <p className="mt-2 whitespace-pre-line text-lg">{MEDIA_CONSENT_TEXT}</p>
            </section>
            <section>
              <h2 className="font-display text-xl uppercase">Refund policy</h2>
              <p className="mt-2 whitespace-pre-line text-lg">{REFUND_POLICY_TEXT}</p>
            </section>
          </div>

          <form action={acceptConsent} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <label className="flex items-start gap-3 text-lg">
              <input type="checkbox" name="accept" required className="mt-1 h-6 w-6" />
              <span>
                I have read and accept the waiver, the media consent and the refund policy above.
              </span>
            </label>
            <button
              type="submit"
              className="mt-5 min-h-12 rounded-xl border-2 border-ink bg-sun px-6 text-lg font-bold"
            >
              Accept
            </button>
          </form>
        </>
      )}
    </div>
  );
}
