"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { submitClinicSignup } from "@/app/(public)/clinic/[id]/actions";
import { initialClinicState } from "@/lib/clinic";

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Adding you…" : "Put me on the list"}
    </Button>
  );
}

/**
 * Four questions, because a clinic is a list and not a booking.
 *
 * Name, email and phone are what the coach needs to run the list and what the
 * club needs to tell somebody the room moved. Nothing is asked about health or
 * skill here: everybody on this list has either registered for the season
 * already - answering all of it - or is coming for one evening and is asked at
 * the door, which is how a drop-in works today.
 *
 * A client component holding action state rather than a redirect with an error
 * in the query string: a redirect re-renders with empty boxes, and nobody types
 * their phone number twice.
 */
export function ClinicSignupForm({ clinicId }: { clinicId: string }) {
  const [state, formAction] = useActionState(submitClinicSignup, initialClinicState);
  const v = state.values;

  return (
    <form action={formAction} className="mt-6 space-y-5">
      <input type="hidden" name="clinicId" value={clinicId} />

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
          <label htmlFor="firstName" className={labelCls}>
            First name
          </label>
          <input
            id="firstName"
            name="firstName"
            className={inputCls}
            defaultValue={v.firstName}
            autoComplete="given-name"
          />
        </div>
        <div>
          <label htmlFor="lastName" className={labelCls}>
            Last name
          </label>
          <input
            id="lastName"
            name="lastName"
            className={inputCls}
            defaultValue={v.lastName}
            autoComplete="family-name"
          />
        </div>
        <div>
          <label htmlFor="email" className={labelCls}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            className={inputCls}
            defaultValue={v.email}
            autoComplete="email"
          />
          <p className="mt-1 text-base">
            Use the address you registered with and the clinic is free to you.
          </p>
        </div>
        <div>
          <label htmlFor="phone" className={labelCls}>
            Phone
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            className={inputCls}
            defaultValue={v.phone}
            autoComplete="tel"
          />
        </div>
      </div>

      <SubmitButton />
    </form>
  );
}
