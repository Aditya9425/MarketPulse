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
