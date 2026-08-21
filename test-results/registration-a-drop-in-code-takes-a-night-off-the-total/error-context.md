# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: registration.spec.ts >> a drop-in code takes a night off the total
- Location: e2e\registration.spec.ts:122:5

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('button[aria-pressed="false"]').first()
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
    6 × waiting for element to be visible, enabled and stable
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
  32  |  */
  33  | test("numeric confirmation IDs are not public receipts", async ({ page }) => {
  34  |   const response = await page.goto("/register/confirmed/1");
  35  |   expect(response?.status()).toBe(404);
  36  |   await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  37  | });
  38  | 
  39  | test("register for pickleball via etransfer", async ({ page }) => {
  40  |   await page.goto("/");
  41  |   await page.getByRole("link", { name: "Play Pickleball" }).first().click();
  42  |   await expect(page.getByRole("heading", { name: /play pickleball/i })).toBeVisible();
  43  | 
  44  |   await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  45  |   await expect(page.getByRole("heading", { name: /register:/i })).toBeVisible();
  46  | 
  47  |   // Season package is selected by default; fill personal details.
  48  |   await page.getByLabel("First name").fill("Playwright");
  49  |   await page.getByLabel("Last name").fill("Tester");
  50  |   await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  51  |   // exact: the emergency block adds a "Contact phone" label, and getByLabel
  52  |   // substring-matches by default - "Phone" would match both and fail strict mode.
  53  |   await page.getByLabel("Phone", { exact: true }).fill("416-555-0100");
  54  |   await fillDob(page, "1955", "04", "19");
  55  |   await pickSkillLevel(page, "Novice (3.0 - 3.25)");
  56  |   await fillEmergency(page);
  57  |   await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  58  | 
  59  |   await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();
  60  | 
  61  |   await expect(page).toHaveURL(/\/register\/confirmed\/[a-f0-9]{64}$/);
  62  |   await expect(page.getByText(/one step left/i)).toBeVisible({ timeout: 15_000 });
  63  |   await expect(page.getByText(/DTL-[A-Z2-9]{6}/)).toBeVisible();
  64  | });
  65  | 
  66  | test("missing email keeps entered data and shows error", async ({ page }) => {
  67  |   await page.goto("/pickleball");
  68  |   await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  69  | 
  70  |   await page.getByLabel("First name").fill("NoEmail");
  71  |   await page.getByLabel("Last name").fill("Person");
  72  |   await page.getByLabel("Phone", { exact: true }).fill("416-555-0111");
  73  |   await fillDob(page, "1968", "07", "03");
  74  |   await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  75  |   await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  76  |   await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();
  77  | 
  78  |   // Scoped to the form: Next's route announcer is also role="alert".
  79  |   await expect(page.locator("form").getByRole("alert")).toContainText(/email/i);
  80  |   await expect(page.getByLabel("First name")).toHaveValue("NoEmail");
  81  | });
  82  | 
  83  | test("an emergency contact is required to register", async ({ page }) => {
  84  |   await page.goto("/pickleball");
  85  |   await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  86  |   await page.getByRole("heading", { name: /register:/i }).waitFor();
  87  | 
  88  |   await page.getByLabel("First name").fill("NoContact");
  89  |   await page.getByLabel("Last name").fill("Person");
  90  |   await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  91  |   await page.getByLabel("Phone", { exact: true }).fill("416-555-0122");
  92  |   await fillDob(page, "1962", "11", "08");
  93  |   await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  94  |   await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  95  |   await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();
  96  | 
  97  |   // Scoped to the form: Next's route announcer is also role="alert".
  98  |   await expect(page.locator("form").getByRole("alert")).toContainText(/emergency contact/i);
  99  | });
  100 | 
  101 | test("an emergency contact cannot be the player's own number", async ({ page }) => {
  102 |   await page.goto("/pickleball");
  103 |   await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  104 |   await page.getByRole("heading", { name: /register:/i }).waitFor();
  105 | 
  106 |   await page.getByLabel("First name").fill("SameNumber");
  107 |   await page.getByLabel("Last name").fill("Person");
  108 |   await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  109 |   await page.getByLabel("Phone", { exact: true }).fill("416-555-0133");
  110 |   await fillDob(page, "1971", "02", "14");
  111 |   await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  112 |   await page.getByLabel("Contact name").fill("Themselves");
  113 |   // Same number, punctuated differently - the check compares digits only.
  114 |   await page.getByLabel("Contact phone").fill("(416) 555 0133");
  115 |   await page.getByLabel("How are they related to you?").fill("Self");
  116 |   await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  117 |   await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();
  118 | 
  119 |   await expect(page.locator("form").getByRole("alert")).toContainText(/different phone number/i);
  120 | });
  121 | 
  122 | test("a drop-in code takes a night off the total", async ({ page }) => {
  123 |   await page.goto("/pickleball");
  124 |   await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
  125 |   await page.getByRole("heading", { name: /register:/i }).waitFor();
  126 | 
  127 |   // Drop-in is the per-night package.
  128 |   await page.locator("label", { hasText: "/night" }).first().click();
  129 |   await page.getByText("Pick your night(s):").waitFor();
  130 | 
  131 |   // Night tiles are the only toggle buttons on the page.
> 132 |   await page.locator('button[aria-pressed="false"]').first().click();
      |                                                              ^ Error: locator.click: Test timeout of 30000ms exceeded.
  133 | 
  134 |   const totalLine = page.getByTestId("booking-summary").getByText(/^total:/i);
  135 |   await expect(totalLine).not.toHaveText(/^total: \$0\b/i);
  136 | 
  137 |   await page.getByLabel(/have a code/i).fill("testnight");
  138 |   // The page has a second "Apply" for promo codes, so match the accessible name.
  139 |   await page.getByRole("button", { name: "Apply drop-in code" }).click();
  140 | 
  141 |   await expect(page.getByText(/TESTNIGHT applied/i)).toBeVisible({ timeout: 15_000 });
  142 |   await expect(totalLine).toHaveText(/^total: \$0\b/i);
  143 |   await expect(page.getByRole("button", { name: /register for free/i })).toBeVisible();
  144 | });
  145 | 
  146 | test("picking a night holds the spot and says for how long", async ({ page }) => {
  147 |   await page.goto("/pickleball");
  148 |   await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
  149 |   await page.getByRole("heading", { name: /register:/i }).waitFor();
  150 | 
  151 |   // Nothing is held while someone is only looking at packages.
  152 |   await expect(page.getByText(/your spot is being held/i)).toHaveCount(0);
  153 | 
  154 |   await page.locator("label", { hasText: "/night" }).first().click();
  155 |   await page.getByText("Pick your night(s):").waitFor();
  156 |   await page.locator('button[aria-pressed="false"]').first().click();
  157 | 
  158 |   // 10:00 counts down, so match the minutes rather than the exact second.
  159 |   await expect(page.getByText(/your spot is being held for \d+:\d\d/i)).toBeVisible({ timeout: 15_000 });
  160 | });
  161 | 
  162 | test("day filter narrows the court list", async ({ page }) => {
  163 |   await page.goto("/pickleball");
  164 |   const cards = page.getByTestId("court-card");
  165 |   const total = await cards.count();
  166 |   expect(total).toBeGreaterThan(0);
  167 | 
  168 |   const dayGroup = page.getByRole("group", { name: "Filter by day" });
  169 |   if (!(await dayGroup.isVisible().catch(() => false))) test.skip(true, "seed data has a single play day");
  170 | 
  171 |   await dayGroup.getByRole("button").nth(1).click(); // first specific day
  172 |   // The day pills only render when 2+ distinct days exist, so picking a single
  173 |   // day must strictly drop the other days' cards.
  174 |   await expect(cards).not.toHaveCount(total);
  175 |   const filtered = await cards.count();
  176 |   expect(filtered).toBeGreaterThan(0);
  177 |   expect(filtered).toBeLessThan(total);
  178 |   await expect(page.getByTestId("results-count")).toContainText(`${filtered} court`);
  179 | });
  180 | 
  181 | test("booking summary shows court info and live total", async ({ page }) => {
  182 |   await page.goto("/pickleball");
  183 |   await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  184 |   // Wait for the page itself before asserting on what is inside it, as the
  185 |   // other tests here do: a dev-server render of this route can outlast the 5s
  186 |   // expect timeout on its own, and the failure then reads as a missing total.
  187 |   await page.getByRole("heading", { name: /register:/i }).waitFor();
  188 | 
  189 |   const summary = page.getByTestId("booking-summary");
  190 |   const totalLine = summary.getByText(/^total:/i);
  191 |   await expect(totalLine).toContainText("$"); // default package preselected
  192 | 
  193 |   const radios = page.getByRole("radio");
  194 |   if ((await radios.count()) < 2) test.skip(true, "session offers a single package");
  195 | 
  196 |   // Switching package must change what the summary says, not just re-render the
  197 |   // label. Most sessions sell a season price plus a per-night drop-in, and a
  198 |   // per-night package deliberately hides the total until nights are picked -
  199 |   // "$0" would read as a finished price rather than "nothing chosen yet". So
  200 |   // either outcome is correct; what must not happen is the same total standing.
  201 |   const before = (await totalLine.textContent())?.trim() ?? "";
  202 |   await radios.nth(1).check();
  203 | 
  204 |   const perNightPrompt = summary.getByText(/pick your night/i);
  205 |   await expect(totalLine.or(perNightPrompt).first()).toBeVisible();
  206 |   if (await totalLine.isVisible().catch(() => false)) {
  207 |     await expect(totalLine).not.toHaveText(before);
  208 |     await expect(totalLine).toContainText("$");
  209 |   } else {
  210 |     await expect(perNightPrompt).toBeVisible();
  211 |   }
  212 | });
  213 | 
```