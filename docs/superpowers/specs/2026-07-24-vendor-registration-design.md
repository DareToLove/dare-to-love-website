# Vendor self-registration + split sign-ins

Date: 2026-07-24

## Problem

Vendor accounts exist only if an admin hand-creates them in `/admin/vendors`. There is no
public way for a local business to ask to become a partner, and both roles share one login
page (`/admin/login`) that is also the redirect target for vendors.

## Goals

1. A business can apply to be a partner from the public site.
2. Vendors and admins sign in on separate, role-locked pages.
3. The admin sign-in is reachable only by typing the URL — no link anywhere on the site.
4. Admin approves or declines applications; only approved vendors can post.

## Data model

New migration `supabase/migrations/0005_vendor_applications.sql`:

```sql
ALTER TABLE dtl_vendors
  ADD COLUMN status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved',
  ADD COLUMN contactName  VARCHAR(200) NULL,
  ADD COLUMN phone        VARCHAR(40)  NULL,
  ADD COLUMN website      VARCHAR(500) NULL,
  ADD COLUMN description  TEXT NULL,
  ADD COLUMN createdAt    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
```

`status` defaults to `approved` so vendors created before this change keep working. The
public application path inserts `pending` explicitly.

## Auth

- `requireRole(role)` redirects to the login page for that role: `vendor` →
  `/vendor/login`, `admin` → `/admin/login`. Today both go to `/admin/login`.
- `requireVendor()` returns the signed-in vendor's `dtl_vendors` row (including `status`)
  so the portal can branch on pending/rejected without duplicating the query.
- Two login pages, role-locked. Signing in with the wrong role signs the session back out
  and shows the same generic error as a bad password — no confirmation that the account
  exists on the other side.
- Shared `signOut` moves to `src/lib/actions/auth.ts`; the vendor portal currently imports
  it from `@/app/admin/login/actions`, which couples the two areas.
- `/admin/login` gets `robots: { index: false, follow: false }`. Obscurity is not the
  control — the role check is. The metadata just keeps it out of search results.

## Routes

| Route | Purpose |
|---|---|
| `/partners/join` | Public application form; `?submitted=1` renders the thank-you state |
| `/vendor/login` | Vendor sign-in, linked from `/partners`, `/partners/join`, footer |
| `/vendor` | Portal; branches on vendor status (pending / rejected / approved) |
| `/admin/login` | Staff sign-in, unlinked and noindexed |
| `/admin/vendors` | Adds an Applications section with Approve / Decline |

Form fields: business name, contact name, email, phone, website (optional), description,
password, confirm password, plus a hidden honeypot input for bots.

## Business logic

`src/lib/vendor-application.ts` (pure, with sibling test):

- `validateVendorApplication(input)` → `{ ok: true, value } | { ok: false, error }`.
  Checks required fields, email shape, password length (8+) and match, description length.
- `normalizeWebsite(raw)` → adds `https://` when the scheme is missing, returns `null` for
  blank, rejects anything that is not http(s).

## Flow

**Apply:** validate → honeypot check → reject if the email already has an account →
`auth.admin.createUser` (email confirmed, no `must_change_password` — the applicant chose
their own password) → insert `profiles` row with role `vendor` → insert `dtl_vendors` row
with status `pending` → send applicant + admin emails → redirect `?submitted=1`.

**Approve:** `UPDATE dtl_vendors SET status='approved'` → email the vendor with a link to
`/vendor/login`.

**Decline:** `UPDATE dtl_vendors SET status='rejected'`. No automated email — the club
follows up personally.

**Portal states:** `pending` shows an "awaiting review" card with no post form; `rejected`
shows a short note pointing at the club's contact details; `approved` is today's portal.

## Emails (`src/lib/email/templates.ts`)

- `vendorApplicationReceivedHtml` — to the applicant on submit.
- `adminNewVendorApplicationHtml` — to `ADMIN_NOTIFY_EMAIL` on submit.
- `vendorApprovedHtml` — to the vendor on approval, with the `/vendor/login` link.

All go through the existing no-throw `sendEmail`, so a mail failure never breaks signup.

## Testing

- Unit: `src/lib/vendor-application.test.ts` covers validation branches and website
  normalization.
- E2E: application form renders and validates; `/vendor/login` exists and rejects bad
  credentials; no link to `/admin/login` appears on the public site.
- Full gate before done: `npm run lint`, `npm test`, `npm run build`.

## Out of scope

Captcha, vendor self-serve password reset, vendor profile editing, and paid partner tiers.
