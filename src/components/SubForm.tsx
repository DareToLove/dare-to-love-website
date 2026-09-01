"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { DobField } from "@/components/DobField";
import { SkillLevelSelect } from "@/components/SkillLevelSelect";
import { submitSub } from "@/app/(public)/sub/[token]/actions";
import { initialSubState, type SubField } from "@/lib/night-sub";
import { WAIVER_SUMMARY, WAIVER_TEXT, MEDIA_CONSENT_TEXT, REFUND_POLICY_TEXT } from "@/lib/waiver";

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Saving…" : "Take this spot"}
    </Button>
  );
}

/**
 * What a sub tells us before they can play.
 *
 * The same questions registration asks, minus everything about money: the seat
 * is bought. A client component holding action state rather than a redirect
 * with an error in the query string, for the reason the contact form gives - a
 * redirect re-renders with empty boxes, and somebody doing the club a favour at
 * short notice will not fill this in twice.
 *
 * The date of birth and skill level come from the same two controls the
 * registration form uses, so a sub who later registers properly meets fields
 * they have already seen.
 */
export function SubForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(submitSub, initialSubState);
  const v = state.values;
  const [dob, setDob] = useState(v.dob);
  const [skill, setSkill] = useState(v.skillLevel);

  const errorFor = (field: SubField) => state.problems.find((p) => p.field === field)?.message;
  const fieldError = (field: SubField) => {
    const message = errorFor(field);
    return message ? (
      <p id={`error-${field}`} className="mt-1 text-lg font-bold text-brand">
        {message}
      </p>
    ) : null;
  };
  const problemProps = (field: SubField) =>
    errorFor(field) ? { "aria-invalid": true as const, "aria-describedby": `error-${field}` } : {};

  return (
    <form action={formAction} className="mt-6 space-y-6">
      <input type="hidden" name="token" value={token} />

      {/* Inside the form: somebody moving through with a screen reader should
          meet the summary on the way to the boxes it is about. */}
      {state.problems.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border-2 border-brand bg-brand-tint px-4 py-3 text-lg"
        >
          <p className="font-bold">
            {state.problems.length === 1
              ? "Please check one answer below."
              : `Please check ${state.problems.length} answers below.`}
          </p>
          <ul className="mt-2 list-disc pl-6">
            {state.problems.map((p) => (
              <li key={p.field}>
                <a href={`#field-${p.field}`} className="underline decoration-2">
                  {p.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div id="field-firstName">
          <label htmlFor="firstName" className={labelCls}>
            First name
          </label>
          <input
            id="firstName"
            name="firstName"
            className={inputCls}
            defaultValue={v.firstName}
            autoComplete="given-name"
            {...problemProps("firstName")}
          />
          {fieldError("firstName")}
        </div>
        <div id="field-lastName">
          <label htmlFor="lastName" className={labelCls}>
            Last name
          </label>
          <input
            id="lastName"
            name="lastName"
            className={inputCls}
            defaultValue={v.lastName}
            autoComplete="family-name"
            {...problemProps("lastName")}
          />
          {fieldError("lastName")}
        </div>
        <div id="field-email">
          <label htmlFor="email" className={labelCls}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            className={inputCls}
            defaultValue={v.email}
            autoComplete="email"
            {...problemProps("email")}
          />
          {fieldError("email")}
        </div>
        <div id="field-phone">
          <label htmlFor="phone" className={labelCls}>
            Phone
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            className={inputCls}
            defaultValue={v.phone}
            autoComplete="tel"
            {...problemProps("phone")}
          />
          {fieldError("phone")}
        </div>

        <div id="field-dob" className="sm:col-span-2">
          <input type="hidden" name="dob" value={dob} />
          <DobField value={dob} onChange={setDob} labelCls={labelCls} inputCls={inputCls} />
          {fieldError("dob")}
        </div>

        <div id="field-skillLevel" className="sm:col-span-2">
          <label className={labelCls}>Skill level</label>
          <input type="hidden" name="skillLevel" value={skill} />
          <SkillLevelSelect value={skill} onChange={setSkill} inputCls={inputCls} />
          {fieldError("skillLevel")}
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 font-display text-2xl uppercase">Emergency contact</legend>
        <p className="mb-4 text-lg">
          Somebody we can reach if you get hurt - not your own number.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          <div id="field-emergencyName">
            <label htmlFor="emergencyName" className={labelCls}>
              Their name
            </label>
            <input
              id="emergencyName"
              name="emergencyName"
              className={inputCls}
              defaultValue={v.emergencyName}
              {...problemProps("emergencyName")}
            />
            {fieldError("emergencyName")}
          </div>
          <div id="field-emergencyPhone">
            <label htmlFor="emergencyPhone" className={labelCls}>
              Their phone
            </label>
            <input
              id="emergencyPhone"
              name="emergencyPhone"
              type="tel"
              className={inputCls}
              defaultValue={v.emergencyPhone}
              {...problemProps("emergencyPhone")}
            />
            {fieldError("emergencyPhone")}
          </div>
          <div id="field-emergencyRelationship" className="sm:col-span-2">
            <label htmlFor="emergencyRelationship" className={labelCls}>
              How they are related to you
            </label>
            <input
              id="emergencyRelationship"
              name="emergencyRelationship"
              className={inputCls}
              placeholder="Wife, son, friend"
              defaultValue={v.emergencyRelationship}
              {...problemProps("emergencyRelationship")}
            />
            {fieldError("emergencyRelationship")}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-display text-2xl uppercase">Health</legend>
        <p className="mb-4 text-lg">
          Only the coach on the night sees these. Leave them blank if there is nothing to say.
        </p>
        <div className="space-y-5">
          <div id="field-allergies">
            <label htmlFor="allergies" className={labelCls}>
              Allergies (optional)
            </label>
            <input
              id="allergies"
              name="allergies"
              className={inputCls}
              placeholder="Peanuts, bee stings"
              defaultValue={v.allergies}
              autoComplete="off"
              {...problemProps("allergies")}
            />
            {fieldError("allergies")}
          </div>
          <div id="field-medicalNotes">
            <label htmlFor="medicalNotes" className={labelCls}>
              Anything else we should know (optional)
            </label>
            <textarea
              id="medicalNotes"
              name="medicalNotes"
              rows={3}
              className={`${inputCls} min-h-24 py-3`}
              placeholder="Asthma, inhaler in my bag. Heart condition. Diabetic."
              defaultValue={v.medicalNotes}
              autoComplete="off"
              {...problemProps("medicalNotes")}
            />
            {fieldError("medicalNotes")}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-4 font-display text-2xl uppercase">Waiver</legend>
        <p className="mb-3 text-lg">{WAIVER_SUMMARY}</p>
        <details className="mb-4 border-2 border-ink p-4">
          <summary className="cursor-pointer text-lg font-bold">Read the full waiver</summary>
          <div className="mt-3 space-y-3 text-base">
            <p>{WAIVER_TEXT}</p>
            <p>{MEDIA_CONSENT_TEXT}</p>
            <p>{REFUND_POLICY_TEXT}</p>
          </div>
        </details>
        <div id="field-waiver">
          <label className="flex cursor-pointer items-start gap-3 text-lg">
            <input
              type="checkbox"
              name="waiver"
              defaultChecked={v.waiverAccepted}
              className="mt-1 h-6 w-6 accent-[#e22b2b]"
              {...problemProps("waiver")}
            />
            <span>I have read the waiver and media consent, and I agree.</span>
          </label>
          {fieldError("waiver")}
        </div>
      </fieldset>

      <SubmitButton />
    </form>
  );
}
