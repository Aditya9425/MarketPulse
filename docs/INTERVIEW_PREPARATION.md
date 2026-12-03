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
