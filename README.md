# MarketPulse

**Tagline:** Build. Analyze. Prioritize. Convert.  
**Product Vision:** Transform customer engagement data into actionable sales intelligence.

MarketPulse is a B2B sales and marketing intelligence platform built around a jewellery ERP business scenario. V1 tracks visitor engagement on one designated jewellery ERP demonstration website and converts those interactions into deterministic buying-intent scores, CRM workflows, campaign targeting, analytics, and real-time notifications.

---

## Problem Statement

Businesses selling ERP software to jewellery manufacturers, wholesalers, and retailers face fragmented prospect data, no systematic buying-intent measurement, disconnected sales and marketing workflows, and poor follow-up visibility. MarketPulse centralizes company, contact, lead, activity, campaign, task, and notification workflows into one platform.

## Product Objectives

1. Identify which target companies to pursue.
2. Measure buying intent from website engagement on the designated jewellery ERP demo website.
3. Prioritize high-intent opportunities for sales teams.

## V1 Functional Modules (Frozen Scope)

1. Authentication and User Management (RBAC: Admin, Sales Manager, Sales Representative, Marketing Manager)
2. Company and Account Management
3. Contact and Lead Management
4. Website Activity and Visitor Tracking (single jewellery ERP demo website)
5. Buying Intent Scoring Engine (deterministic backend rules, 0–100 scale)
6. Marketing Campaign Management
7. Analytics Dashboard (real MongoDB aggregation data)
8. Task Management and Real-Time Notifications (Socket.IO + persistent MongoDB records)

## Technology Stack

- **Frontend (`client/` & `demo-website/`):** React, Vite, JavaScript ES Modules, React Router, Axios, React Context API, Recharts, Lucide React, CSS3 (CSS custom properties for light/dark themes)
- **Backend (`server/`):** Node.js, Express.js, JavaScript ES Modules, Mongoose, MongoDB Atlas, Socket.IO, Zod, bcrypt, JWT (HTTP-only cookies), Helmet, CORS, express-rate-limit, cookie-parser, Pino
- **Testing & Quality:** Vitest, Supertest, React Testing Library, Playwright, ESLint, Prettier
- **Repository:** Monorepo with npm workspaces, Git, GitHub

## Architecture Overview

MarketPulse follows a **Modular Monolith** architecture with five major components:

- `client/` — MarketPulse React + Vite dashboard
- `demo-website/` — Jewellery ERP demonstration website (separate Vite + React app)
- `server/` — Express.js modular monolith backend (`Routes -> Middleware -> Controllers -> Services -> Models`)
- **MongoDB Atlas** — Persistent data store via Mongoose ODM
- **Socket.IO** — Authenticated real-time notification layer

## Database Overview

Implemented collections in MongoDB Atlas (`server/src/modules/*/*.model.js`): `Users`, `RefreshTokens`, `Invitations`, `AuditLogs`, `Companies`, `Contacts`, `Leads`, `Activities`, `Enquiries`, `Campaigns`, and `CampaignAccounts` (Option B soft-archival with `archivedAt` and partial unique active index `{ campaignId: 1, companyId: 1 }`).

Planned for Phases 8–9: `Tasks`, `Notifications`.

## Project Structure

```text
MarketPulse/
├── .github/workflows/       # GitHub Actions CI pipeline (ci.yml)
├── client/                  # MarketPulse React dashboard (scaffolded in P1-03)
│   ├── public/              # favicon.svg
│   ├── src/
│   │   ├── app/             # App.jsx, providers/ThemeProvider.jsx
│   │   ├── components/      # common/ (LoadingState, ErrorState, ThemeToggle)
│   │   ├── context/         # ThemeContext.js
│   │   ├── hooks/           # useAuth.js, useDebounce.js, usePermissions.js, useTheme.js
│   │   ├── layouts/         # AuthLayout.jsx, DashboardLayout.jsx
│   │   ├── modules/         # auth, audit, companies, contacts, leads, campaigns, dashboard, users
│   │   ├── services/        # api.js (centralized Axios client, CSRF, single-flight refresh, error normalization)
│   │   ├── styles/          # tokens.css, themes.css, globals.css, utilities.css
│   │   └── main.jsx         # Entry point
│   └── tests/               # Vitest + React Testing Library tests (10 files, 56 tests)
├── server/                  # Express modular monolith backend
│   ├── src/
│   │   ├── config/          # env.js (Zod), database.js, cookies.js, cors.js, logger.js (Pino)
│   │   ├── constants/       # activity.js, campaign.js, company.js, contact.js, lead.js, roles.js
│   │   ├── middleware/      # authenticate, authorize, csrf, errorHandler, notFound, rateLimiter, requestLogger, validate
│   │   ├── modules/         # activities, audit, auth, campaigns, companies, contacts, health, leads, scoring, tracking, users
│   │   ├── services/        # authorization/ (ownership.service.js, campaignScope.service.js)
│   │   ├── utils/           # ApiError, ApiResponse, asyncHandler, pagination, password, timezone, tokens
│   │   ├── app.js           # Express app setup (isolated from server startup)
│   │   └── server.js        # HTTP server, MongoDB connection, graceful shutdown
│   └── tests/               # Vitest + Supertest unit & integration tests (25 files)
├── demo-website/            # Jewellery ERP demo website (Phase 5: pages, consent, tracking SDK, theme toggle)
│   ├── public/              # favicon.svg, brochures/aurelia-erp-brochure.pdf
│   ├── src/
│   │   ├── components/      # ConsentBanner.jsx, DemoLayout.jsx, ThemeToggle.jsx
│   │   ├── hooks/           # useDemoTheme.js
│   │   ├── pages/           # Home.jsx, Product.jsx, Pricing.jsx, About.jsx, Contact.jsx
│   │   ├── services/        # trackingApi.js
│   │   ├── styles/          # globals.css (Light/Dark CSS tokens)
│   │   ├── tracking/        # Isolated tracking SDK (visitor, session, eventQueue, tracker)
│   │   ├── App.jsx          # BrowserRouter routes & route-view tracking
│   │   └── main.jsx         # Entry point
│   ├── tests/               # Vitest SDK, UI, and theme tests
│   └── vite.config.js       # Vite & Vitest configuration (port 5174, envDir: "..")
├── docs/                    # Project & engineering documentation
│   ├── INTERVIEW_PREPARATION.md
│   └── DEVELOPMENT_LOG.md
├── e2e/                     # Playwright E2E smoke tests (dashboard & demo-website)
├── .env.example             # Environment variable template
├── .gitignore               # Git ignore rules
├── .prettierrc              # Prettier formatting config
├── .prettierignore          # Prettier ignore rules
├── eslint.config.js         # ESLint flat configuration
├── package.json             # Root npm workspaces & scripts
├── playwright.config.js     # Playwright E2E configuration (Chromium, ports 5173 & 5174)
└── README.md                # Project entry point
```

## Setup and Installation

```bash
# Install dependencies from the repository root
npm install

# Copy environment template and configure values
cp .env.example .env
```

## Environment Variables

See `.env.example` for all required backend and public frontend (`VITE_*`) configuration keys. Never commit `.env` or secret values.

## Testing and Quality Checks

```bash
# Code quality & formatting
npm run lint
npm run format:check

# Security audit
npm audit

# Unit & integration tests
npm run test:server
npm run test:client
npm test --workspace=demo-website

# Production builds
npm run build:client
npm run build:demo

# Playwright E2E tests (requires Chromium: npx playwright install chromium)
npm run test:e2e
```

### Continuous Integration (GitHub Actions)

`.github/workflows/ci.yml` runs on pushes and pull requests to `main` with least-privilege permissions (`contents: read`) and `NODE_ENV=test` (no production secrets or MongoDB credentials):

1. `npm ci`
2. `npm run lint` and `npm run format:check`
3. `npm audit` (fails on any vulnerability)
4. `npm run test:server` and `npm run test:client`
5. `npm run build:client` and `npm run build:demo`
6. `npx playwright install --with-deps chromium` and `npm run test:e2e`
7. Uploads `playwright-report/` and `test-results/` artifacts on failure (`retention-days: 14`).

### Investigating Failed E2E Runs

1. Download the `playwright-report` artifact from the failed GitHub Actions run (or open `playwright-report/index.html` locally via `npx playwright show-report`).
2. Inspect failure screenshots and traces (`npx playwright show-trace test-results/<test>/trace.zip`).

## API & Database Documentation

- API contracts, database design, and RBAC details are maintained in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/openapi.yaml](docs/openapi.yaml), [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md), and [docs/SECURITY_AND_RBAC.md](docs/SECURITY_AND_RBAC.md).

## Deployment Information

- Planned hosting: Vercel (frontend & demo website), Render (Express backend), MongoDB Atlas (database).

## Development Roadmap & Progress

- **Phase 0:** Planning, Architecture, Documentation & Engineering Sign-off — **Completed**
- **Phase 1:** Foundation & Infrastructure Setup — **Completed** (`P1-01` through `P1-06` completed)
- **Phase 2:** Authentication & Authorization (RBAC, CSRF, Audit Logs, Password Reset) — **Completed** (`P2-01` through `P2-05` completed)
- **Phase 3:** Company Management — **Completed** (`P3-01` through `P3-05.3` completed)
- **Phase 4:** Contact & Lead Management — **Completed** (`P4-01` through `P4-06` completed)
- **Phase 5:** Website Activity Tracking & Demo Website — **Completed** (`P5-01` through `P5-06` completed; scoring deferred to Phase 6 via approved Phase 0 Scoring Addendum)
- **Phase 6:** Buying-Intent Scoring Engine (`SCORE-01`, Option A, Admin recalculation & bounded recovery) — **Completed**
- **Phase 7:** Marketing Campaign Management (`P7-01` & `P7-02` committed; `P7-03`, `P7-04.1`–`P7-04.4`, and `P7-05` Stages 1–3 implemented & tested locally — uncommitted)
- **Phases 8–10:** Standalone Analytics Dashboards, Tasks & Socket.IO Notifications, Release Verification — **Planned**

## Known Limitations

- **Unmatched / Ambiguous Enquiries:** Preserved safely in `Enquiries` (`companyId: null`); a manual review/conversion UI is deferred.
- **Real-DB MongoDB Integration Tests:** `TEST_MONGODB_URI` is required to run the 5 real-DB suites (`p2`, `p3`, `p6`, `p7-03`, `p7-04`, `p7-05`). Pre-existing `p3-db-integration.test.js` and `p6-db-integration.test.js` have test-isolation/immutable-cleanup failures against `/marketpulse_test` (non-Phase-7).
- **CI `npm audit`:** Fails under Mongoose 8 / MongoDB driver 6; controlled Mongoose 9 upgrade is deferred by project decision.
- **Deferred Modules:** Standalone Phase 8 analytics dashboards, Phase 9 Tasks/Reminders, and persistent Notifications/Socket.IO are not yet implemented.
