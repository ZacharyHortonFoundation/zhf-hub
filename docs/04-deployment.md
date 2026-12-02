# Deploying ZHF Hub

Chosen setup: **Vercel** (hosting) + **Supabase** (PostgreSQL) + **Stripe** + **Resend**.
It needs no servers to manage and costs roughly $45–65/month at ZHF's size (see
`02-solution-overview.md`). An **Azure** alternative is at the end for keeping everything in
ZHF's Microsoft tenant.

> ZHF Hub uses Supabase **only as a PostgreSQL database**. It does not use Supabase Auth, Storage
> or the auto-generated Data API — and it locks that API out of its tables (see step 2).

Plan for two environments:

| | Staging (first) | Production (at cutover) |
|---|---|---|
| URL | `zhf-hub.vercel.app` (or `hub-staging.zacharyhortonfoundation.org`) | `my.zacharyhortonfoundation.org` |
| Database | Supabase project `zhf-hub-staging` (Free plan is fine) | Supabase project `zhf-hub` (**Pro** plan) |
| Stripe | **test** keys | **live** keys |
| Data | migrated copy for rehearsal | final migration |

---

## 0. Accounts you need (ZHF should own all of them)

- [ ] **GitHub** organization or account for the code
- [ ] **Vercel** team (Pro plan for a nonprofit org with staff users)
- [ ] **Supabase** organization — projects in region **West US (North California)**, closest to Vercel `sfo1`.
      Production needs the **Pro** plan: Free-plan projects are paused after a week without activity.
- [ ] **Stripe** — the ZHF account (confirm whether AHA used it; see `03-migration-plan.md`).
      Apply for Stripe's discounted nonprofit pricing.
- [ ] **Resend** — for receipts and notifications
- [ ] Access to the **DNS** for `zacharyhortonfoundation.org`

## 1. Put the code on GitHub

✅ Done: the code lives in the private repository
**[github.com/ZacharyHortonFoundation/zhf-hub](https://github.com/ZacharyHortonFoundation/zhf-hub)**
(organization `ZacharyHortonFoundation`, Free plan). The app is in `zhf-hub/`, documentation in `docs/`.

- Add ZHF staff/board members under the organization's *People* tab, and consider transferring
  organization ownership to a ZHF-controlled account so the foundation keeps control long-term.
- GitHub requires two-factor authentication for contributors — enable it before December 11, 2026.
- `.gitignore` excludes `.env`, local databases and build output, so no secrets are in the repo.
- GitHub Actions (`.github/workflows/ci.yml`) type-checks and builds every push.

## 2. Create the database (Supabase)

✅ **Production database done (2026-11-25):** project **`zhf-hub`** (ref `xyljoylouibbngieejjy`) in
the *Zachary Horton Foundation* Supabase organization, region **West US (North California)**,
pooler host `aws-1-us-west-1.pooler.supabase.com`. Tables created in schema `zhf`, row-level
security on all 31 tables, API roles revoked, **Data API switched off**, reference data and the first
administrator added. Security Advisor: 0 errors, 0 warnings (the 31 "RLS enabled, no policy" notes
are expected — they mean the API can't read anything).
Still to do: **upgrade the organization to Pro before go-live** (it's on Free, which pauses after a
week without activity). The database password is in ZHF's password manager.

The steps below are how it was done (repeat them for a staging project if you want one).

1. *New project* → name `zhf-hub` (and later `zhf-hub-staging`), region **West US (North
   California)**, generate a strong **database password** and store it in ZHF's password manager.
2. Click **Connect** (top of the project) → *ORMs / Connection string*. Copy two strings and add
   the parameters shown — ZHF Hub keeps its tables in their own `zhf` schema, away from the
   `public` schema that Supabase's Data API publishes:

| Use | Supabase string | Add to the end |
|---|---|---|
| **App** (Vercel `DATABASE_URL`) | **Transaction pooler** — port `6543` | `?pgbouncer=true&connection_limit=1&schema=zhf` |
| **Setup from your computer** (`db:deploy`, `db:init`, migration) | **Session pooler** — port `5432` | `?schema=zhf` |

   If the password contains symbols such as `@ # / ?`, URL-encode them (e.g. `@` → `%40`).

3. From your computer, create the tables, lock down the Data API and add the first admin.
   Easiest: run the helper, which asks for the database password at a hidden prompt (nothing is
   saved to disk) and does everything below:

```powershell
cd zhf-hub
powershell -ExecutionPolicy Bypass -File scripts\setup-supabase.ps1 -ProjectRef <project-ref> -PoolerHost <pooler-host> -AdminEmail you@zacharyhortonfoundation.org -AdminName "Your Name"
```

   Or by hand (uses the **session pooler** string):

```powershell
cd zhf-hub
$env:DATABASE_URL = "postgresql://postgres.<project-ref>:<password>@<pooler-host>:5432/postgres?schema=zhf"
$env:ADMIN_EMAIL  = "you@zacharyhortonfoundation.org"
$env:ADMIN_NAME   = "Your Name"
npm run db:deploy     # creates/updates tables, then locks them away from Supabase's public API
npm run db:init       # email templates, donor levels, default fund & campaign, programs, skills, badges, first admin
```
   `db:deploy` ends with a line like
   `[db-lockdown] schema "zhf": row level security on 31 tables; revoked access for anon, authenticated`.
   `db:init` prints a one-time temporary password if you didn't set `ADMIN_PASSWORD` — sign in
   and change it right away. **Never run `db:seed` / `db:reset` here** (they load fake data and
   wipe the database; the seed refuses to run against PostgreSQL unless forced).

4. Lock the doors you don't use (Supabase dashboard):
   - *Project Settings → Data API*: turn the Data API **off**, or at least make sure `zhf` is **not**
     listed under *Exposed schemas*. (The tables are already unreadable through it — this is a
     second layer.)
   - *Authentication*: leave unused — ZHF Hub has its own staff and volunteer sign-in.
   - *Advisors → Security Advisor*: should show no errors for the `zhf` schema.
   - *Database → Backups*: Pro includes daily backups (7 days). Consider the Point-in-Time
     Recovery add-on once real donation data is live.
5. When you run `npm run dev` again on your computer, it switches itself back to the local
   SQLite database automatically.

## 3. Create the Vercel project

✅ **Done (2026-11-25):** Vercel team **ZHF** (account zacharyhortonfoundation01, *Hobby* plan),
project **`zhf-hub`** at **https://zhf-hub.vercel.app**, deploying `main` from
`ZacharyHortonFoundation/zhf-hub` automatically on every push. Vercel's GitHub app is installed on
the organization for the `zhf-hub` repository only.
- The repository was made **public** so the Hobby plan can deploy it (Hobby can't deploy private
  repos owned by a GitHub organization). Nothing secret is in the repo. To make it private again,
  upgrade the Vercel team to Pro first.
- Vercel's Hobby plan is meant for personal, non-commercial use — move the ZHF team to **Pro**
  (≈ $20/month) before go-live.
- Environment variables were added with `scripts/vercel-env-to-clipboard.ps1`: it asks for the
  database password (hidden), generates `AUTH_SECRET` / `CRON_SECRET`, and copies all five
  variables to the clipboard for a single paste into Vercel. Stripe and Resend keys come later
  (until then payments run in demo mode and emails go to the outbox).
- Verified after the first deploy: `/api/health` returns `{"ok":true,"db":"up"}` (connected to
  Supabase), the public pages respond, `/admin` redirects to sign-in, the security headers are
  present, functions run in `sfo1`, and the daily cron `/api/cron/daily` (15:00 UTC, about 7–8 AM
  Pacific) is active and rejects calls without `CRON_SECRET` (401).

1. *Add New → Project* → import the GitHub repo. **Root directory: `zhf-hub`.** Framework: Next.js
   (detected). Build command: default (`npm run build`).
2. *Settings → Environment Variables* (Production; repeat for Preview with staging values):

| Name | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** string + `?pgbouncer=true&connection_limit=1&schema=zhf` |
| `AUTH_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `APP_URL` | `https://my.zacharyhortonfoundation.org` (staging: the vercel.app URL) |
| `ORG_TIMEZONE` | `America/Los_Angeles` |
| `CRON_SECRET` | another long random string |
| `STRIPE_SECRET_KEY` | `sk_test_…` on staging, `sk_live_…` in production |
| `STRIPE_WEBHOOK_SECRET` | from step 4 |
| `RESEND_API_KEY` | from step 5 |
| `EMAIL_FROM` | `Zachary Horton Foundation <hello@zacharyhortonfoundation.org>` |

3. Deploy. Open `https://<url>/api/health` → `{"ok":true,"db":"up"}`.
   Check *Logs* for lines starting `[ZHF Hub config]` — they list anything misconfigured.
4. The daily reminder job is already declared in `vercel.json` (15:00 UTC ≈ 7–8 AM Pacific).
   Vercel sends `CRON_SECRET` automatically.

## 4. Stripe

1. *Developers → Webhooks → Add endpoint*: `https://<url>/api/stripe/webhook`
   Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`,
   `customer.subscription.deleted`. Copy the **signing secret** into `STRIPE_WEBHOOK_SECRET`.
2. *Settings → Branding*: upload the ZHF logo, brand color `#33506B`, so the checkout page matches.
3. *Settings → Payment methods*: enable cards, Apple Pay, Google Pay, Link and (optionally) ACH.
4. On staging, test with card `4242 4242 4242 4242`: a one-time gift, a monthly gift, a paid event
   ticket. Each must turn into a **Succeeded** gift / **Paid** order within seconds (that proves the
   webhook works). Then refund them from the console.
5. Do the same in live mode at cutover with a real $5 gift, and refund it.

## 5. Email (Resend)

1. *Domains → Add* `zacharyhortonfoundation.org` (or a sub-domain like `mail.zacharyhortonfoundation.org`).
2. Add the DNS records Resend shows (SPF/DKIM TXT, and MX for the bounce sub-domain) at the DNS
   host, wait for **Verified**.
3. Create an API key → `RESEND_API_KEY`. Send a test from *Admin → Email templates → Save & send me a test*.
4. Check the outbox (*Admin → Email outbox*) shows **Sent**, not **Logged**.

## 6. Domain cutover

Only on cutover day (see `03-migration-plan.md`):
1. Vercel *Settings → Domains* → add `my.zacharyhortonfoundation.org`.
2. At the DNS host change the `my` record to `CNAME cname.vercel-dns.com` (remove the old Power
   Pages record). HTTPS is issued automatically within minutes.
3. Old portal links redirect automatically: `/Donate/`, `/donations/`, `/VolunteerHome/…`,
   `/events/event-details/?id=…` and `/VolunteerHome/opportunity-details/?id=…` (old IDs map to the
   migrated records).

## 7. Go-live checklist

- [ ] `/api/health` OK; no `[ZHF Hub config] ERROR` lines in the logs
- [ ] Real staff accounts created; nobody uses shared logins; demo accounts don't exist
- [ ] Settings → Organization: legal name, **EIN**, address, receipt footer reviewed
- [ ] Donation form presets, funds and the default campaign reviewed
- [ ] Email templates reviewed by ZHF (wording, signature)
- [ ] Live Stripe test gift → receipt email arrives → refunded
- [ ] Event RSVP → ticket email with QR → check-in works on a phone
- [ ] Volunteer apply → approve → sign up → log hours → approve → badge email
- [ ] Data migration reconciled (counts and totals — `03-migration-plan.md`)
- [ ] Uptime monitor on `/api/health` (UptimeRobot / Better Stack, free tiers)
- [ ] Supabase on the **Pro** plan (no auto-pausing), daily backups visible under *Database → Backups*
- [ ] Supabase Data API off (or `zhf` not exposed); Security Advisor clean
- [ ] Staff roles reviewed: only administrators and volunteer coordinators see volunteers' private answers and emergency contacts
- [ ] Main website buttons point to `/donate`, `/events`, `/volunteer`

## 8. Day-to-day operations

| Task | Where |
|---|---|
| Add / deactivate staff, change roles | Admin → Settings → Staff accounts |
| Change receipt wording, reminders | Admin → Email templates |
| New fund or campaign | Admin → Campaigns & funds |
| Volunteer can't sign in | Constituent → Volunteering → *Email set-password link* |
| Schema change after a code update | `npm run db:deploy` with the session-pooler URL, then redeploy |
| Restore data | Supabase → Database → Backups (or Point-in-Time Recovery if enabled) |
| Privacy policy link on forms | Admin → Settings → Organization → *Privacy policy URL* |
| Rotate a secret | Change it in Vercel → redeploy (changing `AUTH_SECRET` signs everyone out) |

## 9. Impact Hub — ZHF Hub inside the Drive dashboard

The Drive dashboard (drive.zacharyhortonfoundation.org) has an **Impact Hub** tab that shows ZHF Hub's
staff console inside the Drive page, with the Drive's menu on the left and no second login. The Drive's
side of this lives in the Drive project (`IMPACT-HUB.md` there); ZHF Hub's side:

- `DRIVE_ORIGIN` — the Drive's address. Only it may show ZHF Hub in a frame (`frame-ancestors`); without
  it ZHF Hub keeps refusing to be framed. Built in at deploy time, so **redeploy** after changing it.
- `DRIVE_SSO_SECRET` — shared with the Drive's `IMPACT_HUB_SSO_SECRET`; make it with
  `scripts/impact-hub-secret.ps1` (clipboard only, never shown).
- `/api/sso/drive` accepts the Drive's one-minute, one-time sign-in token and matches the person by
  email. Existing accounts keep their role; new ones are created as **Admin** (Drive admins) or
  **Staff**. Turned-off accounts are refused. Manage roles in Admin → Settings → Staff accounts.
- Inside the frame the console hides its own menu (decided by each page in the browser, so the console
  opened on its own in another tab is unaffected) and keeps the Drive's address bar in step.
- **Needs a zacharyhortonfoundation.org address** (e.g. `hub.zacharyhortonfoundation.org` → Vercel):
  browsers block the sign-in cookie inside a frame from another site such as `zhf-hub.vercel.app`.

### Events tab (event management for people without Impact Hub)

Events are managed in ZHF Hub. The Drive's **Events** tab shows ZHF Hub's event tools (events,
tickets, registrations, check-in, plus a **team calendar**) to everyone with the Drive's Events section:

- People who also have Impact Hub get their normal ZHF Hub access there.
- Everyone else gets an **events-only** ZHF Hub session (`scope: "events"` in the sign-in token):
  the middleware only lets it open `/admin/events…` and `/admin/check-in…`, and `requireStaff()` refuses
  it everywhere unless a page or action opts in with `{ events: true }` (only event and check-in code
  does). Donor names in registrations are shown without links to donor records. New ZHF Hub accounts
  created this way start as **Staff**.
- **Team events** (`visibility = TEAM`): staff-calendar entries (booths, fairs, meetings) that never
  appear on the public site, sitemap, calendar files or registration. **All-day** events (`allDay`)
  show dates without times. An optional **Event website** link (`externalUrl`) is shown on public pages.
- `/api/drive/events` — read-only feed for the Drive's Overview card (signed by the Drive, audience
  `zhf-hub-events`; no attendee or donor data).
- When an event is published, canceled or moved, ZHF Hub posts a signed notice (audience
  `zhf-drive-events`) to the Drive's `/api/impact/events-changed`, which notifies people with Events access.

**Going live with these changes** (one time): `scripts\events-go-live.ps1` adds the new columns
(`db:deploy`, additive), waits while the new version deploys, then previews and applies an event
import plan with `scripts/import-events.ts` (website events, Drive team-calendar entries, and clean-up
of AHA's HTML write-ups and private image links). The plan itself is kept in `docs/private/`.

---

## Alternative: Microsoft Azure

Use this if ZHF prefers everything under its Microsoft 365 tenant.

| Piece | Azure service | Size |
|---|---|---|
| Database | Azure Database for PostgreSQL — Flexible Server | Burstable B1ms, 32 GB |
| App | Azure App Service (Linux) **or** Azure Container Apps, running the `Dockerfile` | B1 / consumption |
| Images | Azure Container Registry (Basic) | — |
| Daily job | Logic App (Recurrence → HTTP GET `/api/cron/daily` with `Authorization: Bearer <CRON_SECRET>`) or a scheduled GitHub Action | — |

Steps:
1. Create the PostgreSQL server (allow Azure services; require SSL). Run `npm run db:deploy` and
   `npm run db:init` from your computer with its connection string.
2. Build and push the image: `az acr build -r <registry> -t zhf-hub:latest zhf-hub`.
3. Create the Web App for Containers from that image; add the same environment variables as
   *App settings* (plus `WEBSITES_PORT=3000`). Health check path: `/api/health`.
4. Custom domain + free managed certificate for `my.zacharyhortonfoundation.org`.
5. Stripe, Resend and the go-live checklist are identical to the Vercel steps.
