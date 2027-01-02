# Party Planner

A collaborative party planning app. Plan multiple events, track every detail
from menu to music, and work together in real-time. Each event has a
public guest page with one-click RSVPs, a single "Add to calendar"
dropdown, and forward-to-a-friend share. Optionally integrates with
[Partiful](https://partiful.com/) by linking the event and tracking RSVPs.

## Features

- **Multiple events** — keep all your parties in one workspace
- **Calendar view** — see every event at a glance
- **Real-time collaboration** — invite friends to plan together via Supabase
- **Three planning phases** — pre-party, day-of, and post-party tasks
- **Partiful integration** — link your Partiful event URL and track RSVP count
- **Grouped event navigation** — 8 top-level groups (Overview, Plan, Guests,
  Food & Drink, Setup, Atmosphere, Vendors, Settings) with a contextual
  sub-row of category tabs. On mobile the same groups headline a bottom-sheet
  "More" picker. Tab labels: **Menu**, **Beverages**, **Shopping**, **Budget**,
  **Logistics**, **Signs**, **Decorations**, **Restrooms**, **Day-of setup**,
  **Music**, **Games**, **Vendors**, **Timeline**, **Post-party**.
- **Rich category tooling**:
  - 🍽️ Menu (food builder by course with dietary tags & servings)
  - 🥂 Beverages (cocktails, beer, wine, non-alc, with quantities/units)
  - 🛒 Shopping (list grouped by store, est vs actual cost)
  - 🚚 Logistics (vendors, parking, transport)
  - 🪧 Signs (text + location)
  - 🎲 Games (supplies + station)
  - 🎵 Music (playlists + per-set tracks)
  - 🚻 Restrooms (supplies + signage)
  - 🎨 Decorations (areas + quantities)
  - 🛋️ Day-of setup & teardown (with timing)
  - 📦 Post-party wrap-up (lessons learned, actuals, lessons-for-next-time)
- **Guest list** — paste from Partiful, track RSVP, dietary needs, plus-ones, auto-flags menu under-capacity
- **Public guest page** — a `/s/<token>` link your guests can RSVP from
  without an account, with a Yes/Maybe/No segmented control, single
  "Add to calendar" dropdown (Google / Outlook / Apple / Yahoo),
  cross-device RSVP recovery via emailed magic link, and a
  forward-to-a-friend share button.
- **Assignments** — assign any item to any team member
- **Activity feed** — see who did what, in real-time
- **Email notifications** — Resend-powered emails for: task assignments,
  share-link sends, collaborator invites (incl. pending invites for users
  who haven't signed up yet), public-RSVP recovery links, T-7/T-3/T-1 day
  pre-event digests, and post-party wrap-up nudges
- **Web push (optional)** — browser notifications for assignments; uses the same VAPID key pair as the Edge function (see [OPERATIONS.md](./OPERATIONS.md))
- **Templates & duplicate** — start from BBQ / Birthday / Cocktail / Holiday Dinner, or clone an existing event
- **Drag-and-drop ordering** — reorder timeline tasks, music tracks, shopping items
- **Per-category progress** — see how each area is going on the overview
- **Smart suggestions** — the overview surfaces what's missing (no public link,
  capacity shortfall, unassigned tasks, no music, etc.) with one-tap CTAs
- **First-run onboarding tour** — single 4-step centered modal on the
  dashboard for new accounts; dismissable and persisted
- **How much to buy** — on the Shopping page: works out food, drinks, ice and cups from the RSVPs, learns from what ran out and how many came last time (answered on Post-party), and offers new amounts when the guest list changes. Rules are in `src/lib/buyPlan.ts`.
- **Run the night** — in the last week, Overview hands the event to [party-commander](https://github.com/hondoentertainment/party-commander) for the day itself, and gets the head count back for the wrap-up.
- **Budgets** — set a budget; track shopping spend vs estimate
- **Mobile-first** — bottom-tab navigation on phones, bottom-sheet account
  menu, optimistic UI, swipe-to-delete on checklist rows, large touch targets
- **PWA** — installable, precached shell for faster loads (see `vite.config.ts`)
- **Bug tracking** — signed-in users can submit in-app bug reports with page/browser diagnostics; optional Sentry DSN links crashes to reports
- **CI** — GitHub Actions runs `npm run verify` (lint, build, full Playwright suite under `e2e/`)

**Production / ops:** migrations order, custom domain, backups, and secrets are documented in [OPERATIONS.md](./OPERATIONS.md).

## Stack

- **Vite + React + TypeScript + Tailwind CSS**
- **Supabase** (Postgres, Auth, Realtime, Row Level Security)
- **react-router-dom** for routing, **date-fns** for dates, **lucide-react** for icons

## Setup

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Apply migrations **in order** — either paste each file into the SQL editor (see [OPERATIONS.md](./OPERATIONS.md) §1), or use the Supabase CLI: `supabase link --project-ref <ref>` then **`npm run db:push`** from the repo root.
   Files: [`0001_init.sql`](supabase/migrations/0001_init.sql) (base schema), [`0004_collaborator_self_delete.sql`](supabase/migrations/0004_collaborator_self_delete.sql) so invited collaborators can **leave** an event, optional `0002_notifications.sql` / `0003_web_push.sql` / `0005_notification_settings_fallback.sql` for email and push, then `0006_feature_expansion_mvp.sql`, `0007_production_hardening.sql`, and `0008_public_share_details.sql` for MVP tables, server-generated public links, notification hardening, and richer public pages. Afterward run [`supabase/verify_remote.sql`](supabase/verify_remote.sql) in the SQL editor to confirm the production checklist.
3. (Optional but recommended) In **Authentication → Providers**, leave the
   default email/password provider on. If you'd like magic links to work
   reliably for testing, also disable "Confirm email" in
   **Authentication → Email Templates → Settings**.
4. In **Project Settings → API**, copy the **Project URL** and the
   **anon public** key.
5. **Password reset (recommended):** in **Authentication → URL Configuration**,
   set the **Site URL** to your deployed app (e.g. `https://yourapp.vercel.app`) and
   add these **Redirect URLs** so the reset link from email can return to the app:
   - `https://yourapp.vercel.app/update-password`
   - `http://localhost:5173/update-password` (local dev)  
   Users can request a reset from **Sign in** → *Forgot password?* or `/forgot`.

6. **Preview URLs (Vercel, etc.):** add every origin you use for sign-in and
   password links (e.g. `https://my-app-*.vercel.app` if allowed) to
   **Redirect URLs**; otherwise email links can fail on previews.

### Tests

- `npm test` runs the unit tests (a second or so).
- `npm run supabase:start`, then `npm run test:e2e:local`, runs every browser
  test, signed-in ones included, against a throwaway Supabase on your computer.
  It needs Docker and no secrets, and never touches the real project. Stop it
  with `npx supabase stop`.
- GitHub Actions does both on every pull request.

### E2E against a hosted project (optional)

- In GitHub: **Settings → Secrets and variables → Actions**, add:
  - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same as local / Vercel) so
    the **CI build** is configured — otherwise the app shows the setup screen
    and sign-in E2E cannot run.
  - `E2E_EMAIL` and `E2E_PASSWORD` for a dedicated test user in that same project.
- Create a user in **Authentication → Users** and use a strong random password
  the repo only sees via secrets.
- **Local** `npm run test:e2e` starts a preview on port **4291** by default (see
  `playwright.config.ts`); set `PW_PREVIEW_PORT` or `PLAYWRIGHT_BASE_URL` to override. Use
  `PW_REUSE_DEV_SERVER=1` if you want Playwright to attach to an already running preview
  on that port.
- Run **`npm run verify`** (alias **`npm run ci`**) before pushing: `lint` + `test` + `build` + `test:e2e`
  — the same as [GitHub Actions](.github/workflows/ci.yml) with optional repo secrets. Playwright
  reads `E2E_EMAIL` and `E2E_PASSWORD` from **`.env.local`** (see
  [playwright.config.ts](playwright.config.ts)) so you do not need to export them manually.

### Refreshing TypeScript DB types (optional)

- Set `SUPABASE_PROJECT_ID` in `.env.local` to your project **Reference ID**
  ( **Project Settings → General** ) and run `npx supabase login` once.
- Run `npm run db:types` to refresh `src/lib/database.types.gen.ts`; diff and
  commit updates after schema changes (app code imports
  [`src/lib/database.types.ts`](src/lib/database.types.ts), which re-exports the gen module).
- After running SQL migrations, use the **verify** query in [OPERATIONS.md](./OPERATIONS.md)
  to confirm required policies, feature tables, public-share functions, and notification triggers are active.

### 2. Local development

```bash
cp .env.example .env.local
# then edit .env.local and paste your Supabase URL + anon key

npm install
npm run dev
```

Open http://localhost:5173. Sign up with any email/password, then click
**New event** to start planning.

### 3. Inviting collaborators

1. Open an event → **Settings & Team**.
2. Type your friend's email and pick a role (editor / viewer).
3. The invitee must already have a Party Planner account. Once added, they'll
   see the event on their dashboard and can edit it in real time.

## Deploy to Vercel

The repo includes [`vercel.json`](./vercel.json) configured for Vite.

```bash
# install the CLI once
npm i -g vercel

# from the project root
vercel
# (follow prompts; choose "other" framework preset if asked, vercel.json wins)
```

Set these environment variables in Vercel **Project Settings → Environment Variables**:

| Name                    | Value                                |
| ----------------------- | ------------------------------------ |
| `VITE_SUPABASE_URL`     | your Supabase project URL            |
| `VITE_SUPABASE_ANON_KEY`| your Supabase anon public key        |

Then `vercel --prod`.

## Partiful integration

Partiful does not currently expose a public API, so this app integrates by
**linking out**:

- Each event can store a Partiful event URL (e.g. `https://partiful.com/e/…`).
- The Overview tab shows a one-click link to your Partiful page.
- Update the **RSVP count** field manually after checking Partiful — the
  number is shown on the dashboard and overview.

If Partiful publishes an API in the future, the integration can be extended
to auto-sync guests and RSVPs.

The **Guest list** module lets you paste names from Partiful (one per line)
and tracks RSVP status, dietary needs, plus-ones, and notes per guest.

## Email notifications (optional)

The app can email a collaborator when they're assigned to a task. This uses a
Supabase Edge Function + the `pg_net` extension + [Resend](https://resend.com).

If you skip this section, the app still works — assignments just won't trigger
emails.

### Setup

1. **Sign up at [resend.com](https://resend.com)** and verify a sender domain
   (or use the sandbox `onboarding@resend.dev` for testing). Get an API key.
2. **Install the Supabase CLI** if you haven't:
   `npm i -g supabase` and `supabase login`.
3. **Link your project**: `supabase link --project-ref <your-ref>`.
4. **Deploy the function(s)**:
   ```bash
   npm run functions:deploy        # deploys notify-assignment (assignment emails + push)
   npm run functions:deploy:share  # deploys notify-share ("Email me this link" button)
   ```
   (equivalent to `supabase functions deploy notify-assignment` and `supabase functions deploy notify-share`. `notify-share` reuses `RESEND_API_KEY`, `FROM_EMAIL`, and `APP_URL`; no extra secrets needed.)
5. **Set its secrets** (add VAPID lines only if you use **web push**; generate keys
   with `npx web-push generate-vapid-keys` and put the **public** key in
   `VITE_VAPID_PUBLIC_KEY` on Vercel):
   ```bash
   supabase secrets set \
     RESEND_API_KEY=re_xxxxx \
     FROM_EMAIL='Party Planner <hi@yourdomain.com>' \
     APP_URL=https://your-app.vercel.app \
     VAPID_PUBLIC_KEY=xxxxx \
     VAPID_PRIVATE_KEY=xxxxx
   ```
   Optional: `VAPID_SUBJECT=mailto:you@yourdomain.com` (contact URL for Web Push; defaults inside the function if omitted).
6. **Run migrations** `0002_notifications.sql` and, for web push subscriptions,
   `0003_web_push.sql`, in the SQL editor (see [OPERATIONS.md](./OPERATIONS.md)).
   `0005_notification_settings_fallback.sql` lets deploy tooling store the same notification settings in a locked-down `private.app_settings` table if custom `app.*` database settings are not available.
7. **Set the two custom GUCs** in the SQL editor (one-time, replace placeholders):
   ```sql
   alter database postgres set "app.functions_url" = 'https://<project-ref>.supabase.co/functions/v1';
   alter database postgres set "app.service_role_key" = '<your-service-role-key>';
   ```
   (`Project Settings → API → service_role` key. Never expose this to the
   browser — it's only used by the trigger to authenticate to the function.)

### Test it

Assign yourself to a task as user A; check user B's inbox. (Self-assignments
do not trigger emails.) Logs are visible in the Supabase dashboard under
**Edge Functions → notify-assignment → Logs**.

### Email me a copy of the share link

When `notify-share` is deployed, **Settings & Team → Public guest page** shows an
**Email me this link** button next to **Copy link** while a public share link is
enabled. The function authenticates with the caller's JWT, verifies the event +
share token, looks up the caller's email via the service role, and sends a Resend
email with the share URL plus a copy/paste blurb (`"You're invited to {event} on
{date}! Details: <link>"`). Logs land in **Edge Functions → notify-share → Logs**.

## Database schema

A single `event_items` table powers all category modules, distinguished by a
`kind` column (`task`, `food`, `beverage`, `shopping`, …). Category-specific
fields live in a `meta jsonb` column. This lets the schema stay tiny and
makes adding new categories trivial.

Start with [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
for the full schema, RLS policies, and helper functions, then apply any later
`0002`–`0004` files as described in [OPERATIONS.md](./OPERATIONS.md). From
**Settings & Team**, owners manage collaborators; non-owners with access can
**Leave event** and download an **.ics** calendar file for the party.

## Project layout

```
src/
  components/      Reusable UI (modals, app shell, dialogs)
  lib/             Supabase client, auth context, hooks, formatters
  modules/         One file per event category (Food, Beverages, …)
  pages/           Top-level routes (Dashboard, Calendar, EventPage, AuthPage)
supabase/
  migrations/      SQL migrations — `npm run db:push` (after `supabase link`) or SQL editor
  verify_remote.sql  Read-only checks after deploy (SQL editor)
```

## License

MIT
