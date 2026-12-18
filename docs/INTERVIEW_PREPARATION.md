# MarketPulse — Interview Preparation Document

This document is cumulative and updated after every completed development task. Existing entries must not be deleted or replaced.

---

## Task P1-01: Git Initialization & Root Monorepo Workspace Foundation

**Completion Date:** 2026-12-03

### 1. Task Name and Completion Date

- **Task:** `P1-01` — Initialize Git repository, root npm workspaces configuration, ESLint/Prettier tooling, `.gitignore`, `.env.example`, and baseline documentation.
- **Date:** 2026-12-03

### 2. Problem Being Solved

Before writing backend, frontend, or demo-website code, the project needs a unified, reproducible monorepo root with consistent code-style enforcement, secret-leakage protection, environment configuration templates, and version control.

### 3. Why the Implementation Was Needed

Without a shared monorepo root and tooling baseline:

- Developers or AI agents could introduce inconsistent module systems (CommonJS vs. ES Modules) or formatting styles.
- `.env` files, `node_modules/`, or build artifacts could be accidentally committed to Git.
- Dependency management across `client/`, `server/`, and `demo-website/` would lack workspace coordination.

### 4. Technical Concepts Involved

- **Monorepo with npm workspaces:** Manages multiple independent packages (`client`, `server`, `demo-website`) inside one repository with a single lockfile (`package-lock.json`) and hoisted shared dependencies.
- **ECMAScript Modules (ESM):** `"type": "module"` in `package.json` enforces standard `import`/`export` syntax across Node.js and browser workspaces.
- **ESLint Flat Config (`eslint.config.js`):** Modern ESLint v9 configuration format using pure JavaScript exports instead of legacy `.eslintrc.*` files.
- **Prettier:** Opinionated code formatter ensuring deterministic formatting across contributors.
- **Secret Hygiene:** `.gitignore` excludes `.env*` while `.env.example` documents required keys without values.

### 5. Technologies and Libraries Used

- **Git (`2.54.0`)** — Version control initialized on `main` branch.
- **npm workspaces (`npm 11.17.0`, `Node.js v26.5.1`)** — Workspace orchestration.
- **ESLint (`^9.22.0`) + `@eslint/js` + `globals`** — Static linting for ES Modules in Node and Browser environments.
- **Prettier (`^3.5.3`)** — Formatting checks and auto-formatting.

### 6. Architecture and Data Flow

At the root level, `package.json` acts as the orchestrator for workspace scripts (`lint`, `format:check`, and later `test` / `build`) without merging `client/`, `server/`, and `demo-website/` into a single runtime. Each application retains its own `package.json` and runtime boundary.

### 7. Implementation Explanation

- Initialized Git on `main`.
- Created `.gitignore` ignoring `node_modules/`, `.env`, `.env.local`, `.env.*.local`, `dist/`, `build/`, `coverage/`, `playwright-report/`, `test-results/`, logs, and OS/editor files.
- Created root `package.json` with `"type": "module"`, `"private": true`, `"workspaces": ["client", "server", "demo-website"]`, and root `lint` / `format` scripts.
- Configured `eslint.config.js` (flat config) with `no-unused-vars`, `eqeqeq`, `prefer-const`, `no-var`, and `no-console` (warn) rules.
- Configured `.prettierrc` and `.prettierignore` (excluding `*.pdf` and build/dependency directories).
- Created `.env.example` matching TDD Section 24 for backend and `VITE_*` frontend variables.
- Created `README.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/DEVELOPMENT_LOG.md`.

### 8. Important Code and Design Decisions

- **ESLint 9 Flat Config:** Chose `eslint.config.js` over `.eslintrc.json` because ESLint v9 deprecates `.eslintrc` and the TDD explicitly specifies `eslint.config.js`.
- **No Premature App Dependencies:** Avoided installing Express, React, or Mongoose at the root; those belong in `server/package.json` and `client/package.json` in tasks `P1-02` and `P1-03`.

### 9. Alternative Approaches and Trade-offs

- **Polyrepo vs. Monorepo:** A polyrepo would isolate Git histories but complicate coordinated API/frontend changes and shared linting/CI. A monorepo with npm workspaces keeps deployment boundaries separate while simplifying local development.
- **Turborepo / Nx vs. npm workspaces:** External monorepo runners add configuration and dependencies not in the frozen stack. Built-in npm workspaces satisfy all V1 requirements with zero extra tooling.

### 10. Testing and Debugging Process

- Verified `npm install` succeeds cleanly and generates `package-lock.json`.
- Verified `npm run lint` passes with zero errors or warnings on `eslint.config.js`.
- Verified `npm run format:check` passes across all root and documentation files.
- Verified `git status` shows no ignored files (`.DS_Store`, `node_modules/`, etc.) tracked.

### 11. Possible Technical Interview Questions

1. Why use a monorepo with npm workspaces instead of separate repositories for frontend, backend, and demo website?
2. What is the difference between ESLint and Prettier, and why use both?
3. Why does `"type": "module"` matter in Node.js `package.json`?
4. Why is `.env.example` committed while `.env` is ignored?
5. How does a Modular Monolith differ from Microservices in this repository layout?

### 12. Detailed Answers

1. **Monorepo with npm workspaces:** Keeps all three apps (`client`, `server`, `demo-website`) and `docs/` versioned together, enabling atomic PRs across frontend/backend contracts, a single `package-lock.json`, and shared lint/CI configuration without merging runtimes.
2. **ESLint vs. Prettier:** ESLint performs static code analysis to catch bugs and enforce code-quality rules (`eqeqeq`, `no-unused-vars`). Prettier strictly handles code formatting (indentation, quotes, line width) so style debates are eliminated.
3. **`"type": "module"`:** Tells Node.js to treat `.js` files as ES Modules (`import`/`export`) rather than CommonJS (`require`/`module.exports`), keeping module syntax consistent between backend and frontend.
4. **`.env` vs. `.env.example`:** `.env` holds actual secrets (`MONGODB_URI`, `JWT_ACCESS_SECRET`) and must never be committed to version control. `.env.example` documents required variable names and safe local defaults so developers can bootstrap their environment safely.
5. **Modular Monolith vs. Microservices:** In MarketPulse, `server/` is a single Express process organized into strict domain modules (`auth`, `companies`, `leads`, etc.), avoiding distributed-system overhead (service discovery, network latency, distributed transactions) while preserving clean module boundaries.

### 13. Follow-up Questions

- How would you prevent developers from accidentally committing secrets even if `.gitignore` is misconfigured? (Answer: pre-commit hooks / secret scanning in GitHub CI.)
- What happens if `client/` and `server/` need different versions of a dependency in npm workspaces? (Answer: npm workspaces nests conflicting versions inside the specific workspace's `node_modules/` while hoisting compatible versions to the root.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Putting `"workspaces"` in `package.json` without `.prettierignore` excluding `package-lock.json` or `node_modules/`, causing `prettier --check .` to fail or hang.
- **Mistake:** Placing backend secrets in `VITE_*` variables—Vite bundles `VITE_*` variables into public client JS, exposing them to any browser user.

### 15. Lessons Learned

- Establishing linting, formatting, `.gitignore`, and `.env.example` before writing any application code prevents technical debt and secret-exposure risks from day one.

---

## Task P1-02: Backend (`server/`) Foundation & Health Check

**Completion Date:** 2026-12-03

### 1. Task Name and Completion Date

- **Task:** `P1-02` — Scaffold `server/` Express modular monolith foundation, Zod environment validation, Mongoose connection/health verification, Pino logging, error/not-found middleware, `GET /api/v1/health`, and Vitest + Supertest integration tests.
- **Date:** 2026-12-03

### 2. Problem Being Solved

Before implementing domain modules (Auth, Companies, Leads, Tracking), the backend needs a secure, testable, standardized Express + Mongoose foundation with strict environment validation, structured logging, consistent API response/error envelopes, and a real database-verifying health check.

### 3. Why the Implementation Was Needed

- Separating `app.js` (Express configuration) from `server.js` (DB connection + `http.Server.listen`) allows Supertest to test HTTP routes without binding a live production port or requiring production credentials.
- Centralized error handling and `ApiResponse` / `ApiError` guarantee every endpoint adheres to the TDD response contract and never leaks stack traces in production.
- Verifying MongoDB connectivity via `readyState === 1` and `db.admin().ping()` prevents false-positive health checks.

### 4. Technical Concepts Involved

- **App vs. Server Separation:** `createApp()` builds the Express middleware/routing pipeline; `server.js` handles `connectDatabase()`, port binding, and `SIGINT`/`SIGTERM` graceful shutdown.
- **Zod Startup Validation (`env.js`):** Fails fast on invalid `PORT`, `NODE_ENV`, or `MONGODB_URI` while permitting `NODE_ENV=test` to run without production database credentials.
- **Pino Structured Logging & Redaction:** Outputs JSON logs with `requestId` correlation (`X-Request-Id`) and redacts `authorization`, `cookie`, `password`, `token`, and `secret` fields.
- **Live DB Health Probe:** `checkDatabaseHealth()` checks both Mongoose `readyState` and `connection.db.admin().ping()`.

### 5. Technologies and Libraries Used

- `express` (`^5.1.0`), `mongoose` (`^8.13.2`), `zod` (`^3.24.2`), `pino` (`^9.6.0`), `helmet` (`^8.1.0`), `cors` (`^2.8.5`), `cookie-parser` (`^1.4.7`), `express-rate-limit` (`^7.5.0`), `vitest` (`^3.1.1`), `supertest` (`^7.1.0`).

### 6. Architecture and Data Flow

`HTTP Request -> Helmet -> CORS Allowlist -> JSON Body Parser (100kb limit) -> Cookie Parser -> Request Logger (requestId) -> Rate Limiter (/api/v1) -> Health Route -> Health Controller -> Health Service -> checkDatabaseHealth() -> ApiResponse / Error Envelope`

### 7. Implementation Explanation

- `server/src/config/env.js`: Exports `validateEnv(rawEnv)` and `env`.
- `server/src/config/logger.js`: Configures Pino with sensitive-field redaction and `silent` default in `test` mode.
- `server/src/config/cors.js`: Restricts browser origins to `CLIENT_URL` and `DEMO_WEBSITE_URL` with `credentials: true`.
- `server/src/config/database.js`: Exports `connectDatabase`, `disconnectDatabase`, and `checkDatabaseHealth`.
- `server/src/middleware/`: Implements `requestLogger.js`, `rateLimiter.js`, `notFound.js`, and `errorHandler.js` (handling `ApiError`, `ZodError`, malformed JSON `SyntaxError`, and unexpected 500s).
- `server/src/modules/health/`: Implements `GET /api/v1/health` returning `200` (`success: true`) when DB ping succeeds and `503` (`SERVICE_UNAVAILABLE`) when DB is disconnected.

### 8. Important Code and Design Decisions

- **Dependency-Injectable `checkDatabaseHealth(connection)`:** Accepts an optional connection object (defaulting to `mongoose.connection`) so unit/integration tests can verify `readyState` and `admin().ping()` failure modes cleanly without mutating non-configurable Mongoose getters.
- **503 Standard Error Envelope on Unhealthy DB:** Uses the TDD error envelope (`success: false`, `error: { code: "SERVICE_UNAVAILABLE", ... }`, `requestId`) rather than returning `200` when the database is unreachable.

### 9. Alternative Approaches and Trade-offs

- **Checking `readyState` alone vs. `admin().ping()`:** `readyState` can remain `1` briefly during network partitions; `admin().ping()` adds a lightweight round-trip but accurately reflects live database health.

### 10. Testing and Debugging Process

- Executed `npm test --workspace=server` (16/16 tests passed): verified `GET /api/v1/health` (200 & 503), `checkDatabaseHealth` (disconnected, connected+ping, ping failure), `connectDatabase` missing URI/connection failure, 404 not-found, 400 malformed JSON, `ApiError`/`ZodError`/500 redaction, and Zod env validation.

### 11. Possible Technical Interview Questions

1. Why separate `app.js` from `server.js` in Express?
2. Why is `mongoose.connection.readyState === 1` alone insufficient for a health check?
3. How does `errorHandler` prevent sensitive data leaks in production?
4. How does `asyncHandler` work in Express?
5. Why validate environment variables at startup with Zod?

### 12. Detailed Answers

1. Separating `app.js` from `server.js` lets integration tests import the Express app with Supertest without opening a listening socket or connecting to a live database.
2. `readyState` is an in-memory state flag that may lag behind actual network/Atlas availability; executing `admin().ping()` verifies real round-trip connectivity.
3. In `production`, `errorHandler` omits `err.stack` from logs/responses and returns a generic `"An unexpected internal error occurred"` message for non-operational 500 errors.
4. `asyncHandler` wraps async route handlers in `Promise.resolve(fn(req, res, next)).catch(next)` so rejected promises are forwarded to `errorHandler` instead of causing unhandled rejections.
5. Startup Zod validation fails fast with clear configuration errors before the server accepts traffic, preventing runtime crashes from missing `MONGODB_URI` or invalid ports.

### 13. Follow-up Questions

- How would you separate liveness (`/health/live`) and readiness (`/health/ready`) probes if deployed to Kubernetes or Render?

### 14. Edge Cases and Common Mistakes

- **Mistake:** Mutating `mongoose.connection.readyState` in tests—it is a non-configurable getter in Mongoose 8; dependency injection on `checkDatabaseHealth` avoids brittle mocks.
- **Mistake:** Calling `app.use(notFound)` before routes—`notFound` and `errorHandler` must be registered _after_ all routes, with `errorHandler` last (4 arguments).

### 15. Lessons Learned

- Designing health checks, error envelopes, and env validation upfront keeps every future module consistent and testable.

---

## Task P1-03: Frontend (`client/`) Foundation & Theme System

**Completion Date:** 2026-12-04

### 1. Task Name and Completion Date

- **Task:** `P1-03` — Scaffold `client/` React + Vite ESM dashboard workspace, CSS variable design tokens, light/dark theme system with `ThemeProvider` persistence, centralized Axios client with error normalization, accessible loading/error state components, and Vitest + React Testing Library tests.
- **Date:** 2026-12-04

### 2. Problem Being Solved

The MarketPulse dashboard needs a clean, accessible, theme-capable frontend foundation and centralized API client before implementing authentication, routing, and CRM/analytics modules.

### 3. Why the Implementation Was Needed

- Defining CSS custom properties (`tokens.css` & `themes.css`) upfront prevents hardcoded colors and ensures consistent light/dark theme switching.
- Centralizing Axios (`withCredentials: true`, `VITE_API_URL`, response error normalization) avoids duplicating HTTP/cookie configuration across future feature modules.

### 4. Technical Concepts Involved

- **CSS Custom Properties & `[data-theme="dark"]`:** Runtime theme switching without CSS-in-JS or external UI frameworks.
- **React Context (`ThemeContext`) & Persistence:** Syncs theme state to `document.documentElement` (`data-theme`) and `localStorage` (`marketpulse-theme`).
- **Axios Response Interceptor:** Normalizes backend error envelopes, network errors, and timeouts into a consistent `{ status, code, message, details, requestId }` shape.

### 5. Technologies and Libraries Used

- `react` (`^19.1.0`), `react-dom` (`^19.1.0`), `axios` (`^1.8.4`), `lucide-react` (`^0.487.0`), `vite` (`^6.3.2`), `@vitejs/plugin-react` (`^4.4.1`), `vitest` (`^3.1.1`), `@testing-library/react` (`^16.3.0`), `@testing-library/jest-dom` (`^6.6.3`), `@testing-library/user-event` (`^14.6.1`), `jsdom` (`^26.1.0`).

### 6. Architecture and Data Flow

`main.jsx` (loads CSS tokens/themes/globals) -> `App.jsx` -> `ThemeProvider` (reads `localStorage` / `prefers-color-scheme`, sets `data-theme`) -> UI components (`ThemeToggle`, `LoadingState`, `ErrorState`). API calls flow through `services/api.js` (`withCredentials: true`) with normalized error rejection.

### 7. Implementation Explanation

- Created `client/src/styles/tokens.css`, `themes.css` (exact TDD light/dark hex values), `globals.css` (responsive shell, `:focus-visible`, button/card styles), and `utilities.css`.
- Created `ThemeContext.js`, `ThemeProvider.jsx`, `useTheme.js`, and `ThemeToggle.jsx`.
- Created `services/api.js` with `normalizeApiError` and response interceptor.
- Created accessible `LoadingState.jsx` (`role="status"`) and `ErrorState.jsx` (`role="alert"` + optional retry button).

### 8. Important Code and Design Decisions

- **No Tailwind / External UI Kits:** Strictly followed TDD Section 5 using pure CSS3 + CSS custom properties.
- **Node 26 `localStorage` Test Setup:** Added an in-memory `Storage` polyfill in `client/tests/setup.js` when Node 26's experimental `localStorage` lacks `--localstorage-file` in `jsdom`.

### 9. Alternative Approaches and Trade-offs

- **CSS variables vs. CSS-in-JS:** CSS variables have zero runtime overhead, work natively with Vite bundling, and match the frozen stack.

### 10. Testing and Debugging Process

- Ran `npm test --workspace=client` (8/8 tests passed across `ThemeProvider.test.jsx` and `api.test.js`).
- Ran `npm run build --workspace=client` (`vite build` succeeded, outputting `dist/`).
- Ran `npm run lint` and `npm run format:check` (both exited `0`).

### 11. Possible Technical Interview Questions

1. Why use CSS custom properties (`[data-theme="dark"]`) instead of toggling stylesheets?
2. Why set `withCredentials: true` on the centralized Axios instance?
3. How do you test `localStorage`-backed React Context providers reliably in Vitest + jsdom?

### 12. Detailed Answers

1. CSS custom properties let the browser swap palette values instantaneously via a single `data-theme` attribute change on `<html>` without reloading stylesheets or re-rendering the React tree for styling.
2. MarketPulse uses HTTP-only cookies for JWT access/refresh tokens; browsers only send and accept cross-origin cookies when `withCredentials: true` is enabled alongside matching server CORS `credentials: true`.
3. Provide a deterministic `Storage` mock/cleanup in `setup.js` (`afterEach` clears storage and resets `data-theme`) so tests remain isolated and independent of Node's experimental `--localstorage-file` flag.

### 13. Follow-up Questions

- How will `api.js` interceptors handle `401` token refresh rotation in Phase 2 without triggering infinite refresh loops?

### 14. Edge Cases and Common Mistakes

- **Mistake:** Putting server secrets in `VITE_*` variables—only public URLs (`VITE_API_URL`, `VITE_SOCKET_URL`) belong in Vite client env vars.
- **Mistake:** Failing to wrap `localStorage` calls in `try/catch`—private browsing or restricted iframes can throw `SecurityError`.

### 15. Lessons Learned

- Verifying production builds (`vite build`) alongside unit tests catches bundling/import issues early.

---

## Task P1-04: Demo Website (`demo-website/`) Foundation

**Completion Date:** 2026-12-04

### 1. Task Name and Completion Date

- **Task:** `P1-04` — Scaffold `@marketpulse/demo-website` React + Vite ESM workspace, initial jewellery ERP demonstration shell, and isolated `src/tracking/` placeholder.
- **Date:** 2026-12-04

### 2. Problem Being Solved

MarketPulse V1 tracks visitor engagement on one designated jewellery ERP website, which must live in a separate application workspace from the MarketPulse dashboard and keep its tracking logic decoupled from presentation components.

### 3. Why the Implementation Was Needed

Establishing `demo-website/` as its own npm workspace (running on port `5174`, matching `DEMO_WEBSITE_URL` in `.env.example`) completes the three-app monorepo layout (`client/`, `server/`, `demo-website/`) before CI/E2E setup (`P1-05`) and Phase 5 tracking implementation.

### 4. Technical Concepts Involved

- **Workspace Isolation:** Separate Vite + React runtime with independent `index.html`, `vite.config.js`, and `package.json`.
- **Tracking Decoupling:** `src/tracking/tracker.js` has zero imports from UI components and is not imported by UI presentation components in Phase 1.

### 5. Technologies and Libraries Used

- `react` (`^19.1.0`), `react-dom` (`^19.1.0`), `vite` (`^6.3.2`), `@vitejs/plugin-react` (`^4.4.1`) — all deduplicated with `@marketpulse/client`.

### 6. Architecture and Data Flow

`demo-website/index.html` -> `src/main.jsx` -> `src/App.jsx` (presentation shell). `src/tracking/tracker.js` remains an isolated placeholder until Phase 5.

### 7. Implementation Explanation

- Created `demo-website/package.json` (`@marketpulse/demo-website`), `vite.config.js` (port `5174`), `index.html`, `public/favicon.svg`, `src/styles/globals.css`, `src/App.jsx`, `src/main.jsx`, and `src/tracking/tracker.js` (`initTrackingPlaceholder`).

### 8. Important Code and Design Decisions

- Kept `demo-website` minimal (no fake ERP catalog, no visitor IDs, no backend calls) to strictly respect V1 Phase 1 scope boundaries.

### 9. Alternative Approaches and Trade-offs

- **Separate workspace vs. route inside `client/`:** Keeping `demo-website/` as a separate Vite app mirrors real-world cross-origin tracking and independent deployment (Vercel).

### 10. Testing and Debugging Process

- Verified `npm run build --workspace=demo-website` (`vite build` succeeded in 234ms).
- Verified `npm run lint`, `npm run format:check`, and `npm ls --workspaces --depth=0`.

### 11. Possible Technical Interview Questions

1. Why keep the demo website's `src/tracking/` module independent of React UI components?
2. Why run `demo-website` on a separate origin (`localhost:5174`) from `client` (`localhost:5173`)?

### 12. Detailed Answers

1. Decoupling tracking from presentation ensures UI refactors do not break event capture, and tracking logic (visitor ID, session, retry queue) can be tested independently.
2. Separate origins exercise the exact CORS allowlist (`CLIENT_URL`, `DEMO_WEBSITE_URL`) and tracking security boundaries required in production.

### 13. Follow-up Questions

- How will `demo-website` handle tracking consent before activating non-essential tracking in Phase 5?

### 14. Edge Cases and Common Mistakes

- **Mistake:** Importing `client/` utilities or sharing `localStorage` assumptions with `demo-website/`—they are distinct applications on distinct origins.

### 15. Lessons Learned

- Aligning React and Vite versions across `client/` and `demo-website/` avoids duplicate packages in `package-lock.json`.

---

## Task P1-04.1: Dependency Security Remediation (`zod` & `vitest`)

**Completion Date:** 2026-12-04

### 1. Task Name and Completion Date

- **Task:** `P1-04.1` — Remediate the 4 `npm audit` vulnerabilities (`zod`, `vitest`, `tinypool`, `@vitest/mocker`) using the smallest safe compatible upgrades without `npm audit fix --force` or unnecessary Vite/React upgrades.
- **Date:** 2026-12-04

### 2. Problem Being Solved

`npm audit` reported 4 vulnerabilities (2 critical in `vitest`/`tinypool`, 1 high in `zod`, 1 moderate in `@vitest/mocker`).

### 3. Why the Implementation Was Needed

Production validation (`zod`) had a high-severity memory exhaustion advisory (`GHSA-mrhx-c7xc-m3w5`), and the test runner (`vitest@3.2.7`) pulled in vulnerable `tinypool` and `@vitest/mocker` versions.

### 4. Technical Concepts Involved

- **SemVer-Major Migration Analysis:** Checking `peerDependencies` (`vitest@4.1.12` supports `vite@^6.0.0`, preserving `vite@6.4.6`) rather than jumping to `vitest@5.1.2`.
- **Zod v4 Issue API:** Replacing `z.ZodIssueCode.custom` with `"custom"` in `superRefine` while preserving `ZodError` and `.issues` contract in `errorHandler.js`.

### 5. Technologies and Libraries Used

- `zod`: `3.25.76` -> `4.6.7` (`server/package.json`)
- `vitest`: `3.2.7` -> `4.1.12` (`server/package.json`, `client/package.json`)

### 6. Architecture and Data Flow

No architectural or API envelope changes; `errorHandler.js` continues to format `ZodError` into `400 VALIDATION_ERROR`.

### 7. Implementation Explanation

- Updated `zod` to `^4.6.7` in `server/package.json` and `vitest` to `^4.1.12` in both `server/package.json` and `client/package.json`.
- Updated `server/src/config/env.js` to use `code: "custom"` in `superRefine`.

### 8. Important Code and Design Decisions

- Chose `vitest@4.1.12` (minimum patched version compatible with `vite@6.4.6` and `Node >= 20`) instead of `vitest@5.x`, avoiding unnecessary Vite/Node major bumps.

### 9. Alternative Approaches and Trade-offs

- Using `npm audit fix --force` would have jumped `vitest` to `5.1.2`; manual version targeting kept `vite@6.4.6` and `react@19.3.1` intact.

### 10. Testing and Debugging Process

- `npm audit`: 0 vulnerabilities (down from 4).
- `npm test --workspace=server`: 16/16 passed.
- `npm test --workspace=client`: 8/8 passed.
- `npm run build --workspace=client` & `demo-website`, `npm run lint`, `npm run format:check`: all passed.

### 11. Possible Technical Interview Questions

1. Why check `peerDependencies` before upgrading a dev tool like Vitest?
2. How did you verify Zod v4 did not break the API error contract?

### 12. Detailed Answers

1. Checking `peerDependencies` ensures `vitest@4.1.12` remains compatible with `vite@6.4.6` and `Node >= 20`, avoiding cascading upgrades.
2. Re-ran the `ZodError` integration test in `server/tests/integration/health.test.js` and all 4 `validateEnv` edge-case tests, confirming `400 VALIDATION_ERROR` and `details` output remained identical.

### 13. Follow-up Questions

- How should CI enforce ongoing dependency vulnerability checks? (e.g., `npm audit --audit-level=high` in GitHub Actions.)

### 14. Edge Cases and Common Mistakes

- Upgrading `vitest` in only one workspace causes duplicate/conflicting versions in `package-lock.json`.

### 15. Lessons Learned

- Inspecting `npm view <pkg> peerDependencies` and `dependencies` identifies the smallest safe patched release without `--force`.

---

## Task P1-05: CI Pipeline & Playwright E2E Foundation

**Completion Date:** 2026-12-04

### 1. Task Name and Completion Date

- **Task:** `P1-05` — Configure root workspace scripts, Playwright E2E test harness (Chromium, `client` + `demo-website`), and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- **Date:** 2026-12-04

### 2. Problem Being Solved

Before starting Phase 2 feature development, the monorepo needs automated CI verification and browser-level E2E smoke tests so regressions in linting, formatting, security, unit/integration tests, builds, or UI rendering are caught automatically.

### 3. Why the Implementation Was Needed

Manual checks do not scale across three workspaces (`client`, `server`, `demo-website`). An automated CI pipeline with Playwright E2E verification enforces the TDD and Engineering Sign-off quality gates on every push and PR.

### 4. Technical Concepts Involved

- **Playwright `webServer` Orchestration:** Starts `client` (`localhost:5173`) and `demo-website` (`localhost:5174`) automatically for deterministic E2E smoke tests without requiring backend/MongoDB.
- **Least-Privilege GitHub Actions (`permissions: contents: read`):** Minimizes token scope and runs tests under `NODE_ENV=test` with zero production credentials.
- **Diagnostic Artifacts on Failure:** Uploads `playwright-report/` and `test-results/` (screenshots, traces) when E2E tests fail.

### 5. Technologies and Libraries Used

- `@playwright/test` (`devDependency` at root) + Chromium
- GitHub Actions (`actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-artifact@v4`)

### 6. Architecture and Data Flow

`Push/PR to main` -> `ci.yml` (`npm ci` -> `lint` -> `format:check` -> `npm audit` -> `test:server` -> `test:client` -> `build:client` -> `build:demo` -> `playwright install chromium` -> `test:e2e` -> artifact upload on failure).

### 7. Implementation Explanation

- Added `test:server`, `test:client`, `build:client`, `build:demo`, and `test:e2e` scripts to root `package.json`.
- Created `playwright.config.js` with Chromium project, HTML/list reporters, trace/screenshot-on-failure, and `webServer` entries for `5173` and `5174`.
- Created `e2e/dashboard.spec.js` (loads shell, toggles theme, verifies `localStorage` persistence across reload, asserts zero uncaught errors) and `e2e/demo-website.spec.js` (loads shell, verifies header/heading/footer, asserts zero uncaught errors).
- Created `.github/workflows/ci.yml` and updated documentation.

### 8. Important Code and Design Decisions

- **Frontend-Only E2E Smoke Baseline:** Backend is intentionally excluded from `webServer` in Phase 1 because no auth/DB-backed UI exists yet; full-stack E2E tests will be added as Phase 2+ modules ship.
- **Zero-Vulnerability `npm audit` Gate:** Runs `npm audit` (all severities) so any new high/critical/moderate advisory fails CI immediately.

### 9. Alternative Approaches and Trade-offs

- **Running Chromium only vs. all 3 browsers in P1-05:** Starting with Chromium keeps CI fast and deterministic; Firefox and WebKit can be added to `projects` in `playwright.config.js` as release verification expands.

### 10. Testing and Debugging Process

- Executed the full local CI sequence: `npm run lint`, `npm run format:check`, `npm audit`, `npm run test:server`, `npm run test:client`, `npm run build:client`, `npm run build:demo`, and `npm run test:e2e` (3/3 Playwright tests passed).

### 11. Possible Technical Interview Questions

1. Why use `reuseExistingServer: !process.env.CI` in `playwright.config.js`?
2. Why set `permissions: contents: read` in `.github/workflows/ci.yml`?
3. Why avoid `waitForTimeout` in Playwright tests?

### 12. Detailed Answers

1. Locally, developers may already have Vite dev servers running; in CI, `CI=true` forces Playwright to start clean servers and fail if ports are unexpectedly occupied.
2. Least-privilege `GITHUB_TOKEN` permissions limit blast radius if a workflow step or third-party action is ever compromised.
3. Arbitrary `waitForTimeout` sleeps make tests slow and flaky; Playwright's auto-retrying web-first assertions (`await expect(locator).toHaveAttribute(...)`) wait deterministically for the exact DOM state.

### 13. Follow-up Questions

- How will Playwright authenticate once Phase 2 introduces HTTP-only cookie login?

### 14. Edge Cases and Common Mistakes

- **Mistake:** Putting `playwright-report/` or `test-results/` in Git—both must stay in `.gitignore` and only be uploaded as CI artifacts.

### 15. Lessons Learned

- Running the exact CI commands locally and validating YAML syntax before pushing catches path, port, and permission issues early.

---

## Phase 2 — Authentication & Authorization (`P2-01` through `P2-03`)

- **Completion Date:** 2026-12-04
- **Problem Solved:** Secured MarketPulse with invitation-only B2B onboarding, short-lived HttpOnly JWT access cookies, atomic rotating refresh tokens with family-wide reuse detection, double-submit CSRF + Origin protection, append-only audit logging, and RBAC + record-level ownership enforcement.
- **Key Architectural & Security Decisions:**
  1. **HttpOnly Cookies over `localStorage` (`SEC-02`):** Prevents XSS token exfiltration; paired with `mp_csrf_token` + `X-CSRF-Token` (`crypto.timingSafeEqual`) + Origin allowlist (`SEC-04`) to defend against CSRF.
  2. **Atomic Refresh Rotation & Reuse Detection (`SEC-03`):** `RefreshToken.findOneAndUpdate({ tokenHash, revokedAt: null, expiresAt: { $gt: now } }, { $set: { revokedAt, revokedReason: "rotated", replacedByTokenHash } })` ensures at most one concurrent request can exchange a token; any replay of a revoked token revokes the entire `familyId` and writes `TOKEN_REFRESH_REUSE_DETECTED` to `AuditLogs`.
  3. **Invitation-Only Onboarding (`SEC-01`):** Only Admins create invitations; tokens are SHA-256 hashed in MongoDB and consumed atomically via `findOneAndUpdate`. Initial admin is created via idempotent `bootstrapAdmin.js` CLI.
  4. **Two-Layer RBAC (`RBAC-02`):** Route middleware checks role/capability (`authorize`, `authorizeCapability`), while `ownership.service.js` enforces record-level scope (`All`, `Team` via `Users.managerId`, `Assigned`, `Campaign`, `Own/assigned`) across single-record, bulk, and export paths.
- **Common Interview Follow-ups:**
  - _Why store SHA-256 hashes of refresh/invitation tokens instead of bcrypt?_ High-entropy 256-bit random tokens do not need slow key-stretching (unlike user passwords) and require fast O(1) unique-index lookup by `tokenHash`.
  - _How do you prevent concurrent 401s on the frontend from triggering multiple rotations (and false reuse detection)?_ `client/src/services/api.js` shares a single in-flight `refreshPromise` across concurrent 401 responses.

---

## Phase 2 — Authentication & Authorization (`P2-01` through `P2-03`)

- **Completion Date:** 2026-12-04
- **Problem Solved:** Secured MarketPulse with invitation-only B2B onboarding, short-lived HttpOnly JWT access cookies, atomic rotating refresh tokens with family-wide reuse detection, double-submit CSRF + Origin protection, append-only audit logging, and RBAC + record-level ownership enforcement.
- **Key Architectural & Security Decisions:**
  1. **HttpOnly Cookies over `localStorage` (`SEC-02`):** Prevents XSS token exfiltration; paired with `mp_csrf_token` + `X-CSRF-Token` (`crypto.timingSafeEqual`) + Origin allowlist (`SEC-04`) to defend against CSRF.
  2. **Atomic Refresh Rotation & Reuse Detection (`SEC-03`):** `RefreshToken.findOneAndUpdate({ tokenHash, revokedAt: null, expiresAt: { $gt: now } }, { $set: { revokedAt, revokedReason: "rotated", replacedByTokenHash } })` ensures at most one concurrent request can exchange a token; any replay of a revoked token revokes the entire `familyId` and writes `TOKEN_REFRESH_REUSE_DETECTED` to `AuditLogs`.
  3. **Invitation-Only Onboarding (`SEC-01`):** Only Admins create invitations; tokens are SHA-256 hashed in MongoDB and consumed atomically via `findOneAndUpdate`. Initial admin is created via idempotent `bootstrapAdmin.js` CLI.
  4. **Two-Layer RBAC (`RBAC-02`):** Route middleware checks role/capability (`authorize`, `authorizeCapability`), while `ownership.service.js` enforces record-level scope (`All`, `Team` via `Users.managerId`, `Assigned`, `Campaign`, `Own/assigned`) across single-record, bulk, and export paths.
- **Common Interview Follow-ups:**
  - _Why store SHA-256 hashes of refresh/invitation tokens instead of bcrypt?_ High-entropy 256-bit random tokens do not need slow key-stretching (unlike user passwords) and require fast O(1) unique-index lookup by `tokenHash`.
  - _How do you prevent concurrent 401s on the frontend from triggering multiple rotations (and false reuse detection)?_ `client/src/services/api.js` shares a single in-flight `refreshPromise` across concurrent 401 responses.

---

## Task P3-01: Company Constants, Schema, Validation, Pagination & RBAC-02 Alignment

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-01` — Align `RBAC-02` company permissions (Option A) and implement Company constants, Mongoose model, Zod validation schemas, and `API-01` pagination utility.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Before building Company CRUD endpoints and UI, MarketPulse needs a strict persistence schema, input/query validation boundary, reusable server-side pagination helper, and aligned role/ownership capabilities for viewing, creating, editing, and archiving prospect companies.

### 3. Why the Implementation Was Needed

- Enforcing field allowlists and types at the Zod boundary prevents mass-assignment attacks (e.g., a client attempting to set `intentScore: 100` or `archivedAt` directly).
- Defining MongoDB indexes upfront ensures list, filter, and sort queries scale without full-collection scans.
- Splitting `CREATE_EDIT_COMPANIES` into `CREATE_COMPANIES` and `EDIT_COMPANIES` enforces the exact Phase 0 Sign-off Section 3.2 matrix (Sales Reps can edit assigned companies without being able to create or archive companies; Sales Managers can archive within their team scope).

### 4. Technical Concepts Involved

- **Mass-Assignment Prevention (`.strict()` Zod schemas):** Rejects unknown or server-owned fields (`intentScore`, `intentClassification`, `createdBy`, `archivedAt`) before reaching the service layer.
- **Allowlisted Sorting & Pagination (`API-01`):** Restricts `sortBy` to `["intentScore", "annualRevenue", "createdAt", "name"]` and caps `limit` at `100` to prevent sort-field injection and unbounded memory/DB queries.
- **Soft Archival (`DB-01`):** Uses `archivedAt: Date | null` rather than hard deletion so historical contacts, leads, activities, and audit trails remain intact.
- **Two-Layer RBAC (`RBAC-02`):** Separates capability checks (`CREATE_COMPANIES`, `EDIT_COMPANIES`, `ARCHIVE_COMPANIES`) from record-level ownership (`canCreateCompany`, `canModifyCompany`, `canArchiveCompany`).

### 5. Technologies and Libraries Used

- `mongoose@8.24.12` (schema, enums, min/max bounds, compound indexes)
- `zod@4.6.7` (request body & query coercion/validation)
- `vitest@4.1.12` (unit verification of schema, validation, pagination, and ownership predicates)

### 6. Architecture and Data Flow

`HTTP Request -> validate(zodSchema) -> Controller -> CompanyService -> ownership.service.js (RBAC-02) -> Company Model (Mongoose) -> MongoDB Atlas`

### 7. Implementation Explanation

- `server/src/constants/roles.js` & `ownership.service.js`: Split `CREATE_EDIT_COMPANIES` into `CREATE_COMPANIES` and `EDIT_COMPANIES`; added `canCreateCompany` and `canArchiveCompany` (team-scoped for Sales Manager, all for Admin).
- `server/src/constants/company.js`: Centralized `COMPANY_SIZES`, `COMPANY_STATUSES`, `INTENT_CLASSIFICATIONS`, `COMPANY_SORT_FIELDS`, and `classifyIntentScore()`.
- `server/src/utils/pagination.js`: Added `PAGINATION_DEFAULTS`, `paginationQueryFields`, `parsePagination()`, and `buildPaginationMeta()`.
- `server/src/modules/companies/company.model.js`: Defined `Companies` schema with embedded `location` (`_id: false`), `timestamps: true`, `archivedAt: null`, and 8 indexes.
- `server/src/modules/companies/company.validation.js`: Defined strict Zod schemas for create, update, assign, and list-query parameters.

### 8. Important Code and Design Decisions

- **Embedded `location` subdocument with `_id: false`:** Location (`city`, `state`, `country`) has no independent lifecycle, so embedding avoids unnecessary joins while keeping fields indexable.
- **Backend-only `intentScore` & `intentClassification`:** Excluded from `createCompanySchema` and `updateCompanySchema` so scores can only be modified by the Phase 6 scoring engine.

### 9. Alternative Approaches and Trade-offs

- **Combined `CREATE_EDIT_COMPANIES` vs. split capabilities:** Keeping a single capability forced Sales Reps to `none` or wrongly granted them creation rights. Splitting into `CREATE_COMPANIES` and `EDIT_COMPANIES` cleanly models asymmetric permissions at minimal extra code cost.

### 10. Testing and Debugging Process

- Added `server/tests/unit/p3-01-company-foundation.test.js` covering `classifyIntentScore`, `parsePagination`/`buildPaginationMeta`, `Company` schema defaults/constraints/indexes, and Zod validation/mass-assignment/sort-injection checks.
- Updated `server/tests/unit/p2-02-ownership.test.js` for `RBAC-02` Option A.

### 11. Possible Technical Interview Questions

1. How do you prevent mass-assignment vulnerabilities in an Express + Mongoose API?
2. Why use `archivedAt` (soft archival) instead of `deleteOne()` in a B2B CRM?
3. How do you prevent NoSQL / sort-field injection in paginated list endpoints?

### 12. Detailed Answers

1. Validate request bodies with `.strict()` Zod schemas containing only user-editable fields, and construct explicit update/create objects in the service layer rather than spreading `req.body` into `Model.create(req.body)`.
2. Deleting a company breaks referential integrity for historical contacts, leads, website activities, campaign analytics, and audit logs. Soft archival (`archivedAt`) excludes records from active queries while preserving historical reporting.
3. Validate `sortBy` against a frozen allowlist (`z.enum(COMPANY_SORT_FIELDS)`) and map it explicitly rather than passing raw query strings to `.sort()`.

### 13. Follow-up Questions

- How does MongoDB handle queries filtering `{ archivedAt: null }` when `archivedAt` is indexed? (Answer: `archivedAt: null` matches documents with `null` or missing `archivedAt`, and a compound index `{ archivedAt: 1, status: 1 }` supports active-company status filtering efficiently.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Allowing `limit=0` or `limit=10000` in query params, causing division by zero or memory exhaustion. `paginationQueryFields` and `parsePagination` enforce `1 <= limit <= 100`.
- **Mistake:** Using `updateCompanySchema` without `.refine(...)` — an empty `{}` body would otherwise pass `.optional()` field checks.

### 15. Lessons Learned

- Aligning RBAC matrices, Mongoose indexes, and Zod boundaries before writing service/controller code keeps Phase 3 endpoints thin, secure, and consistent.

---

## Task P3-02: Company Backend APIs, RBAC-02 Enforcement & OpenAPI Documentation

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-02` — Implement `/api/v1/companies` REST endpoints (`POST`, `GET`, `GET /:id`, `PATCH /:id`, `PATCH /:id/assign`, `PATCH /:id/archive`), RBAC-02 ownership enforcement, audit logging, and OpenAPI/API documentation.
- **Date:** 2026-12-05

### 2. Problem Being Solved

With the `Companies` schema, Zod schemas, and `API-01` pagination utility in place from `P3-01`, the backend needs secure, layered REST endpoints so authorized dashboard users can create, search, filter, sort, view, update, assign, and soft-archive prospect companies.

### 3. Why the Implementation Was Needed

- Enforces all company business rules, `RBAC-02` Option A scoping, and `DB-01` soft-archival on the server rather than trusting frontend guards.
- Produces immutable `AuditLogs` entries for every company mutation (`COMPANY_CREATED`, `COMPANY_UPDATED`, `COMPANY_ASSIGNED`, `COMPANY_ARCHIVED`).

### 4. Technical Concepts Involved

- **Thin Controllers & Service Layer Separation:** `company.controller.js` extracts `req.body`, `req.params.id`, `req.validated.query`, and `req.user`, delegates to `company.service.js`, and returns `ApiResponse` envelopes.
- **Scope-Before-Pagination (`API-01` + `RBAC-02`):** `listCompanies` builds the MongoDB `$and` filter with `archivedAt: null` and role scope (`All`, `Team` via `getTeamMemberIds`, `Assigned`, `Campaign`) _before_ `skip`/`limit`/`countDocuments` so `meta.total` and `totalPages` are always accurate for the caller.
- **Regex Escaping & `$and` Composition:** `escapeRegex()` sanitizes `search`, `industry`, and `location` inputs before constructing `RegExp(..., "i")`, and combining conditions in `$and` prevents `location` `$or` from overwriting `search` `$or`.
- **Defense-in-Depth Assignment Validation:** `validateAssignee()` verifies the target user exists, is active, holds an eligible sales role (`admin`, `sales_manager`, `sales_representative`), and belongs to the Sales Manager's team when the actor is a Sales Manager.

### 5. Technologies and Libraries Used

- Express 5 Router, Mongoose 8, Zod 4, existing `authenticate`, `authorize`, `authorizeCapability`, `csrfProtection`, `validate`, `validateObjectIdParam`, `ownership.service.js`, and `audit.service.js`.

### 6. Architecture and Data Flow

`HTTP Request -> authenticate -> authorizeCapability / authorize -> csrfProtection (mutations) -> validate / validateObjectIdParam -> company.controller.js -> company.service.js (ownership + DB + recordAuditLog) -> ApiResponse`

### 7. Implementation Explanation

- `server/src/modules/companies/company.service.js`: Implements `createCompany`, `listCompanies`, `getCompanyById`, `updateCompany`, `assignCompany`, and `archiveCompany`.
- `server/src/modules/companies/company.controller.js`: Wraps each handler in `asyncHandler` and returns `201` (create) or `200` (read/update/assign/archive) with `ApiResponse`.
- `server/src/modules/companies/company.routes.js` & `server/src/app.js`: Wires middleware and mounts `/api/v1/companies`.
- `docs/API_DOCUMENTATION.md` & `docs/openapi.yaml`: Documents all 6 endpoints, query parameters, responses, and error codes.

### 8. Important Code and Design Decisions

- **Sales Manager default `assignedTo` on create:** When a Sales Manager omits `assignedTo` in `POST /api/v1/companies`, `assignedTo` defaults to `actor._id` so the newly created company immediately falls within their `teamIds` scope.
- **Sales Rep blocked from changing `assignedTo`:** Even though Sales Reps have `EDIT_COMPANIES` (`assigned`), `updateCompany` rejects `data.assignedTo !== undefined` with `403 FORBIDDEN`, and `/assign` is restricted to `admin` and `sales_manager`.
- **Partial `location` updates:** Updating `{ location: { city: "Jaipur" } }` merges with existing `state`/`country` rather than wiping them.

### 9. Alternative Approaches and Trade-offs

- **Hard-coding `[]` vs. dynamic `mongoose.models.CampaignAccount` lookup:** Checking `mongoose.models.CampaignAccount` returns `[]` cleanly in Phase 3 without premature Phase 7 coupling, while automatically integrating once Phase 7 registers `CampaignAccount`.

### 10. Testing and Debugging Process

- Added `server/tests/integration/p3-02-companies-api.test.js` covering auth/CSRF, create/list/detail/update/assign/archive, RBAC-02 Option A scoping, archived `404`, mass-assignment `400`, invalid assignee `422`, and audit logs.

### 11. Possible Technical Interview Questions

1. Why must RBAC ownership filters be applied in the database query before `.skip()` and `.limit()`, rather than filtering results in JavaScript afterward?
2. How do you safely support both `search` and `location` `$or` filters in the same Mongoose query?
3. Why validate `assignedTo` against both `isActive` and `role` in `company.service.js`?

### 12. Detailed Answers

1. Filtering in memory after `.skip()`/`.limit()` produces wrong `total` counts, under-filled pages, and leaks page boundaries. Pushing ownership predicates into the MongoDB query guarantees accurate `total`, `totalPages`, and bounded memory usage.
2. Assigning `filter.$or` twice overwrites the first condition. Pushing each `$or` block into an array and combining via `{ $and: conditions }` preserves both filters.
3. Prevents assigning companies to deactivated users or non-sales roles (like `marketing_manager`), preserving sales workflow integrity.

### 13. Follow-up Questions

- How will `GET /api/v1/companies/:id` evolve in Phases 4–9? (Answer: Phase 3 returns the company profile; subsequent phases will hydrate or expose sub-endpoints for contacts, leads, activities, campaigns, and tasks.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Unescaped user input in `new RegExp(search, "i")` allowing ReDoS or regex syntax errors. `escapeRegex()` neutralizes special regex metacharacters.
- **Mistake:** Returning `200` for an already-archived company on `PATCH /:id/archive`. Filtering `{ _id, archivedAt: null }` ensures archived records return `404 COMPANY_NOT_FOUND`.

### 15. Lessons Learned

- Reusing `ownership.service.js`, `pagination.js`, and `recordAuditLog` kept `company.service.js` focused purely on company business rules.

---

## Task P3-03: Comprehensive Company Backend Testing

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-03` — Comprehensive unit, API, and MongoDB integration test coverage for Company Management.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Initial `P3-02` smoke tests needed expansion to systematically verify all four RBAC-02 Option A roles, edge-case inputs, partial location merges, pagination boundaries, negative audit-log guarantees, and real MongoDB persistence behavior.

### 3. Why the Implementation Was Needed

- Ensures regressions in authorization, mass-assignment protection, or archival exclusion are caught automatically before frontend integration (`P3-04`).
- Provides an isolated, opt-in `TEST_MONGODB_URI` integration suite for Companies without risking production/development data.

### 4. Technical Concepts Involved

- **Role Matrix & Ownership Testing:** Verifies both capability rejection (`403 PERMISSION_DENIED`) and record-level ownership rejection (`403 FORBIDDEN`) across Admin, Sales Manager, Sales Representative, and Marketing Manager.
- **Negative Audit Assertions:** Asserts `auditLogs.length === 0` after `400`, `403`, `404`, and `422` failures so audit trails never record failed mutations.
- **Isolated DB Integration Gating (`describe.skipIf(!TEST_MONGODB_URI)`):** Separates fast mocked Supertest HTTP suites from live MongoDB index/query suites while preventing accidental writes to `MONGODB_URI`.

### 5. Technologies and Libraries Used

- Vitest 4, Supertest 7, Mongoose 8, `vi.spyOn` for deterministic model mocking.

### 6. Architecture and Data Flow

Tests exercise the full Express middleware stack (`authenticate -> authorizeCapability/authorize -> csrfProtection -> validate -> controller -> service -> mocked/real Mongoose`).

### 7. Implementation Explanation

- Extended `server/tests/integration/p3-02-companies-api.test.js` with 3 additional comprehensive test suites (8 suites total).
- Created `server/tests/integration/p3-db-integration.test.js` for real MongoDB index sync, CRUD, partial location merge, soft-archival exclusion, and `AuditLog` verification.
- Documented `# TEST_MONGODB_URI=` in `.env.example`.

### 8. Important Code and Design Decisions

- **Extending `p3-02-companies-api.test.js` instead of duplicating:** Kept all Company HTTP API tests in one cohesive file while avoiding duplicate setup/helper boilerplate.

### 9. Alternative Approaches and Trade-offs

- **In-memory `mongodb-memory-server` vs. `TEST_MONGODB_URI`:** Adding `mongodb-memory-server` would introduce a large binary download outside the frozen stack; gating on `TEST_MONGODB_URI` follows the established Phase 2 (`H-01`) pattern.

### 10. Testing and Debugging Process

- Verified all unit, Supertest API, client regression, ESLint, and Prettier checks pass after final edits; documented `TEST_MONGODB_URI` absence as the explicit reason `p2-db-integration.test.js` and `p3-db-integration.test.js` skip locally.

### 11. Possible Technical Interview Questions

1. Why test both capability checks and record-level ownership checks separately?
2. Why assert that failed mutations produce zero audit log entries?

### 12. Detailed Answers

1. A Sales Representative passes the `EDIT_COMPANIES` capability check, so only record-level ownership (`assignedTo === actor._id`) blocks them from editing another rep's company (IDOR prevention).
2. Recording an audit entry before validation or ownership checks succeed would pollute the compliance trail with mutations that never persisted.

### 13. Follow-up Questions

- How will Marketing Manager `GET /api/v1/companies/:id` be tested once `CampaignAccount` exists? (In Phase 7, add integration tests with seeded `CampaignAccount` records.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Letting `TEST_MONGODB_URI` fall back to `MONGODB_URI`, which risks wiping development or production collections during `afterEach(deleteMany({}))`.

### 15. Lessons Learned

- Combining fast mocked Supertest suites with `TEST_MONGODB_URI`-gated persistence suites gives both rapid feedback and real-index verification without touching production data.

---

## Task P3-04: Companies Listing, Form Modal & Details Frontend

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-04` — Implement Company Management frontend (`CompaniesPage`, `CompanyFormModal`, `CompanyDetailsPage`, `IntentBadge`, `companies.service.js`, `useDebounce`, and RBAC-02 Option A UI capabilities).
- **Date:** 2026-12-05

### 2. Problem Being Solved

Users needed a responsive, theme-adaptive UI to browse, search, filter, sort, paginate, create, edit, assign, and archive companies while respecting `RBAC-02` Option A permissions and `docs/DESIGN.md` visual standards.

### 3. Why the Implementation Was Needed

- Connects the MarketPulse React dashboard to `/api/v1/companies` endpoints built in `P3-02`.
- Prevents unnecessary API traffic via 300ms search/filter debouncing and guards against duplicate form submissions.

### 4. Technical Concepts Involved

- **Debounced Server-Side Filtering (`useDebounce`):** Delays API requests by 300ms while typing in search/industry/location inputs and resets `page` to `1` on filter changes.
- **Reusable Modal Form (`CompanyFormModal`):** Shares field state and client/server validation across `create` and `edit` modes while excluding server-owned fields (`intentScore`, `intentClassification`, `createdBy`, `archivedAt`).
- **Capability-Driven UI (`usePermissions`):** Hides Create, Edit, Assign, and Archive controls when the user lacks the corresponding `RBAC-02` capability, while relying on backend enforcement for security.

### 5. Technologies and Libraries Used

- React 19, React Router v7, Axios (centralized `api.js` with CSRF + refresh interceptors), Lucide icons, CSS3 custom properties.

### 6. Architecture and Data Flow

`CompaniesPage / CompanyDetailsPage -> companies.service.js -> api.js (withCredentials + X-CSRF-Token) -> /api/v1/companies -> normalizeApiError`

### 7. Implementation Explanation

- `client/src/utils/roles.js`: Added `CREATE_COMPANIES`, `EDIT_COMPANIES`, `ASSIGN_COMPANIES`, `ARCHIVE_COMPANIES`.
- `client/src/hooks/useDebounce.js`: Generic 300ms debounce hook.
- `client/src/modules/companies/companies.service.js`: Wraps all 6 company APIs and strips empty query params.
- `client/src/modules/companies/{CompaniesPage, CompanyFormModal, CompanyDetailsPage, IntentBadge}.jsx`: Full listing, create/edit modal, details view, and future-phase empty-state panels.
- `client/src/app/router.jsx` & `DashboardLayout.jsx`: Added `/companies`, `/companies/:id`, and `Companies` sidebar navigation.

### 8. Important Code and Design Decisions

- **Gating `listUsers` fetch on `CAPABILITIES.MANAGE_USERS`:** Because `GET /api/v1/users` is Admin-only, Sales Managers see a clean ObjectId input fallback (or auto-assign to self on create) instead of triggering `403` errors in the console.

### 9. Alternative Approaches and Trade-offs

- **Modal form vs. separate `/companies/new` route:** A modal keeps list filters and pagination intact when creating or editing a company.

### 10. Testing and Debugging Process

- Caught and fixed a CSS brace placement issue in `globals.css` (`@media (max-width: 768px)`), verified `npm run lint`, `npm run format:check`, `npm run test:client` (24/24), and `npm run build:client`.

### 11. Possible Technical Interview Questions

1. Why reset `page` to `1` whenever search or filter criteria change?
2. Why does `CompanyFormModal` omit `intentScore` and `archivedAt` inputs even for Admins?

### 12. Detailed Answers

1. If the user is on page 4 and applies a narrower filter with only 1 page of results, requesting `page=4` returns an empty page or confusing state.
2. `intentScore` is deterministically computed by the backend scoring engine (Phase 6) and `archivedAt` is managed by the `/archive` workflow (`DB-01`); exposing them in a general edit form would violate data integrity.

### 13. Follow-up Questions

- How will `CompanyDetailsPage` hydrate Contacts, Leads, Activities, Campaigns, and Tasks in Phases 4–9?

### 14. Edge Cases and Common Mistakes

- **Mistake:** Sending empty string query params (`?status=&companySize=`) to a strict Zod `z.enum(...)` backend, which fails validation. `listCompanies` strips empty/null/undefined params before sending.

### 15. Lessons Learned

- Stripping empty query parameters at the service boundary and debouncing text filters keeps server-side pagination predictable and fast.

---

## Task P3-05: Frontend Testing, Playwright E2E & Phase 3 Finalization

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-05` — Add comprehensive RTL and Playwright E2E tests for Company Management, verify responsive/theme behavior, and finalize Phase 3.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Phase 3 needed automated frontend component/workflow tests (RTL) and end-to-end browser verification (Playwright) across roles, themes, and responsive viewports before closing Company Management.

### 3. Why the Implementation Was Needed

- Verifies real user flows (search debounce, modal validation, duplicate-submit protection, partial location edits, archival confirmation, and role-based UI visibility) in both jsdom and Chromium.

### 4. Technical Concepts Involved

- **RTL Async & Debounce Testing:** Uses `waitFor` and `userEvent` to verify 300ms debounced API calls, in-flight button disabling, and error-retry recovery.
- **Stateful Playwright Route Interception:** Simulates `auth/me`, `auth/login`, and `/api/v1/companies*` transitions in-memory so E2E tests run deterministically without touching production or development MongoDB.
- **Viewport Overflow Verification:** Checks `document.documentElement.scrollWidth <= document.documentElement.clientWidth` at Desktop (`1280x800`), Tablet (`768x1024`), and Mobile (`390x844`).

### 5. Technologies and Libraries Used

- Vitest 4, React Testing Library, `@testing-library/user-event`, Playwright (Chromium).

### 6. Architecture and Data Flow

`Playwright Chromium -> Vite Dev Server (5173) -> Intercepted /api/v1/* -> React Router -> CompaniesPage / CompanyDetailsPage`

### 7. Implementation Explanation

- `client/tests/CompaniesPage.test.jsx`: Added 5 comprehensive RTL test suites covering all 4 roles and every Company workflow.
- `e2e/companies.spec.js`: Added 2 Playwright E2E suites covering full Admin CRUD/assign/archive, Sales Rep restrictions, Light/Dark themes, and Desktop/Tablet/Mobile viewports.
- Fixed `LoadingState` prop (`label` -> `message`) in `CompaniesPage.jsx` and `CompanyDetailsPage.jsx`.

### 8. Important Code and Design Decisions

- **Preserving `P3-02` API Contract:** Did not add a new backend endpoint for Sales Manager user dropdowns without user approval; documented `GET /api/v1/companies/assignable-users` as a clean, least-privilege proposal.

### 9. Alternative Approaches and Trade-offs

- **Mocked E2E API routes vs. live backend E2E:** Intercepting `/api/v1/*` in Playwright guarantees deterministic CI execution with zero dependency on live Atlas credentials, complementing the backend Supertest suite.

### 10. Testing and Debugging Process

- RTL testing caught the `LoadingState` `label` vs. `message` prop mismatch; Playwright testing caught `auth/me` initially returning `200` on `/login` before login was submitted. Both were resolved and re-verified.

### 11. Possible Technical Interview Questions

1. How do you test debounced search inputs reliably in React Testing Library?
2. Why is `scrollWidth <= clientWidth` a useful automated responsive check in Playwright?

### 12. Detailed Answers

1. Assert with `waitFor(..., { timeout })` that the API spy is called with the final search term after the debounce window rather than immediately on the first keystroke.
2. It objectively detects horizontal page-level overflow bugs on narrow mobile viewports (`390px`) without brittle pixel-snapshot comparisons.

### 13. Follow-up Questions

- How would you implement `GET /api/v1/companies/assignable-users` securely? (Return only `_id, firstName, lastName, role` for active sales users, scoped to `teamIds` for Sales Managers and all active sales users for Admins.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Passing `label` to a component that expects `message` — silently falls back to default text unless caught by explicit RTL assertions.

### 15. Lessons Learned

- Writing thorough RTL and E2E tests uncovers subtle prop mismatches and auth-redirect timing assumptions that manual happy-path checks can miss.

---

## Task P3-05.1: Companies UI Polish & Responsive Layout Fix

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-05.1` — Fix Companies table Actions alignment, unify filter panel control heights, and harden responsive table/container behavior.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Row action buttons (`View`, `Edit`, `Archive`) wrapped onto multiple lines, `<select className="mp-select">` lacked a CSS definition in `globals.css`, and `.mp-dashboard-main` needed `min-width: 0` to prevent wide tables from pushing flex containers past the viewport.

### 3. Why the Implementation Was Needed

- Ensures consistent single-row action alignment, uniform `38px` (`2.375rem`) filter control heights across Light and Dark themes, and zero horizontal page overflow across Desktop, Tablet, and Mobile viewports.

### 4. Technical Concepts Involved

- **Flex Child Overflow Prevention (`min-width: 0`):** Flex items default to `min-width: auto`, allowing wide `.mp-table-wrap` descendants to expand `.mp-dashboard-main` beyond the viewport unless `min-width: 0` is set.
- **Non-Wrapping Action Containers (`flex-wrap: nowrap` + `flex-shrink: 0`):** Guarantees `View`, `Edit`, and `Archive` stay horizontally aligned while `.mp-table-wrap` provides clean horizontal scrolling on narrow screens.

### 5. Technologies and Libraries Used

- CSS3 custom properties (`tokens.css`, `themes.css`, `globals.css`), React, Vitest/RTL, Playwright bounding-box assertions.

### 6. Architecture and Data Flow

Pure presentation/CSS refinement; zero changes to backend APIs, RBAC, or data models.

### 7. Implementation Explanation

- `client/src/styles/globals.css`: Styled `.mp-select`, unified `.mp-input`/`.mp-select`/`.mp-btn` heights, added `.mp-page-header`, `.mp-card-header`, `.mp-table-footer`, `.mp-badge-success`/`.mp-badge-warning`, `.mp-assign-row`, and `.mp-cell-truncate`.
- `client/src/modules/companies/CompaniesPage.jsx` & `CompanyDetailsPage.jsx`: Applied `.mp-col-actions`, `.mp-row-actions`, `.mp-btn-sm`, `.mp-table-footer`, and `.mp-assign-row`.

### 8. Important Code and Design Decisions

- **Horizontal table scroll (`.mp-table-wrap`) over card transformation on mobile:** Preserves tabular scanning and column comparison while preventing page-level overflow.

### 9. Alternative Approaches and Trade-offs

- **Shrinking buttons vs. `min-width` + `flex-wrap: nowrap`:** Shrinking buttons harms touch/click accessibility; keeping standard `32px` (`.mp-btn-sm`) height with `flex-wrap: nowrap` keeps buttons accessible and aligned.

### 10. Testing and Debugging Process

- Added Playwright `boundingBox()` assertions verifying `View`, `Edit`, and `Archive` share the same `y` coordinate and `height` (`<= 2px` tolerance), and filter inputs/selects share the same height.

### 11. Possible Technical Interview Questions

1. Why does a flex child containing an `overflow-x: auto` table still cause page-level horizontal overflow if `min-width: 0` is omitted?

### 12. Detailed Answers

1. By default in CSS Flexbox, `min-width: auto` prevents a flex item from shrinking below its content's minimum intrinsic width. Setting `min-width: 0` allows the flex item to constrain to the viewport so the inner `.mp-table-wrap` scrolls instead of the whole page.

### 13. Follow-up Questions

- How would you handle tables with 10+ columns on mobile? (Combine `overflow-x: auto` with sticky first/action columns or a responsive card toggle if needed.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Using `.mp-select` in JSX without defining `.mp-select` in CSS, causing native OS select styling to clash with Dark mode.

### 15. Lessons Learned

- Centralizing shared utility classes (`.mp-select`, `.mp-page-header`, `.mp-row-actions`) in `globals.css` prevents subtle visual drift across modules.

---

## Task P3-05.2: Archived Companies Visibility & In-App ConfirmDialog

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-05.2` — Add `Active` / `Archived` company visibility (`?archived=true|false` and `?includeArchived=true|false`) and accessible in-app `ConfirmDialog`.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Soft-archived companies (`DB-01`) disappeared from the active listing with no UI or API path to inspect them afterward, and archival used native `window.confirm` instead of an accessible, theme-aware dialog.

### 3. Why the Implementation Was Needed

- Gives authorized users read-only visibility into archived companies while preserving `DB-01` soft-archive immutability and `RBAC-02` Option A scoping.

### 4. Technical Concepts Involved

- **Mutually Exclusive Query Isolation:** `archived=false` (default) filters `{ archivedAt: null }`; `archived=true` filters `{ archivedAt: { $ne: null } }`.
- **Opt-In Read-Only Detail Lookup:** `GET /api/v1/companies/:id` continues returning `404` for archived records unless `?includeArchived=true` is explicitly passed, while `PATCH` routes always require `archivedAt: null`.
- **Accessible In-App `ConfirmDialog`:** Replaces `window.confirm` with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, and loading-state locking.

### 5. Technologies and Libraries Used

- Express 5, Zod 4, Mongoose 8, React 19, Vitest/Supertest/RTL, Playwright.

### 6. Architecture and Data Flow

`CompaniesPage (Active/Archived toggle) -> companies.service.js (?archived=true) -> GET /api/v1/companies -> CompanyDetailsPage (?includeArchived=true) -> GET /api/v1/companies/:id`

### 7. Implementation Explanation

- Updated `company.validation.js`, `company.routes.js`, `company.controller.js`, `company.service.js`, `API_DOCUMENTATION.md`, and `openapi.yaml`.
- Created `ConfirmDialog.jsx` and updated `companies.service.js`, `CompaniesPage.jsx`, and `CompanyDetailsPage.jsx`.

### 8. Important Code and Design Decisions

- **No restore/unarchive or edit on archived records:** Preserves `DB-01` compliance and prevents accidental mutation of historical CRM records.

### 9. Alternative Approaches and Trade-offs

- **Query parameter (`?archived=true`) vs. separate `/companies/archived` endpoint:** Reusing `GET /api/v1/companies` preserves all search, filter, sort, pagination, and RBAC logic with zero duplication.

### 10. Testing and Debugging Process

- Added backend Supertest, frontend RTL, and Playwright E2E assertions for active/archived isolation, invalid query params (`400`), RBAC across all 4 roles, `ConfirmDialog`, and read-only archived details.

### 11. Possible Technical Interview Questions

1. How do you ensure archived records never leak into normal active listings or get modified after archival?

### 12. Detailed Answers

1. Default `archived` to `"false"` (`{ archivedAt: null }`) in `listCompanies`, default `includeArchived` to `"false"` in `getCompanyById`, and keep `{ archivedAt: null }` mandatory in `updateCompany`, `assignCompany`, and `archiveCompany`.

### 13. Follow-up Questions

- How will Phase 8 Analytics handle archived companies? (Per Sign-off Section 12.1, analytics exclude `archivedAt != null` records.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Stripping boolean `false` in frontend query builders (`if (!val)`), which would silently omit `archived=false`. Checking `value !== "" && value !== null && value !== undefined` preserves booleans.

### 15. Lessons Learned

- Making soft-archived records inspectable via an explicit read-only view completes the `DB-01` lifecycle cleanly without compromising data integrity.

---

## Task P3-05.3: Unarchive / Restore Company (`PATCH /api/v1/companies/:id/restore`)

**Completion Date:** 2026-12-05

### 1. Task Name and Completion Date

- **Task:** `P3-05.3` — Implement Unarchive / Restore Company endpoint, RBAC-02 enforcement, audit logging, UI flow, and tests.
- **Date:** 2026-12-05

### 2. Problem Being Solved

Authorized users (Admin and team-scoped Sales Manager) needed a controlled, auditable way to restore a soft-archived company back to Active status without losing relationships or audit history.

### 3. Why the Implementation Was Needed

- Completes the reversible soft-archive lifecycle approved for V1 while preserving `DB-01` data integrity (no hard deletion, no relationship loss, and full audit trail).

### 4. Technical Concepts Involved

- **State-Guard Conflict (`409 COMPANY_NOT_ARCHIVED`):** Prevents idempotent-looking confusion when attempting to restore an already-active company.
- **Ownership-Before-State Check:** Verifies `canArchiveCompany(actor, company, { teamIds })` before checking `company.archivedAt`, preventing unauthorized callers from probing company archival state.
- **Immutable Audit History:** Appends `COMPANY_RESTORED` alongside the preserved `COMPANY_ARCHIVED` record.

### 5. Technologies and Libraries Used

- Express 5, Mongoose 8, React 19, Vitest/Supertest/RTL, Playwright.

### 6. Architecture and Data Flow

`CompaniesPage (Archived) / CompanyDetailsPage -> ConfirmDialog -> restoreCompany() -> PATCH /api/v1/companies/:id/restore -> company.service.js (archivedAt = null + COMPANY_RESTORED audit log)`

### 7. Implementation Explanation

- Added `restoreCompany` across `company.service.js`, `company.controller.js`, `company.routes.js`, and client `companies.service.js`.
- Added `Unarchive` button + `ConfirmDialog` to `CompaniesPage.jsx` (Archived view) and `CompanyDetailsPage.jsx`.

### 8. Important Code and Design Decisions

- **Reusing `CAPABILITIES.ARCHIVE_COMPANIES`:** Aligns restore permissions 1:1 with archive permissions (Admin `all`, Sales Manager `team`, Sales Rep/Marketing Manager `none`).

### 9. Alternative Approaches and Trade-offs

- **Separate `RESTORE_COMPANIES` capability vs. `ARCHIVE_COMPANIES`:** Since restore is the exact inverse of archive with identical role/team scope, reusing `ARCHIVE_COMPANIES` avoids redundant permission matrix proliferation.

### 10. Testing and Debugging Process

- Verified backend Supertest (`404`, `400`, `409`, `403` for Rep/Marketing/cross-team Manager, `200` for team Manager/Admin, `COMPANY_RESTORED` audit log), RTL (cancel vs confirm, Archived-to-Active transition, RBAC), and Playwright E2E.

### 11. Possible Technical Interview Questions

1. Why check `canArchiveCompany` before checking `if (!company.archivedAt)` in `restoreCompany`?

### 12. Detailed Answers

1. Returning `409` to an unauthorized user would leak whether a company they don't own is active or archived. Enforcing ownership first (`403`) prevents state enumeration.

### 13. Follow-up Questions

- How are `COMPANY_ARCHIVED` and `COMPANY_RESTORED` events viewed? (In the Admin `/audit-logs` UI with full `before`/`after` snapshots.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Overwriting or deleting the original `COMPANY_ARCHIVED` audit entry. Audit logs are append-only, so `COMPANY_RESTORED` is recorded as a new event.

### 15. Lessons Learned

- Keeping soft-archive and restore symmetrical under `ARCHIVE_COMPANIES` and `ConfirmDialog` makes the lifecycle predictable and easy to reason about.

---

## [2026-12-06] Task P4-02: Contact & Lead Constants, Schemas, Validation & RBAC Alignment

### 1. Task Details

- **Task:** `P4-02` — Contact & Lead Constants, Mongoose Schemas, Zod Validation, and RBAC Ownership Helpers.
- **Completion Date:** 2026-12-06.

### 2. Problem Being Solved

Before building Contact and Lead REST APIs, MarketPulse needed normalized database schemas, strict input validation against mass assignment, a deterministic `LEAD-01` status transition policy, and record-level ownership predicates for Contacts and Leads.

### 3. Why the Implementation Was Needed

MongoDB does not enforce foreign keys or state-machine transitions natively. Defining centralized constants, Mongoose indexes, Zod `.strict()` schemas, and `ownership.service.js` predicates prevents invalid status jumps, cross-company contact links, and IDOR vulnerabilities before any HTTP route is exposed.

### 4. Technical Concepts Involved

- Finite State Machine (FSM) transition table (`LEAD_ALLOWED_TRANSITIONS`)
- Mongoose subdocuments (`notes`, `statusHistory`) and compound indexes
- Zod `.strict()` mass-assignment protection
- `DB-01` soft-archival (`archivedAt`) and `RBAC-02` object-level authorization

### 5. Technologies and Libraries Used

- Mongoose 8, Zod 4, Vitest 4

### 6. Architecture and Data Flow

- `constants/lead.js` & `constants/contact.js` → `modules/{contacts,leads}/*.model.js` → `modules/{contacts,leads}/*.validation.js` → `services/authorization/ownership.service.js`.

### 7. Implementation Explanation

- **`LEAD-01` FSM:** `LEAD_ALLOWED_TRANSITIONS` maps each Title Case status (`New`, `Contacted`, `Qualified`, `Proposal`, `Negotiation`, `Lost`, `Converted`) to its permitted next statuses (`Converted` maps to `[]`, `Lost` maps to `["Contacted"]`).
- **Schemas:** `Contact` references `Company` (`companyId`) and `User` (`createdBy`) with `archivedAt`. `Lead` references `Company` (`companyId`), optional `Contact` (`contactId`), and `User` (`assignedTo`, `createdBy`), and stores `estimatedValue`, `currency` (`INR`), `nextFollowUpAt`, `notes`, `statusHistory`, `convertedAt`, and `archivedAt`.
- **RBAC:** Added `canManageContact`, `canCreateLead`, and `canModifyLead` to `ownership.service.js` matching `RBAC-02` (`admin` all, `sales_manager` team, `sales_representative` assigned/assigned-companies, `marketing_manager` denied).

### 8. Important Code and Design Decisions

- **Title Case Statuses:** Aligned `Lead.status` with PRD/Phase 0 Sign-off (`New`..`Lost`) and existing `Company` enums (`Small`/`Medium`/`Large`, `Prospect`/`Customer`/`Inactive`).
- **`nextFollowUpAt` on `Lead`:** Enables follow-up scheduling in Phase 4 while keeping the full `Tasks` collection cleanly deferred to Phase 9.

### 9. Alternative Approaches and Trade-offs

- **Embedded `statusHistory` & `notes` vs. separate collections:** Embedding bounded arrays on `Lead` keeps single-lead detail reads to one query without joins, while remaining easy to audit.

### 10. Testing and Debugging Process

- Added 12 unit tests in `server/tests/unit/p4-02-contact-lead-foundation.test.js` covering all valid/invalid `LEAD-01` transitions, Mongoose schema defaults/constraints, Zod `.strict()` rejections, and `canManageContact`/`canCreateLead`/`canModifyLead`.
- Verified `npm run test:server` (80 passed, 4 skipped), `npm run lint`, and `npm run format:check`.

### 11. Possible Technical Interview Questions

1. Why is `Converted -> *` blocked in `LEAD-01` and enforced on the backend?
2. How does `.strict()` in Zod protect against mass-assignment attacks?

### 12. Detailed Answers

1. `Converted` is a terminal business state that sets `convertedAt` and feeds conversion-rate and revenue-pipeline analytics; enforcing it in `canTransitionLeadStatus` on the backend guarantees no client or API caller can bypass the lifecycle.
2. Zod's `.strict()` rejects any unrecognized key (such as `status`, `convertedAt`, `archivedAt`, or `createdBy` on create/update payloads) with `400 VALIDATION_ERROR` before the service layer runs.

### 13. Follow-up Questions

- How will `Lead.contactId` cross-company integrity be enforced? (In `P4-04` `lead.service.js`, by querying the `Contact` and verifying `String(contact.companyId) === String(lead.companyId)` and `!contact.archivedAt`, returning `422` otherwise.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Allowing `Lead` `updateLeadSchema` to accept `status` or `assignedTo`, which would bypass `LEAD-01` transition history and `ASSIGN_LEADS` RBAC checks.

### 15. Lessons Learned

- Separating `updateLeadSchema` from `transitionLeadStatusSchema` and `assignLeadSchema` enforces clean authorization and audit boundaries at the validation layer.

---

## [2026-12-06] Task P4-03: Contacts Backend APIs & Assignable Users Endpoint

### 1. Task Details

- **Task:** `P4-03` — Contacts REST APIs (`/api/v1/contacts`) and Scoped Assignable Users (`GET /api/v1/users/assignable`).
- **Completion Date:** 2026-12-06.

### 2. Problem Being Solved

MarketPulse needed backend endpoints to manage company contacts with `RBAC-02` company-ownership scoping, and a scoped `GET /api/v1/users/assignable` endpoint so Sales Managers can populate assignment dropdowns without exposing the Admin-only `/api/v1/users` endpoint.

### 3. Why the Implementation Was Needed

Contacts belong to Companies, so a Sales Rep or Sales Manager's permission to view or edit a Contact must be derived dynamically from the parent Company's `assignedTo` and the Sales Manager's `managerId` team hierarchy.

### 4. Technical Concepts Involved

- Derived object-level authorization (`Contact -> Company.assignedTo -> User.managerId`)
- Route ordering in Express (`GET /users/assignable` registered before `router.use(authorize(ROLES.ADMIN))`)
- `DB-01` soft-archival (`archivedAt`) and `API-01` pagination/search/sort allowlists

### 5. Technologies and Libraries Used

- Express 5, Mongoose 8, Zod 4, Vitest 4, Supertest 7

### 6. Architecture and Data Flow

- `user.routes.js` -> `user.controller.js` -> `user.service.js` (`listAssignableUsers`).
- `contact.routes.js` -> `authenticate` -> `authorizeCapability` / `authorize(ROLES.ADMIN)` -> `csrfProtection` -> `validate` -> `contact.controller.js` -> `contact.service.js` -> `Contact` & `Company` models + `recordAuditLog`.

### 7. Implementation Explanation

- **`GET /api/v1/users/assignable`:** Placed above `router.use(authenticate, authorize(ROLES.ADMIN))` in `user.routes.js` so `admin` and `sales_manager` can access it, while `sales_manager` is filtered to `getTeamMemberIds(actor._id)` and only `isActive: true` sales-eligible roles are returned.
- **Contacts Scoping:** `listContacts` computes `allowedCompanyIds` from `Company` based on `VIEW_CONTACTS` scope (`ALL`, `TEAM`, `ASSIGNED_COMPANIES`, or `CAMPAIGN`). Moving a contact in `updateContact` validates `canManageContact` on both the source and target active companies.

### 8. Important Code and Design Decisions

- **Returning Empty List on Out-of-Scope `?companyId=` Filter:** When a Sales Rep filters `GET /contacts?companyId=<other_rep_company>`, `listContacts` returns `items: []` rather than `403` or `404` so unauthorized users cannot enumerate whether a Company ObjectId exists.

### 9. Alternative Approaches and Trade-offs

- **Denormalizing `assignedTo` onto `Contact` vs. deriving from `Company`:** Deriving from `Company` avoids stale ownership data whenever a Company is reassigned (`PATCH /companies/:id/assign`), at the cost of one lightweight `Company.find(...).distinct("_id")` query.

### 10. Testing and Debugging Process

- Added `server/tests/integration/p4-03-contacts-api.test.js` (6 test blocks covering assignable users, RBAC-02, CSRF, cross-company moves, search/pagination/sort, Admin-only archive/restore, and `AuditLog` assertions).
- Fixed `User.findById` mock in the test to return a chainable `.lean()` object matching `authenticate.js`.

### 11. Possible Technical Interview Questions

1. Why must `GET /users/assignable` be registered before `router.use(authorize(ROLES.ADMIN))` in Express?
2. Why does `PATCH /contacts/:id` check `canManageContact` on both the old and new `companyId` when moving a contact?

### 12. Detailed Answers

1. Express executes middleware in registration order; placing `router.use(authorize(ROLES.ADMIN))` first would block Sales Managers with `403` before reaching `/assignable`.
2. Checking only the old company would let a Sales Rep move a contact into another rep's company; checking only the new company would let them steal a contact from another rep's company.

### 13. Follow-up Questions

- How does `Marketing Manager` contact visibility work before Phase 7? (`getCampaignScopedCompanyIds()` returns `[]` until `CampaignAccount` is implemented in Phase 7.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Allowing contacts to be created for archived companies (`archivedAt != null`). `createContact` and `updateContact` explicitly filter `Company.findOne({ _id, archivedAt: null })`.

### 15. Lessons Learned

- Centralizing ownership predicates in `ownership.service.js` keeps service methods concise and guarantees consistent RBAC enforcement across modules.

---

## [2026-12-06] Task P4-04: Leads Backend APIs & `LEAD-01` Lifecycle Engine

### 1. Task Details

- **Task:** `P4-04` — Leads REST APIs (`/api/v1/leads`), `LEAD-01` Lifecycle State Machine, and Supertest Integration Tests.
- **Completion Date:** 2026-12-06.

### 2. Problem Being Solved

MarketPulse needed backend APIs to create, filter, assign, update, annotate, archive/restore, and transition sales leads through the 7-stage `LEAD-01` lifecycle while enforcing `RBAC-02` ownership and cross-entity integrity (`Lead -> Company`, `Lead -> Contact`, `Lead -> User`).

### 3. Why the Implementation Was Needed

Without backend enforcement of `LEAD-01` and referential integrity, clients could skip pipeline stages, reopen `Converted` leads, link a Contact from Company B to a Lead for Company A, or reassign leads across teams.

### 4. Technical Concepts Involved

- Finite State Machine (`LEAD-01`) with `409 CONFLICT` on invalid transitions
- Referential integrity validation in MongoDB service layer (`validateSameCompanyContact`, `resolveEligibleAssignee`)
- Append-only subdocument arrays (`notes`, `statusHistory`)

### 5. Technologies and Libraries Used

- Express 5, Mongoose 8, Zod 4, Vitest 4, Supertest 7

### 6. Architecture and Data Flow

- `lead.routes.js` -> `authenticate` -> `authorizeCapability` / `authorize(ROLES.ADMIN)` -> `csrfProtection` -> `validate` -> `lead.controller.js` -> `lead.service.js` -> `Lead`, `Company`, `Contact`, `User` + `recordAuditLog`.

### 7. Implementation Explanation

- **`transitionLeadStatus`:** Checks `canModifyLead` _before_ `canTransitionLeadStatus` to prevent unauthorized callers from probing lead status via `409` responses. Sets `convertedAt` when entering `Converted` and appends `{ fromStatus, toStatus, changedBy, changedAt, note }` to `statusHistory`.
- **`validateSameCompanyContact`:** Verifies `contact` exists, `contact.archivedAt === null`, and `String(contact.companyId) === String(companyId)`, returning `422 INVALID_CONTACT` otherwise.

### 8. Important Code and Design Decisions

- **Separate `/status` and `/assign` endpoints:** Keeping status transitions and assignments on dedicated endpoints instead of `PATCH /leads/:id` isolates `ASSIGN_LEADS` RBAC, `LEAD-01` `409` handling, and `statusHistory` / `AuditLog` semantics.

### 9. Alternative Approaches and Trade-offs

- **Pre-Phase-9 Notification Comments:** Rather than stubbing a fake `Notifications` collection, `lead.service.js` records full `AuditLog` entries and marks exact integration points for Phase 9 `notification.service.js` + Socket.IO.

### 10. Testing and Debugging Process

- Added `server/tests/integration/p4-04-leads-api.test.js` covering all 4 roles, CSRF/Origin checks, cross-company/archived contact `422` rejections, all `LEAD-01` transitions including `Lost -> Contacted` and terminal `Converted`, notes, `nextFollowUpAt` + `followUpDue`, Admin-only archive/restore, and `AuditLog` assertions.

### 11. Possible Technical Interview Questions

1. Why check ownership (`canModifyLead`) before checking the `LEAD-01` transition (`409`)?
2. How does MarketPulse prevent a Lead from referencing a Contact at a different Company in MongoDB?

### 12. Detailed Answers

1. Checking `409` before `403` would allow an unauthorized user to infer the current status of a lead they don't own; checking `403` first prevents state enumeration.
2. Since MongoDB has no cross-collection foreign-key constraints, `validateSameCompanyContact` in `lead.service.js` queries `Contact` and verifies `contact.archivedAt === null && String(contact.companyId) === String(companyId)` on both create and update.

### 13. Follow-up Questions

- How will `Lead.convertedAt` and `Lead.status` feed Phase 8 analytics? (`Pipeline = sum(estimatedValue)` for open leads excluding `Converted` and `Lost`; `ConversionRate` uses `Converted` leads.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Allowing `PATCH /leads/:id` to mutate `status` or `assignedTo`. Blocked by `.strict()` `updateLeadSchema`.

### 15. Lessons Learned

- Keeping `Lead.findById` mocks in Supertest chainable as both a Promise (for `restoreLead`) and `.populate().lean()` (for read queries) ensures mock fidelity with Mongoose `Query`.

---

## [2026-12-06] Task P4-05: Contacts & Leads Frontend + Company Details Integration

### 1. Task Details

- **Task:** `P4-05` — Contacts & Leads Frontend, `LeadDetailsPage` (`LEAD-01` UI), `CompanyDetailsPage` Integration, RTL & Playwright E2E Tests.
- **Completion Date:** 2026-12-06.

### 2. Problem Being Solved

MarketPulse needed UI workflows for managing Contacts and Leads, progressing Leads through the `LEAD-01` lifecycle, assigning Leads via `GET /api/v1/users/assignable`, and viewing/creating Contacts and Leads directly from `CompanyDetailsPage`.

### 3. Why the Implementation Was Needed

Sales teams need unified account context on `CompanyDetailsPage` alongside dedicated `/contacts`, `/leads`, and `/leads/:id` views that mirror backend `RBAC-02` capabilities without duplicating business authority in the browser.

### 4. Technical Concepts Involved

- Feature-based React module organization (`contacts/`, `leads/`)
- Dynamic dependent dropdowns (`LeadFormModal` filtering Contacts by selected `companyId`)
- `LEAD-01` UI state-machine rendering (`getAllowedNextLeadStatuses`) with backend as source of truth
- Debounced search (`useDebounce`), server-side pagination, and accessible `ConfirmDialog`

### 5. Technologies and Libraries Used

- React 19, React Router 7, Axios, Lucide React, Vitest + React Testing Library, Playwright

### 6. Architecture and Data Flow

- `ContactsPage` / `LeadsPage` / `LeadDetailsPage` / `CompanyDetailsPage` → `contacts.service.js` / `leads.service.js` / `users.service.js` → centralized Axios `api.js` (HTTP-only cookies + CSRF) → `/api/v1/{contacts,leads,users/assignable}`.

### 7. Implementation Explanation

- **`LeadFormModal`:** Excludes archived companies (`archived: "false"`), reloads active contacts whenever `companyId` changes, and resets `contactId` on company change so cross-company contacts are never selectable.
- **`LeadDetailsPage`:** Renders only `getAllowedNextLeadStatuses(lead.status)` buttons (`New -> Contacted/Lost`, `Lost -> Reopen to Contacted`, `Converted -> terminal notice`), append-only notes, `statusHistory`, and `listAssignableUsers()` dropdown.

### 8. Important Code and Design Decisions

- **Preserving `listUsers` in `CompanyDetailsPage`:** Kept `CompanyDetailsPage`'s Admin `listUsers` path intact for backward compatibility with existing `CompaniesPage.test.jsx` mocks while using `listAssignableUsers()` across all new Lead components.

### 9. Alternative Approaches and Trade-offs

- **Separate `LeadDetailsPage` route (`/leads/:id`) vs. drawer:** A dedicated route supports deep-linking from `CompanyDetailsPage` Associated Leads, `LeadsPage`, and future Phase 9 Tasks/Notifications.

### 10. Testing and Debugging Process

- Added 4 RTL test suites in `client/tests/ContactsLeadsPage.test.jsx` and 2 Playwright E2E workflows in `e2e/contacts-leads.spec.js`.
- Verified `npm run test:client` (35/35 passed), `npm run build:client`, `npm run lint`, and `npm run format:check`.

### 11. Possible Technical Interview Questions

1. Why does `LeadFormModal` reset `contactId` and re-fetch contacts when `companyId` changes?
2. Why does the frontend still rely on backend `409` / `403` enforcement even though `LeadDetailsPage` only renders permitted `LEAD-01` buttons?

### 12. Detailed Answers

1. A Contact belongs to a single Company; keeping a stale `contactId` from Company A after switching to Company B would violate referential integrity and trigger a `422 INVALID_CONTACT` error from the backend.
2. Frontend UI hiding is strictly for usability; any client can still craft direct HTTP requests, so the backend `transitionLeadStatus` and `ownership.service.js` remain the authoritative security boundary.

### 13. Follow-up Questions

- How will Phase 9 Tasks integrate with `CompanyDetailsPage` and `LeadDetailsPage`? (The `Related Tasks` card on `CompanyDetailsPage` will display tasks linked to the company/leads.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Allowing archived companies or contacts in create/edit dropdowns. All dropdown queries explicitly pass `archived: "false"`.

### 15. Lessons Learned

- Reusing `ConfirmDialog`, `LoadingState`, `ErrorState`, and `useDebounce` across `Companies`, `Contacts`, and `Leads` keeps UI behavior and accessibility consistent with minimal code duplication.

---

## Phase 5 (`P5-01`–`P5-06`): Website Activity Tracking, Demo Website & Company Timeline

**Completion Date:** 2026-12-08

### 1. Task Name and Completion Date

- **Tasks:** `P5-01` (Audit) through `P5-06` (Final Verification & Docs Sync) — Website Activity Tracking, Demo Website, Dark/Light Theme Toggle, and Company Activity Timeline.
- **Date:** 2026-12-08

### 2. Problem Being Solved

MarketPulse needed to capture real visitor engagement from its designated jewellery ERP demonstration website (`demo-website/`), enforce `TRACK-01` consent and privacy controls, persist events idempotently without duplicate scoring, safely match website enquiries to existing CRM companies without false associations, and display those activities in `CompanyDetailsPage`.

### 3. Why the Implementation Was Needed

- Without `eventId` uniqueness and fenced lease recovery, network retries or concurrent requests could create duplicate `Activity`, `Lead`, or `AuditLog` records.
- Without `TRACK-01` consent gating and `AbortController` shutdown, withdrawn visitors could still have queued or in-flight browsing events transmitted.
- Separating Phase 5 ingestion (`pending_scoring`, `pointsAwarded: 0`) from Phase 6 scoring preserves Phase 0 invariants without blocking incremental delivery.

### 4. Technical Concepts Involved

- **Idempotency & Database-Enforced Uniqueness:** Unique index on `Activity.eventId` and `Enquiry.eventId`, plus partial unique indexes (`partialFilterExpression: { $type: "string" }`) on `Lead.sourceEventId` and `AuditLog.deduplicationKey`.
- **Fenced Processing Leases:** `Enquiry.findOneAndUpdate` fences on `{ eventId, processingLockId, processingState: "processing", processingLeaseExpiresAt: { $gt: now } }` to prevent stale workers from advancing state after lease expiration.
- **MongoDB Transaction Error Handling:** Never catch `11000` inside an active transaction and keep using that session; abort, resolve outside the aborted transaction, and use a fresh transaction/recovery step if needed.
- **Immutable Event Log:** Mongoose `immutable: true` fields + `delete*`/`replaceOne`/`update*` pre-hooks restricting mutations to `{ _allowScoringUpdate: true }` and scoring fields only.
- **Frontend Resilience:** `AbortController` + `requestSeqRef` stale-response prevention in `CompanyActivityTimeline.jsx`, `Retry-After` (seconds & HTTP-date) in `eventQueue.js`, and flash-free `prefers-color-scheme` + `localStorage` theme persistence in `demo-website`.

### 5. Technologies and Libraries Used

- Node.js, Express 5, Mongoose 8, Zod 4, React 19, React Router 7 (`demo-website` & `client`), Axios, Vitest, Supertest, React Testing Library, Playwright.

### 6. Architecture and Data Flow

`demo-website` (`Home`/`Product`/`Pricing`/`About`/`Contact` + `ConsentBanner`) → `tracker.js` (`visitor.js`, `session.js`, `eventQueue.js` with `AbortController`) → `POST /api/v1/tracking/{events,enquiries}` (`validateOrigin`, `trackingRateLimiter`, `16KB` limit, Zod `.strict()`) → `tracking.service.js` (Atlas transaction / fenced lease recovery + strict CRM Contact matching) → MongoDB (`Activities`, `Enquiries`, `Leads`, `AuditLogs`) → `GET /api/v1/companies/:id/activities` (`RBAC-02`, `DB-01`, `API-01`) → `CompanyActivityTimeline.jsx`.

### 7. Implementation Explanation

- **Phase 0 Scoring Addendum:** Phase 5 persists `pointsAwarded: 0` and `processingStatus: "pending_scoring"`, leaving `Company.intentScore` unchanged until Phase 6.
- **Strict CRM Contact Matching:** Only matches when an active `Contact` (`archivedAt: null`) exists with exact lowercase email, resolves to exactly 1 active `Company`, and has no conflicting `companyWebsite` or corporate domain. Corporate domain alone or company name alone are preserved as `unmatched` (`companyId: null`).
- **Session & Consent (`TRACK-01`):** Shared-tab `localStorage` session with 30m sliding expiry; `aurelia_last_repeat_visit_at` is updated only after backend `2xx` acceptance; Contact enquiry submission works independently using ephemeral IDs when browsing consent is not granted.

### 8. Important Code and Design Decisions

- **Partial Unique Indexes on `Lead.sourceEventId` & `AuditLog.deduplicationKey`:** Allows unlimited manual Phase 4 Leads and Phase 2–4 AuditLogs without those fields while enforcing database-level uniqueness for website enquiry side effects.
- **Reusing Phase 4 `createLead()`:** Website enquiry lead creation calls `createLead({ ..., sourceEventId, session })` so all Phase 4 validation, assignment (`company.assignedTo` or active `admin` fallback), and `AuditLog` rules remain unified.

### 9. Alternative Approaches and Trade-offs

- **Dedicated `Enquiries` collection vs. stuffing PII into `Activities.metadata`:** A dedicated `Enquiries` collection keeps anonymous browsing `Activities` free of PII, preserves unmatched/ambiguous enquiries safely without relaxing `Lead.companyId` (`required: true`), and holds lease-recovery state.
- **Shared-tab `localStorage` session vs. `sessionStorage`:** `sessionStorage` is isolated per tab, which would falsely treat opening a second tab as a new session and emit spurious `repeated_visit` events.

### 10. Testing and Debugging Process

- Caught and fixed Mongoose's auto-injected `$setOnInsert: { createdAt }` in `Activity` update pre-hooks (`validateScoringUpdate`).
- Caught and fixed `req.validated.body` / `req.validated.query` (`validate.js` contract) and `new ApiResponse(...)` constructor usage in tracking/activity controllers.
- Fixed `envDir: ".."` in `demo-website/vite.config.js` and `http://localhost:5174` in `e2e/demo-website.spec.js` for IPv4/IPv6 dual-stack Vite compatibility.
- Verified `npm run test:server` (104 passed, 4 skipped), `npm run test:client` (39 passed), `npm test --workspace=demo-website` (12 passed), `npm run build:client`, `npm run build:demo`, `npm run test:e2e` (9 passed), `npm run lint`, and `npm run format:check`.

### 11. Possible Technical Interview Questions

1. Why are unique database indexes alone insufficient to prevent stale-worker bugs in distributed/concurrent event processing?
2. Why must you never catch a MongoDB `E11000` duplicate-key error inside an active transaction and keep using that same session?
3. How does `partialFilterExpression` on `Lead.sourceEventId` solve idempotency without breaking manual CRM Lead creation?
4. How do you handle `TRACK-01` consent withdrawal when a `fetch` request is already in flight?
5. Why is `sessionStorage` unsuitable for multi-tab website session tracking?

### 12. Detailed Answers

1. Unique indexes prevent a _second_ duplicate document from being inserted, but they do not stop a stale worker (whose lease expired) from winning the race to perform the _first_ side effect or overwriting newer state. Fencing every state transition on `{ eventId, processingLockId, processingState: "processing", processingLeaseExpiresAt: { $gt: now } }` ensures stale workers cannot advance state.
2. In MongoDB, a write error inside a transaction can abort the server-side transaction immediately; continuing on the same session risks `NoSuchTransaction` or partial state. You must abort/end the session, resolve the existing record outside, and start a fresh transaction if further work is needed.
3. Manual Leads have no `sourceEventId`. A standard unique index would reject multiple `null`/`undefined` values (`E11000`), whereas `partialFilterExpression: { sourceEventId: { $type: "string" } }` indexes only string `sourceEventId` values.
4. `withdrawConsent()` increments a `flushGeneration` counter, cancels any pending retry `setTimeout`, calls `activeAbortController.abort()` on the in-flight `fetch`, clears `localStorage` queue/identifiers, and re-checks consent before every send/retry.
5. `sessionStorage` is scoped per browser tab; opening a link in a new tab creates a brand-new `sessionStorage`, falsely fragmenting one browsing session into multiple sessions.

### 13. Follow-up Questions

- How will Phase 6 transition `Activities` from `pending_scoring` to `scored` without double-counting? (By filtering `processingStatus: "pending_scoring"` and updating via `{ _allowScoringUpdate: true }` atomically with `Company.intentScore`.)

### 14. Edge Cases and Common Mistakes

- **Mistake:** Updating `aurelia_last_repeat_visit_at` when queuing `repeated_visit` instead of after `2xx` acceptance—a failed network send would suppress future legitimate `repeated_visit` candidates for 24 hours.
- **Mistake:** Trusting `Company.website` domain matching alone for automatic CRM Lead creation without an existing CRM Contact—anyone could spoof an unverified email or company name on a public form.

### 15. Lessons Learned

- Designing concurrency leases, transaction boundaries, and consent-withdrawal abort paths upfront—and writing explicit unit/integration tests for each failure mode—prevents subtle data-corruption bugs.

---

## Task P5-07 (Post-Closure Polish): Aurelia ERP UI/UX Redesign, Final Brochure & Contact UX Fix (2026-12-10)

### 1. Problem & Solution Summary

- Upgraded `demo-website/` from placeholder styling to a cohesive luxury-enterprise monochrome UI per `docs/DESIGN.md` using Tailwind CSS v4, `shadcn/ui` primitives (`Button`, `Card`, `Badge`, `Input`, `Textarea`, `Label`), warm ivory / deep charcoal theme tokens, restrained champagne gold accents, and selective glassmorphism.
- Added `resolve.dedupe: ["react", "react-dom"]` in `demo-website/vite.config.js` to prevent duplicate React hook instances in Vite's dev dependency pre-bundling when using `@radix-ui/react-slot`.
- Replaced the `698B` placeholder PDF with the finalized 3-page (`113 KB`) Aurelia ERP brochure while preserving `brochure_download` tracking across `Home`, `Product`, and `Pricing`.
- Removed the internal `evt_*` reference from the Contact form success alert while preserving `pendingEventIdRef` internally for retry idempotency.
- Verified with `npm test --workspace=demo-website` (13 passed), `npm run test:e2e` (9 passed), `npm run build:demo`, `npm run lint`, and `npm run format:check`.

---

## Phase 6: Buying-Intent Scoring Engine, Concurrency & Bounded Recovery (`P6-01`–`P6-03`, 2026-12-10)

### 1. Core Design & Business Rules

- **Deterministic Weights & Classification:** `homepage_visit` (`+5`), `product_page_visit` (`+10`), `pricing_page_visit` (`+20`), `brochure_download` (`+15`), `contact_form_submission` (`+30`), `repeated_visit` (`+10`), capped at `100` (`0–39` Low, `40–69` Medium, `70–100` High).
- **Option A & `SCORE-01`:** Only activities associated with an active, verified `companyId` award points (anonymous browsing events score `0`). `repeated_visit` requires a prior qualifying event in a distinct `sessionId` within the preceding 24 hours, awarded at most once per visitor per rolling 24-hour window.
- **High-Intent Transition Deduplication:** When a company's classification transitions from non-`High` to `High`, `AuditLog` records `COMPANY_HIGH_INTENT_REACHED` with a partial-unique `deduplicationKey` (`COMPANY_HIGH_INTENT_REACHED:<companyId>:<triggerEventId>`). Persistent `Notifications` and Socket.IO delivery remain deferred to Phase 9.

### 2. Concurrency, Idempotency & Bounded Recovery

- **Atomic Claim Guard:** `scoreActivityById` claims activities via `Activity.findOneAndUpdate({ _id, processingStatus: { $in: ["pending_scoring", "scoring_failed"] } }, ..., { _allowScoringUpdate: true })`, ensuring concurrent tracking or recovery workers cannot award points twice.
- **Transaction + Stale-Score Fallback:** When MongoDB replica-set transactions are available, `Activity`, `Company`, and `AuditLog` commit together. On standalone instances or interrupted writes, `reconcileCompanyScoreIfStale` repairs any drift between `SCORED` activities and `Company.intentScore`.
- **Bounded Per-Company Recovery (`POST /api/v1/companies/:id/recover-scoring`):** Admin-only, CSRF-protected, capped at `limit <= 50` (default `25`), sorted chronologically (`occurredAt: 1, createdAt: 1, eventId: 1`). Uses a fresh post-processing `countDocuments` for `remainingEligibleCount` and `hasMore` (never subtracting `processedCount`, since skipped/failed items may remain), sanitizes errors (`SCORING_PROCESSING_ERROR` in response, full stack in Pino), and exposes `auditRecorded: true/false` without failing committed score updates if audit logging fails.
- **Measured Query Plan (`explain("executionStats")`):** Verified against MongoDB Atlas that the recovery query uses `IXSCAN` on `companyId_1_occurredAt_-1` plus a bounded top-K `SORT` (`limitAmount: 25`, `memLimit: 32MB`, `2ms`), avoiding unnecessary duplicate indexes.

### 3. Production Bugfix Case Study: Mongoose Subdocument Circular Serialization (`2026-12-14`)

- **Production Failure:** `POST /api/v1/companies` returned HTTP `500` (`RangeError: Maximum call stack size exceeded` inside `sanitizeAuditPayload`) after `Company.create()` had already persisted the `Company` document, leaving the record in MongoDB without a `COMPANY_CREATED` `AuditLog` entry.
- **Why Plain-Object Mocks Missed It:** Earlier mocked integration tests returned plain JS objects from `Company.create`, whereas live Mongoose returns a `Document` whose `location` field is a `locationSchema` subdocument with own enumerable properties (`$__parent`, `$__`, `_doc`), where `$__parent` points back to the root `Company` document.
- **Why Path-Scoped `WeakSet` Instead of a Global Visited Set:** A global visited `Set` would misclassify shared, non-circular sibling objects (e.g., identical billing/shipping objects) as `"[Circular]"`. Adding an object to `ancestors` (`WeakSet`) on recursion entry and removing it in `finally` detects true cycles along the active call stack without corrupting shared references.
- **Two-Layer Fix & Verification:** Normalized Mongoose Documents/Subdocuments with `toObject({ depopulate: true, getters: false, virtuals: false })` inside `recordAuditLog`'s `try/catch` boundary (`audit.service.js`) and extracted plain `{ city, state, country }` fields in `companySnapshot()` (`company.service.js`). Verified with real-Mongoose-document unit tests (`audit-sanitization.test.js`), Supertest integration tests (`company-audit-regression.test.js`), `npm run test:server` (132 passed, 5 skipped), and live Playwright + MongoDB Atlas `201`/`200` `AuditLog` verification.

### 4. End-to-End Architecture, Trade-Offs & Technical Interview Q&A (Phase 6 Closure)

#### A. End-to-End Flow & Design Summary

- **Scoring Formula & Thresholds (`server/src/constants/activity.js`, `server/src/constants/company.js`):**
  - `intentScore = Math.min(100, sum(eligible pointsAwarded))` across verified company-linked `scored` activities.
  - Weights: `homepage_visit` (`+5`), `product_page_visit` (`+10`), `pricing_page_visit` (`+20`), `brochure_download` (`+15`), `contact_form_submission` (`+30`), `repeated_visit` (`+10`).
  - Classification (`classifyIntentScore`): `0–39` `Low`, `40–69` `Medium`, `70–100` `High`.
- **Backend Scoring Flow & Post-Commit Isolation (`tracking.service.js` → `scoring.service.js`):**
  - `recordBrowsingEvent` and `submitEnquiry` persist `Activity` (`pointsAwarded: 0`, `processingStatus: "pending_scoring"`) first, commit `Enquiry`/`Lead`/`AuditLog` if applicable, and then invoke `scoreActivitySafely(activityId)`.
  - Scoring failures never roll back committed CRM `Enquiry` or `Lead` records; failed activities stay `scoring_failed` or `pending_scoring` for recovery.
- **Option A & No Retroactive Attribution:**
  - Only activities with a verified active `companyId` award points; anonymous browsing events (`companyId: null`) and archived-company activities are marked `scored` with `0` points.
  - Anonymous browsing events are never retroactively attributed to a company after a later enquiry.
- **CRM Matching & Lead Creation (`matchCompanyFromEnquiry`):**
  - Matches strictly on an existing active CRM `Contact` (`archivedAt: null`) linked to a single active `Company` (`archivedAt: null`).
  - If `company.website` is present, both any submitted `companyWebsite` hostname and the non-free corporate `emailDomain` must match `companyWebsiteHost`; otherwise the enquiry is classified `ambiguous` (`conflicting_evidence`) with `companyId: null` and `0` points.
- **Recalculation vs. Recovery & Admin RBAC (`company.routes.js`):**
  - **Recalculation (`POST /api/v1/companies/:id/recalculate-intent`):** Re-evaluates all `scored`/`pending_scoring` activities for a company in chronological order (`occurredAt`, `createdAt`, `eventId`) and reconciles `Company.intentScore` + `intentClassification`.
  - **Recovery (`POST /api/v1/companies/:id/recover-scoring`):** Processes a bounded batch (`limit` `1..50`, default `25`) of `pending_scoring`/`scoring_failed` activities via `scoreActivityById` without re-scoring already `scored` activities.
  - Both endpoints enforce `authenticate`, `authorize(ROLES.ADMIN)`, and `csrfProtection`; non-admins receive `403 PERMISSION_DENIED`.
- **Implemented vs. Deferred Scope:**
  - High-intent transitions (`>= 70`) emit a deduplicated `COMPANY_HIGH_INTENT_REACHED` `AuditLog` in Phase 6 (verified in automated tests `p6-02-tracking-scoring.test.js` and `p6-03-scoring-admin-api.test.js`; not triggered in the `0 → 30` live test run). Persistent `Notification` records and real-time Socket.IO delivery remain **deferred to Phase 9**.
- **Verification Scope Distinction:**
  - Automated unit/integration tests cover all six scoring weights (`+5`, `+10`, `+20`, `+15`, `+30`, `+10`), `repeated_visit` `+10` eligibility, `COMPANY_HIGH_INTENT_REACHED`, and mocked atomic concurrency/failure recovery.
  - Live E2E testing directly verified matched CRM enquiry (`201`), `Lead` creation, `+30` company-linked `contact_form_submission` scoring (`0 → 30`), recalculation (`1` activity → `30`), consent withdrawal, non-admin `403`, and persisted `AuditLog`s; `repeated_visit` was emitted in a distinct session with `0` points (`companyId: null` under Option A), `recover-scoring` returned `200` with `eligibleFound: 0` (endpoint execution only), and the 5 `TEST_MONGODB_URI` replica-set integration tests remain **UNVERIFIED**.

#### B. Technical Interview Questions & Answers

1. **Q: Why does MarketPulse run `scoreActivitySafely` after `submitEnquiry` commits instead of inside the enquiry transaction?**
   - **A:** Keeping scoring post-commit isolates CRM lead capture from transient scoring failures. If scoring fails, the `Enquiry`, `Lead`, and `Activity` (`pending_scoring` or `scoring_failed`) remain safely persisted and can be healed by `recoverCompanyFailedActivities` or `reconcileCompanyScoreIfStale`, rather than losing a customer enquiry.
2. **Q: How do you prevent double-scoring under concurrent requests without locking the entire `Company` collection?**
   - **A:** `scoreActivityById` performs an atomic `Activity.findOneAndUpdate` conditioned on `processingStatus: { $in: ["pending_scoring", "scoring_failed"] }`. Only one worker can claim and transition the activity to `scored`; any concurrent caller sees `alreadyScored: true` and skips awarding points (optionally reconciling `Company.intentScore` if the first worker was interrupted).
3. **Q: Why does `repeated_visit` require both a 24-hour rolling window and a distinct `sessionId`?**
   - **A:** Under `SCORE-01`, refreshing pages within the same 30-minute session should not inflate intent. Requiring a prior qualifying event in a different `sessionId` within 24 hours—and capping `repeated_visit` at once per visitor per rolling 24 hours—prevents session spam while rewarding genuine return interest.
4. **Q: When would you use `recover-scoring` versus `recalculate-intent`?**
   - **A:** `recover-scoring` is for operational catch-up on `pending_scoring` or `scoring_failed` activities in bounded batches (`1..50`), reusing `scoreActivityById` without touching already-`scored` records. `recalculate-intent` is for full chronological reconciliation of a company's score from its activity history if drift or out-of-order ingestion occurred.
5. **Q: Why did Phase 6 defer `Notifications` and Socket.IO to Phase 9 instead of adding them immediately?**
   - **A:** In the approved roadmap, `Notification` schemas, user preference/read state, and authenticated Socket.IO `user:<userId>` rooms belong to Phase 9. Phase 6 records the deduplicated `COMPANY_HIGH_INTENT_REACHED` `AuditLog` event as the durable transition signal without introducing unapproved Phase 9 infrastructure early.

---

## Task P7-01: Campaign Foundation (`2026-12-14`)

### 1. Core Design & Business Rules

- **Models & Approved Boundaries (`campaign.model.js`, `campaignAccount.model.js`):** `Campaign` uses Title Case statuses (`Draft`, `Active`, `Completed`), `archivedAt: Date | null`, and optional positive-integer `targetCompanyCount` (`CAMP-01`). `CampaignAccount` stores `{ campaignId, companyId, targetedAt, addedBy }` with a unique compound index `{ campaignId: 1, companyId: 1 }` and omits any unapproved `status` field.
- **Business Timezone Conversion (`server/src/utils/timezone.js`, `env.js`):** `BUSINESS_TIMEZONE` defaults to `Asia/Kolkata` and is validated via `Intl.DateTimeFormat`. `getBusinessDayStartUtc` and `getBusinessDayEndExclusiveUtc` convert calendar boundaries in the business timezone into exact UTC `Date` instants (including DST refinement) for `ANA-02` inclusive-start / exclusive-end attribution windows.
- **Partial-Update Date Validation (`validateEffectiveCampaignDates`):** Evaluates effective `startDate` and `endDate` against existing persisted dates during `PATCH` updates so an update cannot set `endDate < startDate` by omitting the unchanged boundary.
- **Centralized Campaign Scoping (`campaignScope.service.js`):** Replaces duplicated local helpers across `company.service.js`, `contact.service.js`, and `activity.service.js` with a single `getCampaignScopedCompanyIds()` that filters for `Campaign.archivedAt === null` while preserving historical `CampaignAccount` rows.
- **Idempotent Audit Deduplication (`audit.service.js`):** Non-transactional `E11000` errors with a `deduplicationKey` return `null` idempotently even when `throwOnError: true`, whereas other DB errors are rethrown and transactional `11000` errors still abort/throw.

---

## Task P7-02: Campaign CRUD, Audience Management & Campaign-Scoped RBAC (`2026-12-14`)

### 1. Core Design & Business Rules

- **Service-Layer Lifecycle & Audience Matching (`campaign.service.js`):** Enforces `validateEffectiveCampaignDates()` on partial `PATCH` updates, `includeArchived=true` archival visibility, `409 CAMPAIGN_NOT_ARCHIVED` on active-campaign restore, and `buildAudienceMatchingFilter()` (`archivedAt: null`, `targetIndustry`, `targetLocation`, `minimumIntentScore`, `targetCompanySize`).
- **Option B Historical `CampaignAccount` Preservation & `ANA-02` Windows:** `CampaignAccount` uses `archivedAt: Date | null` with a partial unique index `{ campaignId: 1, companyId: 1 }` (`partialFilterExpression: { archivedAt: null }`). Removing a company sets `archivedAt` instead of deleting the row; re-adding inserts a fresh document with a new `targetedAt` so each document models a distinct attribution window `[targetedAt, min(archivedAt, campaignEndExclusive))`.
- **Idempotent Audience, Partial-Failure Accuracy & `CAMP-01` Target Threshold:** `addCompaniesToAudience` handles `{ campaignId, companyId }` `E11000` duplicates idempotently, records `CAMPAIGN_AUDIENCE_UPDATED` on mid-batch failures only for actually-persisted additions (`partialFailure: true`) while rethrowing the error, and `checkAndRecordTargetReached` records `CAMPAIGN_TARGET_REACHED` with `deduplicationKey: CAMPAIGN_TARGET_REACHED:<campaignId>` and `throwOnError: true`.
- **Marketing Manager Campaign-Scoped Access:** Verified end-to-end via `campaignScope.service.js` (`archivedAt: null` on both `Campaign` and `CampaignAccount`) across `/companies`, `/companies/:id`, `/companies/:id/activities`, `/contacts`, and `/contacts/:id`.

---

## Task P7-03: Campaign Analytics & `ANA-02` Attribution Service (`2026-12-14`)

### 1. Core Design & Business Rules

- **Aggregation-Based `ANA-02` Attribution (`campaignAnalytics.service.js`):** Evaluates all `CampaignAccount` periods `[targetedAt, min(archivedAt, campaignEndExclusive))` (intersected with optional `BUSINESS_TIMEZONE` `from`/`to` bounds) using `Contact.aggregate`, `Enquiry.aggregate`, and `Lead.aggregate` without loading full collections or N+1 queries.
- **No Double-Counting & Multi-Campaign Attribution:** Matching `Enquiry` (`companyId !== null`, no `archivedAt` field on `Enquiry`) and `Lead` (`archivedAt: null`, manual + enquiry-generated) via `$or` of per-period `{ companyId, timestamp }` predicates in a single aggregation per collection guarantees each record is counted at most once per campaign while allowing attribution across multiple qualifying campaigns.
- **Lead-Cohort Conversion Rate:** `convertedLeads / eligibleLeadsCreated * 100` (2-decimal rounding, `0` when `eligibleLeadsCreated === 0`), alongside `leadsByStatus` across all 7 `LEAD-01` statuses and `targetedContactCount` (active contacts on currently active associated companies).

## Phase 8 (`P8-02` & `P8-03`): Analytics Overview KPIs & Chart Aggregations (`2026-12-15`)

### 1. Core Design & Business Rules

- **Strict `RBAC-02` Scope-Before-Aggregation (`analytics.service.js`):** Every pipeline applies `VIEW_ANALYTICS` scope (`All`, `Team` via `getTeamMemberIds` including inactive direct reports, `Own`, `Campaign` via `getCampaignScopedCompanyIds`) in the initial `$match` stage. Hidden KPIs and charts are omitted from the JSON payload rather than returned as `0`.
- **Unified `ANA-01` Cohort & INR-Only Pipeline:** Dashboard `convertedLeads` / `conversionRate` and Sales Rep Performance use identical `ANA-01` creation-cohort semantics and `computeConversionRate()`. `estimatedRevenuePipeline` and `openPipelineValue` sum only open, non-archived `currency: "INR"` leads.
- **Timezone & Strict Half-Open Date Validation (`analytics.validation.js`):** `YYYY-MM-DD` inputs convert to `[startInclusive, nextDayEndExclusive)` in `BUSINESS_TIMEZONE` (`Asia/Kolkata`), while ISO-8601 datetimes preserve exact UTC instants; both enforce strict `to > from` (`400 VALIDATION_ERROR`). `Monthly Lead Generation` defaults to 6 calendar months in `BUSINESS_TIMEZONE` with zero-filling.
- **`ANA-02` Campaign Performance Reuse:** Filters `Active` and `Completed` non-archived campaigns (excluding `Draft`), reuses `buildAttributionWindows()`, and deduplicates multi-period `CampaignAccount` rows per campaign.
- **P8-04 & P8-05 Frontend & Verification:** `DashboardPage.jsx` fetches `/analytics/overview` and `/analytics/charts` in parallel with `AbortController` + sequence guards, lazy-loads `DashboardCharts.jsx` (`Recharts`, `524.97 kB` / `145.34 kB` gzip code-split chunk), and renders strictly from returned API keys across all 4 roles. Archived-company attribution regression (`p7-03-campaign-analytics-api.test.js`), client RTL (`DashboardPage.test.jsx`), and Playwright 4-role/responsive/theme E2E (`e2e/p8-dashboard.spec.js` with mocked API routes) passed; live MongoDB integration and explain-plan verification (`p8-db-integration.test.js`) remain `NOT VERIFIED` pending `TEST_MONGODB_URI`.
