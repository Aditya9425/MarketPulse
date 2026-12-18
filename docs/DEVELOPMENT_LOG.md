# MarketPulse — Development Log

## Phase 1: Foundation & Infrastructure Setup

### [2026-12-03] Task P1-01: Git Initialization & Root Monorepo Workspace Foundation

- **Status:** Completed
- **Summary:** Initialized Git repository on `main`, created root `package.json` with npm workspaces (`client`, `server`, `demo-website`), configured ESLint 9 flat config (`eslint.config.js`) and Prettier (`.prettierrc`, `.prettierignore`), created `.gitignore` and `.env.example`, and initialized `README.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/DEVELOPMENT_LOG.md`.
- **Authoritative References:** `AGENTS.md`, `MarketPulse_PRD_v1.1.pdf` (Sections 7, 14), `MarketPulse_Technical_Design_Document (1).pdf` (Sections 4, 24, 26, 27).
- **Notes:** Phase 0 PDF documents noted several `Proposed` / `Requires final approval` items in the Decision Register; none block Phase 1 foundation tasks, and they are flagged for sign-off before Phase 2+ feature work.

### [2026-12-03] Task P1-02: Backend (`server/`) Foundation & Health Check

- **Status:** Completed
- **Summary:** Created `@marketpulse/server` workspace with Express 5, Mongoose 8, Zod env validation (`env.js`), Pino structured logging with redaction (`logger.js`, `requestLogger.js`), CORS allowlist (`cors.js`), Helmet, rate limiter, standardized `ApiResponse`/`ApiError`/`asyncHandler`, centralized `notFound`/`errorHandler` middleware, `GET /api/v1/health` with live DB ping verification, and 16 passing Vitest + Supertest tests.
- **Authoritative References:** `AGENTS.md`, `MarketPulse_Technical_Design_Document (1).pdf` (Sections 4, 6, 9, 18, 19, 21, 24), `MarketPulse Phase 0 Final Engineering Sign-off.pdf` (Section 11).

### [2026-12-04] Task P1-03: Frontend (`client/`) Foundation & Theme System

- **Status:** Completed
- **Summary:** Created `@marketpulse/client` React + Vite ESM workspace with CSS custom property design tokens (`tokens.css`, `themes.css`, `globals.css`, `utilities.css`), `ThemeProvider` + `ThemeToggle` with `localStorage` persistence, centralized Axios client (`api.js`) with `withCredentials: true` and error normalization, accessible `LoadingState`/`ErrorState` components, and 8 passing Vitest + React Testing Library tests. Verified Vite production build (`dist/`).
- **Authoritative References:** `AGENTS.md`, `MarketPulse_PRD_v1.1.pdf` (Sections 7, 11), `MarketPulse_Technical_Design_Document (1).pdf` (Sections 3, 4, 5, 20, 24).

### [2026-12-04] Task P1-04: Demo Website (`demo-website/`) Foundation

- **Status:** Completed
- **Summary:** Created `@marketpulse/demo-website` React + Vite ESM workspace (port `5174`) with initial jewellery ERP demonstration shell and isolated `src/tracking/tracker.js` placeholder (`initTrackingPlaceholder`). Verified production build (`vite build`), root lint, formatting, and npm workspace tree.
- **Authoritative References:** `AGENTS.md`, `MarketPulse_PRD_v1.1.pdf` (Sections 2.3, 4.1, 4.2), `MarketPulse_Technical_Design_Document (1).pdf` (Sections 2, 4, 24).

### [2026-12-04] Task P1-04.1: Dependency Security Remediation

- **Status:** Completed
- **Summary:** Upgraded `zod` (`3.25.76` -> `4.6.7`) in `server/` and `vitest` (`3.2.7` -> `4.1.12`) in both `server/` and `client/` without `npm audit fix --force` or upgrading Vite/React. Updated `server/src/config/env.js` (`code: "custom"`). Verified `npm audit` reports 0 vulnerabilities, and all 16 server tests, 8 client tests, both Vite builds, ESLint, and Prettier pass.
- **Authoritative References:** `AGENTS.md`, `MarketPulse_Technical_Design_Document (1).pdf` (Sections 18, 20), `MarketPulse Phase 0 Final Engineering Sign-off.pdf` (Section 14.4).

### [2026-12-04] Task P1-05: CI Pipeline & Playwright E2E Foundation

- **Status:** Completed
- **Summary:** Added root workspace scripts (`test:server`, `test:client`, `build:client`, `build:demo`, `test:e2e`), installed `@playwright/test` and Chromium, configured `playwright.config.js` (`5173` & `5174`), implemented 3 E2E smoke tests (`e2e/dashboard.spec.js`, `e2e/demo-website.spec.js`), and created `.github/workflows/ci.yml` with least-privilege permissions and failure artifact upload. Verified full local CI sequence, YAML syntax, and 0 `npm audit` vulnerabilities.
- **Authoritative References:** `AGENTS.md`, `MarketPulse_Technical_Design_Document (1).pdf` (Sections 4, 20, 23, 24), `MarketPulse Phase 0 Final Engineering Sign-off.pdf` (Section 15).

## Phase 2: Authentication & Authorization

### [2026-12-04] Tasks P2-01, P2-02, P2-03: Authentication, Session Rotation, CSRF & RBAC

- **Status:** Completed
- **Approved Decisions:** `SEC-01` (Invitation-based registration + idempotent admin CLI), `SEC-02` (15m HS256 JWT in HttpOnly cookie + CSRF), `SEC-03` (7d rotating opaque refresh token with SHA-256 storage & family reuse detection), `RBAC-02` (4 frozen roles + record-level ownership & team scope).
- **Summary:**
  - **P2-01:** Added `bcrypt`, `jsonwebtoken`, `roles.js` (`RBAC-02`), `User`, `RefreshToken`, `Invitation`, `AuditLog` models, `password.js`, `tokens.js`, `cookies.js`, Zod `env.js` JWT validation, and `bootstrapAdmin.js` CLI.
  - **P2-02:** Implemented `authenticate`, `authorize`, `authorizeCapability`, `csrfProtection`, `validate`, `authRateLimiter`, `ownership.service.js`, `audit.service.js`, and `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/audit-logs` endpoints.
  - **P2-03:** Installed `react-router-dom`, implemented `AuthProvider`, `useAuth`, `usePermissions`, `ProtectedRoute`, `AuthLayout`, `DashboardLayout`, `LoginPage`, `AcceptInvitationPage`, `ProfilePage`, `UsersManagementPage`, `DashboardPage`, and Axios CSRF + concurrent 401 refresh interceptor.
- **Verification:** 45/45 server tests, 12/12 client tests, 4/4 Playwright E2E tests, client/demo builds, ESLint, and Prettier checks all passed.

### [2026-12-04] Phase 2 Remediation (`H-01`–`H-03`, `M-01`–`M-04`, `L-01`)

- **Status:** Completed
- **Summary:**
  - `H-03`: Extracted `validateOrigin` in `server/src/middleware/csrf.js` and applied it to `POST /api/v1/auth/login` and `POST /api/v1/auth/invitations/accept`.
  - `H-01`: Added `server/tests/integration/p2-db-integration.test.js` gated on `TEST_MONGODB_URI` (explicitly skipped when unset).
  - `H-02` & `M-03`: Added Admin `managerId` selector for `sales_representative` users, copy-link button, and explicit empty states in `UsersManagementPage.jsx`.
  - `M-04`: Added session-expired notice on `LoginPage.jsx` when refresh fails with expired/revoked codes.
  - `M-01`: Aligned `ThemeProvider`, `ThemeToggle`, `themes.css`, and `globals.css` with `docs/DESIGN.md` (`System` / `Light` / `Dark` default `System`, monochromatic palette, restrained glassmorphism, `prefers-reduced-motion`).
  - `M-02`: Expanded `client/tests/{api,ThemeProvider,AuthFlow}.test.jsx` and `e2e/dashboard.spec.js`.
  - `L-01`: Verified `docs/DESIGN.md` inclusion and updated documentation.

### [2026-12-05] Task P2-04: Audit Logs Frontend Implementation

- **Status:** Completed (uncommitted; awaiting approval)
- **Summary:** Added Admin-only `/audit-logs` route, `Audit Logs` sidebar navigation item (`CAPABILITIES.VIEW_AUDIT_LOGS`), `client/src/modules/audit/{audit.service.js,AuditLogsPage.jsx}` with responsive table, expandable `before`/`after`/`requestId`/UTC timestamp details, defensive client-side secret redaction, server-side `action`/`entityType`/pagination, bounded current-page actor/entityId/date-range filters, and 3 new Vitest tests (`AuditLogsPage.test.jsx`).

### [2026-12-05] Task P2-05: Admin-Controlled Password Reset & Forced Password Change

- **Status:** Completed (uncommitted; awaiting approval)
- **Summary:** Added `User.mustChangePassword` (`default: false`), CSPRNG `generateTemporaryPassword` (`password.js`), `POST /api/v1/users/:id/password-reset` (Admin-only, blocks self-reset `409`, revokes refresh sessions with rollback guard, logs `ADMIN_PASSWORD_RESET`), backend `403 PASSWORD_CHANGE_REQUIRED` enforcement in `authenticate.js`, `mustChangePassword = false` clearing in `changePassword`, confirmation/one-time-display dialog in `UsersManagementPage.jsx`, and `/force-password-change` (`ForcePasswordChangePage.jsx`). Email-based recovery remains explicitly deferred out of V1.

## Phase 3: Company Management

### [2026-12-05] Task P3-01: Company Constants, Schema, Validation, Pagination & RBAC-02 Alignment

- **Status:** Completed
- **Approved Decisions:** `DB-01` (archive-first via `archivedAt`), `API-01` (`page=1`, `limit=20`, `maxLimit=100`, allowlisted filter/sort), `RBAC-02` Option A (split `CREATE_COMPANIES` and `EDIT_COMPANIES`, Sales Rep `assigned` edit, Sales Manager `team` archive).
- **Summary:**
  - Aligned `server/src/constants/roles.js`, `server/src/services/authorization/ownership.service.js`, `docs/SECURITY_AND_RBAC.md`, and `server/tests/unit/p2-02-ownership.test.js` with `RBAC-02` Option A.
  - Added `server/src/constants/company.js` (`COMPANY_SIZES`, `COMPANY_STATUSES`, `INTENT_CLASSIFICATIONS`, `COMPANY_SORT_FIELDS`, `classifyIntentScore`).
  - Added `server/src/utils/pagination.js` (`PAGINATION_DEFAULTS`, `paginationQueryFields`, `parsePagination`, `buildPaginationMeta`).
  - Added `server/src/modules/companies/company.model.js` with TDD Section 7 fields and 8 query indexes, plus `server/src/modules/companies/company.validation.js` with strict Zod schemas preventing mass-assignment and sort-field injection.
  - Added `server/tests/unit/p3-01-company-foundation.test.js` and updated `docs/DATABASE_DESIGN.md`.

### [2026-12-05] Task P3-02: Company Backend APIs, RBAC-02 Enforcement & OpenAPI Documentation

- **Status:** Completed
- **Summary:**
  - Implemented `server/src/modules/companies/{company.service.js, company.controller.js, company.routes.js}` and mounted `/api/v1/companies` in `server/src/app.js`.
  - Delivered all 6 endpoints (`POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/assign`, `PATCH /:id/archive`) with `authenticate`, `authorizeCapability` / `authorize`, `csrfProtection`, `validate`, `validateObjectIdParam`, `ownership.service.js`, and `recordAuditLog` (`COMPANY_CREATED`, `COMPANY_UPDATED`, `COMPANY_ASSIGNED`, `COMPANY_ARCHIVED`).
  - Enforced `DB-01` (`archivedAt: null` filtering), `API-01` server-side pagination and allowlisted search/filter/sort, and `RBAC-02` Option A ownership/team scoping.
  - Updated `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, and added focused Supertest tests in `server/tests/integration/p3-02-companies-api.test.js`.

### [2026-12-05] Task P3-03: Comprehensive Company Backend Testing

- **Status:** Completed
- **Summary:**
  - Extended `server/tests/integration/p3-02-companies-api.test.js` with comprehensive coverage across all 4 roles (`Admin`, `Sales Manager`, `Sales Representative`, `Marketing Manager`), partial `location` updates, Sales Manager `assignedTo` defaulting, inactive/invalid assignee rejection (`422`), mass-assignment/CSRF/Origin rejections, combined filters, default/max pagination (`limit=100`), invalid `page`/`limit`/ObjectIds, and negative audit-log assertions on failed mutations.
  - Added `server/tests/integration/p3-db-integration.test.js` (gated on `TEST_MONGODB_URI`) and documented `# TEST_MONGODB_URI=` in `.env.example`. Real-DB suites remain skipped in local environments without `TEST_MONGODB_URI` or `mongod`.

### [2026-12-05] Task P3-04: Companies Listing, Form Modal & Details Frontend

- **Status:** Completed
- **Summary:**
  - Aligned `client/src/utils/roles.js` with `RBAC-02` Option A (`CREATE_COMPANIES`, `EDIT_COMPANIES`, `ASSIGN_COMPANIES`, `ARCHIVE_COMPANIES`).
  - Added `client/src/hooks/useDebounce.js` (300ms) and `client/src/modules/companies/companies.service.js` integrating all 6 `/api/v1/companies` endpoints.
  - Implemented `CompaniesPage.jsx`, `CompanyFormModal.jsx` (reusable create/edit without exposing server-owned fields), `CompanyDetailsPage.jsx` (live profile, intent, assignment, and clean Phase 4–9 placeholder panels), and `IntentBadge.jsx`.
  - Wired `/companies` and `/companies/:id` in `client/src/app/router.jsx`, added `Companies` sidebar link in `DashboardLayout.jsx`, and extended `client/src/styles/globals.css` with responsive grid/detail utilities.

### [2026-12-05] Task P3-05: Frontend Testing, Playwright E2E & Phase 3 Finalization

- **Status:** Completed
- **Summary:**
  - Added comprehensive RTL tests in `client/tests/CompaniesPage.test.jsx` covering loading, listing, empty state, API error + retry, 300ms search debounce, filters, sorting, server-side pagination, modal validation, duplicate-submit prevention, partial location edit, assignment, archival, and all 4 RBAC-02 Option A roles.
  - Fixed a `LoadingState` prop bug (`label=` -> `message=`) in `CompaniesPage.jsx` and `CompanyDetailsPage.jsx` discovered during RTL testing.
  - Added Playwright E2E tests in `e2e/companies.spec.js` covering Admin end-to-end company lifecycle, Sales Rep role restrictions, Light/Dark theme switching, and Desktop/Tablet/Mobile responsive viewports.
  - Evaluated Sales Manager assignment UX: kept the ObjectId fallback in `P3-04` without altering `P3-02` contracts unapproved, and documented the proposed `GET /api/v1/companies/assignable-users` endpoint for user approval.
  - Verified all client (29/29), server (66/66, 4 skipped), E2E (6/6), lint, format, and production builds pass. Phase 3 is complete.

### [2026-12-05] Task P3-05.1: Companies UI Polish & Responsive Layout Fix

- **Status:** Completed
- **Summary:**
  - Fixed Actions column wrapping in `CompaniesPage.jsx` by adopting `.mp-col-actions`, `.mp-row-actions` (`flex-wrap: nowrap`), and uniform `.mp-btn.mp-btn-sm` + `.mp-btn-danger-subtle` styling.
  - Added `.mp-select` matching `.mp-input` (`height: 2.375rem`), `.mp-page-header`, `.mp-card-header`, `.mp-table-footer`, `.mp-badge-success`/`.mp-badge-warning`, `.mp-cell-truncate`, `.mp-assign-row`, and `min-width: 0` on `.mp-dashboard-main` and `.mp-filter-grid .mp-field` in `client/src/styles/globals.css`.
  - Updated `CompaniesPage.test.jsx` and `e2e/companies.spec.js` with bounding-box alignment assertions for Actions buttons and filter controls.

### [2026-12-05] Task P3-05.2: Archived Companies Visibility & In-App ConfirmDialog

- **Status:** Completed
- **Summary:**
  - Added approved `GET /api/v1/companies?archived=true|false` and `GET /api/v1/companies/:id?includeArchived=true|false` query parameters (`company.validation.js`, `company.routes.js`, `company.controller.js`, `company.service.js`), preserving `RBAC-02` Option A scoping, `DB-01` read-only soft-archival (no restore/delete/edit), and updating `docs/API_DOCUMENTATION.md` and `docs/openapi.yaml`.
  - Added `client/src/components/common/ConfirmDialog.jsx` replacing native `window.confirm` dialogs.
  - Added `Active` / `Archived` segmented toggle on `CompaniesPage.jsx` and read-only archived banner/badge on `CompanyDetailsPage.jsx` (hiding Add, Edit, Assign, and Archive controls for archived records).
  - Expanded backend Supertest, frontend RTL, and Playwright E2E tests for active/archived isolation, RBAC, and `ConfirmDialog`.

### [2026-12-05] Task P3-05.3: Unarchive / Restore Company (`PATCH /api/v1/companies/:id/restore`)

- **Status:** Completed
- **Approved Override:** User approved Unarchive/Restore functionality for V1, overriding the earlier permanent-archive restriction while preserving `DB-01` soft-archival and `RBAC-02` Option A scoping.
- **Summary:**
  - Implemented `PATCH /api/v1/companies/:id/restore` (`company.service.js`, `company.controller.js`, `company.routes.js`) enforcing `CAPABILITIES.ARCHIVE_COMPANIES` (Admin `all`, Sales Manager `team`; Sales Rep/Marketing Manager `403`), rejecting already-active companies (`409 COMPANY_NOT_ARCHIVED`), resetting `archivedAt = null` while preserving all relationships, and logging `COMPANY_RESTORED` without altering `COMPANY_ARCHIVED`.
  - Added `restoreCompany` in `companies.service.js` and `Unarchive` + `ConfirmDialog` flows in `CompaniesPage.jsx` (Archived view) and `CompanyDetailsPage.jsx`.
  - Added backend Supertest, frontend RTL, and Playwright E2E tests, and updated `API_DOCUMENTATION.md`, `openapi.yaml`, `SECURITY_AND_RBAC.md`, `MARKETPULSE_CONTEXT.md`, and `INTERVIEW_PREPARATION.md`.

## Phase 4: Contact & Lead Management

### [2026-12-06] Task P4-01: Architecture and Schema Audit

- **Status:** Completed
- **Approved Decisions:** `LEAD-01` (Title Case 7-status lifecycle and transition matrix; `Converted` terminal, `Lost` reopenable to `Contacted`, `409 CONFLICT` on invalid transitions), `DB-01` (Admin-only soft-archive/restore for Contacts & Leads), `nextFollowUpAt` on `Lead` (Tasks deferred to Phase 9), `AuditLog` recording for Contact/Lead operations (notifications deferred to Phase 9), and `GET /api/v1/users/assignable` (Admin-wide / Sales Manager team-scoped).
- **Summary:** Audited repository structure, `Company`/`User`/`AuditLog` schemas, `RBAC-02` matrix, `ownership.service.js`, API/pagination conventions, Phase 3 outstanding items (4 skipped `TEST_MONGODB_URI` DB tests, Marketing Manager campaign-scoped `200` tests deferred to Phase 7, minor `README.md` Phase 1 drift), and proposed the Phase 4 schemas, endpoints, and execution breakdown.

### [2026-12-06] Task P4-02: Contact & Lead Constants, Schemas, Validation & RBAC Alignment

- **Status:** Completed
- **Summary:**
  - Created `server/src/constants/contact.js` (`CONTACT_SORT_FIELDS`, `CONTACT_SORT_ORDERS`) and `server/src/constants/lead.js` (`LEAD_STATUSES`, `LEAD_STATUS_VALUES`, `LEAD_ALLOWED_TRANSITIONS`, `canTransitionLeadStatus`, `getAllowedNextLeadStatuses`, `LEAD_SORT_FIELDS`, `LEAD_SORT_ORDERS`).
  - Created `server/src/modules/contacts/contact.model.js` and `server/src/modules/leads/lead.model.js` with `DB-01` `archivedAt`, `nextFollowUpAt`, `notes`, `statusHistory`, `convertedAt`, and query indexes.
  - Created strict Zod validation schemas in `server/src/modules/contacts/contact.validation.js` and `server/src/modules/leads/lead.validation.js` blocking mass assignment of server-owned fields.
  - Extended `server/src/services/authorization/ownership.service.js` with `canManageContact`, `canCreateLead`, and `canModifyLead` under `RBAC-02`.
  - Added 12 passing unit tests in `server/tests/unit/p4-02-contact-lead-foundation.test.js` and updated `docs/DATABASE_DESIGN.md` and `docs/INTERVIEW_PREPARATION.md`.
- **Verification:** `npm run test:server` (80 passed, 4 skipped), `npm run lint` (passed), `npm run format:check` (passed after Prettier).

### [2026-12-06] Task P4-03: Contacts Backend APIs & Assignable Users Endpoint

- **Status:** Completed
- **Summary:**
  - Implemented `GET /api/v1/users/assignable` (`user.routes.js`, `user.controller.js`, `user.service.js`) returning active eligible sales users (`admin`: all; `sales_manager`: team-scoped via `getTeamMemberIds`; `sales_representative`/`marketing_manager`: `403`).
  - Implemented `server/src/modules/contacts/{contact.service.js, contact.controller.js, contact.routes.js}` and mounted `/api/v1/contacts` in `server/src/app.js`.
  - Enforced `RBAC-02` company ownership on create/list/get/update (including target company verification when moving a contact), `DB-01` `archivedAt` isolation, Admin-only archive/restore, `API-01` pagination/search/allowlisted sorting, and `AuditLog` entries (`CONTACT_CREATED`, `CONTACT_UPDATED`, `CONTACT_ARCHIVED`, `CONTACT_RESTORED`).
  - Added Supertest integration tests in `server/tests/integration/p4-03-contacts-api.test.js` and updated `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, and `docs/INTERVIEW_PREPARATION.md`.
- **Verification:** `npm run test:server` (86 passed, 4 skipped), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-06] Task P4-04: Leads Backend APIs, `LEAD-01` Lifecycle Engine & Integration Tests

- **Status:** Completed
- **Summary:**
  - Implemented `server/src/modules/leads/{lead.service.js, lead.controller.js, lead.routes.js}` and mounted `/api/v1/leads` in `server/src/app.js` with all 9 approved endpoints (`POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `PATCH /:id/assign`, `POST /:id/notes`, `PATCH /:id/archive`, `PATCH /:id/restore`).
  - Enforced `LEAD-01` Title Case state machine (`409 INVALID_STATUS_TRANSITION`, terminal `Converted` setting `convertedAt`, `Lost -> Contacted` reopening, `statusHistory` recording), same-company active `contactId` validation (`422 INVALID_CONTACT`), eligible active `assignedTo` validation (`422 INVALID_ASSIGNEE`), `RBAC-02` scoping, Admin-only archive/restore (`DB-01`), `nextFollowUpAt` + `followUpDue` filtering, and `AuditLog` entries (`LEAD_CREATED`, `LEAD_UPDATED`, `LEAD_STATUS_CHANGED`, `LEAD_ASSIGNED`, `LEAD_NOTE_ADDED`, `LEAD_ARCHIVED`, `LEAD_RESTORED`).
  - Added Supertest integration tests in `server/tests/integration/p4-04-leads-api.test.js` and updated `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, and `docs/INTERVIEW_PREPARATION.md`.
- **Verification:** `npm run test:server` (91 passed, 4 skipped), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-06] Task P4-05: Contacts & Leads Frontend + Company Details Integration

- **Status:** Completed
- **Summary:**
  - Aligned `client/src/utils/roles.js` with backend `RBAC-02` capabilities (`MANAGE_CONTACTS`, `CREATE_UPDATE_LEADS`, `ASSIGN_LEADS`, `ARCHIVE_RECORDS`), added `listAssignableUsers()` in `users.service.js`, and wired `/contacts`, `/leads`, and `/leads/:id` in `router.jsx` and `DashboardLayout.jsx`.
  - Implemented `client/src/modules/contacts/{contacts.service.js, ContactFormModal.jsx, ContactsPage.jsx}` with Active/Archived toggle (Admin), debounced search, company filter, allowlisted sorting, server-side pagination, `ConfirmDialog` archival/restoration, and loading/empty/error/retry states.
  - Implemented `client/src/modules/leads/{leads.service.js, LeadStatusBadge.jsx, LeadFormModal.jsx, LeadsPage.jsx, LeadDetailsPage.jsx}` with `LEAD-01` permitted-only status transitions (terminal `Converted`, `Lost -> Contacted` reopen), `GET /users/assignable` assignment dropdown, append-only notes, `statusHistory` timeline, and `nextFollowUpAt` scheduling.
  - Integrated live **Associated Contacts** and **Associated Leads** panels (including direct `Add Contact` and `Add Lead` modals) into `CompanyDetailsPage.jsx`.
  - Added RTL tests in `client/tests/ContactsLeadsPage.test.jsx` and Playwright E2E specs in `e2e/contacts-leads.spec.js`, and updated `docs/MARKETPULSE_CONTEXT.md` and `docs/INTERVIEW_PREPARATION.md`.

### [2026-12-06] Task P4-06: Final Phase 4 Code Review, README Sync & Verification Gate

- **Status:** Completed
- **Summary:**
  - Reviewed all Phase 4 backend (`P4-02`–`P4-04`) and frontend (`P4-05`) diffs, verifying Mongoose schemas/indexes, Zod `.strict()` mass-assignment protection, `RBAC-02` ownership boundaries, CSRF/Origin checks, `LEAD-01` transitions, `DB-01` archival isolation, and Company–Contact/Lead referential integrity.
  - Synchronized `README.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/MARKETPULSE_CONTEXT.md` with completed Phase 4 state.
  - Ran full verification suite: `npm run test:server` (91 passed, 4 skipped), `npm run test:client` (35 passed), `npm run test:e2e` (8 passed), `npm run build:client` (passed), `npm run lint` (passed), `npm run format:check` (passed).

## Phase 5: Website Activity Tracking

### [2026-12-08] Tasks P5-01, P5-02, P5-03: Architecture Audit, Activity/Enquiry Foundation & Tracking Backend APIs

- **Status:** Completed
- **Approved Decisions:** Phase 0 Scoring Addendum (Phase 5 persists `pointsAwarded: 0` & `processingStatus: "pending_scoring"`; Phase 6 handles scoring), strict existing-CRM-Contact matching (corporate domain/name alone insufficient; unmatched/ambiguous enquiries preserved with `companyId: null`), Atlas transaction + fenced `processingLockId` lease recovery (`Lead.sourceEventId` & `AuditLog.deduplicationKey` partial unique indexes), `Activity` immutability guards (`_allowScoringUpdate`), and `GET /api/v1/companies/:id/activities` (`RBAC-02`, `DB-01`, `API-01`).
- **Summary:**
  - **P5-01:** Completed repository, schema, and Phase 0–4 context audit.
  - **P5-02:** Created `server/src/constants/activity.js`, `server/src/modules/activities/{activity.model.js, activity.validation.js}`, `server/src/modules/tracking/{enquiry.model.js, tracking.validation.js}`, extended `Lead` (`sourceEventId`) and `AuditLog` (`deduplicationKey`) with partial unique indexes, added backward-compatible `session`/`deduplicationKey`/`throwOnError` support in `audit.service.js` and `createLead`, and added 5 unit tests in `server/tests/unit/p5-02-activity-foundation.test.js`.
  - **P5-03:** Added `trackingRateLimiter` (`rateLimiter.js`), implemented `tracking.service.js`, `tracking.controller.js`, `tracking.routes.js` (`16KB` payload limit, `validateOrigin`, `POST /events`, `POST /enquiries`), implemented `activity.service.js`, `activity.controller.js`, wired `GET /api/v1/companies/:id/activities` and `/api/v1/tracking`, added 8 integration/recovery tests in `server/tests/integration/p5-03-tracking-api.test.js`, and updated `docs/DATABASE_DESIGN.md` and `docs/API_DOCUMENTATION.md`.
- **Verification:** `npm run test:server` (104 passed, 4 skipped), `npm run test:client` (35 passed), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-08] Task P5-04: Demo Website Pages, TRACK-01 Consent & Isolated Tracking SDK

- **Status:** Completed
- **Summary:**
  - Configured `react-router-dom@^7.18.7`, `envDir: ".."`, Vitest `jsdom` setup (`demo-website/tests/setup.js`), and static brochure PDF (`demo-website/public/brochures/aurelia-erp-brochure.pdf`).
  - Built isolated tracking SDK (`demo-website/src/services/trackingApi.js`, `demo-website/src/tracking/{visitor,session,eventQueue,tracker}.js`) with zero UI imports, `TRACK-01` opt-in/withdrawal (aborting in-flight requests via `AbortController`, shutting down queue loops, and purging identifiers), shared-tab `localStorage` 30-minute session expiry, `repeated_visit` 24-hour candidate gating (`aurelia_last_repeat_visit_at` updated only after `2xx`), `Retry-After` integer/HTTP-date handling (>=1s, deferring long delays), and independent Contact enquiry submission.
  - Implemented `ConsentBanner.jsx`, `DemoLayout.jsx`, and all 5 pages (`Home.jsx`, `Product.jsx`, `Pricing.jsx`, `About.jsx`, `Contact.jsx`).
  - Added 8 Vitest SDK/UI tests (`demo-website/tests/tracking.test.js`, `demo-website/tests/demoWebsite.test.jsx`) and expanded `e2e/demo-website.spec.js`.
- **Verification:** `npm test --workspace=demo-website` (8 passed), `npm run build:demo` (passed), `npm run test:e2e` (8 passed), `npm run test:server` (104 passed, 4 skipped), `npm run test:client` (35 passed), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-08] Task P5-04.6: Demo Website Dark/Light Theme Toggle

- **Status:** Completed
- **Summary:**
  - Added `:root` and `[data-theme="dark"]` CSS design tokens, `:focus-visible` outlines, and `.dw-theme-toggle` styling in `demo-website/src/styles/globals.css`, plus a pre-paint initialization script in `demo-website/index.html`.
  - Implemented `demo-website/src/hooks/useDemoTheme.js` (priority: explicit `localStorage["aurelia-theme"]` over `prefers-color-scheme`, graceful `localStorage` error fallback, resumes OS detection when cleared) and `demo-website/src/components/ThemeToggle.jsx` in `DemoLayout.jsx` with zero tracking SDK coupling.
  - Added 4 Vitest theme tests (`demo-website/tests/theme.test.jsx`) and E2E theme persistence test in `e2e/demo-website.spec.js`.
- **Verification:** `npm test --workspace=demo-website` (12 passed), `npm run build:demo` (passed), `npx playwright test e2e/demo-website.spec.js` (2 passed), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-08] Task P5-05: Company Website Activity Timeline Integration

- **Status:** Completed
- **Summary:**
  - Added `listCompanyActivities` to `client/src/modules/companies/companies.service.js`.
  - Created `client/src/modules/companies/CompanyActivityTimeline.jsx` displaying all 6 event types, visited page, formatted timestamps, `Pending Scoring` status, `eventType` filter, `LoadingState`/`ErrorState` with retry, empty states, server-side pagination, and `DB-01` archived-company guard.
  - Integrated `<CompanyActivityTimeline />` into `client/src/modules/companies/CompanyDetailsPage.jsx`.
  - Added 4 RTL tests in `client/tests/CompanyActivityTimeline.test.jsx` (including `AbortController` + request-sequence stale-response prevention and `companyId` pagination reset).
- **Verification:** `npm run test:client` (39 passed), `npm run build:client` (passed), `npm run test:server` (104 passed, 4 skipped), `npm run lint` (passed), `npm run format:check` (passed).

### [2026-12-08] Task P5-06: Final Phase 5 Verification, OpenAPI & Documentation Synchronization

- **Status:** Completed
- **Summary:**
  - Fixed strict-mode selector in `e2e/contacts-leads.spec.js` (`{ exact: true }`).
  - Updated `docs/openapi.yaml` (`Phase 1 – Phase 5`) with `POST /tracking/events`, `POST /tracking/enquiries`, and `GET /companies/{id}/activities` schemas, status codes, and examples.
  - Synchronized `README.md`, `docs/MARKETPULSE_CONTEXT.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/DEVELOPMENT_LOG.md`, documenting the Phase 6 scoring deferral as an approved Phase 0 Scoring Addendum and recording `TEST_MONGODB_URI` / live replica-set verification as an outstanding limitation.
- **Verification:** `npm run test:server` (104 passed, 4 skipped), `npm run test:client` (39 passed), `npm test --workspace=demo-website` (12 passed), `npm run build:client` (passed), `npm run build:demo` (passed), `npm run test:e2e` (9 passed), `npm run lint` (passed), `npm run format:check` (passed).

---

### [2026-12-08] Phase 5 Closure

- **Status:** `CLOSED / COMPLETED`
- **Scope Completed:** `P5-01` through `P5-06` (Website Activity Tracking Foundation, Ingestion APIs & Enquiry-to-Lead Conversion, Aurelia ERP Demo Website & Tracking SDK, Demo Website Dark Theme Toggle, Company Website Activity Timeline Integration, Final Verification & Documentation/OpenAPI Synchronization).
- **Final Verified Test, Build, Lint, and Formatting Results:**
  - Server (`npm run test:server`): **104 passed, 4 skipped** (108 total across 13 files; 11 files passed, 2 real-DB integration files skipped).
  - Client (`npm run test:client`): **39 passed** across 7 files.
  - Demo Website (`npm test --workspace=demo-website`): **12 passed** across 3 files.
  - Playwright E2E (`npm run test:e2e`): **9 passed** across `dashboard.spec.js`, `companies.spec.js`, `contacts-leads.spec.js`, and `demo-website.spec.js`.
  - Production Builds: `npm run build:client` passed; `npm run build:demo` passed.
  - Code Quality: `npm run lint` passed; `npm run format:check` passed.
- **Skipped Real-DB Tests & Live MongoDB Replica-Set Verification Limitations:**
  - The 4 skipped server tests are `p2-db-integration.test.js` (3 skipped) and `p3-db-integration.test.js` (1 skipped), skipped because `TEST_MONGODB_URI` is unset.
  - Live multi-document MongoDB replica-set transactions, actual `E11000` partial unique index enforcement (`Lead.sourceEventId`, `AuditLog.deduplicationKey`), and live lease contention remain unverified against a live replica-set `mongod` (verified via unit tests and mocked Supertest integration tests only).
- **Phase Boundaries & Deferred Items:**
  - **Phase 6 Scoring Deferral (Approved Phase 0 Scoring Addendum):** Phase 5 persists `Activity` records with `pointsAwarded: 0`, `processingStatus: "pending_scoring"`, and `scoredAt: null`. `Company.intentScore` and `Company.intentClassification` remain unchanged until Phase 6.
  - **Unmatched / Ambiguous Enquiry Manual Review:** Manual review UI and workflow for unmatched or ambiguous enquiries remain deferred.
- **Closure Confirmation:** Phase 5 is formally closed (`READY TO CLOSE — Phase 5 implementation is complete, with documented verification limitations`), and Phase 6 (Buying-Intent Scoring Engine) can begin.

---

### [2026-12-10] Phase 5 Post-Closure Polish: Aurelia ERP UI/UX Redesign, Final Brochure & Contact UX Fix

- **Status:** Completed
- **Summary:**
  - **Aurelia UI/UX Redesign:** Redesigned all 5 demo website pages (`Home`, `Product`, `Pricing`, `About`, `Contact`), `DemoLayout` (sticky translucent glass header, mobile navigation drawer, structured footer), `ConsentBanner`, and `ThemeToggle` per `docs/DESIGN.md` using warm ivory (`#faf9f6`) / deep charcoal (`#0a0a0b`) surfaces, restrained champagne gold (`#9a7b46` / `#c6a66a`) accents, and selective glassmorphism.
  - **`shadcn/ui` & Tailwind Integration (`demo-website/`):** Added `tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, and `@radix-ui/react-slot` with reusable primitives in `demo-website/src/components/ui/{button,card,badge,input,textarea,label}.jsx`, `cn()` helper in `demo-website/src/lib/utils.js`, and `resolve.dedupe: ["react", "react-dom"]` in `demo-website/vite.config.js`.
  - **Contact Form Success UX Fix:** Removed the internal `evt_*` reference ID from the visitor-facing success message in `demo-website/src/pages/Contact.jsx`, replacing it with `"Enquiry submitted successfully!"` and `"Thank you for your interest in Aurelia ERP. Our team will get in touch with you shortly."` while preserving `pendingEventIdRef` internally for API idempotency and manual retries.
  - **Finalized Brochure Integration:** Replaced `demo-website/public/brochures/aurelia-erp-brochure.pdf` with the finalized 3-page (`113 KB`) Aurelia ERP brochure PDF and verified all 3 download entry points (`Home`, `Product`, `Pricing`) and `brochure_download` tracking.
- **Verification:** `npm test --workspace=demo-website` (13 passed), `npm run build:demo` (passed), `npm run test:client` (39 passed), `npm run build:client` (passed), `npm run test:e2e` (9 passed), `npm run lint` (passed), `npm run format:check` (passed).
- **Remaining Limitations:** Live MongoDB replica-set transaction rollback, `E11000` partial unique index enforcement (`Lead.sourceEventId`, `AuditLog.deduplicationKey`), and live lease contention remain unverified against a live replica-set `mongod` (`TEST_MONGODB_URI` unset locally).

## Phase 6: Buying-Intent Scoring Engine

### [2026-12-10] Tasks P6-01 & P6-02: Deterministic Scoring Engine & Tracking Integration (Committed in `bf504f2`)

- **Status:** Completed & Verified
- **Approved Decisions:** Option A (only verified active `companyId` activities award points; anonymous browsing events score `0`), `SCORE-01` (`repeated_visit` requires prior qualifying event in distinct `sessionId` within 24h, max once per visitor per rolling 24h), High-Intent transition (`>= 70`) recorded via deduplicated `AuditLog` (`COMPANY_HIGH_INTENT_REACHED`), `Notifications` + Socket.IO deferred to Phase 9.
- **Summary:**
  - **P6-01:** Added `ACTIVITY_SCORING_WEIGHTS`, `MAX_INTENT_SCORE = 100`, `REPEAT_VISIT_WINDOW_MS`, and `QUALIFYING_REPEAT_PRIOR_EVENT_TYPES` in `server/src/constants/activity.js`; implemented `evaluateActivityEligibility`, `computeScoreSummary`, `scoreActivityById` (atomic `findOneAndUpdate` claim + MongoDB transaction/stale-score reconciliation fallback), `reconcileCompanyScoreIfStale`, and `recalculateCompanyIntentScore` in `server/src/modules/scoring/scoring.service.js`; added 9 unit tests in `server/tests/unit/p6-01-scoring-engine.test.js`.
  - **P6-02:** Integrated `scoreActivitySafely` into `tracking.service.js` (`recordBrowsingEvent` and `submitEnquiry`) post-commit so scoring failures never roll back CRM `Enquiry`/`Lead`/`Activity` records; added 6 integration tests in `server/tests/integration/p6-02-tracking-scoring.test.js`.

### [2026-12-10] Task P6-03: Admin Recalculation API, Bounded Per-Company Recovery & Dashboard Integration

- **Status:** Completed
- **Summary:**
  - Added `recoverCompanyFailedActivities` in `server/src/modules/scoring/scoring.service.js` reusing `scoreActivityById` with bounded chronological selection (`limit` `1..50`, default `25`), fresh post-processing `remainingEligibleCount` / `hasMore` counts, explicit distinction between processed, skipped (`not_found`, `already_scored_or_concurrently_claimed`, `no_longer_eligible`), and failed outcomes, sanitized error responses (`SCORING_PROCESSING_ERROR` with detailed Pino server logs), and observable `auditRecorded` flag (`COMPANY_SCORING_RECOVERED` with `throwOnError: false`).
  - Verified query plan via `explain("executionStats")` against MongoDB Atlas: `Activity.find({ companyId, processingStatus: { $in: [...] } }).sort({ occurredAt: 1, createdAt: 1, eventId: 1 }).limit(25)` uses `IXSCAN` on `companyId_1_occurredAt_-1` followed by a bounded top-K `SORT` (`limitAmount: 25`, `memLimit: 32MB`, `2ms`); no duplicate index added.
  - Added `recoverCompanyScoringSchema` in `company.validation.js`, `recalculateCompanyIntent` & `recoverCompanyScoring` in `company.controller.js`, and Admin-only CSRF-protected `POST /api/v1/companies/:id/recalculate-intent` & `POST /api/v1/companies/:id/recover-scoring` routes in `company.routes.js`.
  - Added 6 Supertest integration tests in `server/tests/integration/p6-03-scoring-admin-api.test.js` (RBAC, CSRF, validation, company isolation, concurrent recovery, post-processing counts, sanitized errors, audit failure resilience) and `TEST_MONGODB_URI`-gated real-DB tests in `server/tests/integration/p6-db-integration.test.js`.
  - Integrated `recalculateCompanyIntent` and `recoverCompanyScoring` into `client/src/modules/companies/{companies.service.js, CompanyDetailsPage.jsx, CompanyActivityTimeline.jsx}` with Admin-only visibility, confirmation dialog, loading/success/error states, and 3 RTL tests in `client/tests/CompanyDetailsPage.test.jsx`.
  - Synchronized `docs/API_DOCUMENTATION.md` (including removing duplicate Section 8), `docs/openapi.yaml`, `docs/DEVELOPMENT_LOG.md`, `docs/MARKETPULSE_CONTEXT.md`, and `docs/INTERVIEW_PREPARATION.md`.
- **Remaining Limitations:** Real MongoDB replica-set tests (`p2-db-integration.test.js`, `p3-db-integration.test.js`, `p6-db-integration.test.js` — 5 skipped tests) remain skipped locally when `TEST_MONGODB_URI` is unset.

### [2026-12-14] Bugfix: Audit Payload Serialization & Company Snapshot Normalization

- **Status:** Completed & Verified
- **Root Cause:** `companySnapshot()` in `server/src/modules/companies/company.service.js` copied `company.location` directly from a live Mongoose `Company` document (`Company.create` / `Company.findOne` without `.lean()`). Because `location` is a nested `locationSchema` subdocument with own enumerable Mongoose internals including `$__parent` (a circular pointer back to the parent `Company` document), recursive `Object.entries()` traversal in `sanitizeAuditPayload()` (`server/src/modules/audit/audit.service.js`) entered infinite recursion and threw `RangeError: Maximum call stack size exceeded` before `recordAuditLog()`'s `try/catch` block.
- **Summary of Fix:**
  - **Path-Scoped Cycle Guard & Normalization (`server/src/modules/audit/audit.service.js`):** Added a path-scoped `WeakSet` (`ancestors.add` on entry, `ancestors.delete` in `finally`) so only true circular ancestors return `"[Circular]"` while repeated non-circular object references are preserved; normalized Mongoose Documents/Subdocuments via `toObject({ depopulate: true, getters: false, virtuals: false })`; handled `ObjectId` (`String(value)`), `Buffer` (`"[Buffer(<n> bytes)]"`), `Date`, `null`, `undefined`, arrays, and primitives safely; preserved `SENSITIVE_KEYS` redaction; and moved `sanitizeAuditPayload(before/after)` inside `recordAuditLog()`'s `try/catch` boundary.
  - **Plain Snapshot Extraction (`server/src/modules/companies/company.service.js`):** Updated `companySnapshot()` to extract plain `{ city, state, country }` fields from `company.location`.
  - **Regression Tests:** Added 5 unit tests in `server/tests/unit/audit-sanitization.test.js` and 2 real-Mongoose-document integration tests in `server/tests/integration/company-audit-regression.test.js`.
- **Verification:** `npm run test:server` (132 passed, 5 skipped across 19 files — `p2-db-integration.test.js` [3], `p3-db-integration.test.js` [1], `p6-db-integration.test.js` [1] skipped because `TEST_MONGODB_URI` is unset), `npm run lint` (passed), `npm run format:check` (passed), and live Playwright + MongoDB Atlas verification (`POST /api/v1/companies` HTTP `201` with `COMPANY_CREATED` `AuditLog`; `PATCH /api/v1/companies/:id` HTTP `200` with `COMPANY_UPDATED` `AuditLog` containing plain `before.location` / `after.location`).

### [2026-12-14] Phase 6 Closure: Cumulative Audit, Live E2E Verification & Replica-Set Limitation

- **Status:** `FUNCTIONALLY VERIFIED LIVE (REPLICA-SET INTEGRATION TESTS UNVERIFIED LOCALLY)`
- **Cumulative Phase 6 Scope (`P6-01`, `P6-02`, `P6-03`, plus Audit Fix `3ef811b`):**
  - **P6-01 (`bf504f2`):** Deterministic scoring weights (`homepage_visit` +5, `product_page_visit` +10, `pricing_page_visit` +20, `brochure_download` +15, `contact_form_submission` +30, `repeated_visit` +10; max 100; Low 0–39, Medium 40–69, High 70–100), `evaluateActivityEligibility`, `scoreActivityById`, `reconcileCompanyScoreIfStale`, `recalculateCompanyIntentScore` (`server/src/constants/activity.js`, `server/src/constants/company.js`, `server/src/modules/scoring/scoring.service.js`, `server/tests/unit/p6-01-scoring-engine.test.js`).
  - **P6-02 (`bf504f2`):** Post-commit `scoreActivitySafely` integration in `server/src/modules/tracking/tracking.service.js` (`recordBrowsingEvent`, `submitEnquiry`) so scoring failures never roll back persisted `Enquiry`/`Lead`/`Activity` records (`server/tests/integration/p6-02-tracking-scoring.test.js`).
  - **P6-03 (`f0dfaac`):** Admin-only, CSRF-protected `POST /api/v1/companies/:id/recalculate-intent` and `POST /api/v1/companies/:id/recover-scoring` (`company.routes.js`, `company.controller.js`, `company.validation.js`, `scoring.service.js`), dashboard controls in `CompanyDetailsPage.jsx` / `CompanyActivityTimeline.jsx`, and tests (`p6-03-scoring-admin-api.test.js`, `p6-db-integration.test.js`, `CompanyDetailsPage.test.jsx`).
  - **Audit Serialization Fix (`3ef811b`):** Hardened `sanitizeAuditPayload()` (`audit.service.js`) and `companySnapshot()` (`company.service.js`) with regression tests (`audit-sanitization.test.js`, `company-audit-regression.test.js`).
- **Live End-to-End Verification Evidence (`MarketPulse Phase6 Final Test 20261214`, `_id: 6b1f9554fce89a26f3ffee95`):**
  1. Created fresh company (`6b1f9554fce89a26f3ffee95`, `intentScore: 0`, `Low`) and CRM contact (`6b1f9554fce89a26f3ffeebc`) via UI with `COMPANY_CREATED` (`6b1f9554fce89a26f3ffee99`) and `CONTACT_CREATED` (`6b1f9554fce89a26f3ffeec2`) `AuditLog`s.
  2. Anonymous browsing events (`homepage_visit`, `product_page_visit`, `brochure_download`, `pricing_page_visit`, and `repeated_visit` emitted in a distinct `sessionId`) on `demo-website` returned HTTP `201` and scored `0` points under Option A because `companyId` was `null` (live verification directly demonstrated only the `+30` company-linked enquiry award; all 6 scoring weights are covered in automated tests).
  3. Withdrawing tracking consent stopped all subsequent browsing events (`7` before withdrawal → `7` after navigating `/about`, `/`, `/pricing`).
  4. Matched enquiry (`phase6.test.20261214@marketpulse-test.example`, after aligning company website to `https://marketpulse-test.example`) returned HTTP `201` (`duplicate: false`, `matchStatus: "matched"`, `leadCreated: true`, `leadId: 6b1f96c1fce89a26f3ffef35`, `activityId: 6b1f96c2fce89a26f3ffef41`).
  5. Company-linked `contact_form_submission` activity received `pointsAwarded: 30` (`processingStatus: "scored"`), increasing `Company.intentScore` from `0` to `30` (`Low`).
  6. Admin recalculation (`POST .../recalculate-intent`) returned HTTP `200`, evaluated `1` company-linked activity, reproduced `intentScore: 30`, and persisted `COMPANY_INTENT_RECALCULATED` (`6b1f96d4fce89a26f3ffef4d`).
  7. Admin recovery (`POST .../recover-scoring`) returned HTTP `200` (`eligibleFound: 0`, `processedCount: 0`, `auditRecorded: true`) and persisted `COMPANY_SCORING_RECOVERED` (`6b1f966afce89a26f3ffef20`), verifying endpoint execution rather than live recovery of a failed activity.
  8. Non-admin (`sales_representative`) requests to both `/recalculate-intent` and `/recover-scoring` returned HTTP `403` (`PERMISSION_DENIED`) with zero data modification.
  9. `COMPANY_CREATED`, `COMPANY_UPDATED`, `LEAD_CREATED`, `COMPANY_INTENT_RECALCULATED`, and `COMPANY_SCORING_RECOVERED` `AuditLog`s were verified in MongoDB Atlas (`COMPANY_HIGH_INTENT_REACHED` is covered by automated tests and was not triggered in this `0 → 30` live run).
- **Outstanding Verification Limitations:**
  - Five real-MongoDB replica-set integration tests (`p2-db-integration.test.js` [3], `p3-db-integration.test.js` [1], `p6-db-integration.test.js` [1]) remain **UNVERIFIED** locally and were skipped because `TEST_MONGODB_URI` is unset and no local `mongod`/Docker/isolated test replica-set infrastructure is available.
  - Atomic scoring concurrency and failure-recovery paths were verified using mocked tests (`p6-02-tracking-scoring.test.js`, `p6-03-scoring-admin-api.test.js`); real MongoDB replica-set contention testing remains **UNVERIFIED**.

## Phase 7: Marketing Campaign Management

### [2026-12-14] Task P7-01: Campaign Foundation (Constants, Schemas, Indexes, Validation, Timezone & Shared Scoping)

- **Status:** Completed (awaiting `P7-02` approval)
- **Approved Decisions:** `CAMP-01` (optional positive-integer `targetCompanyCount` + one-time `CAMPAIGN_TARGET_REACHED` `AuditLog` deduplication; persistent `Notifications` & Socket.IO remain Phase 9), `ANA-02` (association-based attribution from `CampaignAccount.targetedAt` to exclusive business-timezone end boundary, multi-campaign attribution, lead-cohort conversion rate), Title Case `Campaign` statuses (`Draft`, `Active`, `Completed`), `Admin` + `Marketing Manager` archive/restore permissions (`archivedAt`), and `includeArchived=true` as the single archival query parameter.
- **Summary:**
  - Added `server/src/constants/campaign.js` (`CAMPAIGN_STATUSES`, `CAMPAIGN_SORT_FIELDS`, `CAMPAIGN_SORT_ORDERS`) without any unapproved `CampaignAccount.status`.
  - Created `server/src/modules/campaigns/{campaign.model.js, campaignAccount.model.js, campaign.validation.js}` with `archivedAt`, `targetCompanyCount`, unique compound `{ campaignId: 1, companyId: 1 }` index, `includeArchived` query parameter, `.strict()` Zod schemas, and `validateEffectiveCampaignDates()` for partial updates.
  - Added `server/src/utils/timezone.js` (`isValidIanaTimeZone`, `getBusinessDayStartUtc`, `getBusinessDayEndExclusiveUtc`, `getCampaignAttributionBoundsUtc`) and validated `BUSINESS_TIMEZONE` (default `Asia/Kolkata`) in `server/src/config/env.js` and `.env.example`.
  - Centralized `getCampaignScopedCompanyIds()` in `server/src/services/authorization/campaignScope.service.js` (excluding archived campaigns while preserving historical `CampaignAccount` records) and refactored `company.service.js`, `contact.service.js`, and `activity.service.js` to use it.
  - Added `canManageCampaigns`, `canArchiveCampaign`, and `canManageCampaignAudience` to `server/src/services/authorization/ownership.service.js`.
  - Updated `recordAuditLog()` in `server/src/modules/audit/audit.service.js` so non-transactional `E11000` duplicate `deduplicationKey` errors are handled idempotently even when `throwOnError: true`, while all other persistence failures are surfaced.
  - Added unit tests in `server/tests/unit/p7-01-campaign-foundation.test.js` and updated `docs/DATABASE_DESIGN.md`, `docs/MARKETPULSE_CONTEXT.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/INTERVIEW_PREPARATION.md`.

### [2026-12-14] Task P7-02: Campaign CRUD, Audience Management & Campaign-Scoped RBAC APIs

- **Status:** Completed (awaiting `P7-03` approval)
- **Summary:**
  - Implemented `server/src/modules/campaigns/{campaign.service.js, campaign.controller.js, campaign.routes.js}` and mounted `/api/v1/campaigns` in `server/src/app.js`.
  - Delivered all 9 endpoints (`POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/archive`, `PATCH /:id/restore`, `GET /:id/audience`, `POST /:id/audience`, `DELETE /:id/audience/:companyId`) enforcing `MANAGE_CAMPAIGNS`/`MANAGE_CAMPAIGN_AUDIENCE` (`admin` and `marketing_manager`; `403` for `sales_manager` and `sales_representative`), CSRF protection, `includeArchived=true` semantics, `validateEffectiveCampaignDates()` on partial updates, audience-matching filters, Option B `CampaignAccount` soft-archival (`archivedAt: Date | null` + partial unique index `{ campaignId: 1, companyId: 1 }` where `archivedAt: null`) preserving historical attribution periods `[targetedAt, min(archivedAt, campaignEndExclusive))`, `E11000`-safe idempotent audience additions, explicit partial-failure audit accuracy, and `CAMP-01` `CAMPAIGN_TARGET_REACHED` deduplicated `AuditLog` recording (`deduplicationKey: CAMPAIGN_TARGET_REACHED:<campaignId>` with `throwOnError: true`).
  - Added `server/tests/integration/p7-02-campaigns-api.test.js` covering Campaign CRUD, validation, lifecycle, audience matching, Option B removal/re-addition preserving historical records, concurrent `E11000` handling, multi-company partial-failure audit accuracy, RBAC across all 4 roles, and Marketing Manager positive campaign-scoped access on `/companies`, `/companies/:id`, `/companies/:id/activities`, `/contacts`, and `/contacts/:id` (plus archived campaign/association exclusion).
  - Synchronized `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, `docs/DEVELOPMENT_LOG.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/MARKETPULSE_CONTEXT.md`.

### [2026-12-14] Task P7-03: Campaign Analytics & `ANA-02` Attribution Service

- **Status:** Implemented (awaiting review; `P7-04` not started)
- **Summary:**
  - Added `server/src/modules/campaigns/campaignAnalytics.service.js`, `getCampaignAnalytics` controller in `campaign.controller.js`, and `GET /api/v1/campaigns/:id/analytics` in `campaign.routes.js` (`MANAGE_CAMPAIGNS` RBAC, `campaignAnalyticsQuerySchema` with `from`, `to`, and `includeArchived=true`).
  - Implemented MongoDB aggregation pipelines (`Contact.aggregate`, `Enquiry.aggregate`, `Lead.aggregate`) across all `CampaignAccount` association periods `[targetedAt, min(archivedAt, campaignEndExclusive))` intersected with optional `from`/`to` bounds in `BUSINESS_TIMEZONE`, returning `activeAssociatedCompanyCount`, `historicalAssociationCount`, `targetedContactCount`, `enquiriesCount`, `eligibleLeadsCreated`, `convertedLeads`, `conversionRate` (zero-denominator safe), and `leadsByStatus`.
  - Verified `Enquiry` schema has no `archivedAt` field (no schema change or invented filter); added additive `{ companyId: 1, archivedAt: 1, createdAt: -1 }` index on `Lead`.
  - Added `server/tests/integration/p7-03-campaign-analytics-api.test.js` and updated `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, `docs/DATABASE_DESIGN.md`, `docs/DEVELOPMENT_LOG.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/MARKETPULSE_CONTEXT.md`.

- **Acceptance (`P7-03`):** Accepted after real MongoDB Atlas verification against isolated `/marketpulse_test` (`p7-03-db-integration.test.js`: 3/3 passed, including `explain("executionStats")`, 500-period scale check, and cross-company/cross-window attribution regression tests).

### [2026-12-15] Task P7-04.1: Company Campaign Associations API (`GET /api/v1/companies/:id/campaigns`)

- **Status:** Accepted
- **Summary:**
  - Added read-only `GET /api/v1/companies/:id/campaigns` in `company.routes.js`, `company.controller.js`, and `company.service.js` (`listCompanyCampaigns`), reusing `CAPABILITIES.VIEW_COMPANIES` and `canAccessCompany` across all 4 roles (`Admin`, `Marketing Manager`, `Sales Manager`, `Sales Representative`), returning active `CampaignAccount` associations joined to non-archived `Campaign` documents (`_id`, `name`, `status`, `startDate`, `endDate`, `targetedAt`).
  - Added `server/tests/integration/p7-04-company-campaigns-api.test.js` (9 mocked + 1 real MongoDB `/marketpulse_test` integration test: `10/10` passed) and updated `docs/API_DOCUMENTATION.md` and `docs/openapi.yaml`.

### [2026-12-15] Task P7-04.2: Campaign Listing, Service Layer & Create/Edit Forms

- **Status:** Accepted
- **Summary:**
  - Created `client/src/modules/campaigns/{campaigns.service.js, CampaignsPage.jsx, CampaignFormModal.jsx}`, wired `/campaigns` in `router.jsx` (`CAPABILITIES.MANAGE_CAMPAIGNS`) and `DashboardLayout.jsx`, and added 5 RTL tests in `client/tests/CampaignsPage.test.jsx` (`47/47` client tests passed).

### [2026-12-15] Task P7-04.3: Campaign Details, Audience Management & Analytics UI

- **Status:** Accepted
- **Summary:**
  - Created `client/src/modules/campaigns/{campaignDates.js, CampaignDetailsPage.jsx, CampaignAudienceModal.jsx}` and wired `/campaigns/:campaignId` in `router.jsx`, CSS-token progress/KPI/alert styles in `globals.css`, and `AbortController` stale-request handling.
  - Implemented HTTP 207 partial-success warning, `CAMPAIGN_AUDIENCE_AUDIT_FAILED` structured alert (with immediate refresh and no auto-retry), 7 `ANA-02` KPI cards, 7 CSS-token `leadsByStatus` progress bars, `from`/`to` date filters, and archive/restore confirmations (`52/52` client tests passed).

### [2026-12-15] Task P7-04.4: Company Details Campaign Associations Panel

- **Status:** Accepted
- **Summary:**
  - Added `listCompanyCampaigns` to `client/src/modules/companies/companies.service.js`, replaced the Phase 7 placeholder in `CompanyDetailsPage.jsx` with the live read-only Campaign Associations panel (loading, empty, error/retry, archived-company notice, `/campaigns/:id` links), and added 3 RTL tests in `CompanyDetailsPage.test.jsx` (`55/55` client tests passed).

### [2026-12-15] Task P7-05 Stages 1–3: Discovery, Playwright E2E, Integration Gaps & Full Regression

- **Status:** Stage 1–3 Complete (Stage 2 accepted with minor follow-ups; Stage 3 complete)
- **Summary:**
  - **Stage 1:** Completed read-only discovery, workflow/RBAC matrices, two-site integration audit, and documentation gap analysis.
  - **Stage 2:** Created `e2e/campaigns.spec.js` (4 Playwright E2E tests covering lifecycle, HTTP 207, `CAMPAIGN_AUDIENCE_AUDIT_FAILED`, analytics, Company Details associations, RBAC, mobile viewport, and dark theme) and fixed `normalizeApiError` in `client/src/services/api.js` so `AbortController` cancellations return `code: "ERR_CANCELED"` instead of `NETWORK_ERROR` under `React.StrictMode` (`13/13` E2E tests passed).
  - **Stage 3:** Added Axios cancellation unit tests in `client/tests/api.test.js` (`56/56` client tests passed), expanded `p7-04-company-campaigns-api.test.js` real-DB test for multi-association `targetedAt` descending ordering, and added `server/tests/integration/p7-05-db-integration.test.js` (real MongoDB `/marketpulse_test` lifecycle + audience persistence/207/audit-failure tests).
  - **Regression Results:** `lint`, `format:check`, `test:client` (`56/56`), `build:client`, `build:demo`, `test:e2e` (`13/13`), and all Phase 7 real-DB tests (`p7-03-db` `3/3`, `p7-04` `10/10`, `p7-05-db` `2/2`, `p2-db` `3/3`) passed.
  - **Outstanding Non-Phase-7 `/marketpulse_test` Integration Failures:**
    1. **P3 (`p3-db-integration.test.js`):** Leftover `"Zaveri"` company document in `/marketpulse_test` caused an unexpected listing result (`1` instead of `0`).
    2. **P6 (`p6-db-integration.test.js`):** Duplicate `eventId: "evt_real_1"` (`E11000`) and immutable `Activity.deleteMany({})` pre-hook (`activity.model.js:154`) caused the P6 integration test failure.

## Phase 8: Analytics Dashboard

### [2026-12-15] Tasks P8-01, P8-02 & P8-03: Analytics Contract & Backend Overview + Chart Aggregations

- **Status:** Completed (`P8-02` & `P8-03` backend complete; `P8-04` frontend not started)
- **Approved Decisions:** 4-role `RBAC-02` analytics visibility matrix (hidden keys omitted, never zeroed), Sales Rep 5 approved metrics, INR-only revenue pipeline (`currency: "INR"`), `Monthly Lead Generation` 6-month default in `BUSINESS_TIMEZONE` (`Asia/Kolkata`), `Campaign Performance` (`Active` & `Completed` only, reusing `ANA-02`), `High-Intent Companies` Top-N (`1..20`, default `10`), historical inactive direct-report visibility for Sales Managers, evidence-gated index policy (no unverified indexes added), and strict half-open date-range validation (`to > from` after normalization).
- **Summary:**
  - Created `server/src/modules/analytics/{analytics.validation.js, analytics.service.js, analytics.controller.js, analytics.routes.js}` and mounted `/api/v1/analytics` in `server/src/app.js`.
  - Implemented `GET /api/v1/analytics/overview` (8 KPIs) and `GET /api/v1/analytics/charts` (6 charts) using MongoDB aggregation pipelines with early `$match` RBAC scoping, `ANA-01` creation-cohort conversion rate (`computeConversionRate`), `ANA-02` attribution reuse (`buildAttributionWindows`), `BUSINESS_TIMEZONE` monthly bucketing with 6-month zero-fill, and INR-only pipeline summation (`excludedNonInrCount` disclosure).
  - Added unit tests (`server/tests/unit/p8-analytics.test.js`), 4-role Supertest API integration tests (`server/tests/integration/p8-analytics-api.test.js`), and `TEST_MONGODB_URI`-gated real-DB tests (`server/tests/integration/p8-db-integration.test.js`).
- **Verification:** `npm run test:server` (**174 passed, 14 skipped** across 28 files; `p8-analytics.test.js` 9/9 passed; `p8-analytics-api.test.js` 5/5 passed), `npm run lint` (0 errors), `npm run format:check` (passed).

### [2026-12-15] Tasks P8-04 & P8-05: Frontend Analytics Dashboard, Regression & Verification

- **Status:** Implemented & Verified with Known Limitations (`TEST_MONGODB_URI` unavailable in environment)
- **Summary:**
  - **P8-04 Frontend Dashboard:** Installed `recharts` in `client`, created `client/src/modules/dashboard/analytics.service.js` and lazy-loaded `client/src/modules/dashboard/DashboardCharts.jsx`, and updated `DashboardPage.jsx` + `client/src/styles/globals.css` with 8 RBAC-gated KPI cards, 6 Recharts visualizations, INR-only pipeline disclosure, date-range `Apply`/`Reset`, independent `LoadingState`/`ErrorState` with retry, `AbortController` cancellation, and responsive light/dark CSS token support.
  - **Bundle & Lazy-Loading Review:** `npm run build:client` emitted `DashboardCharts` as a standalone lazy chunk (`524.97 kB` uncompressed / `145.34 kB` gzip), ensuring Recharts is not loaded on `/login` or non-dashboard routes.
  - **Archived-Company Attribution Regression (`P7-03`):** Added regression test in `server/tests/integration/p7-03-campaign-analytics-api.test.js` verifying soft-archived companies are excluded from `activeAssociatedCompanyCount` and `targetedContactCount` while historical `ANA-02` attribution (`enquiriesCount`, `eligibleLeadsCreated`, `convertedLeads`, `conversionRate`) remains intact across multiple campaigns and periods.
  - **Playwright Browser Verification:** Added `e2e/p8-dashboard.spec.js` (with mocked `/api/v1/auth/me` and `/api/v1/analytics/*` responses) verifying all 4 roles, independent error/retry, date validation, light/dark themes, zero console/page errors, and zero horizontal overflow at `1280x800`, `768x1024`, and `390x844` (`8/8` tests in `e2e/dashboard.spec.js` + `e2e/p8-dashboard.spec.js` passed).
- **Real MongoDB & Explain-Plan Status (`NOT VERIFIED`):** `TEST_MONGODB_URI` and local `mongod`/`docker` are not available in this environment, so `p8-db-integration.test.js` (and live explain-plan telemetry for the 5 primary aggregation paths) remains `NOT VERIFIED` until an isolated `TEST_MONGODB_URI` is provided.

## Stabilization Batch 1: Public Tracking Security, Lead Deduplication & Scoring Recovery

### [2026-12-15] Batch 1 Implementation (`ISS-01`, `ISS-02`, `ISS-03`)

- **Status:** Implemented (Unit & Mocked API verified; Real MongoDB replica-set tests `NOT VERIFIED` pending `TEST_MONGODB_URI`)
- **Summary:**
  - **Environment & Proxy (`env.js`, `app.js`, `server.js`):** Added `TRUST_PROXY` (rejects `"true"`, defaults `false` locally/test), `TRACKING_SITE_KEY`, `TURNSTILE_*`, `ENQUIRY_IP_RATE_LIMIT_*`, `ENQUIRY_PAYLOAD_HMAC_*`, `RATE_LIMIT_HMAC_SECRET`, production startup fail-fast validation, and `assertReplicaSetForProduction()` (`hello` command check). Production disables standalone non-transactional fallbacks.
  - **Public Tracking Security & Minimal Response (`trackingSecurity.js`, `rateLimiter.js`, `tracking.routes.js`, `tracking.controller.js`, `tracking.service.js`):** Enforced strict `Origin`/`Referer` (`requireTrackingOrigin`), `X-MarketPulse-Site-Key` (`verifyTrackingSiteKey`), configurable IP rate limiting before `siteverify` (`enquiryIpRateLimiter`), versioned HMAC-SHA256 `payloadHash` retry check (`resolveCompletedEnquiryRetry`), Cloudflare Turnstile verification (`verifyTurnstileToken` with `idempotency_key`, `hostname`, `action`, fail-closed `403`/`503`), bounded HMAC email telemetry, and minimal public responses (`{ eventId, accepted: true, duplicate }`).
  - **Open-Lead Deduplication & Migration (`lead.model.js`, `lead.service.js`, `migrateOpenLeadPartialIndex.js`):** Added open non-archived partial unique index `{ companyId: 1, contactId: 1 }`, pre-flight duplicate check script (aborts safely without auto-merging if duplicates exist), enquiry open-Lead reuse/`E11000` fallback, and `409 OPEN_LEAD_ALREADY_EXISTS` on `Lost -> Contacted` reopen conflict.
  - **Scoring Cooldown Ownership & Durable Sweeper (`contact.model.js`, `company.model.js`, `activity.model.js`, `scoring.service.js`):** Added rolling 24h `Contact` cooldown ownership (`lastEnquiryScoredAt`, `lastEnquiryScoredEventId`, 30s standalone fenced lease, `Activity.cooldownClaimState`), monotonic `Company.scoringGeneration`/`scoringDirty` + `Activity.scoringGenerationPending`, and `reconcilePendingAndDriftedScoring` startup/periodic sweeper.
  - **Demo Website (`demo-website/src/`):** Updated `trackingApi.js`, `tracker.js`, and `Contact.jsx` with `X-MarketPulse-Site-Key` and Turnstile widget (`VITE_TURNSTILE_SITE_KEY`, `action: "enquiry_submit"`).
