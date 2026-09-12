# Registration form field UX: date of birth, skill level, city

Date: 2026-08-04
Status: implemented. `DobField.tsx` is the typed day/year with `autocomplete="bday-*"`,
`SkillLevelSelect.tsx` the explaining picker, `CityField.tsx` the type-ahead that
replaced postal code. Confirmed 2026-09-04.

## Problem

Three fields in section 2 of `RegistrationForm.tsx` ("About you") cost more effort than
they are worth to the people filling them in. The audience skews 50+ and a large share
register on a phone.

1. **Date of birth** is three `<select>` elements. The year list holds ~97 options, so on
   iOS it opens as a wheel at the current year and a player born in 1958 spins through six
   decades. None of the three carries an `autocomplete` attribute, so browser and phone
   autofill never fires. Changing the month silently blanks an already-chosen day
   (`DobField.tsx:57`), which reads as the form losing input. The field also echoes back
   "That makes you 64 - we'll put you in the 65+ group", which the club does not want.
2. **Skill level** is a native `<select>` whose six option labels ("Novice (3.0 - 3.25)")
   say nothing about what that level plays like. The explanations sit in a separate
   collapsed disclosure (`SkillLevelHelp.tsx`) that a registrant must find, open, read,
   and then mentally map back onto the dropdown. A wrong pick is the club's most common
   complaint.
3. **Postal code** asks for data most people are reluctant to type and that the club only
   uses at neighbourhood granularity. City answers the same question with less friction.

## Prior art consulted

- **GOV.UK / NHS date input**: separate text inputs, visible per-part labels,
  `inputmode="numeric"`, no calendar picker for dates a person knows, and explicitly **no
  auto-advance** between boxes - auto-tab breaks backspace correction and screen readers.
- **Google account signup**: named-month dropdown plus typed day and year. The named month
  removes DD/MM vs MM/DD ambiguity without a 100-option year list.
- **Stripe / Shopify checkout**: numeric keypad, validation on blur rather than per
  keystroke.
- **Baymard**: never a calendar widget for birth dates; avoid dropdowns with 90+ options;
  label each sub-field; confirm back what was understood.

The current component already gets two things right - named months, and a live line
confirming what the entry means. The named months stay. The confirmation line goes,
per the club's call.

## 1. Date of birth

`src/components/DobField.tsx`, rewritten.

**Layout.** One row, `grid-cols-[1.6fr_0.7fr_1fr]`, existing `border-2 border-ink`
`min-h-12` controls:

```
Date of birth
For example, March 4 1962.
[ Month        v ]  [ Day ]  [ Year ]
   Month              Day      Year
```

Each control gets a real `<label>` (not only `aria-label`) so sighted users get the same
cue screen-reader users already had. The `<fieldset>`/`<legend>` wrapper stays.

**Controls.**

| Part  | Element              | Attributes                                                        |
| ----- | -------------------- | ----------------------------------------------------------------- |
| Month | `<select>`, 12 named | `autoComplete="bday-month"`, values `01`–`12`                      |
| Day   | `<input type=text>`  | `inputMode="numeric"`, `maxLength=2`, `autoComplete="bday-day"`    |
| Year  | `<input type=text>`  | `inputMode="numeric"`, `maxLength=4`, `autoComplete="bday-year"`   |

Non-digits are stripped on input. There is **no auto-advance** between boxes. The
`autocomplete` tokens are the point of the change as much as the typing is: they let a
saved browser profile fill all three at once, which three bare `<select>` elements cannot
do.

**Month no longer clears the day.** Today `emit()` blanks a day the month can't hold.
Instead the typed day stays on screen and the message line explains the problem, so the
registrant sees what they entered and fixes one character.

**Feedback.** Two lines, both static in structure. Above the controls sits a format
example that never changes: "For example, March 4 1962." Below them sits one
`aria-live="polite"` paragraph, never `role="alert"` (the route announcer also matches
that role - see AGENTS.md), showing an error if there is one and otherwise the reason the
club asks.

- With no error: "We use this for your age group, and to wish you a happy birthday."
- An error appears only once focus leaves the whole fieldset (blur whose `relatedTarget`
  is outside it), never mid-typing, and is specific rather than "invalid date":
 - "Add your birth month." / "Add your birth day." / "Add your birth year."
 - "February 2001 had 28 days."
 - "Use 4 digits for the year, like 1962."
 - "That date hasn't happened yet."
 - "Players need to be at least 4."
- No age or age-group is echoed back in any state.

**Logic placement.** Per the repo convention, the decision lives in a pure function in
`src/lib/dob.ts`, not the component:

```ts
export function dobEntryError(
  month: string, day: string, year: string, today: string,
): string | null;
```

It returns the message above or `null`. `MIN_AGE` becomes an export of `dob.ts`; the
duplicate literal `4` in `DobField.tsx:14` goes. `ageOn` and `bracketFromDob` stay - the
server still derives the age bracket from the stored `dob`; only the on-screen echo is
removed.

## 2. Skill level

New `src/components/SkillLevelSelect.tsx`. Deletes `src/components/SkillLevelHelp.tsx`.

A custom combobox, because a native `<select>` cannot show anything but the option label:

- Trigger: `<button role="combobox" aria-haspopup="listbox" aria-expanded aria-controls>`,
  showing the chosen label or "Choose…".
- Popup: `<ul role="listbox">` of six `role="option"` rows with `aria-selected`, tracked by
  `aria-activedescendant` on the trigger. It expands **inline below the field**, not as a
  floating overlay, so it scrolls with the page on a phone.
- **Hover or arrow-key sets the active row**, and the active row's description renders in a
  panel **beside** the list from `sm` up, its top flush with the top of the list. Under the
  list it would sit below the fold of six rows, and the player would never see the thing
  they were hovering for. On a phone there is no room to the side, so it stacks underneath
  and the page grows.
- Keyboard: Down/Up move active, Home/End jump, Enter/Space select, Esc closes and returns
  focus to the trigger.
- **Touch path**: phones never hover, so after a pick the chosen level's description stays
  rendered under the closed field. A registrant on a phone still sees what they chose means.
- The popup footer carries the line that used to live in the disclosure: "Not sure? Pick the
  lower one - it is easier to move up than to spend a night outmatched."

Copy comes unchanged from `SKILL_LEVEL_GUIDE` in `src/lib/skill-levels.ts` (still marked
draft pending Lillian's review - this change does not touch the wording).

`RegistrationForm.tsx` already holds `skillLevel` in React state, so the component is a
controlled `value`/`onChange` pair with no hidden input. The admin form at
`src/app/admin/(dashboard)/registrations/new/page.tsx:78` keeps its native `<select>`:
staff, desktop, submitted through a server action, and faster by keyboard as-is.

## 3. City replaces postal code

**Data.** `src/lib/data/canada-cities.ts` - every Ontario municipality (~440) plus the
~60 largest cities in other provinces, as `[name, provinceCode]` pairs, roughly 15KB. No
API key, no per-request billing, no network hop, and nothing a registrant types is sent to
a third party. The list is assembled by hand and must be spot-checked against the Ontario
municipal directory during implementation; it is a static asset, not a live feed, so a
missing small town is expected and handled below.

**Matching.** `src/lib/city.ts` with `src/lib/city.test.ts`:

```ts
export function searchCities(query: string, limit = 8): string[];
```

Case- and accent-insensitive (`montreal` matches `Montréal`), tolerant of hyphens and
apostrophes. Ranking: prefix matches before substring matches; within a rank, Ontario
before other provinces (the club is in Peel), then alphabetical. Returns display strings
of the form `"Milton, ON"` so two Miltons are distinguishable.

**Field.** `src/components/CityField.tsx`, same ARIA combobox shape as the skill picker but
over a text `<input>` (`aria-autocomplete="list"`), `autoComplete="address-level2"` so
browser autofill works. Suggestions filter as the registrant types. **Whatever is typed is
accepted, list or no list** - the suggestions are a convenience, never a gate, so no one is
blocked at the last step of a booking by an absent hamlet. Selecting a suggestion stores the
canonical `"Milton, ON"`; free text is stored as typed.

**Storage.** New migration `supabase/migrations/0016_city.sql`:

```sql
ALTER TABLE dtl_registrations
  ADD COLUMN city VARCHAR(80) NOT NULL DEFAULT '';
```

The `postalCode` column stays in place so historical rows keep their data; nothing writes
to it again. Applied by hand in the Supabase SQL editor before the code ships.

**Code touched.**

- `src/lib/registration-validate.ts:54` - drop the postal validation, add trim and an
  80-character cap on `city`. City stays **optional**, exactly as postal code was.
- `src/lib/queries/registrations.ts:53` select `city`; `:230`/`:248` insert it.
- `src/lib/db/types.ts:97` - add `city`, keep `postal_code` for existing reads.
- `src/components/RegistrationForm.tsx:356-374` - postal input becomes `CityField`. The
  explanatory line changes to say why the club asks: which areas to open courts in next.
- `src/app/admin/(dashboard)/reports/page.tsx:26-40` - group by `city` rather than by FSA.
  Rows created before this change have an empty city and are excluded, with a line saying
  the breakdown starts from when the question changed.
- `src/lib/intake.ts:44` - `fsa()` and its tests go; nothing else calls it.

**Accepted trade-off.** FSA buckets resolved to a neighbourhood inside Mississauga or
Brampton. City does not. The club decided the friction of asking for a postal code is not
worth that resolution.

## Testing

- `src/lib/dob.test.ts` - cases for `dobEntryError`: each missing part, a day past the end
  of a short month, Feb 29 in a common year, a 2- or 5-digit year, a future date, an age
  under `MIN_AGE`, and a valid date returning `null`.
- `src/lib/city.test.ts` - prefix beats substring, Ontario ranks first, accent and case
  folding, `limit` respected, empty query returns nothing.
- e2e `e2e/registration.spec.ts`:
 - the DOB helper at `:5-7` - month keeps `selectOption`, day and year become `fill`;
 - `:27` and `:44` - skill level `selectOption` becomes open-listbox-then-click;
 - a case asserting the active option's description appears in the popup.
- Full gate before calling it done: `npm run lint`, `npm test`, `npm run build`, and
  `npx playwright test e2e/registration.spec.ts`.

## Out of scope

- Admin `registrations/new` keeps `<input type="date">` for DOB and a native `<select>` for
  skill level.
- No paste-a-whole-date parsing in the DOB field. Autofill covers the real case, and
  guessing between DD/MM and MM/DD invites silently wrong birth dates.
- No rewording of the skill level definitions.
