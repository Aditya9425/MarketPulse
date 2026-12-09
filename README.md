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

Primary collections (to be implemented in subsequent tasks): `Users`, `Companies`, `Contacts`, `Leads`, `Activities`, `Campaigns`, `CampaignAccounts`, `Tasks`, `Notifications`, `RefreshTokens`, and `AuditLogs`.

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
│   │   ├── hooks/           # useTheme.js
│   │   ├── services/        # api.js (centralized Axios client + error normalization)
│   │   ├── styles/          # tokens.css, themes.css, globals.css, utilities.css
│   │   └── main.jsx         # Entry point
│   └── tests/               # Vitest + React Testing Library tests
├── server/                  # Express modular monolith backend (scaffolded in P1-02)
│   ├── src/
│   │   ├── config/          # env.js (Zod), database.js, cors.js, logger.js (Pino)
│   │   ├── middleware/      # requestLogger.js, rateLimiter.js, notFound.js, errorHandler.js
│   │   ├── modules/health/  # GET /api/v1/health (routes, controller, service)
│   │   ├── utils/           # ApiError.js, ApiResponse.js, asyncHandler.js
│   │   ├── app.js           # Express app setup (isolated from server startup)
│   │   └── server.js        # HTTP server, MongoDB connection, graceful shutdown
│   └── tests/integration/   # Vitest + Supertest integration tests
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

- API contracts and database schemas will be maintained in `docs/API_DOCUMENTATION.md` and `docs/DATABASE_DESIGN.md` as modules are implemented.

## Deployment Information

- Planned hosting: Vercel (frontend & demo website), Render (Express backend), MongoDB Atlas (database).

## Development Roadmap & Progress

- **Phase 0:** Planning, Architecture, Documentation & Engineering Sign-off — **Completed**
- **Phase 1:** Foundation & Infrastructure Setup — **Completed** (`P1-01` through `P1-06` completed)
- **Phase 2:** Authentication & Authorization (RBAC, CSRF, Audit Logs, Password Reset) — **Completed** (`P2-01` through `P2-05` completed)
- **Phase 3:** Company Management — **Completed** (`P3-01` through `P3-05.3` completed)
- **Phase 4:** Contact & Lead Management — **Completed** (`P4-01` through `P4-06` completed)
- **Phase 5:** Website Activity Tracking & Demo Website — **Completed** (`P5-01` through `P5-06` completed; scoring deferred to Phase 6 via approved Phase 0 Scoring Addendum)
- **Phases 6–10:** Buying-Intent Scoring, Campaigns, Analytics, Tasks/Notifications, Release Verification — **Pending**

## Known Limitations

- **Phase 6 Scoring Deferred:** Under the approved Phase 0 Scoring Addendum, Phase 5 persists `Activities` with `pointsAwarded: 0` and `processingStatus: "pending_scoring"`, leaving `Company.intentScore` unchanged until Phase 6 implements the deterministic scoring engine.
- **Unmatched / Ambiguous Enquiries:** Preserved safely in `Enquiries` (`companyId: null`); a manual review/conversion UI is deferred.
- **Real-DB MongoDB Integration Tests:** `p2-db-integration.test.js` (3 tests) and `p3-db-integration.test.js` (1 test) are skipped locally when `TEST_MONGODB_URI` is unset, and Phase 5 transaction/index recovery tests currently run against mocked Mongoose models rather than a live replica-set `mongod`.
- **Deferred Modules:** Marketing Manager positive campaign-scoped tests, Tasks/Reminders, and Notifications/Socket.IO are deferred to Phases 7–9 per the approved roadmap.
