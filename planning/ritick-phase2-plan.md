# Ritick — Phase 2 Delivery Plan

Source: Phase 2 rows assigned to `ritck` in the task sheet.
Scope: 9 tasks (16, 17, 18, 23, 24, 25, 27, 33, 34, 35).
Assumption: one full-time developer, ~6 productive hours/day, estimate includes self-QA but **not** Meta account setup, business copywriting, or video recording.

---

## 1. Codebase baseline (what already exists)

| Area | Current state | Consequence for this plan |
|---|---|---|
| Email | `src/lib/email/smtp.ts` (`sendEmail`, attachments, dev-safe support@ suppression), `templateEngine.ts` (`renderTemplate`, `wrapInGgbaEmailLayout`), `authEmails.ts` | Reminder emails reuse this; no new email dependency |
| WhatsApp | **Nothing.** No client, templates, webhook, or env vars | Must be built first; tasks 16–18 and 25/27 CTAs depend on it |
| Scheduling | **Nothing.** No `vercel.json`, no cron route, no job runner | Needs a scheduler decision + protected cron endpoint |
| Notifications | `Notification` model + `createNotifications()` (a notification is silently skipped if the table is missing) | Reminders can also land in-app; extend the enum or use `SYSTEM` |
| Login tracking | **No `lastLoginAt`.** JWT sessions (`src/auth.ts`, `strategy: "jwt"`), so the `Session` table is empty | Task 17 needs a new `User.lastLoginAt` column written in `authorize()` |
| Agent KYC | `AgentDocument` (3 types), upload UI `/portal/agent/upload-documents/self`, admin review API | "KYC complete" is computable today; no schema change needed for the check |
| Agent profile | `Agent.companyName/address/businessRegistrationNo/taxId` all optional | "Registration complete" must be defined (profile fields + 3 docs) |
| Storage | `src/lib/storage/supabaseS3.ts` (`uploadToSupabaseS3`), bucket `documents` | Marketing vault reuses it; **S3 keys are still empty in `.env`** → uploads currently throw |
| Portal shell | `PortalDashboardLayout` + per-role `navigation` arrays in `src/app/portal/{agent,applicant,admin}/layout.tsx` | New agent pages need a nav entry in the role layout |
| Public header | `src/components/layout/Header.tsx`, fixed, hidden on `/portal/*`, hardcoded `pt-24` offsets on pages | Header widgets need a height plan (see risk R1) |
| Analytics | Only aggregate counts in `/api/admin/stats`; no event tracking, no location data, no funnel | Task 33 needs a new events pipeline (task 19, Jaspreet's, can share it) |
| AI | Nothing | Task 25 starts as a deterministic FAQ matcher; no API cost |
| Tests | No test runner, 0 test files | Reminder date logic must be pure functions + manual QA matrix |
| Migrations | `prisma/migrations` exists locally (2 migrations) but **`/prisma/migrations/` is gitignored** | Migration history is not versioned, so `migrate deploy` cannot run from a fresh checkout. Either un-ignore the folder (recommended, do this before Phase 2 tables) or keep applying schema manually as the team does today |

**Shared dependency worth flagging now:** Phase 1 tasks 2 (WhatsApp support popup) and 13 (bulk WhatsApp) are unassigned and blocked on the same WhatsApp foundation. Build it once under this plan and those two tasks become small UI/config work.

---

## 2. Global prerequisites (resolve in week 0)

1. **Meta WhatsApp Business** — business verification, dedicated number, permanent system-user token, `phone_number_id`, and **template pre-approval** (submit UTILITY templates for KYC reminder, inactivity reminder, pending-work reminder; approval typically 1–3 days). Without approved templates, 24h-window rules block proactive messages.
2. **Scheduler host** — confirm the production host and cron allowance. Default plan: Vercel Cron (`vercel.json`) hitting `/api/cron/reminders` once daily. Vercel Hobby allows very limited cron frequency, so if production is on Hobby, use an external daily cron (GitHub Actions / host crontab) with the same secret-protected endpoint. The endpoint is host-agnostic by design.
3. **Env fix** — populate `SUPABASE_ACCESS_KEY_ID` / `SUPABASE_SECRET_ACCESS_KEY`; marketing vault cannot ship without it.
4. **Decision inputs** — gamification thresholds + perks, WhatsApp sender number, reminder send caps, marketing asset list, tutorial scripts.
5. **Migration protocol** — staging first, then production. Production is currently **missing** `Notification`, `EmailTemplate`, `BulkEmailLog`; reconcile that before adding Phase 2 tables so the migration history matches the DB. Also decide whether to track `prisma/migrations` in git (currently ignored); without it, every environment diverges silently.

New env vars (add to the deployment env, keep names stable):

```
WHATSAPP_API_VERSION=v21.0
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_TOKEN=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_ENABLED=false
WHATSAPP_SUPPORT_NUMBER=        # used by support popup + chatbot handoff

CRON_SECRET=
REMINDER_KYC_START_DAYS=2
REMINDER_KYC_REPEAT_DAYS=2
REMINDER_KYC_MAX_ATTEMPTS=5
REMINDER_INACTIVE_DAYS=21
REMINDER_PENDING_DAYS=3
REMINDER_PENDING_REPEAT_DAYS=3
REMINDER_DRY_RUN=false

FOREX_API_URL=                  # provider chosen in RTK-03
```

---

## 3. Proposed schema additions (one migration per wave, reviewed together)

```prisma
// RTK-01 / RTK-02
model WhatsAppMessageLog {
  id                String   @id @default(cuid())
  userId            String?
  phone             String
  template          String
  providerMessageId String?
  status            String   // QUEUED | SENT | FAILED | SKIPPED
  error             String?  @db.Text
  createdAt         DateTime @default(now())
  @@index([userId, createdAt])
  @@index([providerMessageId])
}

model ReminderLog {
  id        String   @id @default(cuid())
  userId    String
  rule      String   // KYC_INCOMPLETE | INACTIVE | PENDING_WORK
  dedupeKey String   // e.g. 2026-11-27 or application id set hash
  channel   String   // EMAIL | WHATSAPP
  status    String   // SENT | FAILED | SKIPPED
  error     String?  @db.Text
  createdAt DateTime @default(now())
  @@unique([userId, rule, dedupeKey, channel])
  @@index([createdAt])
}

// RTK-02
model User { lastLoginAt DateTime? }   // additive field on existing model

// RTK-07
model AnalyticsEvent {
  id         String   @id @default(cuid())
  name       String
  userId     String?
  sessionId  String
  path       String?
  country    String?
  properties Json     @default("{}")
  createdAt  DateTime @default(now())
  @@index([name, createdAt])
  @@index([sessionId, createdAt])
}

// RTK-06
model MarketingAsset {
  id           String   @id @default(cuid())
  title        String
  description  String?  @db.Text
  category     String   // BROCHURE | FLYER | SOCIAL | PRESENTATION | OTHER
  country      String?
  fileUrl      String   @db.Text
  fileType     String
  sizeBytes    Int?
  isPublished  Boolean  @default(true)
  uploadedBy   String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  @@index([category, isPublished])
}
```

Tutorials and the FAQ knowledge base stay **static config files** in v1 (`src/lib/tutorials.ts`, `src/lib/ai/faqKnowledgeBase.ts`) so no CMS work is hidden in this phase.

---

## 4. Task breakdown

Estimates: S ≤ 2d, M 3–5d, L 6d+. RTK-01 and RTK-02 are enablers for sheet tasks 16–18, not extra scope on the sheet.

### RTK-01 — WhatsApp messaging foundation (3d · M · blocks 16,17,18)
Sheet: prerequisite for 16/17/18; shared with Phase 1 tasks 2 and 13.

- `src/lib/whatsapp/client.ts`: `sendWhatsAppTemplate({ to, template, params, language })` against the Graph API; normalize numbers to E.164 (`src/lib/whatsapp/phone.ts`); skip + log when `WHATSAPP_ENABLED !== "true"` or number missing (never throws to callers).
- `src/lib/whatsapp/templates.ts`: named template registry (reminder + support templates) so call sites never inline template names.
- `src/app/api/webhooks/whatsapp/route.ts`: `GET` hub challenge with `WHATSAPP_VERIFY_TOKEN`; `POST` delivery-status updates → `WhatsAppMessageLog.status`, optional inbound message capture for support follow-up. Validate `X-Hub-Signature-256`.
- Log every send to `WhatsAppMessageLog`.
- `User.phone` is optional and currently validated only as `min(3)` in `/api/auth/register`; document the "no phone ⇒ email only" behavior and add a normalizer, not a new required field (would break existing accounts).

**Done when:** a staging number receives one approved template; failures are logged and never break the calling request; webhook GET verification passes in the Meta console.

### RTK-02 — Reminder engine + scheduler (3d · M)
Sheet: infra for 16/17/18.

- `src/app/api/cron/reminders/route.ts`: auth via `Authorization: Bearer ${CRON_SECRET}` (timing-safe compare), `export const dynamic = "force-dynamic"`, `maxDuration` sized for one batch, supports `?rule=KYC_INCOMPLETE|INACTIVE|PENDING_WORK|all`, `?dryRun=1`.
- `src/lib/reminders/rules.ts`: **pure** functions `(now, data) => shouldSend` so the business rules are unit-testable without a DB.
- `src/lib/reminders/runner.ts`: fetch candidates in pages (cap per run, e.g. 200), send email and/or WhatsApp, write `ReminderLog`, bounded concurrency (5) so SMTP/WhatsApp rate limits aren't hit.
- `src/lib/email/reminderEmails.ts`: three branded templates via `wrapInGgbaEmailLayout` + `sendEmail`.
- `vercel.json` (or host crontab) daily at 03:00 UTC; idempotency comes from the `ReminderLog` unique key, so a re-run is harmless.
- Kill switch: `REMINDER_DRY_RUN=true` logs only; `WHATSAPP_ENABLED=false` forces email-only.

**Done when:** a dry run on staging produces the expected candidate list and zero duplicate sends across two consecutive runs.

### RTK-03 — Rule: incomplete registration/KYC (2d · S)
Sheet 16.

- Complete = `companyName`, `address`, `businessRegistrationNo`, `taxId` set **and** all 3 `AgentDocument` types present.
- Candidates: `role = AGENT`, `agent.status = PENDING`, `emailVerified != null`, account older than `REMINDER_KYC_START_DAYS`, last reminder ≥ `REMINDER_KYC_REPEAT_DAYS`, attempts < `REMINDER_KYC_MAX_ATTEMPTS`.
- Channels: email always; WhatsApp if phone exists.
- Deep link: `/portal/agent/upload-documents/self` and `/portal/agent/complete-profile` (absolute URL from `NEXTAUTH_URL`), plus an in-app `Notification` (`SYSTEM`, title "Complete your KYC").
- Stop permanently once docs complete or agent approved/rejected — no message after approval.

**Acceptance:** seeded agent (account 3 days old, 1 of 3 docs) receives exactly one email + one WhatsApp per interval, and nothing after uploading the third doc.

### RTK-04 — Rule: agent inactivity (2d · S)
Sheet 17.

- Add `User.lastLoginAt`; write it (awaited, cheap) in `src/auth.ts` `authorize()` after `bcrypt.compare` succeeds, and also on successful OTP verification path if that route signs the user in.
- Candidates: `role = AGENT`, `suspended = false`, `emailVerified != null`, `lastLoginAt` (or `createdAt` if never logged in) older than `REMINDER_INACTIVE_DAYS` (default 21 → "2–3 weeks"), once per 7 days, max 3 attempts.
- Exclude agents with zero activity ever? No — include them; message copy differs for "never logged in".

**Acceptance:** agent with `lastLoginAt = 25 days ago` is selected once; a fresh login immediately removes them from the next run.

### RTK-05 — Rule: pending work under agent (2d · S)
Sheet 18.

- Trigger: applications where `agentId != null` and `status IN (PENDING, REQUIRES_INFO)` and either the form is not submitted (`formData.__submittedAt` absent) or any `Document.status IN (PENDING, REJECTED)`, and `updatedAt` older than `REMINDER_PENDING_DAYS`.
- **Aggregate per agent** (one message listing up to 5 items + total count) to avoid one message per application.
- Dedupe key = agent + sorted application-id hash; repeat every `REMINDER_PENDING_REPEAT_DAYS`, max 3.
- Links: `/portal/agent/applicants` (and the specific application when only one).
- Admin visibility: reminder rows are queryable by user in `ReminderLog`; no admin UI in v1 (optional count on the admin users page later).

**Acceptance:** agent with 3 stale applications gets one message naming all three; resolving one does not re-trigger for the resolved item on the next run.

### RTK-06 — Header widgets: forex + world clock (2d · S)
Sheet 23, 24.

- `src/app/api/forex/route.ts`: server-side fetch with 15–30 min cache (`revalidate`), provider URL from env, last-known snapshot committed as fallback JSON, `Cache-Control: s-maxage=900`; API failure ⇒ hide ticker, never block render.
- `src/components/layout/ForexTicker.tsx` and `WorldClock.tsx`: client components; **compute clocks after mount** (`Intl.DateTimeFormat` with `Asia/Tbilisi`, `Europe/Minsk`, `Asia/Kolkata`) to avoid hydration mismatch; tick every 30s.
- Currencies: EUR base → USD, GEL, INR, BYN; label source + "indicative rates, not for transactions".
- Placement: shared strip inside `Header.tsx`; **contains** height changes so pages that assume `pt-24` don't overlap (see R1); collapses to clock-only, horizontally scrollable on mobile; respects `prefers-reduced-motion` for the marquee.
- Header currently returns `null` on portal routes — confirm whether portal dashboards also need the widgets.

**Acceptance:** no layout overlap on `/`, `/pages/*`, `/portal/login` at 375/768/1440 px; widgets render without JS errors; ticker hidden gracefully when the provider is down (test by pointing env at an invalid URL).

### RTK-07 — Tutorial videos (2d · S)
Sheet 27.

- `src/lib/tutorials.ts` (title, slug, role, duration, YouTube id, chapters, description).
- `/portal/tutorials`: role-aware cards rendered **inside the dashboard shell** (the root `src/app/portal/layout.tsx` only provides `RoleProvider`, so the page must wrap itself in `PortalDashboardLayout` with the active role's navigation), privacy-enhanced embeds (`youtube-nocookie.com`), thumbnail-first so the page is light, "Open on YouTube" fallback, transcript link.
- Nav entry in all three role layouts; contextual "Watch tutorial" links on registration success, application gateway, and document upload pages.
- Content needed from product: 3–5 screen recordings (register, create application, upload documents, use portal). Plan budgets **recording/copy separately** — engineering is 2 days once IDs exist.
- No signed-in video hosting; unlisted YouTube keeps Phase 2 dependency-free. Revisit if branding requires a player.

**Acceptance:** a logged-in agent, applicant, and admin each reach tutorials from their sidebar; videos play on mobile; page works with ad-blockers (no third-party scripts beyond the iframe).

### RTK-08 — Agent gamification tiers (4d · M)
Sheet 34.

- `src/lib/gamification/tiers.ts`: `computeTier({ submitted, approved, conversionRate })`, thresholds from a single config object (proposed defaults to be confirmed by business: Silver default; Gold ≥ 50% conversion and ≥ 5 approved; Platinum ≥ 75% and ≥ 10 approved).
- Aggregation via Prisma `groupBy` over `Application` (`__submittedAt` present = submitted), scoped to the agent's applications; one query per page load, no denormalized counters in v1.
- `/portal/agent/rewards`: current tier, progress to next tier, what still counts (approved apps / conversion), perks list, monthly leaderboard (top 10, company names only — privacy review), and a plain-language "how tiers work".
- `TierBadge` in agent dashboard header and admin user row (read-only; do not alter the users table layout beyond an inline badge).
- No tier history table in v1 (recomputable); add snapshots only if rewards become entitlements.

**Blocked by:** perk definitions and thresholds sign-off.

**Acceptance:** tier matches fixture data exactly; a rejected/cancelled application never counts; agents with 0 submitted apps stay Silver with a clear empty state.

### RTK-09 — Marketing vault (3d · M)
Sheet 35.

- Reuse `uploadToSupabaseS3` with `marketing/<category>/<slug>.<ext>`; create the bucket/prefix and confirm public vs signed URL policy (brochures are meant for agents to share externally → public read is acceptable, no client PII).
- Admin: `/portal/admin/marketing` list + upload + edit + publish toggle + delete; API under `/api/admin/marketing` guarded by ADMIN role (follow `requireSession`/`getSessionRole` pattern).
- Agent: `/portal/agent/marketing` grid by category/country with search, file type/size, preview for PDFs, download; downloadable only for `status = APPROVED` agents? (recommended: any authenticated agent, approve with product).
- Optional: log downloads as `AnalyticsEvent` (`marketing_download`) for later effectiveness reporting.
- **Blocker:** S3 access keys must be configured before this ships.

**Acceptance:** admin uploads a 10 MB PDF, agent downloads it byte-identical with correct filename; non-admin and applicant calls return 403.

### RTK-10 — Funnel analytics (5d · M)
Sheet 33. Coordinate with task 19 (Jaspreet) — same event pipeline, different reports.

- `POST /api/analytics/collect`: zod-validated, allow-listed event names, rate-limited, no PII in `properties` (document the schema); country from `x-vercel-ip-country` when present.
- Client helper `src/lib/analytics/track.ts` using `navigator.sendBeacon`; anonymous `sessionId` in localStorage; no cookies required.
- Instrument the real funnel: `register_started`, `register_completed`, `otp_verified`, `agent_profile_completed`, `application_created`, `form_step_completed` (with `step` + `stepId`), `documents_started`, `documents_completed`, `application_submitted`, `payment_started`, `payment_completed`. Touch points: register page, verify-otp page, `DynamicStepForm`, `DocumentsSidebar`/upload pages, submit in `applicationService`, payment pages.
- Admin report `/portal/admin/analytics` (funnel section): per-step counts, conversion, drop-off %, median time between steps, filter by date range and role; owner for the traffic/location half (task 19) must be agreed so the page has one owner.
- Retention: purge events older than 90 days in the same cron (`?job=analytics-retention`), otherwise the table grows unbounded.
- Historical data is unavailable — baseline starts at launch; label the first 2 weeks as such.

**Acceptance:** a scripted agent journey produces exactly the expected event sequence; funnel math reconciles with counts; no user email/phone appears in stored properties.

### RTK-11 — FAQ chatbot with pre-decided answers (4d · M)
Sheet 25.

- v1 is **deterministic**: `src/lib/ai/faqKnowledgeBase.ts` with ~40 curated Q&A entries sourced from the visa configs, `/pages/mbappbs-md`, services and contact pages; `matchFaq()` scores normalized tokens/synonyms and returns the best entry + related links. No external LLM, no key, no cost, no hallucinated visa advice.
- `src/components/ai/FaqChatbot.tsx`: floating launcher on public pages only (not inside `/portal/*` where dashboards are dense), suggested-question chips, answer with links, "Still need help?" → WhatsApp `wa.me` (uses RTK-01 number) and contact form.
- Log unanswered questions as `chatbot_unanswered` (RTK-10 event) → monthly content-gap review.
- Accessibility: focus trap, Esc to close, `aria-live` for answers, keyboard navigable.
- Optional later (separate approval): LLM fallback behind `AI_ENABLED` env flag for free-form questions; requires a provider choice, spend cap, and prompt-injection/PII rules. Not part of this phase's estimate.

**Acceptance:** the 15 highest-frequency support questions return correct, source-linked answers; unknown questions route to WhatsApp/contact without pretending to answer; widget adds no measurable page-load regression.

---

## 5. Sequence and capacity

| Wave | Deliverables | Days |
|---|---|---|
| **0 (parallel, no dev)** | Meta verification + template approval, scheduler decision, env keys, perk/threshold sign-off, video scripts | — |
| **1** | RTK-01 WhatsApp foundation → RTK-02 engine → RTK-03/04/05 rules | 12 |
| **2** | RTK-06 header widgets, RTK-07 tutorials | 4 |
| **3** | RTK-08 gamification, RTK-09 marketing vault | 7 |
| **4** | RTK-10 funnel analytics → RTK-11 chatbot | 9 |
| **Total** | | **~32 dev days (6–7 weeks) + review/QA buffer** |

Why this order: reminders are the highest business value and carry the longest external lead time (Meta approval), so they start immediately; header widgets and tutorials are low-risk visible wins; gamification and the vault need business inputs that can be collected during wave 1; analytics must run long enough to produce meaningful funnels before the chatbot's gap analysis is useful.

---

## 6. Risks and mitigations

- **R1 — Header widgets break fixed-header offsets.** Pages hardcode `pt-24`/`pt-20` while `Header` is `fixed`. Adding a strip increases header height and can overlap hero content. Mitigation: cap total header height, adjust the shared offset in one place, and QA `/`, `/pages/*`, `/portal/login` at three widths before merging.
- **R2 — WhatsApp templates rejected or number not verified.** Launch email-only first (`WHATSAPP_ENABLED=false`), enable per-rule once templates are approved; copy must stay UTILITY (transactional), not marketing.
- **R3 — Reminder spam / duplicate sends.** Unique `ReminderLog` key, per-run caps, max attempts per rule, aggregated pending-work message, `dryRun` mode and a kill switch.
- **R4 — Scheduler limits.** Endpoint is host-agnostic and idempotent; a missed day self-heals on the next run because rules are date-based, not "exactly at hour X".
- **R5 — Analytics volume and privacy.** Allow-listed events, no PII, 90-day retention, rate limiting, documented schema; do not reuse the `Notification` or `Message` tables.
- **R6 — No automated tests.** Rules and tier math are pure functions; add a tiny `node:test`/vitest suite for `rules.ts` and `tiers.ts` only, plus the manual QA matrix below.
- **R7 — Migration drift.** Production lacks the existing notification/email tables, and `prisma/migrations` is gitignored, so there is no reproducible deploy path. Agree the migration workflow (ideally track the folder and use `migrate deploy`) before adding `lastLoginAt`, `ReminderLog`, `AnalyticsEvent`, `MarketingAsset`; take a fresh schema dump before and after each change.

---

## 7. Definition of done (every task)

- Code merged behind a flag or env-guarded path where external services are involved.
- `npx tsc --noEmit` clean for touched files; `npm run lint` clean for touched files.
- Manual QA on staging with seed data: happy path, empty state, failure path (service down), and mobile width.
- Env vars documented in the deployment env and in the task comment.
- No changes to unrelated tables, APIs, sorting/filtering/pagination, or existing notification flows.
- Rollback: disable via env/flag (reminders, WhatsApp, chatbot, ticker) without a redeploy of data.

## 8. Open decisions needed before wave 1 starts

1. Production host and cron allowance (Vercel plan vs external scheduler).
2. Meta WhatsApp Business ownership: who completes verification, which number, who approves templates.
3. Reminder copy in English only or English + Georgian/Russian?
4. Gamification thresholds, perks, and whether a leaderboard is acceptable publicly inside the portal.
5. Task 19/33 ownership split for `/portal/admin/analytics` (one page, two report sections).
6. Marketing vault: who supplies final assets, and should applicants see it too?
7. Header widgets: public site only, or also the portal dashboard header?
