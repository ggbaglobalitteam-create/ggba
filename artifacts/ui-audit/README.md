# GGBA Global UI audit and implementation tracker

## Scope and verification method

The route inventory came from the 66 page definitions in `src/app` and the portal navigation configuration. The Chromium sweep used an isolated development server and local PostgreSQL fixtures for admin, agent, applicant, and institution membership. Fixtures included 20 applications, assigned records, payments, documents, and 18 notifications. Each route was measured at 320, 375, 390, 768, 1024, 1280, 1440, and 1920 CSS pixels. The sweep measured document and portal-content overflow independently. Table-level scroll is intentional where columns need more room.

The widths below represent phone (320–390), tablet (768), and desktop (1024–1920). A layout pass covers the route entry and its rendered fixture state. The interaction checks below spell out the states exercised beyond route entry.

| Module and routes | Issue | Shared component and implementation | Desktop | Tablet | Mobile | Status and limits |
| --- | --- | --- | --- | --- | --- | --- |
| Public site — home, events, partners, public agent certificate, application tracking, and the eight `/pages/*` routes | Narrow header and footer, clipped mobile content, competing page landmarks | Responsive site header and footer, public shell landmark, MBBS content wrap, Instagram viewer and support popup sizing | Swept | Swept | Swept | Applied. Third-party media and support delivery excluded |
| Authentication and onboarding — login, registration, verification, both reset-password routes, agent complete profile | Constrained auth frame and overflowing OTP cells | Flexible auth layout, six equal-width OTP fields with individual labels, shared controls | Swept | Swept | Swept | Applied. No live OTP or recovery delivery |
| All portals — dashboard shell, role entry points, assignments and tutorials | Content width, header crowding, mobile drawer and overlapping dialogs | Wider content, viewport-aware portal shell, responsive header, persisted sidebar, drawer and shared modal baselines | Swept | Swept | Swept | Applied. Interaction results below |
| Admin dashboard and agent dashboard | Oversized metric cards, fixed illustrative trend labels, tutorial heading truncation | Compact metric grids, shared collapse control and skeleton, formatted application reference | Swept | Swept | Swept | Applied. Existing metric calculations retained |
| Applicant dashboard and institution portal | Dense workflow areas, dashboard tutorial space, narrow organization cards | Shared shell and controls, compact collapsed tutorial section, flexible institution layout | Swept | Swept | Swept | Applied to the current portal and organization-member workflow |
| Welcome popup and notification center | Cramped filters, nested scrolling, review-action overlap and two auto-open paths on admin entry | Native shared dialog, viewport-aware mobile size, desktop wrapping filter group, mobile selector, shared card and feedback states, one scrollable body | Checked | Swept shell | Checked | Applied. Existing type mapping, links and notification endpoints retained |
| Admin applications and details, agent applicant list, create and detail, applicant application form and status | Dense lists, exposed references, inconsistent destructive dialogs | Scroll-contained tables, wrapping controls, app references, shared confirmation and record dialogs | Swept | Swept | Swept | Applied. Create, submit and delete transactions excluded |
| Agent and applicant documents, booking and payment, admin payments, agent certificate | Crowded row actions, constrained calendar and certificate actions | Shared dialog and table, wrapping document and certificate actions, consistent controls | Swept | Swept | Swept | Applied. Print/export output, uploads, payments and bookings excluded |
| Admin users, user details and creation, organizations, all portal profiles | Dense management tables and independently styled overlays | Shared table, confirmation, profile and password dialogs, feedback and field controls | Swept | Swept | Swept | Applied. Profile edits and role mutations excluded |
| Admin email, WhatsApp and reporting | Overflowing section tabs, clipped record content, wide history and reporting grids | Shared wrapping section tabs, keyboard-focusable table scrollers and email dialogs | Swept | Swept | Swept | Applied. Live delivery and Meta actions excluded |
| Admin analytics, marketing and events, agent marketing, admin and agent rewards | Wide listings, crowded actions, inconsistent badges | Shared tables, cards, status treatments and confirmation dialogs | Swept | Swept | Swept | Applied. Export and external actions excluded |
| Admin tutorials, form configurations, FAQ, shared tutorials and assignments | Inconsistent confirmations, preview sizing and empty states | Shared confirmations and tutorial player, card and feedback styles | Swept | Swept | Swept | Applied. Management mutations and third-party playback excluded |
| Agent notifications, applicant messages and assistant panels | Crowded navigation and panel content at narrow widths | Shared notification treatments, responsive navigation tabs and viewport-aware assistant panel | Swept | Swept | Swept | Applied to entry states. Live messaging and assistant replies excluded |

## Design system

- Navy, gold, surface, border, muted text, focus, and semantic status tokens are shared through the stylesheet and Tailwind theme. Card radius, panel padding, shadows, and control sizing use those conventions.
- `Button`, `Input`, `Card`, `StatusBadge`, `Table`, `TableScroll`, `PageState` and `ListSkeleton` provide reusable forms, actions, data, and feedback. Wide tables scroll at the table boundary and retain their existing columns.
- `Modal` uses native modal focus, Escape, an accessible name, and focus restoration. Its header, toolbar, and wrapping footer sit outside its scrolling body. `ConfirmActionProvider` applies the same dialog to the existing destructive portal prompts.
- `NotificationCard` shares message hierarchy and action wrapping between portal notifications and admin activity. The welcome popup retains its unread query and existing title and type rules for destination links.
- Dashboards use the existing tutorial placement system, with the player unmounted when collapsed. Admin and agent metric views use compact cards and keep the underlying statistics.
- The implementation stays within the existing React, Next.js and Tailwind stack. API handlers, business rules, schema, migrations, authentication and authorization files were outside the diff.

## Screenshots

| View | Before | After |
| --- | --- | --- |
| Admin welcome notifications, 1440 px | [Desktop baseline](before-notifications-1440.png) | [Desktop result](after-notifications-1440.png) |
| Admin welcome notifications, 390 px | [Mobile baseline](before-notifications-390.png) | [Mobile result](after-notifications-390.png) |
| Registration, 320 px | | [Mobile result](after-registration-320.png) |

## Verification and remaining coverage

The 66-route sweep and targeted rechecks found no unintended document or portal-content overflow above the 2 px measurement tolerance at the eight listed widths. The rechecks covered admin email and WhatsApp, agent certificate actions, and the agent document routes. There were no uncaught browser errors in the route sweep. The fixture session tokens exercised role rendering without live login delivery.

- The admin welcome dialog used a single scrolling body at 320, 390 and 1440 px. The browser verified the Messages filter, action-link destination, accessible footer, and Escape dismissal.
- The browser verified desktop sidebar persistence, mobile drawer scroll lock and navigation close, cancellation and focus restoration for a destructive confirmation, and email and WhatsApp section changes at 320 px.
- The applicant fixture was redirected from the admin dashboard to the applicant dashboard. At 320 px, Chromium rejected an invalid registration email and displayed six individually labeled OTP inputs without page overflow.
- Chromium verified that marking one notification and then the rest persisted unread counts of 18, 17, and 0. The header and dashboard updated without a reload. Marking all from the header also updated the welcome dialog. A simulated failed update left the card and count intact and announced the error. The notification history retained read cards, and the welcome dialog showed its empty state.
- The production build, ESLint, and TypeScript checks passed. Lint reported image and hook-dependency warnings, and the build reported an Edge Runtime warning from an authentication dependency. Five standalone assertion suites and nine JavaScript smoke scripts passed. The database scripts used a disposable database, and three email smoke messages were accepted by a local SMTP sink without external delivery.

Real-device testing, Safari and Firefox, formal WCAG 2.2 AA conformance, every dialog and form submission branch, and production-scale datasets remain outside the verified coverage. The tracker distinguishes route-entry layout checks from interaction checks. Live delivery and production integrations were excluded.

The dashboard showed fixed growth labels of 8% and 12% that had no calculation behind them. Those labels were removed from the presentation, and the measured dashboard values and calculations were preserved.

The notification audit found that read actions persisted to the database while the portal header and dashboard could retain stale unread counts. The UI now shares the count returned by the existing API after a successful read action and surfaces failed updates. The notification queries, categories, destinations, and permission rules are unchanged.

## Route inventory

<details>
<summary>Public and redirect routes (14)</summary>

- `/auth/reset-password`
- `/certificate/agent/[id]`
- `/events`
- `/`
- `/pages/about-ggba-global`
- `/pages/contact`
- `/pages/international-application-centre`
- `/pages/llc-ggba-global`
- `/pages/mbbs-md`
- `/pages/privacy-policy`
- `/pages/s-b-georgia-llc`
- `/pages/terms-and-conditions`
- `/partners`
- `/track-application`

</details>

<details>
<summary>Authentication routes (4)</summary>

- `/portal/login`
- `/portal/register`
- `/portal/reset-password`
- `/portal/verify-otp`

</details>

<details>
<summary>Admin routes (19)</summary>

- `/portal/admin/analytics`
- `/portal/admin/applications/[id]`
- `/portal/admin/applications`
- `/portal/admin/dashboard`
- `/portal/admin/emails`
- `/portal/admin/events`
- `/portal/admin/faq`
- `/portal/admin/form-configs`
- `/portal/admin/marketing`
- `/portal/admin/organizations`
- `/portal/admin`
- `/portal/admin/partner-rewards`
- `/portal/admin/payments`
- `/portal/admin/profile`
- `/portal/admin/tutorials`
- `/portal/admin/users/[id]`
- `/portal/admin/users/new`
- `/portal/admin/users`
- `/portal/admin/whatsapp`

</details>

<details>
<summary>Agent routes (16)</summary>

- `/portal/agent/applicants/[id]`
- `/portal/agent/applicants/new`
- `/portal/agent/applicants`
- `/portal/agent/booking`
- `/portal/agent/certificate`
- `/portal/agent/complete-profile`
- `/portal/agent/dashboard`
- `/portal/agent/marketing`
- `/portal/agent/notifications`
- `/portal/agent`
- `/portal/agent/payment`
- `/portal/agent/profile`
- `/portal/agent/rewards`
- `/portal/agent/upload-documents/[id]`
- `/portal/agent/upload-documents`
- `/portal/agent/upload-documents/self`

</details>

<details>
<summary>Applicant routes (9)</summary>

- `/portal/applicant/application-form`
- `/portal/applicant/booking`
- `/portal/applicant/dashboard`
- `/portal/applicant/messages`
- `/portal/applicant`
- `/portal/applicant/payment`
- `/portal/applicant/profile`
- `/portal/applicant/status`
- `/portal/applicant/upload-documents`

</details>

<details>
<summary>Shared and institution routes (4)</summary>

- `/portal/assignments`
- `/portal/institution`
- `/portal`
- `/portal/tutorials`

</details>
