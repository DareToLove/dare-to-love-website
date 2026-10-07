import { AGE_BRACKETS } from "@/lib/db/types";
import { CANADIAN_REGIONS, COUNTRIES } from "@/lib/region";
import { audienceLabel, blastRecipients } from "@/lib/email-blast";
import { blastAudience, optedOutAddresses, recentBlasts } from "@/lib/queries/email-blasts";
import { continueBlast, resubscribe, sendBlast } from "./actions";

export const dynamic = "force-dynamic";

/**
 * The club's announcement email.
 *
 * The audience is chosen with the same segments the registrations list uses -
 * city, province, country, age band - and the count is worked out before
 * anything is sent, from the same query the send will use, so the number on
 * screen is the number of people who will get it.
 *
 * Sending needs the word SEND typed in. This reaches thousands of people and
 * cannot be recalled; a button on its own is one mis-click.
 */
export default async function AdminEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    sent?: string;
    city?: string;
    region?: string;
    country?: string;
    bracket?: string;
    remaining?: string;
  }>;
}) {
  const { error, sent, city, region, country, bracket, remaining } = await searchParams;
  const audience = {
    city: city ?? "",
    region: region ?? "",
    country: country ?? "",
    bracket: bracket ?? "",
  };

  const [people, optedOut, history] = await Promise.all([
    blastAudience(audience),
    optedOutAddresses(),
    recentBlasts(),
  ]);
  const recipients = blastRecipients(people, optedOut);

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Email the members</h1>
      <p className="text-lg mb-6">
        Tournaments, events and partner offers. Every message carries the club&rsquo;s name, address
        and a one-click unsubscribe, because Canadian anti-spam law requires all three - that is
        built in and cannot be switched off. Booking confirmations and reminders are separate and
        are never affected by an unsubscribe.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="rounded-xl mb-6 border-2 border-ink bg-court p-4 text-lg font-bold">
          Sent to {sent} people.
          {remaining
            ? ` ${remaining} still to go - press Continue on the message below. Nobody is emailed twice.`
            : ""}
        </p>
      )}

      {/* Choosing the audience reloads the page, so the count beside the
          compose box is the count the send will actually use. */}
      <form method="get" className="rounded-xl border-2 border-ink p-4 mb-4">
        <h2 className="font-display text-2xl uppercase mb-4">Who it goes to</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className={labelCls} htmlFor="city">City</label>
            <input id="city" name="city" defaultValue={audience.city} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="region">Province</label>
            <select id="region" name="region" defaultValue={audience.region} className={inputCls}>
              <option value="">Any</option>
              {CANADIAN_REGIONS.map((option) => (
                <option key={option.code} value={option.code}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="country">Country</label>
            <select id="country" name="country" defaultValue={audience.country} className={inputCls}>
              <option value="">Any</option>
              {COUNTRIES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="bracket">Age band</label>
            <select id="bracket" name="bracket" defaultValue={audience.bracket} className={inputCls}>
              <option value="">Any</option>
              {AGE_BRACKETS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" className="mt-4 min-h-12 border-2 border-ink px-6 text-lg font-bold">
          Update the count
        </button>
      </form>

      <p className="mb-6 text-lg">
        <strong>{recipients.length}</strong> {recipients.length === 1 ? "person" : "people"} ·{" "}
        {audienceLabel(audience)} · {optedOut.length} unsubscribed and excluded.
      </p>

      <form action={sendBlast} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">The message</h2>
        <input type="hidden" name="city" value={audience.city} />
        <input type="hidden" name="region" value={audience.region} />
        <input type="hidden" name="country" value={audience.country} />
        <input type="hidden" name="bracket" value={audience.bracket} />
        <div>
          <label className={labelCls} htmlFor="subject">Subject</label>
          <input id="subject" name="subject" required maxLength={160} className={inputCls}
            placeholder="Money Balls is back - Saturday 14 November" />
        </div>
        <div className="mt-4">
          <label className={labelCls} htmlFor="body">Message</label>
          <textarea id="body" name="body" rows={10} required
            className="w-full border-2 border-ink p-3 text-lg"
            placeholder={"Plain text. A blank line starts a new paragraph.\n\nThe club's name, address and the unsubscribe link are added for you."} />
        </div>
        <div className="mt-4">
          <label className={labelCls} htmlFor="confirm">
            Type SEND to confirm
          </label>
          <input id="confirm" name="confirm" className={inputCls} autoComplete="off" />
          <p className="mt-1 text-base text-ink/70">
            This goes to {recipients.length} people and cannot be taken back. A long list is sent
            over several presses - the message below will offer Continue until it is finished, and
            nobody is emailed twice.
          </p>
        </div>
        <button type="submit" className="mt-4 min-h-12 border-2 border-ink bg-sun px-6 text-lg font-bold">
          Send
        </button>
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">Already sent</h2>
      {history.length === 0 ? (
        <p className="text-lg mb-10">Nothing yet.</p>
      ) : (
        <ul className="space-y-3 mb-10">
          {history.map((blast) => (
            <li key={blast.id} className="rounded-xl border-2 border-ink p-4">
              <p className="text-xl font-bold">{blast.subject}</p>
              <p className="text-lg">
                {blast.created_at} · sent to {blast.sent_count} of {blast.recipient_count} ·{" "}
                {audienceLabel({
                  city: blast.audience_city,
                  region: blast.audience_region,
                  country: blast.audience_country,
                  bracket: blast.audience_bracket,
                })}
                {blast.sent_by ? ` · by ${blast.sent_by}` : ""}
              </p>
              {/* A send stops itself before the function is killed, so a big
                  list finishes over several presses. Continuing re-reads the
                  opt-out list and skips everybody already reached. */}
              {blast.sent_count < blast.recipient_count && (
                <form action={continueBlast} className="mt-2">
                  <input type="hidden" name="blastId" value={blast.id} />
                  <button type="submit" className="min-h-12 border-2 border-ink bg-sun px-4 text-lg font-bold">
                    Continue sending ({blast.recipient_count - blast.sent_count} left)
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="font-display text-2xl uppercase mb-4">
        Unsubscribed ({optedOut.length})
      </h2>
      {optedOut.length === 0 ? (
        <p className="text-lg">Nobody has unsubscribed.</p>
      ) : (
        <ul className="space-y-2">
          {optedOut.map((email) => (
            <li key={email} className="flex flex-wrap items-baseline gap-3 text-lg">
              <span>{email}</span>
              <form action={resubscribe}>
                <input type="hidden" name="email" value={email} />
                <button type="submit" className="underline">
                  Put back on the list
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
