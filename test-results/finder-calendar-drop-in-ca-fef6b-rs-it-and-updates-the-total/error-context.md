# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: finder-calendar.spec.ts >> drop-in calendar >> removing a day from the recap clears it and updates the total
- Location: e2e\finder-calendar.spec.ts:77:7

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('button[aria-pressed]').first()
    - locator resolved to <button disabled type="button" aria-pressed="false" title="Mon, Sep 21, 2026, 6:15 pm–8 pm, full" aria-label="Mon, Sep 21, 2026, 6:15 pm–8 pm, full" class="flex min-h-11 flex-col items-center justify-center rounded-md border-2 text-base font-bold leading-tight border-ink/30 text-ink/40 line-through">21</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
      - waiting 100ms
    10 × waiting for element to be visible, enabled and stable
       - element is not enabled
     - retrying click action
       - waiting 500ms

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - banner [ref=e2]:
    - generic [ref=e3]:
      - link "DARE to LOVE Sports Club" [ref=e4] [cursor=pointer]:
        - /url: /
        - img "DARE to LOVE Sports Club" [ref=e5]
      - navigation "Main navigation" [ref=e6]:
        - link "Pickleball" [ref=e7] [cursor=pointer]:
          - /url: /pickleball
        - link "Basketball" [ref=e8] [cursor=pointer]:
          - /url: /basketball
        - link "Summer Camp" [ref=e9] [cursor=pointer]:
          - /url: /summer-camp
        - link "Our Story" [ref=e10] [cursor=pointer]:
          - /url: /who-we-are
        - link "Volunteer" [ref=e11] [cursor=pointer]:
          - /url: /volunteer
        - link "Contact" [ref=e12] [cursor=pointer]:
          - /url: /contact
        - link "Register" [ref=e13] [cursor=pointer]:
          - /url: /pickleball
  - main [ref=e14]:
    - generic [ref=e15]:
      - 'heading "Register: St. Francis Xavier" [level=1] [ref=e16]'
      - paragraph [ref=e18]:
        - strong [ref=e19]: Also on PKLball+.
        - text: You can book these same courts on our sister site,
        - link "pklballplus.com" [ref=e20] [cursor=pointer]:
          - /url: https://pklballplus.com
        - text: (opens in a new tab).
      - generic [ref=e22]:
        - complementary [ref=e23]:
          - generic [ref=e24]:
            - heading "Your booking" [level=2] [ref=e25]
            - paragraph [ref=e26]: St. Francis Xavier
            - paragraph [ref=e27]: Mondays · 6:15 pm–8 pm
            - paragraph [ref=e28]: 50 Bristol Rd. W., Mississauga
            - paragraph [ref=e29]: Enter front door
            - paragraph [ref=e30]: Gyms ABC; 4-6 courts
            - paragraph [ref=e31]: "Who plays: Open - all levels welcome"
            - paragraph [ref=e33]: 10 spots left
            - separator [ref=e34]
            - generic [ref=e35]:
              - generic [ref=e36]: Drop-in
              - strong [ref=e37]: $10/night + tax
            - paragraph [ref=e38]: Pick your night(s) to see the total.
        - generic [ref=e39]:
          - group "1. Choose your package" [ref=e40]:
            - generic [ref=e41]: 1. Choose your package
            - generic [ref=e42]:
              - generic [ref=e43] [cursor=pointer]:
                - radio "Full season (Sep–May) Mon, Sep 21, 2026 – Mon, May 17, 2027 $220 +tax" [ref=e44]
                - generic [ref=e45]:
                  - strong [ref=e46]: Full season (Sep–May)
                  - generic [ref=e47]: Mon, Sep 21, 2026 – Mon, May 17, 2027
                - strong [ref=e48]:
                  - text: $220
                  - generic [ref=e49]: +tax
              - generic [ref=e50] [cursor=pointer]:
                - img [ref=e52]
                - radio "Drop-in $10/night +tax" [checked] [active] [ref=e54]
                - strong [ref=e56]: Drop-in
                - strong [ref=e57]:
                  - text: $10/night
                  - generic [ref=e58]: +tax
            - generic [ref=e59]:
              - paragraph [ref=e60]: "Pick your night(s):"
              - generic [ref=e61]:
                - generic [ref=e62]:
                  - button "Previous month" [disabled] [ref=e63]: ‹
                  - paragraph [ref=e64]: September 2026
                  - button "Next month" [ref=e65]: ›
                - group "September 2026" [ref=e66]:
                  - generic [ref=e67]: Su
                  - generic [ref=e68]: Mo
                  - generic [ref=e69]: Tu
                  - generic [ref=e70]: We
                  - generic [ref=e71]: Th
                  - generic [ref=e72]: Fr
                  - generic [ref=e73]: Sa
                  - generic [ref=e76]: "1"
                  - generic [ref=e77]: "2"
                  - generic [ref=e78]: "3"
                  - generic [ref=e79]: "4"
                  - generic [ref=e80]: "5"
                  - generic [ref=e81]: "6"
                  - generic [ref=e82]: "7"
                  - generic [ref=e83]: "8"
                  - generic [ref=e84]: "9"
                  - generic [ref=e85]: "10"
                  - generic [ref=e86]: "11"
                  - generic [ref=e87]: "12"
                  - generic [ref=e88]: "13"
                  - generic [ref=e89]: "14"
                  - generic [ref=e90]: "15"
                  - generic [ref=e91]: "16"
                  - generic [ref=e92]: "17"
                  - generic [ref=e93]: "18"
                  - generic [ref=e94]: "19"
                  - generic [ref=e95]: "20"
                  - button "Mon, Sep 21, 2026, 6:15 pm–8 pm, full" [disabled] [ref=e96]: "21"
                  - generic [ref=e97]: "22"
                  - generic [ref=e98]: "23"
                  - generic [ref=e99]: "24"
                  - generic [ref=e100]: "25"
                  - generic [ref=e101]: "26"
                  - generic [ref=e102]: "27"
                  - button "Mon, Sep 28, 2026, 6:15 pm–8 pm" [ref=e103]: "28"
                  - generic [ref=e104]: "29"
                  - generic [ref=e105]: "30"
                - generic [ref=e106]:
                  - generic [ref=e107]: Available
                  - generic [ref=e109]: Selected
                  - generic [ref=e111]: Full or cancelled
                  - generic [ref=e113]: Dink & Dash night
            - generic [ref=e115]:
              - generic [ref=e116]: Have a code? (optional)
              - generic [ref=e117]:
                - textbox "Have a code? (optional)" [ref=e118]:
                  - /placeholder: BDAY-7K2Q
                - button "Apply drop-in code" [disabled] [ref=e119]: Apply
          - group "2. About you" [ref=e120]:
            - generic [ref=e121]: 2. About you
            - generic [ref=e122]:
              - generic [ref=e123]:
                - generic [ref=e124]: First name
                - textbox "First name" [ref=e125]
              - generic [ref=e126]:
                - generic [ref=e127]: Last name
                - textbox "Last name" [ref=e128]
              - generic [ref=e129]:
                - generic [ref=e130]: Email
                - textbox "Email" [ref=e131]
              - generic [ref=e132]:
                - generic [ref=e133]: Phone
                - textbox "Phone" [ref=e134]
              - group "Date of birth" [ref=e135]:
                - generic [ref=e136]: Date of birth
                - paragraph [ref=e137]: For example, March 4 1962.
                - generic [ref=e138]:
                  - generic [ref=e139]:
                    - combobox "Month" [ref=e140]:
                      - option "Month" [selected]
                      - option "January"
                      - option "February"
                      - option "March"
                      - option "April"
                      - option "May"
                      - option "June"
                      - option "July"
                      - option "August"
                      - option "September"
                      - option "October"
                      - option "November"
                      - option "December"
                    - generic [ref=e141]: Month
                  - generic [ref=e142]:
                    - textbox "Day" [ref=e143]
                    - generic [ref=e144]: Day
                  - generic [ref=e145]:
                    - textbox "Year" [ref=e146]
                    - generic [ref=e147]: Year
                - paragraph [ref=e148]: We use this for your age group, and to wish you a happy birthday.
              - generic [ref=e149]:
                - generic [ref=e150]: Skill level
                - combobox "Skill level" [ref=e152]:
                  - generic [ref=e153]: Choose…
                  - img [ref=e154]
              - generic [ref=e156]:
                - generic [ref=e157]: City (optional)
                - combobox "City (optional)" [ref=e158]
                - paragraph [ref=e159]: Helps us see which areas to open courts in next. We never ask for your street address.
              - generic [ref=e160]:
                - generic [ref=e161]: How did you hear about us? (optional)
                - combobox "How did you hear about us? (optional)" [ref=e162]:
                  - option "Choose…" [selected]
                  - option "A friend or family member"
                  - option "Facebook or Instagram"
                  - option "Google search"
                  - option "PKLball+ (pklballplus.com)"
                  - option "A club member handed me a card"
                  - option "My church or community group"
                  - option "Saw it at the school or community centre"
                  - option "Other"
          - group "3. Emergency contact" [ref=e163]:
            - generic [ref=e164]: 3. Emergency contact
            - paragraph [ref=e165]: Someone we can reach if you get hurt while you're playing. Please don't use your own number.
            - generic [ref=e166]:
              - generic [ref=e167]:
                - generic [ref=e168]: Contact name
                - textbox "Contact name" [ref=e169]
              - generic [ref=e170]:
                - generic [ref=e171]: Contact phone
                - textbox "Contact phone" [ref=e172]
              - generic [ref=e173]:
                - generic [ref=e174]: How are they related to you?
                - textbox "How are they related to you?" [ref=e175]:
                  - /placeholder: Spouse, son, neighbour…
          - group "4. Waiver" [ref=e176]:
            - generic [ref=e177]: 4. Waiver
            - paragraph [ref=e178]: I understand there are risks in participating, I release the club and its partners from claims, and I consent to photos/video from club events being used for club promotion.
            - group [ref=e179]:
              - generic "Read the full waiver" [ref=e180] [cursor=pointer]
            - generic [ref=e181] [cursor=pointer]:
              - checkbox "I have read the waiver and media consent, and I agree." [ref=e182]
              - generic [ref=e183]: I have read the waiver and media consent, and I agree.
          - group "5. Pay & finish" [ref=e184]:
            - generic [ref=e185]: 5. Pay & finish
            - generic [ref=e186]:
              - generic [ref=e187]: Promo code? (optional)
              - generic [ref=e188]:
                - textbox "Promo code? (optional)" [ref=e189]:
                  - /placeholder: SPRING25
                - button "Apply promo code" [disabled] [ref=e190]: Apply
            - paragraph [ref=e191]: Pick your night(s) above to see the total.
            - generic [ref=e192]:
              - button "Pay by Interac e-Transfer" [ref=e193]
              - button "Pay by card" [ref=e194]
            - paragraph [ref=e195]: E-transfer instructions arrive by email right after you register.
            - paragraph
  - contentinfo [ref=e196]:
    - generic [ref=e197]:
      - generic [ref=e198]:
        - img "DARE to LOVE Sports Club" [ref=e199]
        - paragraph [ref=e200]: Community sport that builds confidence, connection, wellness, and joy, since 1999.
        - paragraph [ref=e201]: Mississauga · Brampton · Bolton
      - generic [ref=e202]:
        - heading "Play" [level=2] [ref=e203]
        - list [ref=e204]:
          - listitem [ref=e205]:
            - link "Pickleball" [ref=e206] [cursor=pointer]:
              - /url: /pickleball
          - listitem [ref=e207]:
            - link "Basketball" [ref=e208] [cursor=pointer]:
              - /url: /basketball
          - listitem [ref=e209]:
            - link "Summer Camp" [ref=e210] [cursor=pointer]:
              - /url: /summer-camp
          - listitem [ref=e211]:
            - link "Lead The Way" [ref=e212] [cursor=pointer]:
              - /url: /lead-the-way
      - generic [ref=e213]:
        - heading "Club" [level=2] [ref=e214]
        - list [ref=e215]:
          - listitem [ref=e216]:
            - link "Our Story" [ref=e217] [cursor=pointer]:
              - /url: /who-we-are
          - listitem [ref=e218]:
            - link "Volunteer" [ref=e219] [cursor=pointer]:
              - /url: /volunteer
          - listitem [ref=e220]:
            - link "Policies" [ref=e221] [cursor=pointer]:
              - /url: /policies
          - listitem [ref=e222]:
            - link "Privacy" [ref=e223] [cursor=pointer]:
              - /url: /privacy
      - generic [ref=e224]:
        - heading "Get in touch" [level=2] [ref=e225]
        - list [ref=e226]:
          - listitem [ref=e227]:
            - link "Email the club" [ref=e228] [cursor=pointer]:
              - /url: mailto:daretolovesportsclub@yahoo.com
          - listitem [ref=e229]:
            - link "Text 416-712-9992" [ref=e230] [cursor=pointer]:
              - /url: sms:4167129992
          - listitem [ref=e231]: Text messages only
        - generic [ref=e232]:
          - link "Facebook" [ref=e233] [cursor=pointer]:
            - /url: https://www.facebook.com/daretolovesports/
          - link "Instagram" [ref=e234] [cursor=pointer]:
            - /url: https://www.instagram.com/daretolovesportsclub/
          - link "YouTube" [ref=e235] [cursor=pointer]:
            - /url: https://www.youtube.com/@DAREtoLOVESportsFaithOverFear
        - paragraph [ref=e236]:
          - link "Partner sign in" [ref=e237] [cursor=pointer]:
            - /url: /vendor/login
    - generic [ref=e238]: © 2026 DARE to LOVE Sports Club · Non-profit community sports in Ontario
  - button "Open Next.js Dev Tools" [ref=e244] [cursor=pointer]:
    - img [ref=e245]
  - alert [ref=e248]: Register | DARE to LOVE Sports Club
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | /**
  4  |  * Regression coverage for the court finder and the drop-in calendar picker.
  5  |  * Requires a seeded database (npm run seed).
  6  |  */
  7  | 
  8  | test.describe("court finder", () => {
  9  |   test("search box stays visible after scrolling down the list", async ({ page }) => {
  10 |     await page.goto("/pickleball");
  11 |     const search = page.getByPlaceholder(/search by court or city/i);
  12 |     await expect(search).toBeInViewport();
  13 | 
  14 |     // Scroll to the bottom of the list, the filter bar must not hide.
  15 |     await page.mouse.wheel(0, 4000);
  16 |     await page.waitForTimeout(400); // let any scroll handler settle
  17 |     await expect(search).toBeInViewport();
  18 |   });
  19 | 
  20 |   test("search narrows the court list live", async ({ page }) => {
  21 |     await page.goto("/pickleball");
  22 |     const cards = page.getByTestId("court-card");
  23 |     const total = await cards.count();
  24 |     expect(total).toBeGreaterThan(1);
  25 | 
  26 |     await page.getByPlaceholder(/search by court or city/i).fill("Roch");
  27 |     await expect(cards).not.toHaveCount(total);
  28 |     const filtered = await cards.count();
  29 |     expect(filtered).toBeGreaterThan(0);
  30 |     expect(filtered).toBeLessThan(total);
  31 |   });
  32 | 
  33 |   test("courts render in a two-column grid on desktop", async ({ page }) => {
  34 |     await page.setViewportSize({ width: 1280, height: 900 });
  35 |     await page.goto("/pickleball");
  36 |     const grid = page.locator("div", { has: page.getByTestId("court-card") }).last();
  37 |     await expect(grid).toHaveClass(/md:grid-cols-2/);
  38 |   });
  39 | });
  40 | 
  41 | test.describe("drop-in calendar", () => {
  42 |   test.beforeEach(async ({ page }) => {
  43 |     await page.goto("/pickleball");
  44 |     await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
  45 |     await page.getByRole("heading", { name: /register:/i }).waitFor();
  46 |     // Drop-in is the per-night package.
  47 |     await page.locator("label", { hasText: "/night" }).first().click();
  48 |     await page.getByText("Pick your night(s):").waitFor();
  49 |   });
  50 | 
  51 |   test("shows exactly one month at a time with navigation arrows", async ({ page }) => {
  52 |     await expect(page.getByRole("button", { name: "Previous month" })).toBeVisible();
  53 |     await expect(page.getByRole("button", { name: "Next month" })).toBeVisible();
  54 | 
  55 |     // The month label is a single live-region heading, not a stack of months.
  56 |     const monthLabel = page.locator("p[aria-live='polite']").first();
  57 |     const before = (await monthLabel.textContent())?.trim();
  58 |     await page.getByRole("button", { name: "Next month" }).click();
  59 |     const after = (await monthLabel.textContent())?.trim();
  60 |     expect(after).not.toBe(before);
  61 |   });
  62 | 
  63 |   test("previous-month arrow is disabled on the opening month", async ({ page }) => {
  64 |     await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled();
  65 |   });
  66 | 
  67 |   test("picking a day lists it with the locked-in game time", async ({ page }) => {
  68 |     const day = page.locator("button[aria-pressed]").first();
  69 |     await day.click();
  70 | 
  71 |     const lockIn = page.getByText(/locking in/i);
  72 |     await expect(lockIn).toBeVisible();
  73 |     // The recap row names a time range, e.g. "6:15 pm–8 pm".
  74 |     await expect(page.locator("li").filter({ hasText: /pm|am/ }).first()).toBeVisible();
  75 |   });
  76 | 
  77 |   test("removing a day from the recap clears it and updates the total", async ({ page }) => {
  78 |     const days = page.locator("button[aria-pressed]");
> 79 |     await days.nth(0).click();
     |                       ^ Error: locator.click: Test timeout of 30000ms exceeded.
  80 |     await days.nth(1).click();
  81 | 
  82 |     const recapRows = page.locator("ul li button", { hasText: /·/ });
  83 |     await expect(recapRows).toHaveCount(2);
  84 | 
  85 |     await recapRows.first().click(); // remove one
  86 |     await expect(recapRows).toHaveCount(1);
  87 |   });
  88 | });
  89 | 
```