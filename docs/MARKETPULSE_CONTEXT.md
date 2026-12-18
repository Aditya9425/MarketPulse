# MarketPulse — Persistent Project Context & Handover Document

> **Purpose:** Single persistent memory and handover document for starting new Antigravity chats with minimal token overhead and zero loss of verified engineering state.
> **Last Verified:** 2026-12-15 (Phases 1–6 completed; `P7-01` & `P7-02` committed at `f502cbb`; `P7-03`, `P7-04.1`–`P7-04.4`, and `P7-05` Stages 1–3 implemented & tested — uncommitted)

---

## A. Project Identity

- **Project Name:** MarketPulse (_"Build. Analyze. Prioritize. Convert."_)
- **Purpose:** B2B sales and marketing intelligence platform (CRM, single-website visitor tracking, deterministic buying-intent scoring, campaign management, analytics, task management, and real-time notifications).
- **Problem Being Solved:** Businesses selling ERP software to jewellery manufacturers, wholesalers, and retailers face fragmented prospect records, no systematic buying-intent measurement, disconnected sales/marketing workflows, and poor follow-up tracking.
- **Target Users (Frozen V1 Roles):** `admin`, `sales_manager`, `sales_representative`, `marketing_manager`.
- **Current Version / Release:** V1 (Frozen Baseline) — **Phases 1–6 Completed**, **Phase 7 Implemented Through P7-05 Stage 3** (`P7-01` & `P7-02` committed at `f502cbb`; `P7-03`, `P7-04.1`–`P7-04.4`, and `P7-05` Stages 1–3 implemented and verified — uncommitted; Phases 8–10 not started).
- **V1 Scope & Explicit Exclusions:**
  - **Included:** Tracking and managing **one** designated jewellery ERP demonstration website (`demo-website/`) + MarketPulse dashboard (`client/`) + modular monolith backend (`server/`) + MongoDB Atlas + authenticated Socket.IO.
  - **Excluded (Out of V1 Scope):** Multi-website tracking, multi-tenant SaaS architecture, general-purpose tracking SDK, cross-website visitor identity, IP-based identification/enrichment, AI-powered features, microservices, Kafka, external email/ad integrations.

---

## B. Authoritative Documentation & Hierarchy

Follow this precedence order. If two documents contradict each other, **stop and request user clarification** rather than silently resolving the conflict:

1. **Approved PRD:** `MarketPulse_PRD_v1.1.pdf` (Frozen V1 Baseline)
2. **Approved Technical Design Document:** `MarketPulse_Technical_Design_Document (1).pdf`
3. **Approved Phase 0 Decisions & Sign-off:** `MarketPulse Phase 0 Final Engineering Sign-off.pdf`
4. **AI Agent Rules:** `agents.md`
5. **This Context Document:** `docs/MARKETPULSE_CONTEXT.md`
6. **Actual Repository Implementation:** Source files in `client/`, `server/`, `demo-website/`, `e2e/`, `.github/workflows/`

**Known Cross-Document Conflicts / Open Items:**

- **User Registration (`SEC-01`):** PRD Module 1 & Section 6 include public registration (`/register`), whereas Phase 0 Sign-off Section 2.1 proposes **invitation-based registration** (Admin-only user creation/invites, marked `Proposed` in Section 17).
- **Task `Overdue` Status:** PRD Module 8 lists `Overdue` under Task Status, whereas TDD Section 15 & Phase 0 Sign-off Section 8.2 define `overdue` strictly as a **derived** condition (`dueDate < currentTime && status != completed`), not stored.

---

## C. Technology Stack (Frozen)

| Layer                           | Technologies & Verified Installed Versions                                                                                                                                                                                                                           | Responsibility                                                         |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| **Runtime & Pkg Mgr**           | Node.js `24.23.0` (`/usr/local/bin/node`, CI `node-version: "24"`, `engines >= 20`), npm `11.17.0` workspaces                                                                                                                                                        | Monorepo orchestration (`client`, `server`, `demo-website`)            |
| **Backend (`server/`)**         | Express `^5.1.0`, Mongoose `^8.13.2` (resolved `8.24.12`), Zod `^4.6.7`, Pino `^9.6.0`, Helmet `^8.1.0`, CORS `^2.8.5`, `cookie-parser@^1.4.7`, `express-rate-limit@^7.5.0`, `bcrypt@^6.0.0`, `jsonwebtoken@^9.0.3`                                                  | Modular monolith REST API (`/api/v1`), auth, RBAC, validation, logging |
| **Backend (Phase 7+ Planned)**  | `socket.io`, `multer` _(not installed yet)_                                                                                                                                                                                                                          | Real-time notifications, file handling                                 |
| **Dashboard (`client/`)**       | React `^19.1.0`, `react-dom@^19.1.0`, `react-router-dom@^7.18.7`, Vite `^6.3.2` (resolved `6.4.6`), Axios `^1.8.4`, `lucide-react@^0.487.0`, CSS3 custom properties _(planned: `recharts`, `socket.io-client`)_                                                      | Dashboard UI, auth/RBAC routes, light/dark themes, credentialed APIs   |
| **Demo Site (`demo-website/`)** | React `^19.1.0`, `react-dom@^19.1.0`, `react-router-dom@^7.18.7`, Vite `^6.3.2`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `@radix-ui/react-slot@^1.5.3`, `lucide-react@^0.487.0`, `clsx@^2.1.1`, `tailwind-merge@^3.7.3`, `class-variance-authority@^0.7.1` | Designated jewellery ERP demo website + isolated tracking              |
| **Testing & Quality**           | Vitest `^4.1.12`, Supertest `^7.1.0`, `@testing-library/react@^16.3.0`, `@testing-library/jest-dom@^6.6.3`, `@testing-library/user-event@^14.6.14`, `jsdom@^26.1.0`, `@playwright/test@^1.65.2`, ESLint `^9.22.0`, Prettier `^3.5.3`                                 | Unit, integration, API, frontend, E2E (Chromium), lint, formatting     |
| **Database & CI**               | MongoDB Atlas (`marketpulse-cluster`, DB `/marketpulse`), GitHub Actions (`.github/workflows/ci.yml`)                                                                                                                                                                | Persistence & automated CI                                             |

---

## D. Architecture (Implemented vs. Planned)

### 1. Repository Structure

Monorepo using npm workspaces (`"type": "module"` ESM everywhere; **no TypeScript**, **no Tailwind**):

- `server/` — Express modular monolith backend (`Routes -> Middleware -> Controllers -> Services -> Models`)
- `client/` — MarketPulse React + Vite dashboard
- `demo-website/` — Separate React + Vite jewellery ERP demonstration website
- `e2e/` — Playwright E2E smoke tests (`dashboard.spec.js`, `demo-website.spec.js`)
- `docs/` — `MARKETPULSE_CONTEXT.md`, `INTERVIEW_PREPARATION.md`, `DEVELOPMENT_LOG.md`
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline

### 2. Implemented Architecture (Phase 1)

- **Backend (`server/`):**
  - `src/app.js` exports `createApp()` and `app` (isolated from HTTP server startup).
  - `src/server.js` loads env, calls `connectDatabase()`, starts HTTP server, handles `SIGINT`/`SIGTERM` graceful shutdown.
  - `src/config/env.js` loads root `.env` via `process.loadEnvFile()` when `NODE_ENV !== "test"` and validates with Zod (`validateEnv()`).
  - `src/config/database.js` implements `connectDatabase()`, `disconnectDatabase()`, and `checkDatabaseHealth(connection)` (checks `readyState === 1` + `db.admin().ping()`).
  - `src/config/logger.js` + `src/middleware/requestLogger.js` configure Pino with `X-Request-Id` correlation and redaction (`authorization`, `cookie`, `password`, `passwordHash`, `token`, `refreshToken`, `secret`).
  - `src/config/cors.js` enforces allowlist (`CLIENT_URL`, `DEMO_WEBSITE_URL`) with `credentials: true`.
  - `src/middleware/{rateLimiter,notFound,errorHandler}.js` + `src/utils/{ApiError,ApiResponse,asyncHandler}.js` enforce TDD Section 9 envelopes (`{ success: true, data, message, meta }` / `{ success: false, error: { code, message, details }, requestId }`).
  - `src/modules/health/` implements `GET /api/v1/health` (`200` when DB ping succeeds; `503 SERVICE_UNAVAILABLE` when disconnected).
- **Dashboard (`client/`):**
  - `src/styles/{tokens,themes,globals,utilities}.css` define `docs/DESIGN.md` monochromatic neutral tokens and restrained glassmorphism for light (`:root`) and dark (`[data-theme="dark"]`) themes.
  - `src/app/providers/ThemeProvider.jsx` + `src/context/ThemeContext.js` + `src/hooks/useTheme.js` + `src/components/common/ThemeToggle.jsx` persist appearance preference (`system` default, `light`, `dark`) to `localStorage["marketpulse-theme"]` and subscribe to `prefers-color-scheme`.
  - `src/services/api.js` exports centralized Axios instance (`VITE_API_URL`, `withCredentials: true`) and `normalizeApiError()`.
  - `src/components/common/{LoadingState,ErrorState}.jsx` provide accessible (`role="status"`, `role="alert"`) state foundations.
- **Demo Website (`demo-website/`):**
  - Minimal `Aurelia ERP` shell (`src/App.jsx`, `src/main.jsx`, `src/styles/globals.css`).
  - Isolated `src/tracking/tracker.js` (`initTrackingPlaceholder()`) with zero UI imports and not yet wired to UI.

### 3. Implemented vs. Planned Architecture (Phases 2–9)

- **Phase 2 (Auth & RBAC — Implemented):** `Users`, `RefreshTokens`, `Invitations`, `AuditLogs` models; JWT access/refresh HTTP-only cookies + rotation + reuse detection; CSRF protection; RBAC + object-level authorization middleware.
- **Phase 3–4 (CRM — Implemented):** `Companies`, `Contacts`, `Leads` modules with `LEAD-01` status transition rules and `DB-01` archival/restore.
- **Phase 5–6 (Tracking & Scoring — Completed):** `demo-website` pages + consent/visitor/session/eventQueue; `Activities` & `Enquiries` with unique `eventId` idempotency; deterministic 0–100 scoring engine (`SCORE-01`, Option A) + Admin recalculation & bounded per-company recovery.
- **Phase 7 (Implemented & Tested through `P7-05` Stage 3 — `P7-01` & `P7-02` committed at `f502cbb`; `P7-03`, `P7-04.1`–`P7-04.4`, `P7-05` uncommitted):** `Campaigns` & `CampaignAccounts` (Option B `archivedAt`), campaign CRUD & audience APIs, campaign-scoped RBAC, `GET /api/v1/campaigns/:id/analytics` (`ANA-02`), `GET /api/v1/companies/:id/campaigns`, full Campaigns frontend (`CampaignsPage`, `CampaignFormModal`, `CampaignDetailsPage`, `CampaignAudienceModal`, `CompanyDetailsPage` read-only Campaign Associations panel), Playwright E2E (`e2e/campaigns.spec.js`), and `/marketpulse_test` DB integration suites (`p7-03-db`, `p7-04`, `p7-05-db`).
- **Phases 8–9 (Planned):** Standalone analytics dashboards, `Tasks`, `Notifications` + authenticated Socket.IO (`user:<userId>` rooms).

---

## E. Development Progress

| Phase           | Objective                                                       | Tasks & IDs                                                                                                                                                                                                                                                            | Key Commits                                                                            | Completion Status                                                                                                            |
| :-------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| **Phase 0**     | Requirements, architecture, DB, security, API, testing sign-off | PRD v1.1, TDD, Phase 0 Sign-off                                                                                                                                                                                                                                        | `8482721` (docs committed)                                                             | **COMPLETED** _(Section 17 `Proposed` items await explicit approval per phase)_                                              |
| **Phase 1**     | Foundation & Infrastructure Setup                               | `P1-01` Root/Git/Lint/Docs; `P1-02` Server & Health; `P1-03` Client & Theme; `P1-04` Demo Website Shell; `P1-04.1` Zod/Vitest Security Fix; `P1-05` CI & Playwright; `P1-06` Live Atlas `/marketpulse` Verification                                                    | `8482721`, `a31f395`, `0a211cf`, `15de225`, `bf5fa33`, `5bffca2`, `4881646`, `97b12e6` | **COMPLETED** _(locally verified; hosted CI run unverified on private repo)_                                                 |
| **Phase 2**     | Authentication & RBAC                                           | `P2-01` Models/Utils/CLI; `P2-02` Auth APIs/CSRF/RBAC/Audit; `P2-03` Frontend Auth/Router/Users UI; `P2-04` Audit Logs UI; `P2-05` Admin Password Reset                                                                                                                | `7917731`, `1fb49e2`                                                                   | **COMPLETED** (`SEC-01..03`, `RBAC-02` approved; live `TEST_MONGODB_URI` pending)                                            |
| **Phase 3**     | Company Management                                              | `P3-01` Schema/Validation/Pagination; `P3-02` Company APIs/RBAC/OpenAPI; `P3-03` Backend Tests; `P3-04` Companies UI; `P3-05` RTL/E2E/Polish/Archived/Restore                                                                                                          | `95773e4`, `c974c2f`, `09d8b2c`, `605f884`, `74a5cba`, `448f1d0`, `9e79e69`, `bad3edd` | **COMPLETED** (`DB-01` + V1 Restore, `API-01`, `RBAC-02` Option A approved)                                                  |
| **Phase 4**     | Contact & Lead Management                                       | `P4-01` Audit; `P4-02` Schemas/Validation/RBAC; `P4-03` Contacts & Assignable APIs; `P4-04` Leads APIs & `LEAD-01`; `P4-05` Contacts/Leads UI & Company Details Integration; `P4-06` Final Review & Docs Sync                                                          | `51317fe`, `175d862`, `6e8de38`                                                        | **COMPLETED** (`LEAD-01`, `DB-01`, `API-01`, `RBAC-02` enforced)                                                             |
| **Phase 5**     | Website Activity Tracking & Demo Website                        | `P5-01` Audit; `P5-02` Activity/Enquiry/Index/Validation; `P5-03` Tracking & Activity APIs + Fenced Recovery; `P5-04` Demo Website & Isolated SDK (`TRACK-01`); `P5-04.6` Dark/Light Theme Toggle; `P5-05` Company Activity Timeline; `P5-06` Verification & Docs Sync | _(Phase 5 commits)_                                                                    | **COMPLETED** (Phase 0 Scoring Addendum: `pending_scoring` / `pointsAwarded: 0`; scoring deferred to Phase 6)                |
| **Phase 6**     | Buying-Intent Scoring Engine                                    | `P6-01` Constants & Deterministic Engine; `P6-02` Tracking-to-Scoring Integration & Stale Recovery; `P6-03` Admin Recalculation & Bounded Per-Company Recovery APIs, UI & Docs                                                                                         | `bf504f2` _(and subsequent Phase 6 commits)_                                           | **COMPLETED** (`SCORE-01`, Option A, `COMPANY_HIGH_INTENT_REACHED` audit deduplication; `Notifications` deferred to Phase 9) |
| **Phase 7**     | Campaign Management                                             | `P7-01` Foundation (`c608611`); `P7-02` Campaign CRUD & Audience APIs (`f502cbb`); `P7-03` Attribution & Analytics (accepted); `P7-04.1`–`P7-04.4` Company Campaigns API & Campaigns UI (accepted); `P7-05` Stages 1–3 E2E, DB Integration & Regression (implemented)  | `c608611`, `f502cbb`, _(P7-03/04/05 uncommitted)_                                      | **IMPLEMENTED & TESTED** (`P7-01` & `P7-02` committed; `P7-03`–`P7-05` Stage 3 uncommitted)                                  |
| **Phase 8**     | Analytics Dashboard                                             | `P8-01` Specification & RBAC Matrix; `P8-02` Overview KPIs Backend; `P8-03` Chart Aggregations Backend                                                                                                                                                                 | _(uncommitted)_                                                                        | **P8-02 & P8-03 COMPLETE** (`P8-04` frontend not started)                                                                    |
| **Phases 9–10** | Tasks/Notifications, Release Verification                       | —                                                                                                                                                                                                                                                                      | —                                                                                      | **NOT STARTED**                                                                                                              |

---

## F. Current Project State

- **Current Phase:** **Phase 7 — Campaign Management (`P7-05` Stage 4 Documentation Sync in Progress)** (`P7-01` & `P7-02` committed at `f502cbb`; `P7-03`, `P7-04.1`–`P7-04.4`, and `P7-05` Stages 1–3 implemented & verified — uncommitted; Phases 8–10 not started).
- **Current / Latest Work:** Synchronized documentation in `P7-05` Stage 4 following `e2e/campaigns.spec.js` (Stage 2), Axios `ERR_CANCELED` normalization fix (`api.js`), `api.test.js` cancellation unit tests, and `/marketpulse_test` real MongoDB verification (`p7-03-db`, `p7-04`, `p7-05-db`) in Stage 3.
- **Phase 6 Endpoints & UI Implemented:**
  - `POST /api/v1/companies/:id/recalculate-intent` (Admin-only, CSRF-protected; chronological re-evaluation & reconciliation).
  - `POST /api/v1/companies/:id/recover-scoring` (Admin-only, CSRF-protected; bounded `1..50` per-company recovery with fresh post-processing counts, sanitized errors, and `auditRecorded` observability).
  - `CompanyDetailsPage.jsx`: Admin-only **Recalculate Score** (with `ConfirmDialog`) and **Recover Failed Activities** controls with loading, success, error, and timeline refresh states.
- **Phase 5 Endpoints & UI Implemented:**
  - `POST /api/v1/tracking/events` (public, `validateOrigin`, `trackingRateLimiter`, `16KB` limit, idempotent `eventId`, persists `pointsAwarded: 0` & `processingStatus: "pending_scoring"`).
  - `POST /api/v1/tracking/enquiries` (public, strict existing-CRM-Contact matching, Atlas transactions + fenced `processingLockId` lease recovery, `Lead.sourceEventId` & `AuditLog.deduplicationKey` partial unique indexes; preserves unmatched/ambiguous enquiries with `companyId: null`).
  - `GET /api/v1/companies/:id/activities` (`RBAC-02`, `DB-01`, `API-01` pagination + `eventType` filter) integrated into `CompanyDetailsPage.jsx` via `CompanyActivityTimeline.jsx` (`AbortController` stale-response guard).
  - `demo-website/`: `react-router-dom` v7 (`Home`, `Product`, `Pricing`, `About`, `Contact`, finalized 3-page brochure PDF), `shadcn/ui` + Tailwind CSS v4 luxury-monochrome UI (`docs/DESIGN.md`), `TRACK-01` consent banner/withdrawal, isolated `src/tracking/*` SDK, visitor-safe Contact success UX (internal `eventId` preserved), and Light/Dark theme toggle (`useDemoTheme.js`).
- **Latest Git Commit:** `f502cbb` (`feat(campaigns): complete P7-02 campaign audience and attribution foundation`) on `main` (`P7-03` changes are currently uncommitted in the working tree).
- **Phase 4 Endpoints Implemented:**
  - `GET /api/v1/users/assignable` (Admin all active sales; Sales Manager active team)
  - `/api/v1/contacts`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/archive`, `PATCH /:id/restore`
  - `/api/v1/leads`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `PATCH /:id/assign`, `POST /:id/notes`, `PATCH /:id/archive`, `PATCH /:id/restore`
- **Phase 3 Company API Endpoints (`/api/v1/companies`):**
  1. `POST /api/v1/companies` (Create; Admin/Sales Manager)
  2. `GET /api/v1/companies` (List with `archived=true|false`, search, filters, allowlisted sort, `API-01` pagination)
  3. `GET /api/v1/companies/:id` (Details with `includeArchived=true|false`)
  4. `PATCH /api/v1/companies/:id` (Edit; Admin/team Sales Manager/assigned Sales Rep)
  5. `PATCH /api/v1/companies/:id/assign` (Assign; Admin/team Sales Manager)
  6. `PATCH /api/v1/companies/:id/archive` (Soft-archive via `archivedAt`; Admin/team Sales Manager)
  7. `PATCH /api/v1/companies/:id/restore` (Restore `archivedAt = null`; Admin/team Sales Manager)
- **Latest Verified Local Checks (2026-12-14, uncommitted `P7-03` on `HEAD` `f502cbb`):**
  - `npm run test:server`: **151 passed, 5 skipped** across 22 files (`19` passed, `3` skipped: `p2-db-integration.test.js` [3], `p3-db-integration.test.js` [1], `p6-db-integration.test.js` [1] skipped because `TEST_MONGODB_URI` is unset; `P7-01`, `P7-02`, and `P7-03` tests used mocked Mongoose models)
  - `npm run test:client` _(Phase 6 baseline)_: **42 passed** (`vitest`, 8 files)
  - `npm test --workspace=demo-website` _(Phase 6 baseline)_: **13 passed** (`vitest`, 3 files)
  - `CI=1 npm run test:e2e` _(Phase 6 baseline)_: **9 passed, 0 failed, 0 skipped** (Playwright Chromium: `companies.spec.js`, `contacts-leads.spec.js`, `dashboard.spec.js`, `demo-website.spec.js`)
  - `npm run build:client` & `npm run build:demo` _(Phase 6 baseline)_: **Both passed**
  - `npm run lint` & `npm run format:check`: **Both passed**
- **Remaining Deferred Items:**
  1. Five real MongoDB integration tests (`p2-db-integration.test.js` [3], `p3-db-integration.test.js` [1], `p6-db-integration.test.js` [1]) awaiting isolated `TEST_MONGODB_URI`.
  2. Marketing Manager positive campaign-scoped `200` company tests: implemented with mocked Mongoose models in `p7-02-campaigns-api.test.js` (`P7-02`); real-DB verification pending `TEST_MONGODB_URI`.
- **CI Status:** Local CI sequence passed; **hosted GitHub Actions run could not be verified from this environment** (private repo returned HTTP `404` to unauthenticated GitHub API; `gh` CLI not installed — check `https://github.com/Aditya9425/MarketPulse/actions` directly).
- **Database Connectivity Status:** **Verified live** under `/usr/local/bin/node` (`v24.23.0`) on `PORT=5001` against `marketpulse-cluster.ndaxzc3.mongodb.net`, database `marketpulse` (`GET /api/v1/health` returned HTTP `200`, `database: "connected"`).

---

## G. Architecture and Engineering Decisions Log

| ID                                            | Decision                                                                                                                                                                                                 | Reason                                                            | Status                             | Phase       | Consequences / Dependencies                                                                                                                      |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :--------------------------------- | :---------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| **ARCH-01**                                   | Modular Monolith in npm workspaces (`server`, `client`, `demo-website`) with ESM                                                                                                                         | Lowers infra complexity while keeping clean domain/app boundaries | **APPROVED**                       | Phase 0 / 1 | Frozen stack; no TypeScript/microservices                                                                                                        |
| **ARCH-02**                                   | Separate `app.js` from `server.js`                                                                                                                                                                       | Enables Supertest testing without live port/DB                    | **APPROVED**                       | Phase 1     | All future routes mount in `app.js`                                                                                                              |
| **ARCH-03**                                   | Built-in `process.loadEnvFile()` in `env.js` (skipped in `test`)                                                                                                                                         | Loads root `.env` without adding `dotenv` or polluting tests      | **APPROVED**                       | Phase 1     | Requires Node `>=20.12` (using `24.23.0`)                                                                                                        |
| **ARCH-04**                                   | CSS custom properties (`tokens.css`, `themes.css`) without Tailwind                                                                                                                                      | Matches frozen stack; instant `[data-theme="dark"]` switching     | **APPROVED**                       | Phase 1     | All Phase 2+ UI must use CSS tokens                                                                                                              |
| **SEC-04 / TRACK-01 / NOTIF-01 / API-02**     | CSRF protection, tracking consent/privacy, notification deduplication, OpenAPI spec                                                                                                                      | Mandatory in Phase 0 Sign-off Section 17                          | **APPROVED (Mandatory)**           | Phases 2–9  | Must be implemented and tested in respective phases                                                                                              |
| **SEC-01**                                    | Invitation-based registration (Admin-only invites; no public `/register`) + CLI admin bootstrap                                                                                                          | Internal B2B app security vs. PRD public `/register`              | **APPROVED**                       | Phase 2     | Public `/register` disabled; `Invitations` + `bootstrapAdmin.js`                                                                                 |
| **SEC-02 / SEC-03**                           | 15m JWT access token + 7d rotating refresh token with reuse detection in HTTP-only cookies                                                                                                               | Session security baseline                                         | **APPROVED**                       | Phase 2     | Enforced in `auth.service.js`, `cookies.js`, `api.js`                                                                                            |
| **RBAC-02**                                   | Complete operation-level permission & ownership matrix (Option A: split `CREATE_COMPANIES`/`EDIT_COMPANIES`; team archive)                                                                               | Object-level authorization enforcement                            | **APPROVED**                       | Phase 2 / 3 | Enforced in `roles.js` + `ownership.service.js`                                                                                                  |
| **DB-01**                                     | Archive-first deletion via `archivedAt` + approved V1 `PATCH /companies/:id/restore` (Admin & team-scoped Sales Manager)                                                                                 | Preserves historical CRM/activity/audit integrity                 | **APPROVED**                       | Phase 3+    | Excluded from normal listings & analytics until restored                                                                                         |
| **API-01**                                    | Pagination defaults (`page=1`, `limit=20`, `maxLimit=100`, `{ page, limit, total, totalPages }`) + allowlisted filter/sort                                                                               | Consistent, bounded server-side pagination                        | **APPROVED**                       | Phase 3+    | Enforced in `server/src/utils/pagination.js`                                                                                                     |
| **LEAD-01 / SCORE-01**                        | Lead transitions, 24h repeat-visit window                                                                                                                                                                | Phase 0 Sign-off Section 17 items                                 | **APPROVED**                       | Phases 4–6  | Enforced in `lead.service.js` and `scoring.service.js`                                                                                           |
| **CAMP-01**                                   | Optional `targetCompanyCount` (positive int) + one-time deduplicated target-reached notification                                                                                                         | Phase 0 Sign-off Section 9.5 & 17                                 | **APPROVED**                       | Phase 7 / 9 | Target-reached trigger in Phase 7; `Notification` + Socket.IO delivery in Phase 9 (or per owner confirmation)                                    |
| **ANA-02**                                    | Association-based attribution (`[targetedAt, min(archivedAt, campaignEndExclusive))`, business TZ), Option B `CampaignAccount` (`archivedAt`), multi-campaign non-exclusive, lead-cohort conversion rate | Phase 0 Sign-off Section 12.5 & 17                                | **APPROVED**                       | Phase 7     | Requires configured business timezone in `env.js`; zero-denominator returns `0`; Atlas partial index migration needed if old unique index exists |
| **CAMP-STATUS / RBAC**                        | Title Case statuses (`Draft`, `Active`, `Completed`); Admin & Marketing Manager archive/restore permissions                                                                                              | PRD Module 6 & Phase 7 Approval                                   | **APPROVED**                       | Phase 7     | Enforced in `campaign.model.js`, `campaign.validation.js`, `campaign.routes.js`                                                                  |
| **CAMP-PANEL**                                | Read-only Campaign Associations panel on `CompanyDetailsPage`; audience mutations only on `CampaignDetailsPage` (Admin & Marketing Manager)                                                              | Phase 7 Approval                                                  | **APPROVED**                       | Phase 7     | Preserves all existing `RBAC-02` company scoping                                                                                                 |
| **TASK-01..02 / ANA-01 / OPS-01..02 / QA-01** | Task reminders, analytics metrics, backups, p95 targets                                                                                                                                                  | Phase 0 Sign-off Section 17 items                                 | **PROPOSED / NEEDS CLARIFICATION** | Phases 8–10 | Must be approved before each governing phase                                                                                                     |

---

## H. Environment and Developer Setup

- **Runtime:** **Node.js `24.23.0`** (`/usr/local/bin/node`) is required locally on macOS for MongoDB Atlas TLS compatibility. _(Default `/opt/homebrew/bin/node` `v26.5.1` hits TLS Alert 80 / CA errors with Atlas shards.)_
- **Package Manager:** `npm` (`11.17.0`) with workspaces.
- **Install & Run Commands:**
  - `npm install` (from root)
  - Backend: `PORT=5001 /usr/local/bin/node server/src/server.js` (or `PATH="/usr/local/bin:$PATH" npm run dev --workspace=server`)
  - Dashboard (`5173`): `npm run dev --workspace=client`
  - Demo Website (`5174`): `npm run dev --workspace=demo-website`
- **Environment Variable Names (see `.env.example`; NEVER store values in docs/Git):**
  - Backend: `NODE_ENV`, `PORT`, `MONGODB_URI`, `TEST_MONGODB_URI` _(optional isolated test database URI)_, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `ACCESS_TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `INVITATION_EXPIRES_HOURS`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`, `ADMIN_BOOTSTRAP_FIRST_NAME`, `ADMIN_BOOTSTRAP_LAST_NAME`, `CLIENT_URL`, `DEMO_WEBSITE_URL`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `BUSINESS_TIMEZONE` _(IANA timezone, default `Asia/Kolkata`)_, `LOG_LEVEL`
  - Frontend (public only): `VITE_API_URL`, `VITE_SOCKET_URL`
- **Verified Environment Pitfalls & Solutions:**
  1. **macOS Port `5000` Conflict:** macOS AirPlay Receiver (`ControlCenter`) occupies port `5000` and returns `403`. Use `PORT=5001` in `.env` locally.
  2. **Node 26 vs. Node 24 Atlas TLS:** Always run backend against Atlas with `/usr/local/bin/node` (`v24.23.0`).
  3. **Node 26 `localStorage` in `jsdom`:** `client/tests/setup.js` provides an in-memory `Storage` polyfill when `window.localStorage.getItem` is unavailable.
  4. **Playwright `webServer` & HTTP Proxy:** `playwright.config.js` uses `port: 5173` / `port: 5174` (direct TCP check) rather than `url:` so local HTTP proxies do not falsely report ports as in-use.

---

## I. Testing and Quality Assurance Summary

| Check                   | Command                                                                  | Last Verified Result               | Scope / Notes                                                                                                                                                            |
| :---------------------- | :----------------------------------------------------------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend Tests (Default) | `npm run test:server`                                                    | **174 passed, 14 skipped**         | 28 files (`22` passed, `6` skipped when `TEST_MONGODB_URI` is unset; includes `p8-analytics` [9] and `p8-analytics-api` [5])                                             |
| Backend Tests (Real DB) | `TEST_MONGODB_URI=.../marketpulse_test vitest run --no-file-parallelism` | **169 passed, 2 failed**           | All Phase 7 real-DB suites (`p7-03-db` [3], `p7-04` [10], `p7-05-db` [2]) and `p2-db` [3] passed; pre-existing `p3-db` [1] and `p6-db` [1] failed in `/marketpulse_test` |
| Frontend Tests          | `npm run test:client`                                                    | **56 passed**                      | 10 files (`vitest`), including `CampaignsPage`, `CampaignDetailsPage`, `CompanyDetailsPage`, and `api.test.js` cancellation tests                                        |
| Demo Website Tests      | `npm test --workspace=demo-website`                                      | **13 passed**                      | 3 files (`vitest`)                                                                                                                                                       |
| E2E Tests               | `npm run test:e2e`                                                       | **13 passed, 0 failed, 0 skipped** | Chromium (`campaigns.spec.js`, `companies.spec.js`, `contacts-leads.spec.js`, `dashboard.spec.js`, `demo-website.spec.js`)                                               |
| Builds                  | `npm run build:client`, `npm run build:demo`                             | **Passed**                         | Vite production bundles (`dist/`)                                                                                                                                        |
| Lint & Format           | `npm run lint`, `npm run format:check`                                   | **Passed**                         | ESLint 9 + Prettier                                                                                                                                                      |
| Hosted CI               | `.github/workflows/ci.yml`                                               | **Failed on `npm audit`**          | Mongoose 8 / MongoDB driver 6 critical advisories; Mongoose 9 upgrade deferred                                                                                           |

---

## J. Known Issues and Technical Debt

| Issue                                                       | Severity | Impact                                                                                                     | Phase / Task      | Proposed Resolution                                                                          | Status       |
| :---------------------------------------------------------- | :------- | :--------------------------------------------------------------------------------------------------------- | :---------------- | :------------------------------------------------------------------------------------------- | :----------- |
| Hosted GitHub Actions run unverified                        | Medium   | Cannot confirm remote Ubuntu runner pass from agent env                                                    | `P1-05`           | Check `https://github.com/Aditya9425/MarketPulse/actions` in browser (or configure `gh` CLI) | **Open**     |
| Transient Atlas `SSL alert number 80` on first connect      | Low      | Occasional initial Atlas M0 handshake reset                                                                | `P1-06`           | Retry / ensure Node 24 LTS; monitor across phases                                            | **Observed** |
| Playwright only runs Chromium                               | Low      | Firefox/WebKit not yet in CI                                                                               | `P1-05`           | Expand `playwright.config.js` before release (Phase 10)                                      | **Deferred** |
| Pre-existing `p3-db` / `p6-db` `/marketpulse_test` failures | Medium   | `p3-db` sees leftover `"Zaveri"` doc; `p6-db` hits `evt_real_1` `E11000` + immutable `Activity.deleteMany` | `P3` / `P6`       | Isolate test fixtures/unique IDs in `p3-db` and `p6-db` (not Phase 7 defects)                | **Open**     |
| `p7-04` real-DB company campaigns verification              | Low      | Multi-association ordering verified in `/marketpulse_test`                                                 | `P7-04` / `P7-05` | Verified in `p7-04-company-campaigns-api.test.js` (`10/10` passed)                           | **Resolved** |

---

## K. Next Actions (Execution Order)

1. **Phase 7 — Final Review & Commit Gate (`P7-03`–`P7-05` Uncommitted):**
   - Complete `P7-05` Stage 4 documentation review and await explicit user authorization before any commit/push or Phase 8 work.
2. **Pre-existing `p3-db` / `p6-db` Test Isolation Follow-up:**
   - Address leftover `"Zaveri"` company in `/marketpulse_test` (`p3-db`) and `evt_real_1` / immutable `Activity.deleteMany` (`p6-db`) when separately authorized.

---

## L. New Chat Handover Instructions

```text
When a new chat begins:

1. Read `docs/MARKETPULSE_CONTEXT.md` completely.
2. Read `AGENTS.md` and relevant authoritative documents.
3. Inspect the current repository state and Git status.
4. Verify the current task and its dependencies.
5. Compare the actual implementation with the context document.
6. Identify any mismatch between documented and actual state.
7. Continue from the next pending task without repeating completed work.
8. Do not introduce scope expansion or change approved architecture without permission.
9. Ask me only when a genuine decision or missing requirement requires my input.

Do not blindly trust stale context. Verify it against the repository.
```

---

## Mandatory Updating Rules

Update `docs/MARKETPULSE_CONTEXT.md` after every completed task that materially changes the project, after every completed phase, after any decision approval/rejection, after important bug/security fixes, after stack/DB/API/structure changes, and after major test/deployment milestones. Always reflect verified repository state, never planned-only state.
