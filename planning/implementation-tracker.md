# GGBA Global implementation tracker

Status reflects code, local runtime checks, and static verification in this workspace
(`tsc` clean, ESLint 0 errors, production build passing, migrations in sync).
Production activation, provider credentials, and business acceptance are tracked as
separate gates and are **not** claimed as complete.

Status legend:

- **Verified locally** — implemented and exercised locally (code audit + local run).
- **Implemented — staging gate** — code complete; needs authenticated staging or an external
  provider to be fully verified.
- **Partially implemented** — core path exists; a sub-scope remains.
- **Blocked — external** — cannot proceed without an external dependency the team must supply.
- **Not implemented** — no code path exists yet.

| ID | Phase | Status | Evidence or remaining gate |
|---|---:|---|---|
| 1 | 1 | Blocked — external | CRM vendor, sandbox credentials, record mapping, and sync direction are required. |
| 2 | 1 | Implemented — staging gate | Homepage support link reuses the assistant popup. Confirm the staffed WhatsApp number. |
| 3 | 1 | Implemented — staging gate | Initial SMTP verification email includes the KYC request. WhatsApp queues after OTP verification for opted-in agents. |
| 4 | 1 | Verified locally | One-time `autoLoginToken` is hashed and consumed atomically (`deleteMany` count check) in `src/auth.ts`; login activity recorded. Verify browser exchange on staging. |
| 5 | 1 | Verified locally | Submission generates a valid PDF (local test: 12,030 bytes, `%PDF-`) and attaches it to the admin SMTP email. Verify the real mailbox in staging. |
| 6 | 1 | Partially implemented | Agent case update email and WhatsApp share recipient resolution wired. Verify full portal coverage and Meta template mappings. |
| 7 | 1 | Verified locally | `createApplicationPdf` renders config-driven sectioned PDF with embedded Unicode font (local render OK). Await fixture sign-off. |
| 8 | 1 | Implemented — staging gate | Existing company grouping retained. Verify authenticated view. |
| 9 | 1 | Implemented — staging gate | Existing admin agent profile retained; documents modal re-wired in `portal/admin/users`. Verify authenticated view and files. |
| 10 | 1 | Partially implemented | Recipient normalization and submission dedupe wired. Delivery and durable recovery need staging verification. |
| 11 | 1 | Verified locally | Temporary-password email removed; reset link uses hashed token consumed atomically; `/portal/reset-password` made public in middleware. Verify through staging reset workflow. |
| 12 | 1 | Implemented — staging gate | Existing templates and SMTP campaign UI retained. Verify using an SMTP sink. |
| 13 | 1 | Implemented — staging gate | Admin template manager (`/portal/admin/whatsapp`): create/edit drafts, submit to Meta, sync approval status, delete local copies, then consent-filtered campaigns, cancellation, history and dispatch. Requires Meta credentials + an approved template. |
| 14 | 1 | Implemented — staging gate | Existing login popup retained. Verify behaviour with seeded unread activity. |
| 15 | 1 | Implemented — staging gate | In-app records + SMTP coexist with WhatsApp delivery records. Complete provider recovery verification. |
| 16 | 2 | Verified locally | KYC reminder selection dry-run returned 24 candidates, 0 sent/0 failed (`/api/cron/reminders?rule=KYC_INCOMPLETE&dryRun=1`). Match approved template + business policy before live sends. |
| 17 | 2 | Implemented — staging gate | Both login paths record activity and reminders can queue WhatsApp. Verify policy and delivery. |
| 18 | 2 | Partially implemented | Claims, daily repeat key, aggregation, WhatsApp wired; dry-run executes (0 eligible rows currently). Pending-action age and send-time eligibility need sign-off. |
| 19 | 2 | Implemented — staging gate | Admin traffic report retained. Verify deployment geolocation headers and data retention policy. |
| 20 | 2 | Implemented — staging gate | Existing profile and avatar with server input limits. Verify role and file cases. |
| 21 | 2 | Verified locally | Assignment authz audited: revocation, document-scoped access (`documentIds` + `documentUrls`), org-membership access, and secure-file checks enforce ownership. |
| 22 | 2 | Implemented — staging gate | Admin records, publishing, images, institution memberships. Image uploads require configured storage. |
| 23 | 2 | Implemented — staging gate | Existing forex route works; needs `FOREX_API_URL` for a live feed. |
| 24 | 2 | Implemented — staging gate | Existing Tbilisi, Minsk, Kolkata clocks. Verify mobile header. |
| 25 | 2 | Implemented — staging gate | Existing answer/handoff UI retained; free-text analytics removed. |
| 26 | 2 | Implemented — staging gate | Server-side JWT idle and absolute timeout implemented (`SESSION_IDLE_MINUTES` / `SESSION_MAX_MINUTES`). Durations still unset, so no timeout applies until approved values are configured. |
| 27 | 2 | Implemented — staging gate | Publish the final onboarding, application, and portal tutorials. |
| 28 | 2 | Implemented — staging gate | Admin global-event CRUD (`/portal/admin/events`) with image upload, publishing and ordering; the home page now renders published events from `/api/events` in place of the old Quick Links. Verify with seeded events and configured storage. |
| 29 | 2 | Implemented — staging gate | Published country-wise organization/partner directory and admin upload flow. Verify authenticated view. |
| 30 | 2 | Verified locally | Institution membership + course APIs enforce membership (`/api/institution`); assigned private documents + audited case updates verified by code audit. Pending portal walkthrough. |
| 31 | 2 | Verified locally | Case/KYC deep links require login and enforce ownership across application, document, zip, and secure-file routes. Verify resume/forwarded-link behaviour on staging. |
| 32 | 2 | Blocked — external | Approved OCR processor and representative identity-document fixtures required; `OCR_ENABLED` gating exists. |
| 33 | 2 | Implemented — staging gate | Case-based agent progress report and ordered session cohorts. Configure the abandonment window. |
| 34 | 2 | Implemented — staging gate | Existing conversion tiers. GGBA must approve production thresholds and qualification rules. |
| 35 | 2 | Implemented — staging gate | Publish approved unbranded resources and verify actual bucket delivery. |

## Additional change requests and gaps

These items come from the later UI change requests and the second supplied PDF
(Partner Program). They are not part of the numbered requirement matrix above.

| Item | Status | Evidence or remaining gate |
|---|---|---|
| Consistent input forms | Verified locally | Shared `.form-control`, `.form-select`, `.form-textarea`, `.form-checkbox` and `.form-file` styles in `src/app/globals.css`; portal/auth fields migrated and `src/components/portal/Input.tsx` now uses the shared control. `tsc`, ESLint and production build pass. |
| Home page: admin global events instead of Quick Links | Implemented — staging gate | `ActionCards` was replaced by `GlobalEventsSection`, which loads published events from `/api/events`. Local run: `/` 200 (section rendered), `/api/events` 200 with 3 seeded events. Verify with production events and storage. |
| Instagram: show all posts and reels | Implemented — staging gate | Removed the 12-item slice; ReefAPI pagination added (50 per page via `page_info.next_max_id`, safety cap 1000, optional `INSTAGRAM_FEED_LIMIT`). Live verification needs `REEFAPI_API_KEY`; without it the 12-URL manual fallback is served. |
| WhatsApp template create/manage workflow | Verified locally | New admin template manager and APIs create/edit/delete drafts, validate `{{n}}` placeholders against mapped variables, protect Meta-locked templates from content edits, submit to Meta, and sync status/rejection reason. Meta calls return a clear 503 until credentials exist. Exercised end-to-end on a local production server with a temporary admin; test data removed. |
| Partner Program (second PDF: five tiers, wallet, coupons, XP, upgrades, loyalty) | Not implemented | Existing rewards module only has three conversion tiers (Silver/Gold/Platinum) plus a leaderboard. The coupon/wallet/fee/XP programme would need schema, payment and business-rule work. |
| Forex alerts (unnumbered strategic bullet) | Not implemented | No rate-threshold logic or alert job exists. Needs approved threshold, direction and notification channel. |

## Verification performed this session

- `npx prisma migrate status` — all 9 migrations applied/up to date (added `20261205040000_add_whatsapp_template_management`).
- `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` — **no drift** (exit 0).
- `npx tsc --noEmit` — **exit 0**, no type errors.
- `npx eslint .` — **0 errors**, 17 warnings (all `@next/next/no-img-element`; left visible rather than disabled).
- `npm run build` (Node 20.19.3) — **success**, 93/93 static pages, all routes compiled.
- Local production run after the UI change commit: `/` 200 and renders the new `GLOBAL EVENTS` section; `/api/events` 200 (3 seeded events); `/events` 200; `/api/instagram` 200 (`source: manual`, 12 fallback URLs while `REEFAPI_API_KEY` is unset).
- Instagram pagination is code-complete (follows `page_info.next_max_id` until exhausted, capped at 1000 items); live multi-page fetch remains untested until a ReefAPI key is configured.
- `npm start` smoke test (port 3100): public pages/APIs return 200; portal routes 307 → login when unauthenticated; role-scoped areas redirect correctly.
- Cron endpoints: unauthenticated → 401; with `CRON_SECRET` → reminders dry-run OK, WhatsApp cron `{processed:0}` (disabled), document-assessment `{processed:false}` (OCR off).
- Reminder dry-run: KYC_INCOMPLETE 24 candidates / INACTIVE 61 / PENDING_WORK 0, all `DRY_RUN` (no email/WhatsApp sent).
- WhatsApp webhook GET handshake: 200 with the configured `WHATSAPP_VERIFY_TOKEN`, 403 with a wrong token; POST returns 503 while provider IDs are unset (correctly gated).
- WhatsApp template manager (authenticated local server): list returns config (sending disabled / Meta not configured) and 0 templates; create → `DRAFT`; PATCH rename → 200; submit/sync → 503 `META_NOT_CONFIGURED`; invalid system event → 422; duplicate name+language → 409; Meta-locked template content edit → 409 while rename → 200; delete → 200 (`remoteTemplateRetained` reflects Meta copy). Temporary admin and all test templates were deleted afterwards.
- PDF generation: valid 1-page PDF produced locally; SMTP template render + layout verified.
- Authorization audit of `applications/*`, `documents`, `documents-zip`, `secure-files`, `assignments`, `institution`, `payments`, `users`, `agents/*`, `marketing`, admin routes — ownership/role checks present; the one gap found (`payments` agent ownership) was fixed.

## External configuration still required

| Setting | Current state | Needed for |
|---|---|---|
| `WHATSAPP_ENABLED` | `false` | Enabling WhatsApp delivery |
| `WHATSAPP_API_VERSION` / `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_BUSINESS_ACCOUNT_ID` / `WHATSAPP_ACCESS_TOKEN` | empty | Meta Cloud API calls |
| Approved WhatsApp templates | none | Utility/marketing sends; create and submit them from `/portal/admin/whatsapp` once Meta is configured |
| `SESSION_IDLE_MINUTES` / `SESSION_MAX_MINUTES` | empty | Approved session timeout |
| `OCR_ENABLED` + OCR credentials | unset | Document assessment (req 32) |
| `FOREX_API_URL` | unset | Live forex widget (req 23) |
| `CRON_SECRET` | set locally | Authenticating scheduled Netlify functions |
| `SUPABASE_PRIVATE_STORAGE_BUCKET` | `secure-documents` (created) | Private application/agent documents |
| `REEFAPI_API_KEY` | unset | Live Instagram posts/reels discovery (all items) |
| `INSTAGRAM_FEED_LIMIT` | unset (defaults to all, cap 1000) | Optional deliberate feed cap |
