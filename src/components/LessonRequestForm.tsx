"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { submitLessonRequest } from "@/app/(public)/lessons/actions";
import { initialLessonState, LESSON_OPTIONS } from "@/lib/lessons";
import { formatPriceWithHst } from "@/lib/tax";

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Sending…" : "Ask about this lesson"}
    </Button>
  );
}

/**
 * Asking for a lesson, in five boxes.
 *
 * Nothing is paid here: which coach, which night and who else is in the group
 * are settled on the phone, and quoting a card total before any of that is
 * decided would be a number nobody can honour. The free bundler lesson is in
 * the same list as the paid ones - whether somebody may have it is checked on
 * the server, so a player never picks it and then finds out on a second screen.
 */
export function LessonRequestForm({ defaultOptionId }: { defaultOptionId?: string }) {
  const [state, formAction] = useActionState(submitLessonRequest, initialLessonState);
  const v = state.values;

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

      <div>
        <label htmlFor="optionId" className={labelCls}>
          Which lesson
        </label>
        <select
          id="optionId"
          name="optionId"
          className={inputCls}
          defaultValue={v.optionId || defaultOptionId || "private-hour"}
        >
          {LESSON_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label} — {formatPriceWithHst(option.priceCents)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="firstName" className={labelCls}>
            First name
          </label>
          <input id="firstName" name="firstName" className={inputCls} defaultValue={v.firstName}
            autoComplete="given-name" />
        </div>
        <div>
          <label htmlFor="lastName" className={labelCls}>
            Last name
          </label>
          <input id="lastName" name="lastName" className={inputCls} defaultValue={v.lastName}
            autoComplete="family-name" />
        </div>
        <div>
          <label htmlFor="email" className={labelCls}>
            Email
          </label>
          <input id="email" name="email" type="email" inputMode="email" className={inputCls}
            defaultValue={v.email} autoComplete="email" />
          <p className="mt-1 text-base">
            Use the address you registered with if you are asking about the free bundler lesson.
          </p>
        </div>
        <div>
          <label htmlFor="phone" className={labelCls}>
            Phone
          </label>
          <input id="phone" name="phone" type="tel" inputMode="tel" className={inputCls}
            defaultValue={v.phone} autoComplete="tel" />
        </div>
      </div>

      <div>
        <label htmlFor="notes" className={labelCls}>
          Anything else (optional)
        </label>
        <textarea id="notes" name="notes" rows={4} defaultValue={v.notes}
          placeholder="Which nights suit you, who else is in your group, what you want to work on."
          className="w-full rounded-lg border-2 border-ink bg-white p-3 text-lg" />
      </div>

      <SubmitButton />
    </form>
  );
}
