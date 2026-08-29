---
target: the public website
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
timestamp: 2026-08-29T18-26-54Z
slug: src-app-public-page-tsx
---
Method: dual-agent (A: design review, isolated · B: detector + browser evidence, isolated)

Target: `src/app/(public)/page.tsx` — the public booking path (home, /pickleball, /register/[sessionId]). Reviewed live at localhost:3000, 1440x900 and 390x844.

## Design Health Score

| # | Heuristic | Score | Key issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Seat-hold countdown appears as an unframed red line the instant a night is picked; what happens at zero is only explained after it hits zero. |
| 2 | Match System / Real World | 3 | Home promises "No accounts, no long forms"; the register page measures 6017px on a phone (7.1 screens, 18 controls). |
| 3 | User Control and Freedom | 2 | No route back from register to the finder, and a seat hold cannot be deliberately released. |
| 4 | Consistency and Standards | 3 | Cards `rounded-xl`, pills `rounded-full`, every input square; confirmation success mark is `bg-brand` red while `--go-green` is the system success colour. |
| 5 | Error Prevention | 1 | No `required`, no `aria-invalid`, no inline errors anywhere on the registration form. |
| 6 | Recognition Rather Than Recall | 2 | Drop-in calendar renders 30 cells of which 2 are actionable, dead ones at 1.83:1; card fee given as a rate beside a pre-tax total. |
| 7 | Flexibility and Efficiency | 3 | Prefill, household picker, collapsed summary, `?date=` deep links are all strong - and all behind sign-in, while guests are the majority path. |
| 8 | Aesthetic and Minimalist Design | 3 | Three stacked notice panels sit above "1. Choose your package". |
| 9 | Error Recovery | 2 | Messages are excellent and human, but arrive one at a time in a `<p>` in section 5, with no focus move and no scroll. |
| 10 | Help and Documentation | 3 | Field help is real and warm; nothing explains what an e-transfer registration requires before commitment, and no phone help at payment. |
| **Total** | | **25/40** | **Needs work** |

No heuristic scored n/a - every one has a live surface here.

## Design Specificity Verdict

**Grounded at the component and copy layer; generic at the composition layer of the home page.**

LLM assessment: the specificity evidence is in decisions, not decoration. `globals.css:60-62` sets `html { font-size: 18px }`, re-scaling every rem token for the 50+ eye. `DobField.tsx:13-27` rejects the native date input (its picker opens on today; reaching 1958 is six decades of scrolling) and rejects three selects (a 97-option year wheel, and selects cannot be autofilled), landing on named-month plus typed day/year with `autocomplete="bday-*"`. `tax.ts:43-75` sources the 2.4% cap to Visa/Mastercard surcharge rules and charges it pre-HST because the fee is itself taxable. `holds.ts:1-13` writes down the argument for a 10-minute unextendable hold. None of these could be lifted into another product.

The home page composition is the stock 2026 landing sequence: 100dvh photo hero with eyebrow pill and two CTAs, 3-up stat band, program cards with hover lift, dark numbered 01/02/03 steps, image/copy split, yellow CTA slab, 4-column footer. Two specifics make it worse. The hero photo is captioned "Young athletes cheering courtside during a lively basketball game" under an H1 whose primary CTA is "Find a pickleball game" and a subhead leading with "adults 50+" - no 50+ person appears above the fold at either viewport, while `pickleball-community-hero.png` ("Older adults enjoying a community pickleball game") sits in a card 2.5 screens down. And `page.tsx:51-55` renders an illustrated explanation of how court search works while a live database of 23 courts with real dates, prices and spot counts sits one route away and appears nowhere on the page.

Deterministic scan: CLI over `src/app/(public)` and `src/components` returned exit 2 with one finding - `side-tab` (border-l-4) at `src/components/admin/CalendarEventButton.tsx:160`, which is an admin print view outside this target and a plausible false positive: the left border marks allergy/medical text as a safety callout, not decorative card chrome. A separate CSS pass found `codex-grid-background` at `src/app/globals.css:84` (advisory, two-axis grid-line gradient).

Visual overlays: injection succeeded on all three views; the live server was started, used, and confirmed stopped. Browser findings, by view:

- **Home** - `cramped-padding` x3 (0px vertical padding on all three CTAs, `min-h-14 px-7 text-xl`), `all-caps-body` (34 chars uppercase on the hero eyebrow), `overused-font` (montserrat 60%), `cream-palette`, `image-hover-transform` x2.
- **/pickleball** - `nested-cards` x23 (card inside card), `skipped-heading` (h1 "Find a court and play" straight to h3 "St. Francis Xavier"), `dark-glow` (coloured box-shadow on the sticky bar), `overused-font` (82%), `cream-palette`.
- **/register/100** - `first-viewport-column-overflow` (one column at 352% of viewport height beside a sibling at 58%), `line-length` x2 (~124 and ~120 chars per line), `all-caps-body` (uppercase legend), `cramped-padding`, `overused-font` (87%), `cream-palette`.

Where they agree: the finder page's density. A counted "14 controls above 23 cards, each with three targets - roughly 70 targets on one page" and called out the heavy-shadowed sticky bar; the detector independently returned 23 `nested-cards` and `dark-glow` on the same element. The register page's length: A measured 6017px and 7.1 phone screens; the detector measured one column at 352% of viewport beside a sibling at 58%.

Where the detector won: `skipped-heading` on /pickleball. A missed it; it is a real a11y defect, h1 to h3 with no h2.

False positives: `cream-palette` fires on `rgb(255,253,244)`, which is the documented `paper` token, not drift. `all-caps-body` on `legend.font-display.uppercase` is the documented house style for headings - though the hero *eyebrow* instance is a genuine hit, since 34 characters of uppercase in a rounded-full pill wraps to two lines on mobile.

## Overall Impression

This is a product whose components are better than its pages. The court card, the date field, the health-question handling and the availability badge are all genuinely well designed - several of them better than the commercial equivalents. What lets them down is everything around them: a home page that describes the product instead of showing it, a registration form that fails one error at a time, and a price that is never stated in full until after the visitor has committed. The single biggest opportunity is that almost every fix is small and local. None of the top issues needs a redesign.

## What's Working

**`DobField.tsx` is a masterclass in designing for the actual user.** It rejects the native date input and the three-select pattern for stated, correct reasons, lands on named-month plus typed day/year with `autocomplete="bday-*"` so a saved browser profile fills it in one gesture, refuses auto-advance (which steals the caret mid-correction), holds errors until the group loses focus, and keeps the typed day visible when the month cannot hold it rather than silently blanking the box.

**Health data is treated as a design problem, not a field list.** Allergies and medical notes are never prefilled - not from a past booking, not from PKLball+ - and are wiped whenever the household picker changes person, with the reasoning recorded in the source. Combined with "only our staff see them" and a folded default, the highest-stakes question on the form is the best-handled one.

**Availability is honest, tiered, and never colour-alone.** `AvailabilityBadge.tsx` is one source of truth driving the finder card, the summary rail, and the calendar's per-day caption and aria-label. It uses `#8a5a00` (5.25:1) rather than a pale amber and spells out "Only 3 spots left". The scarcity is real data, not a growth pattern, which is why it reads as trustworthy.

## Priority Issues

### [P0] The form validates one error at a time and never marks the field

No input carries `required`, `aria-invalid`, or an inline error. `validateRegistrationInput` returns a single string in fixed order, and the client's own DOB pre-check jumps ahead of that queue. Submitting a completely empty form in the browser produced exactly one message - "Please enter your date of birth." - rendered in section 5, with no scroll, no focus move, and no indication which of 18 controls it meant. Fixing that one yields the next, up to nine sequential round trips, each a full page-length scroll on a phone.

Why it matters: this is what makes a form *feel* too long, which is the club's own stated worry. The length is survivable; the whack-a-mole is not. It falls hardest on the 50+ audience and on screen-reader users, for whom a `<p>` in a distant fieldset is effectively silent.

Fix: return `{ field, message }[]` - keep the message strings verbatim, they are good. Render each under its own field with `aria-invalid` and `aria-describedby`; add a "Please check 4 answers below" summary with in-page anchors; move focus to the first offending field. Delete the DOB pre-check so ordering lives in one place.

Suggested command: `/impeccable harden`

### [P1] The visitor authorizes an amount never shown to them

Every price on the path is pre-tax, and the card fee is a percentage in prose. The real figures - $22.60 e-transfer, $23.15 card on a $20 booking - first appear on Stripe's page or the confirmation screen. `tax.ts` already computes all of it and the confirmation page prints it, so this is a choice, not a limitation. The comment justifying it cites the risk of two totals disagreeing, but both come from the same function, so they cannot.

Fix: itemize in `BookingSummary` (Subtotal / HST / Total) and put each method's own figure on its button: "Pay by Interac e-Transfer - $22.60", "Pay by card - $23.15 (includes 2.4% fee)".

Suggested command: `/impeccable clarify`

### [P1] The confirmation never says which nights were booked

`sessionSummaryFor` returns no dates, so the confirmation page and both emails say only "Mondays · 6:15 pm-8 pm". A player who just bought Sep 21 and Sep 28 has no record of it anywhere. It is the end of the peak-end curve and the one fact the player must act on.

Fix: join `dtl_registration_dates` (already used in `capacity-db.ts` and `night-roster.ts`) in `sessionSummaryFor`; list the dates on the page and in both emails; add an `.ics`. While there, make "Book another night at this court" the primary action instead of "Back to home".

Suggested command: `/impeccable harden`

### [P1] The header emphasizes the one action the visitor does not need

The only filled brand-red button in the desktop header is "Login". Booking has no header presence at all; on mobile "Find a game" is an outline variant *below* the filled Login. Both AGENTS.md and the code comment state booking never requires an account. To a 50+ visitor, "Login" reads as a wall, and it contradicts the home page's own "No accounts" promise three screens down.

Fix: make "Find a game" the filled primary and demote "Login" to a text link. Flip the same order in the mobile menu.

Suggested command: `/impeccable layout`

### [P2] Contrast and density fail the stated audience in a handful of places

Computed against the real tokens: `placeholder:text-ink/50` on white is 2.99:1; calendar non-session days `text-ink/30` is 1.83:1; full/cancelled days 2.32:1; "(optional)" 3.93:1. The placeholders are load-bearing - "Spouse, son, neighbour…", "Peanuts, bee stings, penicillin…" are the only examples given for those fields. Alongside this, at 390px the court search input measures 175x51px with its placeholder truncated to "Search by", while the Filters button takes 130px of the same row. Body text is 13.8:1 and brand-on-paper 5.9:1, so this is a handful of opacity values, not a systemic problem - the cheapest fix on the list.

Fix: a dedicated `--placeholder: #5a5f75` (about 4.6:1); lift disabled calendar days to `ink/55` and let the strikethrough carry the meaning; give "(optional)" the existing `--muted`. Under `sm`, stack the search field and the Filters button on separate rows.

Suggested command: `/impeccable audit`

## Persona Red Flags

**Margaret, 68, first pickleball night, iPhone.** The header's loudest element says "Login" and she has no account. The hero shows teenagers playing basketball under "adults 50+". On /pickleball the search box says "Search by" and the filter pills are below the fold, so she scrolls all 23 cards. On the register page a red countdown starts the moment she picks a night, with 18 fields to go. She misses one box and is told one thing at a time with no indication of where.

**Dave, 54, buying a $10 drop-in on his phone at lunch.** The calendar opens on a month with two live cells among 28 near-invisible ones. Two "optional code" boxes with identical Apply buttons and no stated difference. The sticky bar says "Total: $20 +tax" and the "+tax" never resolves. The confirmation and email never say September 21 and 28 - he books, forgets, no-shows against a spot the hold system fought to protect.

**Priya, 41, registering her 11-year-old.** The form asks for *her* skill level and *her* date of birth with no field saying who is playing - the household picker only renders for a signed-in returning player. `dob` derives `age_bracket`, so entering her own silently files an adult. "Please don't use your own number" for the emergency contact is right for an adult player and wrong for her - she *is* the contact - and validation will reject her phone with a message that does not fit her case.

## Minor Observations

- The "Adults & 50+" tag uses `icon: "pin"`; pin means *location* everywhere else in the product.
- Mobile hero eyebrow "COMMUNITY SPORTS SINCE 1999" wraps to two lines inside a `rounded-full` pill - a stadium shape around a two-line block.
- `SisterSiteNote` appears on the home page, at the top of the register form, and on the confirmation page. Pointing a mid-form visitor at another booking front door is unusual.
- No skip link, and `<main>` has no id - keyboard users tab six nav items on every page.
- `RegistrationForm.tsx:538` and `:878` hardcode `accent-[#e22b2b]`, a red that is neither `--brand-red` nor in the `@theme`.
- `DateCalendar.tsx:173` - the month label is `aria-live="polite"` but the arrows do not move focus, so a keyboard user loses their place in a re-rendered grid.
- `HEARD_ABOUT_OPTIONS` is club marketing research sitting inside the friction the club is worried about. It belongs on the confirmation page.
- One font family carries 60-87% of all text across the three views.

## Questions to Consider

1. The home page has 23 live courts with dates and spot counts one route away, and instead shows an illustrated three-step explanation of how court search works. What would the home page be if the hero *were* the finder?
2. The club says the form is too long, and the answer so far has been to fold sections away for signed-in returners - but most bookings are guests, who see all 18 fields. Which of skill level, city, "how did you hear about us" and emergency relationship survives a rule that a field must either block a booking or protect a player?
3. `tax.ts` computes the exact figure and the confirmation page prints it. What is gained by refusing to show it beside the button?
4. The waiver bundles liability release with perpetual commercial media consent for five entities. What does the club lose by splitting the two checkboxes, and what does it risk by not?
5. The seat hold argues in its own comment that it is reassurance, not pressure. If that is true, why is it red?
