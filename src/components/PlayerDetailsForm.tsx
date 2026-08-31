"use client";

import { useState } from "react";
import { Button } from "./Button";
import { CityField } from "./CityField";
import { DobField } from "./DobField";
import { SkillLevelSelect } from "./SkillLevelSelect";

/**
 * The details a player saves once on their account.
 *
 * The same questions the registration form asks about the person, minus the
 * booking and minus health: allergies and medical notes are asked fresh at
 * every booking and are never stored here. See the note at the top of
 * src/lib/player-prefill.ts.
 *
 * Client-side because three of the fields already are (the month/day/year date
 * entry, the city type-ahead and the skill picker with its definitions panel) -
 * reusing them is the point, since a player who has registered before meets the
 * same controls in the same order. Their values ride to the server action in
 * hidden inputs; everything else posts itself.
 */
export function PlayerDetailsForm({
  action,
  initial,
  submitLabel,
}: {
  action: (formData: FormData) => void;
  initial: {
    firstName: string;
    lastName: string;
    phone: string;
    dob: string;
    skillLevel: string;
    city: string;
    emergencyName: string;
    emergencyPhone: string;
    emergencyRelationship: string;
  };
  submitLabel: string;
}) {
  const [dob, setDob] = useState(initial.dob);
  const [skillLevel, setSkillLevel] = useState(initial.skillLevel);
  const [city, setCity] = useState(initial.city);

  const inputCls =
    "w-full min-h-12 border-2 border-ink px-4 text-lg bg-white placeholder:text-ink/50";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <form action={action} data-clarity-mask="true" className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <div id="field-firstName">
          <label htmlFor="firstName" className={labelCls}>First name</label>
          <input
            id="firstName"
            name="firstName"
            required
            autoComplete="given-name"
            defaultValue={initial.firstName}
            className={inputCls}
          />
        </div>
        <div id="field-lastName">
          <label htmlFor="lastName" className={labelCls}>Last name</label>
          <input
            id="lastName"
            name="lastName"
            required
            autoComplete="family-name"
            defaultValue={initial.lastName}
            className={inputCls}
          />
        </div>
      </div>

      <div id="field-phone">
        <label htmlFor="phone" className={labelCls}>Phone</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          required
          autoComplete="tel"
          placeholder="905 555 0100"
          defaultValue={initial.phone}
          className={inputCls}
        />
      </div>

      <div id="field-dob">
        <DobField value={dob} onChange={setDob} labelCls={labelCls} inputCls={inputCls} />
        <input type="hidden" name="dob" value={dob} />
      </div>

      <div id="field-skillLevel">
        <p className={labelCls}>Skill level</p>
        <SkillLevelSelect value={skillLevel} onChange={setSkillLevel} inputCls={inputCls} />
        <input type="hidden" name="skillLevel" value={skillLevel} />
      </div>

      <div id="field-city">
        <CityField value={city} onChange={setCity} labelCls={labelCls} inputCls={inputCls} />
        <input type="hidden" name="city" value={city} />
      </div>

      <fieldset className="rounded-xl border-2 border-ink p-5">
        <legend className="px-2 font-display text-xl uppercase">Emergency contact</legend>
        <div className="space-y-6">
          <div id="field-emergencyName">
            <label htmlFor="emergencyName" className={labelCls}>Their name</label>
            <input
              id="emergencyName"
              name="emergencyName"
              required
              defaultValue={initial.emergencyName}
              className={inputCls}
            />
          </div>
          <div id="field-emergencyPhone">
            <label htmlFor="emergencyPhone" className={labelCls}>Their phone</label>
            <input
              id="emergencyPhone"
              name="emergencyPhone"
              type="tel"
              required
              placeholder="905 555 0100"
              defaultValue={initial.emergencyPhone}
              className={inputCls}
            />
          </div>
          <div id="field-emergencyRelationship">
            <label htmlFor="emergencyRelationship" className={labelCls}>
              How they are related to you
            </label>
            <input
              id="emergencyRelationship"
              name="emergencyRelationship"
              required
              placeholder="Spouse, son, friend"
              defaultValue={initial.emergencyRelationship}
              className={inputCls}
            />
          </div>
        </div>
      </fieldset>

      <Button type="submit" size="lg" className="w-full">{submitLabel}</Button>
    </form>
  );
}
