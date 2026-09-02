"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { submitGroupBooking } from "@/app/(public)/group-booking/actions";
import {
  groupQuote,
  groupSavingTotalCents,
  initialGroupState,
  parseRoster,
  rosterFrom,
} from "@/lib/group-booking";
import { formatPriceWithHst, formatTotalWithHst } from "@/lib/tax";
import { formatMoney } from "@/lib/money";

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Sending…" : "Send this group to the club"}
    </Button>
  );
}

export interface GroupSessionOption {
  id: string;
  label: string;
}

/**
 * One organiser, a roster of names, one price.
 *
 * The roster is a box you paste into, one person per line, because that is how
 * a group organiser already keeps it - in a message thread or on a piece of
 * paper, not in a form with sixteen pairs of boxes. The quote updates as the
 * list grows, so the organiser can see that two more people is another $50 a
 * head off, which is the entire point of the tiers.
 *
 * The price shown here is a preview. The one that counts is worked out on the
 * server from the roster that gets stored.
 */
export function GroupBookingForm({ sessions }: { sessions: GroupSessionOption[] }) {
  const [state, formAction] = useActionState(submitGroupBooking, initialGroupState);
  const [roster, setRoster] = useState(state.values.roster);
  const v = state.values;

  const people = rosterFrom(parseRoster(roster)).length;
  const quote = groupQuote(people);

  return (
    <form action={formAction} className="mt-6 space-y-5">
      {state.problems.length > 0 && (
        <div role="alert" className="rounded-lg border-2 border-brand bg-brand-tint px-4 py-3 text-lg">
          <p className="font-bold">
            {state.problems.length === 1
              ? "Please check one answer below."
              : `Please check ${state.problems.length} answers below.`}
          </p>
          <ul className="mt-2 list-disc pl-6">
            {state.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="organiserFirstName" className={labelCls}>
            Organiser&rsquo;s first name
          </label>
          <input id="organiserFirstName" name="organiserFirstName" className={inputCls}
            defaultValue={v.organiserFirstName} autoComplete="given-name" />
        </div>
        <div>
          <label htmlFor="organiserLastName" className={labelCls}>
            Organiser&rsquo;s last name
          </label>
          <input id="organiserLastName" name="organiserLastName" className={inputCls}
            defaultValue={v.organiserLastName} autoComplete="family-name" />
        </div>
        <div>
          <label htmlFor="organiserEmail" className={labelCls}>
            Email
          </label>
          <input id="organiserEmail" name="organiserEmail" type="email" inputMode="email"
            className={inputCls} defaultValue={v.organiserEmail} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="organiserPhone" className={labelCls}>
            Phone
          </label>
          <input id="organiserPhone" name="organiserPhone" type="tel" inputMode="tel"
            className={inputCls} defaultValue={v.organiserPhone} autoComplete="tel" />
        </div>
      </div>

      <div>
        <label htmlFor="sessionId" className={labelCls}>
          Which night
        </label>
        <select id="sessionId" name="sessionId" className={inputCls} defaultValue={v.sessionId}>
          <option value="">Choose a court and night</option>
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>
              {session.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="roster" className={labelCls}>
          Who is coming
        </label>
        <textarea
          id="roster"
          name="roster"
          rows={8}
          value={roster}
          onChange={(event) => setRoster(event.target.value)}
          placeholder={"Sam Lee\nAli Khan, ali@example.com\nAna Maria Ruiz"}
          className="w-full rounded-lg border-2 border-ink bg-white p-3 font-mono text-lg"
        />
        <p className="mt-1 text-base">
          One person per line. Add an email after a comma if you have it - names on their own are
          fine.
        </p>
      </div>

      <div className="rounded-xl border-2 border-ink bg-court p-5">
        <p className="text-xl font-bold">
          {people} {people === 1 ? "person" : "people"} · {formatPriceWithHst(quote.perPersonCents)}{" "}
          each
        </p>
        {quote.savingPerPersonCents > 0 ? (
          <p className="mt-1 text-lg">
            That is {formatMoney(quote.savingPerPersonCents)} a head off the regular{" "}
            {formatMoney(quote.regularCents)} ({quote.tierLabel}), saving the group{" "}
            {formatMoney(groupSavingTotalCents(quote))} before tax.
          </p>
        ) : (
          <p className="mt-1 text-lg">
            Regular rate. Groups of eight or more save {formatMoney(2_500)} a head.
          </p>
        )}
        {quote.peopleToNextTier !== null && (
          <p className="mt-1 text-lg">
            {quote.peopleToNextTier} more {quote.peopleToNextTier === 1 ? "person" : "people"} and
            everybody saves more.
          </p>
        )}
        {people > 0 && (
          <p className="mt-2 text-lg font-bold">
            Group total with tax: {formatTotalWithHst(quote.totalCents)}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="notes" className={labelCls}>
          Anything else (optional)
        </label>
        <textarea id="notes" name="notes" rows={3} defaultValue={v.notes}
          className="w-full rounded-lg border-2 border-ink bg-white p-3 text-lg" />
      </div>

      <SubmitButton />
    </form>
  );
}
