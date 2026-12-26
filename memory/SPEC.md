# بيطري برو — Veterinary Clinic Management (Arabic RTL, offline-first PWA)

## What it does
Multi-clinic SaaS for Iraqi vet clinics. Each clinic's data is fully isolated by `clinic_id` (server-enforced).
Modules: dashboard (KPIs, revenue chart day/week/month/year, species pie, pinned alerts, upcoming), animals (+ full medical file:
visits timeline, vaccinations, prescriptions, invoices, attachments), owners (+ statement/balance, WhatsApp/email/call templates),
visits, vaccinations (upcoming/overdue/history + reminders), prescriptions (multi-drug, end dates → alerts), invoices/sales
(services + products, discount, partial payments, cancel → stock returned, print/PDF, WhatsApp share), inventory (products,
purchases/adjustments, sales auto-deduct server-side, low-stock & expiry alerts), finance (expenses, payments, P&L), advanced
search, 12 reports (Excel export + print/PDF), computed notifications (pin categories to dashboard), staff & permissions,
settings (profile, clinic, per-user theme colors/dark/sidebar/dashboard prefs, backup JSON, demo data seed/delete, audit log),
sync center (pending outbox, retry/discard, conflicts with field diff + resolve, sync log, storage).

## Auth & roles
Emergent-managed Clerk (email+password, email verification, reset via Clerk UI; security via `Clerk.openUserProfile`).
`GET /api/me` → member+clinic+permissions. No member → onboarding creates clinic, caller becomes `owner`.
Staff are added by email (`POST /api/staff`, status `invited`) and auto-linked on first sign-in with that email.
Roles: owner, admin, vet, receptionist, accountant. Permissions: view, create, edit, delete, invoices, reports, staff, settings
(owner implicitly all). Enforced in `backend/lib/auth.py` (`require_perm`) and per change in `/api/sync/push`
(create/edit/delete + `invoices` for financial collections).

## Data model (Mongo, all docs carry id(uuid), clinic_id, version, seq, created/updated_at/by, device_id, deleted, is_demo?)
clinics, members, owners(O-0001), animals(A-00001), visits, vaccinations, prescriptions(items[]), products(quantity server-owned),
stock_moves, invoices(INV-00001, items[], discount, status active|cancelled), payments, expenses, attachments(data URL),
conflicts, history (snapshots before each update), audit, counters.

## Offline-first / sync
Frontend reads/writes IndexedDB only (Dexie, one DB per clinic, `frontend/src/lib/localdb.ts`). `saveRecord`/`deleteRecord`
write locally + enqueue outbox (`lib/sync.ts`). Sync runs on reconnect, every 25s, 1.2s after a save:
push (idempotent by change_id; base_version mismatch → conflict stored server-side, server copy returned) then pull by seq.
Outbox entries are removed only after server confirmation. Session (`vet.me`) cached in localStorage so the app opens offline;
service worker `public/sw.js` caches the app shell. Capacitor config at `frontend/capacitor.config.json` (APK built later in Android Studio).

## Key endpoints (all under /api)
/clerk/config, /me, /onboarding, /me/profile, /me/prefs, /clinic, /staff, /staff/{id}, /audit, /backup, /demo/seed, /demo,
/sync/push, /sync/pull?since=, /sync/conflicts, /sync/conflicts/{id}/resolve,
/reminders/settings (GET view / PUT settings), /reminders/log, /reminders/run (settings), /cron/reminders (Bearer WEBHOOK_CRON_SECRET).

## Automatic reminders (email)
Emergent-managed email (`backend/lib/email.py`, sender name EMAIL_FROM_NAME="بيطري برو"). Platform cron `.emergent/crons.yml`
(`owner-reminders`, 09:00 Asia/Baghdad) → `/api/cron/reminders` (acks 202, idempotent by run_id in `cron_runs`, work in background).
Per clinic `clinics.reminders = {enabled, days ⊆ [7,3,1]}` (default all). For each offset: latest-dose vaccinations with next_due = today+d
and visits with follow_up = today+d, active animal, owner with email; skips is_demo/deleted. `reminder_log.key` unique
(`kind:record:target:d`) → each reminder sent once. WhatsApp stays manual (wa.me links).

## QR card
`/print/cards/selected` prints all animals currently shown in the Animals list (ids in sessionStorage `vet.cards`), 8 per A4.
WhatsApp auto reminders: `backend/lib/whatsapp.py` (Twilio Content API or Meta Cloud API template; vars 1 owner, 2 clinic,
3 type, 4 animal, 5 date, 6 confirm link). Per-clinic channels `reminders.email/whatsapp`; WhatsApp log keys prefixed `wa:`.
Confirmation: `confirmations` (token, key kind:record:target, status none|confirmed|declined|reschedule, note); public page
`/c/:token` (no login) ↔ `GET/POST /api/public/confirm/{token}`; staff see replies in Settings → reminders log.
Google Calendar sync: `backend/lib/gcal.py` via the user's Emergent connector (`GOOGLE_CALENDAR_CONNECTION_ID`, token from
`/connectors/v2/access-token`). The first clinic to press "تفعيل المزامنة" (settings perm) claims the single connected calendar
(`app_settings.gcal_clinic`); other clinics get 403. Upcoming vaccine next_due (latest dose per vaccine) + visit follow_up →
all-day events on `primary`, deterministic event id `vetpro{v|f}{record id}` (POST, 409 → PUT) so re-sync never duplicates.
Re-synced daily inside `/api/cron/reminders`. Endpoints: GET `/api/calendar/status`, POST `/api/calendar/sync`.
`/print/card/:animalId` prints an 85.6×54 mm card with a QR to the animal's public page `/p/:token` (older printed cards point to `/animals/<id>`, staff only). Signed-out scans store the path
in sessionStorage `vet.next` and land on the animal after sign-in.

## Android
Capacitor 7 project in `frontend/android` (appId iq.vetpro.clinic, icons from public/icon-512.png). `server.url` in
`frontend/capacitor.config.json` points at the web app (switch to the deployed URL). Build steps: `/app/ANDROID.md`.
APK not buildable in this pod (aarch64; Android aapt2 is x86_64-only).

## Vaccine card, animal sharing, product invoices, receipts (iteration 4)
- Vaccine card engine `components/VaccineCard.tsx`: blocks (header,title,photo,animal,qr,owner,vaccines,next,footer) positioned in % of page,
  font in cqw → identical in designer/screen/print. Sizes: a4, a3, a6 (A5 landscape folded), card (85.6×54). Templates classic/modern/minimal.
  Design saved per clinic `clinic.vaccine_card` (VaccineCardDesign) via PUT `/api/clinic/vaccine-card` (settings perm); per-size `layouts` override defaults.
- Designer: Settings → tab `card` (`/settings?tab=card`), drag to move, corner handle to resize, font slider, field/column toggles.
- Print: `/print/vaxcard/:animalId?size=a4|a3|a6|card`, `/print/info/:animalId` (animal info sheet), all from local Dexie (offline OK).
- Owner share: POST `/api/animals/{id}/share` (view perm, reuses active token), DELETE revokes (edit perm), public GET `/api/public/animal/{token}`
  (no prices/clinical notes) → page `/p/:token` with info, upcoming dates and printable vaccine card. Animal file "إرسال للمربي" opens wa.me with summary + link.
- Product invoices: invoice `type: "products"` (default "clinic"), walk-in `customer_name`/`customer_phone`, separate server series `PS-00001`
  (counter `invoices_products:{clinic}`). Invoices list filter by type.
- Invoice printing: `/print/invoice/:id?size=a4|80|58` — 80/58 mm thermal receipts (`components/Receipt.tsx`) with exact @page height; works offline;
  unsynced invoices print a temporary number `مؤقت-XXXXXX`.

## Iteration 5
- Family vaccine card: `/print/family/:ownerId` (OwnerFile → "كارت لقاح عائلي"), one A4 with every non-archived animal of the owner; density adapts to count.
- Medicines page `/medicines`: inventory products with category medicine/vaccine, sorted by expiry, status (expired/soon/ok/none) vs clinic window.
- Expiry warning: `clinic.expiry = {days (1-365, default 30), email}` via PUT `/api/clinic/expiry`; in-app alert (kind expiry, qty>0) uses the window;
  daily email to active owner/admin members from the reminders cron (`routers/expiry.py`, dedupe `expiry_log` key clinic:date); POST `/api/expiry/send-now` (settings).
- Product invoice lines: free-text name with inventory datalist; exact name match links the product (stock deducted); unmatched = manual line (no stock),
  optional "add to stock" creates product (category other, opening qty = sold qty) then sells from it.
- Auth: Clerk sign_in = email+password (clerk_init). Email verified once at sign-up; "Forgot password" is in Clerk's password step. Sign-in/up tabs + hints (AuthSwitch).
- Family card share: POST `/api/owners/{id}/share` (view perm, shares.kind="family", reused while active) → public GET `/api/public/family/{token}`
  → page `/f/:token` (FamilyCard from API data, printable A4). OwnerFile "إرسال الكارت العائلي" opens wa.me with per-animal next dose + link.
- Google Sheets expiry report: `lib/sheets.py` via connector (`GOOGLE_SHEETS_CONNECTION_ID`), first clinic to press the button claims it
  (`app_settings.sheets_clinic`). Creates spreadsheet "تقرير صلاحية الأدوية — <clinic>" (tabs الحالة الحالية [rewritten] + السجل اليومي [1 row/day]),
  stored in `clinic.sheets`. GET `/api/sheets/status`, POST `/api/sheets/sync` (settings); daily via reminders cron (`run_sheets_daily`).

## Platform admin (iteration 6)
- Scope separate from clinic roles: `lib/platform.py`. Admins = env `PLATFORM_ADMIN_EMAILS` (root) + `db.platform_admins` (added in UI). Verified email, re-read per request.
- Clinic `status` active|pending|suspended|deleted + `expires_at`; `clinic_state()` → also "expired". `current_member` rejects non-active clinics (403 with Arabic reason);
  /me returns `account_state`, `platform_admin`, `features`. Onboarding → pending (admin creators → active). Cron skips non-active clinics.
- Features: built-ins (invoices, finance, inventory, reports, staff, reminders, vaccine_card, share, integrations; default on) + custom (`db.platform_features`, default off).
  Enforced server-side: sync push per collection (COLLECTION_FEATURE), `require_feature()` on share/reminders/calendar/sheets/expiry/vaccine-card/staff invite. UI hides nav + FeatureOff route.
- `/api/admin/*` (routers/admin.py): overview, PATCH clinic (status/expires_at/features), DELETE clinic ?mode=soft|hard&confirm=<name> (hard purges clinic data + Clerk users),
  members list/PATCH (role/permissions/status)/DELETE ?mode=soft|hard (non-owner), admins add/remove (root & self protected), features add/delete. Audited in `platform_audit`.
- UI: `/admin` inside the app (nav "لوحة الأدمن", admins only); an admin without a clinic gets `AdminStandalone`.
- Iteration 7 (subscriptions): `routers/renewal.py` — onboarding (pending) emails every platform admin (BackgroundTasks); daily cron `run_expiry_notices`
  emails owners once per `expires_at` when ≤7 days left, button → public `/r/:token` (clinic.renew_token) → POST `/api/public/renew/{token}`;
  in-app banner (owner/admin, ≤7 days) + expired screen button → POST `/api/renewal-request`. One pending `renewal_requests` doc per clinic, emailed to admins,
  closed when admin sets expiry or applies a plan. Plans `db.platform_plans` (seeded أساسية 30d / متقدمة 365d): CRUD `/api/admin/plans`,
  POST `/api/admin/clinics/{id}/apply-plan/{plan_id}` (features replaced, expiry extended from max(today, current end), status active).
  Admin activity log: GET `/api/admin/audit` (platform_audit + clinic names) → "سجل النشاط" tab.
- Iteration 8 (platform summary): plans have `price` (IQD per full period, default 0). GET `/api/admin/stats` → totals by account state,
  clinics per plan (active/total/value = active × price, plus "بدون باقة"), new registrations this month, clinics whose `expires_at` falls in the
  current month (still running, with days left, renewal-pending flag) + expected renewal value, and count already expired this month.
  Admin tab "الملخص والإيرادات" (default tab); "تجديد" on an expiring row opens that clinic's manage dialog.

## Vaccine booklet and public QR
- Bilingual vaccine booklet (`components/LuxeBooklet.tsx`, `LuxeDesigner.tsx`, `lib/luxe.ts`, `PetArt.tsx`): Arabic cover (cubist cat),
  vaccine tables only, English cover (dog); clinic page, animal page and other tables are off until added. The covers share the outer sheet. `/print/luxe/:animalId`, or `/print/luxe/blank` for an empty one.
  Tables are turned a quarter so they run along the page's long side. Design in `clinic.vaccine_card.luxe`; missing pages/tables use the defaults
  in `lib/luxe.ts`; it is never sent to the public QR endpoints.
  The clinic page shows the clinic's own picture as its logo unless one is uploaded for the booklet (`luxe.logo`). A folded booklet gets extra pages of its first table up to a multiple of four. A table's title only names it in the designer unless `heading` is on.
  `LuxeStudio.tsx` is the same designer full screen (`/settings?tab=card&design=full`, Back closes it). Element sizes and edge distances are shown in mm but stored in % of the page; pictures have fit, crop, border and corner settings; each table has its own margins in mm and its own colours (`table.colors`, then per column `bg`/`color`; missing = the booklet's). `luxe.order` is the page order (page keys and `t:<table id>`).
  The clinic can upload its own design for any page: element `design` on free pages (hides the others), `table.art` behind a table (`bare` drops the table). `pagePicture` shrinks each to 480k characters; all pictures together are limited to 3.2M because `/me` is cached in localStorage.
- Bank-card size is a two-faced animal ID: face = information only, back = the QR only, which opens the public information and vaccine record (layouts `idfront` / `idback`; `/print/vaxcard/:id?size=card|cardA4`, also `/print/card/:id`; sheets use the front).
- Every printed QR opens `/p/:token`, no login. Tokens: POST `/api/animals/shares {ids}` (`lib/share.ts`, cached on the device for offline printing).
  Without a token the QR is left out, a warning shows and auto-print is held.
- GET `/api/public/animal/{token}` never returns the owner's address (strangers can scan it), and the phone only with `public.show_owner_phone`.
- Designer (Settings → `card`): booklet, ID, card, QR page. Each block has place, size, colour, background, align, bold, own wording; extra blocks `text1-3`
  and `stamp`. `themes.id` overrides the card's colours, fields and labels. `colors` holds one colour per part (`CardColor`; missing = from the template), separate for the ID; a colour on an element of one page size wins over it. `public` (PublicPageDesign, `components/PublicAnimalView.tsx`) sets
  the QR page's sections, order, fields, colours; hidden fields are also stripped from the API response.
