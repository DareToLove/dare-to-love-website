# Youth and camp registration

Design, 2026-08-22.

Today the site can only register an adult who registers themselves.
`/basketball`, `/summer-camp` and `/lead-the-way` are informational pages whose
call to action is `/contact`, and a parent who wants to send a child to camp has
to email the club. This design adds registration for programs where the person
paying is not the person playing.

It covers both youth sports (basketball, Friends of Football, volleyball) and
summer/March Break camp in one build, because they share a record shape and
would otherwise be designed twice.

## The decision that drives everything else

A registration row currently *is* a person: `firstName`, `lastName`, `dob`,
`email` and `phone` on `dtl_registrations` all describe the same human. Youth
splits that human in two.

**The child goes on the row. The guardian's contact details go on the row.**
`firstName`/`lastName`/`dob`/`skillLevel` describe the child who plays;
`email`/`phone` reach the adult who pays. The guardian's name and relationship
live in `dtl_participant_details`.

The alternatives were considered and rejected:

- *Guardian on the row, child in a joined table.* Isolates minors' data, but
  every roster, capacity and admin query has to join to learn who is actually
  playing. The roster is the thing staff carry into a gym; it should not depend
  on remembering a join.
- *Nullable `participantFirstName`/`participantDob` columns.* One table, no
  join, but a nullable pair that every query must `COALESCE`. Miss it once and a
  roster quietly lists the payer instead of the player.

Keeping the player on the row means rosters, capacity counts, `ageBracket`
derivation (`src/lib/dob.ts`) and the admin views keep working with no changes
to how they read the data.

The cost is real and is paid in the section below: the child's name and date of
birth now sit in a table PKLball+ reads, and the guardian's email becomes a paid
email in a table PKLball+ mines for memberships.

## What PKLball+ sees

`docs/handoff/pklballplus-integration.md` grants PKLball+ read access to every
`dtl_*` table, and describes a membership flow where they query
`dtl_registrations` for distinct paid emails and grant a membership to each.

Left alone, that means every camp parent receives a pickleball membership
because their child went to camp, and PKLball+ reads minors' names and dates of
birth.

**Registrations carry an explicit `isYouth` flag, and the handoff document is
amended in the same change.** The amendment states that the membership pull
excludes youth rows, and that the child-identifying columns on a youth row are
out of scope for their read.

`isYouth` is a stored flag rather than something derived from the program or
from the child's age. A program can be renamed or can host both adults and
children, and an adult can register for a youth program as a volunteer; the flow
that took the registration is the thing that knows, so the flow records it.

## Schema

One migration, `supabase/migrations/0022_youth_registrations.sql`, applied by
hand in the Aiven console like every other migration.

### `dtl_registrations`

```sql
ALTER TABLE dtl_registrations
  ADD COLUMN isYouth TINYINT(1) NOT NULL DEFAULT 0;
```

No other column. The child already fits the columns that exist.

### `dtl_participant_details`

Migration 0018 created this table for the emergency contact and said in its own
comment that it was named for what it would hold, not only for what it held that
day. This is that growth.

**Superseded in part on 2026-08-24.** Migration 0023 added `allergies`
(`VARCHAR(500)`) and `medicalNotes` (`TEXT`) to this table for the adult
registration form, after the club asked for them following a heart attack at a
session. `medications` was deliberately folded into `medicalNotes` - at the
moment either matters, somebody is reading both off the same screen. Applying
the block below verbatim now dies on `ER_DUP_FIELDNAME` part-way through, and
MySQL DDL does not roll back. Drop the two columns 0023 already added, and drop
`medications`:

```sql
ALTER TABLE dtl_participant_details
  ADD COLUMN guardianName         VARCHAR(240) NULL,
  ADD COLUMN guardianRelationship VARCHAR(80)  NULL,
  -- allergies and medicalNotes: already added by 0023_participant_medical.sql.
  -- medications: folded into medicalNotes, do not add.
  ADD COLUMN jerseySize           VARCHAR(20)  NULL,
  ADD COLUMN photoConsent         TINYINT(1)   NULL,
  ADD COLUMN leaveUnsupervised    TINYINT(1)   NULL,
  ADD COLUMN authorizedPickup     VARCHAR(500) NULL,
  ADD COLUMN consentRecordedAt    TIMESTAMP    NULL;
```

Every column is nullable, and nothing is backfilled. Rows written before today
have no answer to these questions, and 0018 already established that a visibly
missing value beats an invented one.

Consents store both the answer and `consentRecordedAt`. The question that gets
asked months later is "did they agree, and when" — a bare boolean cannot answer
the second half.

`guardianRelationship` is free text for the same reason `emergencyRelationship`
is: "grandmother", "aunt" and "foster parent" all have to fit.

### Add-ons

Camp sells early drop-off as an extra (late pick-up is not an extra — it is
which package the family buys; see "What camp actually sells"). It is a priced
option on the camp session, not a new concept:

```sql
ALTER TABLE dtl_price_options
  MODIFY kind ENUM('season','session','dropin','addon') NOT NULL;

CREATE TABLE IF NOT EXISTS dtl_registration_addons (
  registrationId INT NOT NULL,
  priceOptionId  INT NOT NULL,
  amountCents    INT NOT NULL,
  PRIMARY KEY (registrationId, priceOptionId),
  CONSTRAINT fk_dtl_regaddon_reg   FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_regaddon_price FOREIGN KEY (priceOptionId)
    REFERENCES dtl_price_options(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

`amountCents` is snapshotted on the join row for the reason migration 0017 wrote
down when the full-week rate moved from $275 to $300: a price change must change
the offer, never what somebody was already sold.

`ON DELETE CASCADE` matches the other registration children, so the e2e teardown
continues to need only the parent delete.

### Capacity and dates

A camp week is not a new entity. `dtl_session_dates` is reseeded to hold every
camp weekday (Monday through Friday) rather than Mondays only, and a purchase
writes every day it covers into `dtl_registration_dates` exactly as a drop-in
purchase writes the nights it bought.

This means per-day capacity is honest — a Thursday can fill while Monday has
room — and `src/lib/capacity.ts` needs no new concept. It also means the roster
for any given camp day is a query that already exists.

It does require the camp session dates to be rewritten, and `npm run seed` is
not the way to do it: seed wipes every real registration in the database along
with the schedule. The camp dates are rewritten by a targeted script in the
manner of `scripts/backfill-geo.ts` — insert the missing weekdays for camp
sessions, touch nothing else, safe to rerun.

## What camp actually sells

The club does not sell camp by the week. `src/lib/camp-2027.ts` holds the rates
transcribed from their 2027 flyer, and the unit of sale is the summer:

| Package | Dates | Hours | Regular 2027 rate |
|---|---|---|---|
| 5 weeks | July 5 – Aug. 6, 2027 | 9:00 am – 3:00 pm | $1,300 |
| 5 weeks | July 5 – Aug. 6, 2027 | 9:00 am – 4:00 pm | $1,425 |
| 5 weeks | July 5 – Aug. 6, 2027 | 9:00 am – 4:55 pm | $1,675 |
| 6 weeks | July 5 – Aug. 13, 2027 | 9:00 am – 3:00 pm | $1,560 |
| 6 weeks | July 5 – Aug. 13, 2027 | 9:00 am – 4:00 pm | $1,800 |
| 6 weeks | July 5 – Aug. 13, 2027 | 9:00 am – 4:55 pm | $1,955 |

Two consequences the earlier draft of this document got wrong, because it was
written against the placeholder seed data (`$300` a week, `$65` a day) rather
than against `camp-2027.ts`:

1. **Late pick-up is not an add-on.** It is which package you buy. The three
   tiers are the same camp ending at 3:00, 4:00 or 4:55.
2. **A camper is not registered for a week.** They are registered for the
   summer, in one of two lengths. Week selection is not a step in the camp flow.

Early drop-off (8:00–9:00 am) is the only true add-on, and it is priced:
`$50` a week, or `$225` bundled across five weeks and `$240` across six —
bundling beats the weekly rate, which is the club's intent and should be how the
form presents it.

These become `dtl_price_options` on the camp session: six `season` rows for the
packages, and early drop-off as `addon` rows.

## Money

`computeAmountCents` in `src/lib/queries/registrations.ts` gains the add-on sum:
base package, plus selected add-ons, before tax.

`src/lib/tax.ts` is not touched. HST and the 2.4% card fee (capped by
Visa/Mastercard surcharge rules, charged pre-HST because the fee is itself
taxable) continue to apply to the subtotal, so the card and e-transfer paths
cannot quote different totals — which is the entire reason that file exists.

Payment is in full at registration. The club confirmed this on 2026-08-24: no
deposits and no instalments, which is what the existing Stripe Checkout and
e-transfer paths already do. A $1,955 six-week package is a large single
payment, so nothing here changes, but it is worth knowing that the amount is
that size when the confirmation copy gets written.

## Receipts for child care expenses

The club confirmed on 2026-08-24 that parents need a receipt they can use to
claim child care expenses.

This matters because a Canadian day camp is a deductible child care expense on
form T778, and the deduction depends on the receipt carrying the right details.
For care provided by an organization rather than an individual, the receipt has
to show the organization's name and address and the services provided. The
caregiver's SIN is only required when the provider is an individual, so DARE to
LOVE — an organization — does not collect or print one.

The registration confirmation email is therefore not sufficient on its own. A
child care receipt needs, at minimum:

- the club's legal name and address
- the **child's** name — which is why the child being on the registration row
  matters here too
- the amount paid and the date it was paid
- the dates of care the payment covers
- a receipt number, so a reissued receipt can be told from the original

Two things follow for the build:

1. Receipts are **generated from the registration**, not hand-written. A paid
   camp registration can produce its receipt at any time, including a year later
   at tax time, which means the receipt is a page or PDF derived from stored
   data rather than a one-shot email attachment.
2. Staff need to be able to reissue one. `/admin/registrations` gains a receipt
   action for paid camp registrations.

Open: the club's legal name and address as they should appear on a receipt, and
whether their accountant wants a specific format or number series. Those are
answers to collect, not decisions to make here.

Youth sports registrations are not child care and get no such receipt.

## Form architecture

`src/components/RegistrationForm.tsx` is 667 lines and holds package selection,
the drop-in calendar, drop-in and promo codes, seat holds, the waiver and both
payment paths. Youth and camp need most of that and a different set of fields.

The shared parts are extracted first, with no behavior change:

- `src/lib/useSeatHold.ts` — hold acquisition, recheck, expiry countdown
- `src/components/PackagePicker.tsx`
- `src/components/DateCalendar.tsx`
- `src/components/DiscountCodes.tsx` — drop-in and promo code boxes
- `src/components/WaiverStep.tsx`
- `src/components/PaymentStep.tsx`
- `src/components/BookingSummary.tsx` already exists and is unchanged

Three thin components then compose them:

- `AdultRegistrationForm` — today's behavior, today's props
- `YouthRegistrationForm`
- `CampRegistrationForm`

`src/app/(public)/register/[sessionId]/page.tsx` already selects `p.slug AS
program_slug` in its query, so choosing the form is a switch on a value the page
has.

The extraction is proven by the suite that exists: `e2e/registration.spec.ts`,
`e2e/finder-calendar.spec.ts` and the unit tests must pass unchanged. If the
extraction requires a spec to be edited, it changed behavior and the step is
wrong.

Copy-and-diverge was rejected: it would put a second and third copy of seat
holds, code redemption and the payment step into production, and a fix to any of
them would have to be made three times.

A single config-driven form was also rejected: the component would become more
abstract than the thing it renders, and the three flows differ in step order,
not only in field lists.

## Flows

### Youth sports

Steps: package, child, guardian, consents, waiver, pay.

- **Child** — first and last name, date of birth (which drives `ageBracket`
  through `src/lib/dob.ts`), youth skill band into the existing `skillLevel`
  column, jersey size.
- **Guardian** — name, relationship, email, phone. These are the row's `email`
  and `phone`, so confirmation email, payment reminders and the `DTL-XXXXXX`
  e-transfer reference all reach the adult with no change to the email layer.
- **Consents** — emergency contact (existing, required), photo/media consent,
  allergies, medications, medical notes.

`/basketball` replaces its `/contact` button with a link into the finder.

### Camp

Steps: package, early drop-off, camper, guardian, consents, waiver, pay.

- **Package** — one of the six in "What camp actually sells": five or six weeks,
  ending 3:00, 4:00 or 4:55. Choosing one writes every camp day it covers into
  `dtl_registration_dates`, which is what makes the daily roster and per-day
  capacity work.
- **Early drop-off** — weekly or bundled, folded into the total pre-HST. The
  bundle is cheaper than the weekly rate times the number of weeks, so the form
  shows both and says so rather than making a parent do the arithmetic.
- **Consents** — as youth, plus leave-unsupervised (an explicit yes or no, with
  `consentRecordedAt`) and authorized pick-up names.
- Camp asks no jersey size and no skill band.

There is no week-picking step. A camper is registered for the summer.

`/summer-camp` already renders `LocationFinder` when camp sessions exist, so it
needs no change beyond the sessions being real. Note that the finder is built
around choosing a location and a night, which fits pickleball; camp has one
package list and (for 2027) one location, so the camp page may want to link
straight into registration rather than through the finder. That is a UI
question for implementation, not a schema one.

### Waiver

The waiver copy must say that the guardian signs on the child's behalf. That
wording is the club's to write, not this design's to invent. Implementation
leaves a clearly-marked placeholder and the club supplies the text, in the same
way `/lock-it-in` carries the camp cancellation and disclosure language the club
wrote.

## One child per checkout

A guardian registering two children goes through the flow twice.

Multi-child checkout was considered and deferred. It would touch the deepest
parts of the system at once: seat holds would have to reserve N seats,
`insertRegistration` would become a multi-row atomic write, the Stripe webhook
would have to mark N rows paid idempotently across a three-day retry window, and
one e-transfer reference would cover several seats. None of that is hard in
isolation; all of it at once, in the path that takes money, is how a booking
system breaks.

The friction is real for camp families and is the obvious candidate for the
next iteration.

## Admin and roster

- `/admin/registrations` shows the child as the registrant, because the child is
  on the row, with the guardian's name beside them and a youth marker.
- `src/lib/queries/roster.ts` and the `cron/daily-roster` email gain an allergy
  and medical indicator, and for camp the pick-up authorization. Staff carrying
  a roster into a gym are exactly who needs to know that a camper cannot leave
  with anyone but a named adult.
- Medical fields and consents are admin-only, behind the dashboard auth that
  already guards `/admin`.

## Testing

Per the house rule, calculation lives in pure functions in `src/lib/*.ts` with a
sibling `*.test.ts`:

- add-on totals, including the interaction with HST and the card fee
- expansion of a chosen week into its five session dates
- consent recording, including that a declined consent is stored as a "no" and
  not as an absent row

End-to-end specs cover both new flows. They book under
`e2e+<ms>@example.com` — the shape `e2e/global-teardown.ts` cleans up. A spec
that books under any other address leaves rows behind that count against a real
session's capacity.

## Build order

1. Extract the shared components. No behavior change; existing suite green.
2. Migration `0022`, plus the amendment to
   `docs/handoff/pklballplus-integration.md`.
3. Youth sports flow. Closest in shape to the adult flow, so the guardian model
   gets proven on the simpler case.
4. Camp flow: weekday reseed, week selection, add-ons.

Each step ships green: lint, unit tests and `npm run build`, with e2e run for
anything touching the booking flow.

## Open questions

Answered on 2026-08-24 and folded into this document: payment is in full (no
deposits), parents need a child care receipt, and camp add-on pricing already
existed in `src/lib/camp-2027.ts` — it was never actually missing.

Still open:

- **Waiver wording for a guardian signature.** Blocking for both flows. The
  club's to write.
- **The club's legal name and address for receipts**, and whether their
  accountant wants a particular receipt format or numbering. Blocking for camp
  receipts, not for taking the registration.
- **2027 camp dates are not confirmed.** The club expects July 5 – Aug. 13,
  which is exactly the six-week package already in `camp-2027.ts`, so the flyer
  and the code agree. Registration should not open on unconfirmed dates.
- **Camp sessions in the database are still placeholder.** `scripts/seed.ts`
  invents camp locations and a `$300` week. The six real packages have to reach
  `dtl_price_options`, and the camp days have to reach `dtl_session_dates`,
  before any of this is real.
- **Is one camp location right for 2027?** The seed carries three (St. Veronica,
  St. Raymond, St. Teresa of Avila) while the 2027 material speaks of St.
  Raymond families and says the location is subject to permit. Registration
  needs to know which locations exist before it can offer them.
- **PKLball+ acknowledgement.** The handoff amendment is a change to a contract
  with another team. They need a heads-up, not just a commit.
- **Staff-editable scheduling.** The club has asked for the ability to manage
  camp dates and correct wrong dates on the site themselves. Today the schedule
  is transcribed into `scripts/data/schedule-2026-27.ts` and seeded, and
  `AGENTS.md` explicitly says not to hand-edit rows. Giving staff that control
  is its own design, not part of this one.
