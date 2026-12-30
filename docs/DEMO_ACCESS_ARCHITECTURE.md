# MarketPulse — Demo Access System Architecture Specification (D-02)

> **Status:** D-03a / D-03b / D-04 / D-05 / D-06 IMPLEMENTED (Deployment-Gated Topology Items Pending)
> **Document Phase:** D-02 Architecture Baseline (Updated post-R1 for implemented D-04/D-05/D-06 contracts)
> **Baseline Commit Verified:** `main` @ `84ed63df1e2abc8d3da8f33c5689e7c81077bf5b` (implementation through `df2f37b` + uncommitted D-05/D-06 + R1)
> **Unmerged Stabilization Branch Note:** `stabilization/batch-2a-db-safety` @ `d549698` remains untouched and outside this design baseline.
> **Related Audit:** D-01 Repository & Architecture Audit (completed; read-only).
> **Important Distinction:** Items marked **[IMPLEMENTED — D-03a/D-03b/D-04/D-05/D-06]** reflect actual code on disk. Items marked **[DEFERRED]** or **[DEPLOYMENT-GATED]** (such as `/erp/status`, `/erp/logout`, `/events`, and confirmed production `COOKIE_SAME_SITE` / origins) are not enabled for production.

---

## Executive Scope & Non-Goals

### Approved Scope

- **MarketPulse main application (`client/`):** Full **read-only** interactive experience across all currently implemented modules (Executive Dashboard & Analytics, Companies, Company Activity Timeline, Company Campaign Associations, Contacts, Leads, Campaigns, Campaign Audience & Analytics, and Demo Profile view) backed by an isolated fictional jewellery ERP dataset.
- **Aurelia ERP website (`demo-website/`):** Existing public showcase site only (`Home`, `Product`, `Pricing`, `About`, `Contact`, static brochure PDF) enhanced with **demo-session awareness** (read-only indicator, return link, exit demo action) and **sandboxed interactions** (no production tracking events, no production enquiry writes).
- **Passwordless demo access** using a **dedicated demo principal** stored and validated separately from production `User` accounts.
- **Dedicated `marketpulse_demo` MongoDB database** accessed through a **dedicated Mongoose connection** (`mongoose.createConnection()`), keeping production data, production `AuditLog`, and production scoring jobs completely isolated.
- **Separate fail-closed demo authorization policy** and **dedicated demo read API routes under `/api/v1/demo/data/*`**, leaving all four existing production RBAC roles and production auth/RBAC middleware unchanged.
- **Single-use, opaque, 60-second Aurelia ERP handoff ticket** bound to the initiating demo session, audience, and origin.
- **Separate demo lifecycle and engagement event logging** (never mixed into production `AuditLog` or production analytics).

### Explicit Non-Goals (Out of Scope)

- **No** new ERP backend, inventory management screens, product catalog database, or sales transaction functionality in `demo-website/`.
- **No** fifth production role added to `ROLES` or `ROLE_PERMISSIONS`.
- **No** real password-authenticated `Admin` account seeded for demo access.
- **No** `Tasks`, `Notifications`, `Products`, or `Inventory` Mongoose models created.
- **No** Socket.IO or WebSocket introduction (deferred to Phase 9).
- **No** cross-domain cookie sharing assumed between `CLIENT_URL` and `DEMO_WEBSITE_URL`.
- **No** persistent ERP authentication system created for the static Aurelia showcase.
- **No** modifications to production auth (`auth.routes.js`, `auth.service.js`), production RBAC (`roles.js`, `authorize.js`, `ownership.service.js`), or protected stabilization files (`ci.yml`, `activity.model.js`, `scoring.service.js`, `assertIsolatedTestDb.js`).

---

## 1. System Architecture & Component Diagrams

### 1.1 High-Level Component Architecture

```mermaid
flowchart LR
  subgraph Browser["User Browser"]
    MP_UI["MarketPulse Client\n(client/ :5173)\nDemo Read-Only Mode"]
    ERP_UI["Aurelia ERP Showcase\n(demo-website/ :5174)\nDemo-Aware Sandbox"]
  end

  subgraph Server["MarketPulse Express Modular Monolith (server/ :5000/:5001)"]
    direction TB
    PROD_ROUTES["Production APIs\n/api/v1/{auth,users,companies,\ncontacts,leads,campaigns,\nanalytics,audit-logs,tracking}"]
    PROD_MW["Existing Auth + RBAC\n(authenticate, authorize,\nownership.service)"]
    SWEEPER["Scoring Sweeper\n(reconcilePendingAndDriftedScoring\nevery 60s)"]

    DEMO_ROUTES["Demo API Router [PROPOSED]\n/api/v1/demo/*\n/api/v1/demo/data/*"]
    DEMO_MW["Demo Auth + Policy [PROPOSED]\n(authenticateDemoSession,\nenforceDemoReadOnlyPolicy)"]
    REGISTRY["Demo Model Registry [PROPOSED]\n(demoDatabase.js)"]
    DEMO_LOGS["Demo Lifecycle Events\n(demo_events + Pino\nprincipalType=demo)"]
  end

  subgraph Mongo["MongoDB Atlas / Local Replica Set"]
    PROD_DB[("marketpulse\n(Production DB)\n[VERIFIED]")]
    DEMO_DB[("marketpulse_demo\n(Isolated Demo DB)\n[PROPOSED]")]
  end

  MP_UI -->|"Creds: mp_access_token"| PROD_ROUTES
  MP_UI -->|"Demo: mp_demo_session\n+ X-CSRF-Token"| DEMO_ROUTES
  ERP_UI -->|"Public Tracking (Non-Demo)\nX-MarketPulse-Site-Key"| PROD_ROUTES
  ERP_UI -->|"Handoff Exchange &\nDemo Status (Demo Mode)"| DEMO_ROUTES

  PROD_ROUTES --> PROD_MW --> PROD_DB
  SWEEPER --> PROD_DB

  DEMO_ROUTES --> DEMO_MW --> REGISTRY --> DEMO_DB
  DEMO_MW --> DEMO_LOGS --> DEMO_DB
```

### 1.2 End-to-End Demo Access & Aurelia Handoff Sequence

```mermaid
sequenceDiagram
  autonumber
  participant U as Browser User
  participant C as MarketPulse Client
  participant S as Express API (/api/v1/demo)
  participant D as marketpulse_demo DB
  participant E as Aurelia ERP Showcase

  Note over U,C: 1. Passwordless Demo Entry
  U->>C: Click "Continue as Demo User"
  C->>S: POST /api/v1/demo/session (Origin: CLIENT_URL)
  S->>S: demoSessionRateLimiter + strict Origin check
  S->>D: Insert DemoSession (hashed token, TTL 60m)
  S->>D: Record DemoEvent (DEMO_SESSION_STARTED)
  S-->>C: 201 Set-Cookie: mp_demo_session (HttpOnly), mp_demo_csrf
  C->>S: GET /api/v1/demo/data/analytics/overview
  S->>D: Query via Demo Model Registry (strictly read-only)
  S-->>C: 200 fictional KPIs (zero production DB queries)

  Note over C,E: 2. One-Time Cross-Application Handoff
  U->>C: Click "Open Aurelia ERP Demo"
  C->>S: POST /api/v1/demo/handoff (mp_demo_session + X-CSRF-Token)
  S->>D: Verify active DemoSession; insert DemoHandoffTicket (SHA-256, 60s TTL)
  S->>D: Record DemoEvent (DEMO_HANDOFF_ISSUED)
  S-->>C: 201 { redirectUrl: "DEMO_WEBSITE_URL/#demo_ticket=<raw>", expiresAt }
  C->>E: Open redirectUrl in new tab / navigate
  E->>E: Read fragment & immediately strip via history.replaceState
  E->>S: POST /api/v1/demo/handoff/exchange { ticket } (Origin: DEMO_WEBSITE_URL)
  S->>D: Atomic findOneAndUpdate (consumedAt: null, expiresAt > now, audience, origin)
  S->>D: Verify parent DemoSession still active & unrevoked
  S->>D: Create short-lived DemoErpSession (or scoped state token)
  S->>D: Record DemoEvent (DEMO_HANDOFF_EXCHANGED)
  S-->>E: 200 Demo awareness context (sandboxed, read-only, expiresAt)

  Note over E,S: 3. Sandboxed Showcase Interaction
  U->>E: Navigate /product, /pricing, /contact
  E->>E: Suppress real POST /tracking/events & /tracking/enquiries
  E->>S: POST /api/v1/demo/events (optional bounded sandbox event)
  S->>D: Record DemoEvent (no production Activity / Contact / Lead writes)
```

---

## 2. Architecture Decision Records (ADR-01 through ADR-12)

### ADR-01: Dedicated Passwordless Demo Principal (No Seeded Production User)

- **Status:** Approved
- **Context:** MarketPulse V1 uses invitation-only registration (`SEC-01`) with bcrypt password authentication and `User.email` unique index **[VERIFIED]**.
- **Decision:** Introduce a dedicated `DemoSession` principal stored exclusively in `marketpulse_demo`. Never insert a demo account into production `users` and never seed a real password-authenticated `admin` account.
- **Rationale:** Prevents password credential reuse/leakage, avoids adding a fake user to production `User` queries or `salesRepPerformance` `$lookup` pipelines, and enables instant per-session revocation.
- **Consequences:** All demo routes authenticate against `DemoSession` via `authenticateDemoSession` rather than `authenticate`.

### ADR-02: Separate `marketpulse_demo` Database & Mongoose Connection

- **Status:** Approved
- **Context:** All 11 existing Mongoose models bind to the default singleton connection (`MONGODB_URI`) and contain zero `tenantId`/`workspaceId`/`isDemo` fields **[VERIFIED]**. Analytics pipelines (`analytics.service.js`), campaign scoping (`campaignScope.service.js`), tracking matching (`tracking.service.js`), and the 60-second scoring sweeper (`server.js`) query globally **[VERIFIED]**.
- **Decision:** Connect a second isolated `mongoose.createConnection(env.MONGODB_DEMO_URI)` to database `marketpulse_demo`. All demo data reads, `DemoSession`, `DemoHandoffTicket`, and `DemoEvent` collections reside strictly in `marketpulse_demo`.
- **Rationale:** Physical/logical DB-level isolation eliminates the highest-severity risk (`RSK-01`: missed `$match` / `$lookup` / `.populate()` leaking production PII or pipeline values).
- **Consequences:** Requires an explicit Demo Model Registry (`demoDatabase.js`) and `MONGODB_DEMO_URI` operational config. Zero schema or index changes required on production collections.

### ADR-03: Dedicated `/api/v1/demo/*` and `/api/v1/demo/data/*` API Surface

- **Status:** Approved
- **Context:** Existing routes under `/api/v1/{companies,contacts,leads,campaigns,analytics}` assume `authenticate` + `RBAC-02` + default Mongoose models **[VERIFIED]**.
- **Decision:** Expose all demo session lifecycle endpoints under `/api/v1/demo/*` and all read-only business data endpoints under `/api/v1/demo/data/*`. Reject demo cookies on every production API route.
- **Rationale:** Enforces hard URL-level separation, simplifies fail-closed middleware, keeps OpenAPI and tests unambiguous, and guarantees zero regression risk to production handlers.
- **Consequences:** Client service layer switches base prefix to `/demo/data` when `isDemo === true` (via centralized helper in `client/src/services/`).

### ADR-04: Explicit Demo Model Registry for Safe Service Logic Reuse

- **Status:** Approved
- **Context:** MarketPulse already contains deterministic query/aggregation logic (pagination, regex escaping, `ANA-02` attribution window calculation, `buildAttributionWindows`, `computeConversionRate`, analytics KPI/chart formatting, timezone helpers) **[VERIFIED]**.
- **Decision:** Bind existing Mongoose schemas (read-only projections) onto the `marketpulse_demo` connection inside `server/src/config/demoDatabase.js`. Reuse pure domain helpers (`buildAttributionWindows`, `computeConversionRate`, `parsePagination`, `buildPaginationMeta`, `resolveMonthlyLeadWindow`, timezone helpers) and pass explicit demo model references into reusable read functions (or thin demo read adapters) **without** changing default production exports or adding hidden global state.
- **Rationale:** Prevents logic drift between production and demo analytics while ensuring zero accidental fallback to default-connection production models.
- **Consequences:** Demo model registry throws immediately (fail-closed) if `demoConnection` is unavailable or points to a non-demo database name.

### ADR-05: Keep Production RBAC & Four Roles Completely Unchanged

- **Status:** Approved
- **Context:** `server/src/constants/roles.js` freezes `ROLES` (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`) and `ROLE_PERMISSIONS` **[VERIFIED]**. Changing `ROLES` ripples into `User`, `Invitation`, Zod schemas, `ownership.service.js`, and all RBAC test suites.
- **Decision:** Do **not** add a fifth role (`demo`). Enforce demo permissions through a standalone `demoPolicy.js` middleware using a default-deny read-only allowlist.
- **Rationale:** Preserves `RBAC-02` invariants and avoids any possibility of a `"demo"` role matching an unintended production capability check.
- **Consequences:** Demo sessions carry a non-production principal marker (`principalType: "demo"`, `mode: "read_only"`) and a synthetic display role label (`"Demo Explorer (Read-Only)"`) purely for UI rendering.

### ADR-06: Separate Demo Cookies & Token Validation (No Auth Cookie Reuse)

- **Status:** Approved
- **Context:** Production auth uses `mp_access_token` (15m HS256 JWT, `path: "/api/v1"`), `mp_refresh_token` (7d opaque SHA-256, `path: "/api/v1/auth"`), and `mp_csrf_token` (`path: "/"`) **[VERIFIED]**.
- **Decision:** Use distinct demo cookies: `mp_demo_session` (`HttpOnly`, opaque 32-byte random token, SHA-256 hashed in `marketpulse_demo.demosessions`, `path: "/api/v1/demo"`) and `mp_demo_csrf` (`httpOnly: false`, `path: "/"`, paired with existing `X-CSRF-Token` header — and `demoCsrfToken` returned in the session-creation JSON body for cross-origin contexts). **No** JWT access token and **no** refresh-token rotation for demo sessions.
- **Rationale:** Eliminates token-confusion attacks (`RSK-02`), makes server-side revocation immediate (opaque DB lookup, not stateless JWT), and caps session lifetime cleanly at 60 minutes (sliding idle optional, hard max 60m).
- **Consequences:** Existing `verifyAccessToken()` and `authenticate` middleware remain completely untouched and ignore `mp_demo_session`.

### ADR-07: Single-Use, Opaque, 60-Second Aurelia ERP Handoff Ticket

- **Status:** Approved
- **Context:** The MarketPulse client (`CLIENT_URL`) and Aurelia ERP showcase (`DEMO_WEBSITE_URL`) run on separate origins **[VERIFIED]**. Sharing auth cookies across domains is unreliable and insecure.
- **Decision:** Transfer demo context from MarketPulse to Aurelia ERP via a single-use opaque random ticket (32 bytes hex) hashed with SHA-256 in `marketpulse_demo.demohandofftickets`, expiring in **60 seconds**, bound to `parentDemoSessionId`, `audience: "aurelia-erp"`, and `targetOrigin: env.DEMO_WEBSITE_URL`. Deliver via URL fragment (`#demo_ticket=<raw>`) and exchange via `POST /api/v1/demo/handoff/exchange`.
- **Rationale:** URL fragments are excluded from HTTP `Referer` headers and server access logs. Atomic single-use consumption mirrors the proven `acceptInvitation` pattern in `auth.service.js` **[VERIFIED]**.
- **Consequences:** Aurelia ERP must read and strip `#demo_ticket=...` synchronously on initial mount using `window.history.replaceState`.

### ADR-08: No Persistent ERP Authentication System for the Static Showcase

- **Status:** Approved
- **Context:** `demo-website/` (Aurelia ERP) is a static marketing showcase with no backend, no user accounts, no products DB, and no inventory screens **[VERIFIED]**.
- **Decision:** Do **not** build login pages, user tables, ERP RBAC, or persistent refresh sessions for Aurelia ERP. On valid ticket exchange, establish only an ephemeral, read-only demo awareness context (short-lived `DemoErpContext` bound to `parentDemoSessionId` expiry, stored in memory + optional `sessionStorage` display metadata, backed by non-persistent server-side verification) solely to render the demo banner, return link, exit action, and interaction sandboxing.
- **Rationale:** Strictly adheres to approved scope and `AGENTS.md` anti-overengineering rules.
- **Consequences:** Refreshing Aurelia ERP checks demo status via a lightweight token/cookie or gracefully falls back to normal public showcase mode (never exposing any private data, because none exists on `demo-website/`).

### ADR-09: No Production Tracking, Enquiry, or Scoring Writes During Demo Mode

- **Status:** Approved
- **Context:** Public tracking (`POST /api/v1/tracking/events`, `POST /api/v1/tracking/enquiries`) writes to production `Activity` and `Enquiry`, runs `Contact.find({ email })` matching against production CRM records, and can create production `Lead`s and trigger `scoring.service.js` **[VERIFIED]**.
- **Decision:** While Aurelia ERP is in demo mode, suppress real calls to `POST /api/v1/tracking/events` and `POST /api/v1/tracking/enquiries`. Display sandboxed confirmation UX locally (and optionally emit a bounded synthetic `POST /api/v1/demo/events` record solely into `marketpulse_demo.demoevents`). Keep `reconcilePendingAndDriftedScoring()` strictly bound to the production Mongoose connection.
- **Rationale:** Protects production intent scores, CRM contacts, leads, and Turnstile quota from demo exploration (`RSK-03`).
- **Consequences:** Demo mode must never consume Cloudflare Turnstile tokens or touch production `Activity` / `Enquiry` collections.

### ADR-10: Separate Demo Lifecycle & Engagement Events (Never Production `AuditLog`)

- **Status:** Approved
- **Context:** Production `AuditLog` (`auditLog.model.js`) is an append-only compliance/security trail viewed by Admins at `GET /api/v1/audit-logs` **[VERIFIED]**.
- **Decision:** Persist demo lifecycle events (`DEMO_SESSION_STARTED`, `DEMO_SESSION_ENDED`, `DEMO_SESSION_EXPIRED`, `DEMO_HANDOFF_ISSUED`, `DEMO_HANDOFF_EXCHANGED`, `DEMO_HANDOFF_REJECTED`, `DEMO_POLICY_DENIED`, `DEMO_SANDBOX_INTERACTION`) in `marketpulse_demo.demoevents` (with TTL retention, e.g., 30 days) and emit structured Pino logs tagged `{ principalType: "demo", demoSessionId }`. Never store raw tokens, raw tickets, or full raw IPs (store HMAC-SHA256 IP prefix only).
- **Rationale:** Prevents anonymous public traffic from drowning out production security audits and satisfies privacy minimization.
- **Consequences:** Admin Audit Logs page remains 100% production-only.

### ADR-11: Feature-Flagged, Fail-Closed Demo Operation (`DEMO_ACCESS_ENABLED`)

- **Status:** Approved
- **Context:** Operators must be able to disable public demo entry immediately during abuse or maintenance without redeploying or affecting production users.
- **Decision:** Gate all `/api/v1/demo/*` routes behind `DEMO_ACCESS_ENABLED` (default `false` in `env.js`). When `false` or when `MONGODB_DEMO_URI` is unconfigured/disconnected, all demo endpoints fail closed with `503 DEMO_UNAVAILABLE` (or `404` when intentionally disabled — specified in Section 8). Server startup must **still succeed** for production users even if `DEMO_ACCESS_ENABLED=false` or `MONGODB_DEMO_URI` is unset.
- **Rationale:** Decouples production availability from demo availability.
- **Consequences:** Production `GET /api/v1/health` reflects production DB health only; demo DB health is reported separately (Section 17).

### ADR-12: Zero Socket.IO & Zero New Domain Models in Demo Access

- **Status:** Approved
- **Context:** Socket.IO, Tasks, Notifications, Products, and Inventory are not implemented in the repository **[VERIFIED]**.
- **Decision:** Do **not** install `socket.io` / `socket.io-client` and do **not** create `Task`, `Notification`, `Product`, or `Inventory` schemas as part of Demo Access.
- **Rationale:** Keeps Demo Access tightly scoped to existing MarketPulse V1 modules. Any future Phase 9 Socket.IO work must inherit room isolation (`demo:<demoSessionId>` vs `user:<userId>`).
- **Consequences:** The placeholder Notifications bell in `DashboardLayout.jsx` remains non-interactive (or shows a static "Demo mode — live notifications unavailable" tooltip).

---

## 3. Demo Principal & Authentication Lifecycle

### 3.1 Demo Principal Object (Never Stored in Production `users`)

```json
{
  "id": "demo_<demoSessionId>",
  "principalType": "demo",
  "isDemo": true,
  "mode": "read_only",
  "firstName": "Demo",
  "lastName": "Explorer",
  "displayName": "Demo Explorer",
  "email": null,
  "role": "demo_viewer",
  "roleLabel": "Demo Workspace (Read-Only)",
  "permissions": {
    "readOnly": true,
    "canMutate": false,
    "canAccessAdmin": false,
    "canExportCsv": false
  },
  "demoSession": {
    "sessionId": "ds_<uuid>",
    "startedAt": "2026-12-29T10:00:00.000Z",
    "expiresAt": "2026-12-29T11:00:00.000Z",
    "remainingSeconds": 3600
  }
}
```

> **Note:** `"demo_viewer"` is strictly a **display/API label on the demo principal response**. It is **never** added to `server/src/constants/roles.js` (`ROLES` remains strictly the 4 production roles) and **never** passed to `authorize()` or `authorizeCapability()`.

### 3.2 Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> Active : POST /api/v1/demo/session\n(valid Origin + rate limit + flag ON)
  Active --> Active : GET /api/v1/demo/me\nGET /api/v1/demo/data/*
  Active --> HandoffPending : POST /api/v1/demo/handoff\n(60s ticket issued)
  HandoffPending --> Active : Ticket exchanged or expired\n(ERP sandbox context attached)
  Active --> Revoked : POST /api/v1/demo/logout\n(revokes parent + ERP context)
  Active --> Expired : expiresAt <= now\n(TTL auto-purges document)
  Revoked --> [*]
  Expired --> [*]
```

### 3.3 Coexistence With Normal Production Authentication

- **Precedence rule:** A browser should hold **either** a production session **or** a demo session, never ambiguously both.
- Starting a demo session (`POST /api/v1/demo/session`) while a user already holds `mp_access_token` **must reject with `409 ACTIVE_REAL_SESSION`** (requiring explicit sign-out first) OR explicitly ignore demo creation until signed out. Rejecting with `409` is the safest default because it prevents accidental demo banner confusion for an active production employee.
- Conversely, submitting `POST /api/v1/auth/login` automatically clears any stale `mp_demo_session` / `mp_demo_csrf` cookies and revokes the demo session (best-effort) so a real user signing in never remains stuck in demo mode.
- **No `mustChangePassword`, no invitations, no password reset, no refresh rotation.**

---

## 4. Session Security & Cookie Architecture

### 4.1 Cookie Comparison: Production **[VERIFIED]** vs. Demo **[PROPOSED]**

| Cookie Name        |          Status           | HttpOnly | Path           | Max-Age / TTL                      | SameSite                                                                   | Secure              | Purpose                                                                            |
| :----------------- | :-----------------------: | :------: | :------------- | :--------------------------------- | :------------------------------------------------------------------------- | :------------------ | :--------------------------------------------------------------------------------- |
| `mp_access_token`  |      **[VERIFIED]**       |  `true`  | `/api/v1`      | `15m`                              | `env.COOKIE_SAME_SITE`                                                     | `env.COOKIE_SECURE` | Production HS256 JWT access token                                                  |
| `mp_refresh_token` |      **[VERIFIED]**       |  `true`  | `/api/v1/auth` | `7d`                               | `env.COOKIE_SAME_SITE`                                                     | `env.COOKIE_SECURE` | Production rotating opaque refresh token                                           |
| `mp_csrf_token`    |      **[VERIFIED]**       | `false`  | `/`            | `7d`                               | `env.COOKIE_SAME_SITE`                                                     | `env.COOKIE_SECURE` | Production double-submit CSRF cookie                                               |
| `mp_demo_session`  | **[IMPLEMENTED — D-03b]** |  `true`  | `/api/v1/demo` | `60m` (`DEMO_SESSION_TTL_MINUTES`) | `env.COOKIE_SAME_SITE` (inherited; no `DEMO_COOKIE_SAME_SITE` env var yet) | `env.COOKIE_SECURE` | Opaque 32-byte random hex token; SHA-256 hashed in `marketpulse_demo.demosessions` |
| `mp_demo_csrf`     | **[IMPLEMENTED — D-03b]** | `false`  | `/`            | `60m`                              | `env.COOKIE_SAME_SITE` (inherited; no `DEMO_COOKIE_SAME_SITE` env var yet) | `env.COOKIE_SECURE` | Opaque 32-byte CSRF token paired with `X-CSRF-Token`                               |

### 4.2 Why No Cross-Domain Cookie Sharing

- All cookies above are **host-only** (no `Domain` attribute).
- `mp_demo_session` is scoped strictly to `path: "/api/v1/demo"` on the **API host**.
- **Never** send `mp_demo_session` to `/api/v1/companies`, `/api/v1/users`, `/api/v1/audit-logs`, or any other production route — path scoping enforces defense-in-depth at the browser layer in addition to server-side middleware.
- For **cross-site production deployments** (where `CLIENT_URL` and API are on different eTLD+1 domains, e.g., `app.vercel.app` and `api.onrender.com`):
  - For cross-site deployments, `COOKIE_SAME_SITE=none` **requires** `COOKIE_SECURE=true` (enforced by Zod in `env.js`). A dedicated `DEMO_COOKIE_SAME_SITE` variable is **not** currently implemented; demo cookies inherit `env.COOKIE_SAME_SITE` pending confirmed production deployment topology.
  - Because `document.cookie` on `CLIENT_URL` cannot read cookies set by `api.onrender.com`, `POST /api/v1/demo/session` **also** returns `demoCsrfToken` in the JSON response body so the client keeps it in memory and sends `X-CSRF-Token` on `POST /api/v1/demo/{handoff,logout}`.
- **Recommended production topology:** Place `CLIENT_URL` and the API under the same eTLD+1 (e.g., `app.example.com` and `api.example.com`, or reverse-proxy `/api/v1` under `app.example.com`) so `SameSite=Lax` + `Secure` first-party cookies work reliably in Safari ITP, Firefox ETP, and Chrome.

### 4.3 Token Storage & Revocation Guarantees

- Raw `mp_demo_session` value exists only in transit (`Set-Cookie`) and browser cookie jar.
- Database stores `sessionTokenHash = sha256(rawToken)` with a **unique index**.
- Every `GET /api/v1/demo/data/*`, `GET /api/v1/demo/me`, `POST /api/v1/demo/handoff`, and `POST /api/v1/demo/logout` checks:
  1. `revokedAt === null`
  2. `expiresAt > now`
  3. `principalType === "demo"`
- Revoking a parent `DemoSession` on logout immediately invalidates all child `DemoHandoffTicket` documents (`consumedAt || revokedAt`) and all child `DemoErpContext` entries referencing `parentDemoSessionId`.
- Absolute session lifetime cap: `DEMO_SESSION_TTL_MINUTES` (**default `60`**, explicitly owner-approved baseline superseding the earlier 45-minute recommendation; allowed range `15..120`; empty string `""` resolves to default `60`).
- **Fail-closed cookie clearing:** `clearDemoCookies(res)` clears `mp_demo_session` and `mp_demo_csrf` with exact matching `path`, `httpOnly`, `secure`, and `sameSite` attributes.

---

## 5. Dedicated Database Architecture & Model Registry

### 5.1 Isolation Topology

| Aspect               | Production Database (`marketpulse`) **[VERIFIED]**             | Demo Database (`marketpulse_demo`) **[PROPOSED]**                                   |
| :------------------- | :------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| **Env Variable**     | `MONGODB_URI`                                                  | `MONGODB_DEMO_URI`                                                                  |
| **Connection**       | Default `mongoose.connect()` (`server/src/config/database.js`) | Dedicated `mongoose.createConnection()` (`server/src/config/demoDatabase.js`)       |
| **Scoring Sweeper**  | Bound exclusively here (`reconcilePendingAndDriftedScoring`)   | **Never runs** against demo DB                                                      |
| **Health Check**     | `GET /api/v1/health`                                           | Separate internal `checkDemoDatabaseHealth()` exposed via `GET /api/v1/demo/status` |
| **Collection Reset** | Strictly forbidden                                             | Safe idempotent re-seed via `seedDemoDatabase.js`                                   |

### 5.2 Model Registry (`server/src/config/demoDatabase.js` **[PROPOSED]**)

The registry creates models strictly on `demoConnection` (never on global `mongoose`), reusing existing schema definitions where available so field structures, indexes, and validation match production exactly:

| Registry Key        | Schema Source                                                   |         Status          |  Access Mode in Demo API   | Notes                                                                                                                                                                                                                                                                   |
| :------------------ | :-------------------------------------------------------------- | :---------------------: | :------------------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DemoUser`          | Reused `User.schema` (`users` collection in `marketpulse_demo`) | **[D-03a implemented]** | Read-only (populate only)  | **NOT an authentication principal.** Fictional CRM directory/display records (`@demo.marketpulse.invalid`) solely for `.populate()` / `$lookup` projections; `passwordHash` stores unusable sentinel (`"!DEMO_DISABLED!"`). Actual demo principal is **`DemoSession`**. |
| `Company`           | Reused `companySchema`                                          | **[PROPOSED binding]**  |         Read-only          | Fictional jewellery manufacturers, wholesalers, retailers.                                                                                                                                                                                                              |
| `Contact`           | Reused `contactSchema`                                          | **[PROPOSED binding]**  |         Read-only          | Fictional business contacts (`@*.demo.invalid`).                                                                                                                                                                                                                        |
| `Lead`              | Reused `leadSchema`                                             | **[PROPOSED binding]**  |         Read-only          | Fictional sales pipeline, notes, status history.                                                                                                                                                                                                                        |
| `Activity`          | Reused `activitySchema`                                         | **[PROPOSED binding]**  |         Read-only          | Fictional scored browsing/enquiry activities.                                                                                                                                                                                                                           |
| `Enquiry`           | Reused `enquirySchema`                                          | **[PROPOSED binding]**  | Read-only (analytics only) | Fictional enquiries for `ANA-02` attribution metrics.                                                                                                                                                                                                                   |
| `Campaign`          | Reused `campaignSchema`                                         | **[PROPOSED binding]**  |         Read-only          | Fictional `Draft`/`Active`/`Completed` campaigns.                                                                                                                                                                                                                       |
| `CampaignAccount`   | Reused `campaignAccountSchema`                                  | **[PROPOSED binding]**  |         Read-only          | Fictional company-campaign associations.                                                                                                                                                                                                                                |
| `DemoSession`       | **New** `demoSessionSchema`                                     |     **[PROPOSED]**      |   Read/Write (lifecycle)   | Active/revoked demo sessions; TTL index on `expiresAt`.                                                                                                                                                                                                                 |
| `DemoHandoffTicket` | **New** `demoHandoffTicketSchema`                               |     **[PROPOSED]**      |    Read/Write (handoff)    | Single-use 60s opaque handoff tickets; TTL index on `expiresAt`.                                                                                                                                                                                                        |
| `DemoErpContext`    | **New** `demoErpContextSchema`                                  |     **[PROPOSED]**      |    Read/Write (handoff)    | Short-lived Aurelia ERP showcase sandbox awareness records; TTL on `expiresAt`.                                                                                                                                                                                         |
| `DemoEvent`         | **New** `demoEventSchema`                                       |     **[PROPOSED]**      |   Append-only (TTL 30d)    | Demo lifecycle & engagement telemetry (never production `AuditLog`).                                                                                                                                                                                                    |

**Explicitly NOT registered in `marketpulse_demo`:**

- `RefreshToken`, `Invitation`, `AuditLog` (production security collections)
- `Task`, `Notification`, `Product`, `Inventory` (do not exist in repository)

> **Implementation note (D-03a):** Existing compiled production models already expose `Model.schema` (e.g., `Company.schema`, `Activity.schema`). D-03a registers those schemas directly onto the isolated `demoConnection` inside `server/src/config/demoDatabase.js` without editing any production model file (preserving protected stabilization file `activity.model.js` untouched). `connectDemoDatabase()` also uses an in-flight `connectPromise` mutex, a `connectionGeneration` counter to abort/close stale connections if `disconnectDemoDatabase()` runs mid-flight, and builds the frozen registry before publishing module state.

### 5.3 New Demo Collection Schemas **[PROPOSED]**

#### `demosessions` (`demoSession.model.js`)

| Field              | Type             | Required | Constraints / Index                                             |
| :----------------- | :--------------- | :------: | :-------------------------------------------------------------- |
| `sessionId`        | `String`         |   Yes    | `ds_<uuid>`, **unique index**                                   |
| `sessionTokenHash` | `String`         |   Yes    | SHA-256 hex (64 chars), **unique index**                        |
| `principalType`    | `String`         |   Yes    | Constant `"demo"`                                               |
| `createdAt`        | `Date`           |   Yes    | Default `Date.now`                                              |
| `lastSeenAt`       | `Date`           |   Yes    | Updated throttled (e.g., ≤1/min)                                |
| `expiresAt`        | `Date`           |   Yes    | **TTL index** `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`     |
| `revokedAt`        | `Date \| null`   |    No    | Default `null`                                                  |
| `revokedReason`    | `String \| null` |    No    | Enum: `["logout", "login_replaced", "admin_disabled", null]`    |
| `origin`           | `String`         |   Yes    | Allowed origin validated with `isValidOrigin()`, immutable      |
| `ipHashPrefix`     | `String`         |    No    | First 16 hex chars of `HMAC-SHA256(ip, RATE_LIMIT_HMAC_SECRET)` |
| `userAgent`        | `String`         |    No    | Truncated max 512 chars                                         |

_(One-way update guards block `replaceOne`, `upsert`, non-`$set` operators, immutable field edits including `expiresAt`, and clearing `revokedAt`/`revokedReason`.)_

#### `demohandofftickets` (`demoHandoffTicket.model.js`)

| Field                 | Type           | Required | Constraints / Index                                                                                                                 |
| :-------------------- | :------------- | :------: | :---------------------------------------------------------------------------------------------------------------------------------- |
| `ticketHash`          | `String`       |   Yes    | SHA-256 hex of 32-byte raw ticket, **unique index**                                                                                 |
| `parentDemoSessionId` | `String`       |   Yes    | Matches `DemoSession.sessionId`, indexed                                                                                            |
| `audience`            | `String`       |   Yes    | Constant `"aurelia-erp"`                                                                                                            |
| `targetOrigin`        | `String`       |   Yes    | Exact `new URL(env.DEMO_WEBSITE_URL).origin`                                                                                        |
| `createdAt`           | `Date`         |   Yes    | Default `Date.now`                                                                                                                  |
| `expiresAt`           | `Date`         |   Yes    | Strict max **60s** (`DEMO_HANDOFF_TTL_MS = DEMO_HANDOFF_MAX_TTL_MS = 60_000`), immutable, **TTL index** `{ expireAfterSeconds: 0 }` |
| `consumedAt`          | `Date \| null` |    No    | Default `null` (atomic single-use flip; one-way update guard prevents clearing)                                                     |
| `revokedAt`           | `Date \| null` |    No    | Set when parent demo session logs out (one-way update guard prevents clearing)                                                      |

_(`consumeTicket()` fails closed without querying MongoDB when `ticketHash` is not 64-hex SHA-256, `audience !== "aurelia-erp"`, `targetOrigin` fails `isValidOrigin()`, or `now` is not a valid `Date`.)_

#### `demoerpcontexts` (`demoErpContext.model.js`)

| Field                 | Type           | Required | Constraints / Index                                        |
| :-------------------- | :------------- | :------: | :--------------------------------------------------------- |
| `erpContextId`        | `String`       |   Yes    | `dec_<uuid>`, **unique index**                             |
| `contextTokenHash`    | `String`       |   Yes    | SHA-256 hex, **unique index**                              |
| `parentDemoSessionId` | `String`       |   Yes    | Indexed; verified active on status check                   |
| `audience`            | `String`       |   Yes    | Constant `"aurelia-erp"`                                   |
| `origin`              | `String`       |   Yes    | Exact `DEMO_WEBSITE_URL` origin                            |
| `expiresAt`           | `Date`         |   Yes    | Bounded to `<= parentDemoSession.expiresAt`, **TTL index** |
| `revokedAt`           | `Date \| null` |    No    | Default `null`                                             |
| `sandboxEventsCount`  | `Number`       |   Yes    | Bounded counter (max e.g. 100 events/context)              |

#### `demoevents` (`demoEvent.model.js`)

| Field           | Type             | Required | Constraints / Index                                                                                                                                                                                    |
| :-------------- | :--------------- | :------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eventType`     | `String`         |   Yes    | Enum: `DEMO_SESSION_STARTED`, `DEMO_SESSION_ENDED`, `DEMO_SESSION_EXPIRED`, `DEMO_HANDOFF_ISSUED`, `DEMO_HANDOFF_EXCHANGED`, `DEMO_HANDOFF_REJECTED`, `DEMO_POLICY_DENIED`, `DEMO_SANDBOX_INTERACTION` |
| `demoSessionId` | `String \| null` |    No    | Indexed with `occurredAt: -1`                                                                                                                                                                          |
| `sourceApp`     | `String`         |   Yes    | Enum: `["marketpulse", "aurelia-erp", "api"]`                                                                                                                                                          |
| `metadata`      | `Mixed`          |    No    | Strictly sanitized allowlisted fields (no raw tokens/tickets/PII)                                                                                                                                      |
| `requestId`     | `String`         |   Yes    | Correlates with `X-Request-Id`                                                                                                                                                                         |
| `ipHashPrefix`  | `String`         |    No    | HMAC prefix only (never raw IP)                                                                                                                                                                        |
| `occurredAt`    | `Date`           |   Yes    | **TTL index** `{ expireAfterSeconds: 2592000 }` (30 days)                                                                                                                                              |

---

## 6. Database Seeding & Production Safety Guard

### 6.1 Seed Script (`server/src/scripts/seedDemoDatabase.js` **[IMPLEMENTED — D-03a]**)

Modeled directly on the verified safety philosophy of [assertIsolatedTestDb.js](file:///Users/adityabathla9/Projects/MarketPulse/server/tests/helpers/assertIsolatedTestDb.js):

1. **Mandatory Production Refusal Guard (`assertSafeDemoMongoUri` / `assertSafeDemoConnectionDbName` in `server/src/config/demoUriGuard.js`):**
   - Requires explicit `MONGODB_DEMO_URI` (never falls back to `MONGODB_URI`).
   - Parses protocol, normalized hosts, decoded database name, and `authSource` without exposing credentials.
   - Rejects forbidden database names (`marketpulse`, `marketpulse_test`, `admin`, `local`, `config`), rejects `authSource` targeting forbidden production/test databases (while permitting legitimate Atlas `authSource=admin` or demo DB auth), and **refuses execution** unless `dbName === "marketpulse_demo"` (`marketpulse_test_demo` only when `allowTestDemoDb: true`).
   - Compares normalized `(hosts, dbName)` against `MONGODB_URI` (ignoring malformed `MONGODB_URI` so callers do not misattribute production URI parse errors) and **refuses execution** if identical.
   - Verifies live `connection.name === "marketpulse_demo"` **before** executing any write/delete.
   - Uses `isDirectScriptExecution()` (`pathToFileURL(path.resolve(argv1)).href`) to handle both relative and absolute CLI invocations safely.
   - Validates every generated document against its Mongoose schema (`validateDemoDatasetSchemas()`) and full cross-collection/same-company foreign keys (`validateDemoDatasetIntegrity()`) prior to any write.
   - `verifyDemoIndexes()` asserts index **properties** (`key`, `unique: true`, `expireAfterSeconds: 0`, `partialFilterExpression: { archivedAt: null }`), not names alone.
   - Supports `--dry-run` and requires explicit `--reset` flag before dropping/re-seeding fictional data.
   - Never prints credentials or full connection strings in logs or errors.

2. **Idempotent Fictional Jewellery ERP Dataset (exact counts from `buildDemoDataset()`):**
   - **Synthetic Demo Users (`users` in `marketpulse_demo` only):** `4` fictional display profiles (1 Sales Manager, 2 Sales Reps, 1 Marketing Manager) using reserved `.invalid` domain emails and unusable `passwordHash: "!DEMO_DISABLED!"`. **Zero Admin credentials seeded.**
   - **Companies:** `12` fictional Indian jewellery manufacturers, wholesalers, and retail chains across Jaipur, Mumbai, Surat, Ahmedabad, Chennai, Kolkata, Hyderabad, Bengaluru, Pune, Kochi, Indore, and Rajkot (spanning `Small`, `Medium`, `Large`, varied statuses, realistic `intentScore` 15–92 covering Low/Medium/High classifications).
   - **Contacts:** `16` fictional contacts linked to those companies with `.invalid` emails and masked/fictional phone numbers (e.g., `+91-00000-00001`).
   - **Leads:** `12` fictional leads across all `LEAD-01` statuses (`New`, `Contacted`, `Qualified`, `Proposal`, `Negotiation`, `Converted`, `Lost`), with `INR` estimated values, realistic `statusHistory`, `notes`, and deterministic dates anchored to `DEMO_SEED_ANCHOR_ISO`.
   - **Campaigns & CampaignAccounts:** `4` fictional campaigns (`Draft`, `Active`, `Completed`) with `10` `CampaignAccount` associations and realistic `targetedAt` windows.
   - **Activities & Enquiries:** `12` fictional browsing/brochure/enquiry activities and `3` matched enquiries pre-scored deterministically (`processingStatus: "scored"`, `pointsAwarded` matching `SCORE-01` weights) so Company Activity Timelines and `ANA-02` campaign attribution show meaningful metrics without running the production scoring sweeper.
   - **Deterministic IDs / Keys:** Seed uses deterministic natural keys (`eventId`, `name` / seed tags) so running without `--reset` is idempotent and creates zero duplicates.

---

## 7. Demo Read-Only Authorization Matrix

### 7.1 Principle: Fail-Closed Default-Deny Allowlist

Every request under `/api/v1/demo/*` passes through:

1. `demoEnabledGuard` — checks `env.DEMO_ACCESS_ENABLED === true` and `isDemoDbReady()`.
2. `demoRateLimiter` — endpoint-specific rate limiting.
3. For protected demo routes: `authenticateDemoSession` — validates `mp_demo_session` cookie against `marketpulse_demo.demosessions`.
4. `enforceDemoReadOnlyPolicy` — explicitly permits only the allowlisted `(method, route)` entries below. Any other route/method returns `403 DEMO_READ_ONLY` (or `403 DEMO_FORBIDDEN`) and logs `DEMO_POLICY_DENIED`.

### 7.2 Complete Endpoint Matrix

> **Implementation status (post-D-06 / R1):**
>
> - **Implemented:** D-03b session endpoints (`GET /status`, `POST /session`, `GET /me`, `POST /logout`), **all 17 D-04 read-only endpoints** under `/api/v1/demo/data/*` (including `GET /activities`, `GET /enquiries`, `GET /enquiries/:id`), D-05 MarketPulse frontend (`/demo`, `/demo/*` isolated under `DemoAuthProvider` + `demoApi.js`), and D-06 handoff endpoints (`POST /api/v1/demo/handoff`, `POST /api/v1/demo/handoff/exchange` using `#demoTicket=<64-hex>` fragment transfer, `DEMO_HANDOFF_RATE_LIMIT_CONFIG`: `create` **20 / 15m / IP**, `exchange` **30 / 15m / IP**).
> - **Still deferred:** `/api/v1/demo/erp/status`, `/api/v1/demo/erp/logout`, and `/api/v1/demo/events` (`DemoErpContext` / `DemoEvent` collections — Aurelia uses static tab-scoped `sessionStorage` context with `credentials: "omit"` instead).
> - **Deployment-gated:** Production `CLIENT_URL`, `DEMO_WEBSITE_URL`, `VITE_CLIENT_URL` (required in Aurelia production builds for strict `returnUrl` origin validation), and `COOKIE_SAME_SITE` same-site/reverse-proxy topology (cross-origin post-refresh `mp_demo_csrf` recovery remains gated on topology confirmation).

| Method                        | Route                                                        |               Allowed in Demo?               | Auth / Origin / CSRF                                                               | Demo DB Access                                                                          | Notes                                                                                    |
| :---------------------------- | :----------------------------------------------------------- | :------------------------------------------: | :--------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `GET`                         | `/api/v1/demo/status`                                        |  **YES** (public) **[IMPLEMENTED — D-03b]**  | None                                                                               | Health ping only                                                                        | Returns `{ enabled, available, sessionTtlMinutes? }`                                     |
| `POST`                        | `/api/v1/demo/session`                                       |  **YES** (public) **[IMPLEMENTED — D-03b]**  | Strict `Origin` (`CLIENT_URL`), `demoSessionRateLimiter` (`10/15m/IP`)             | Write `DemoSession`                                                                     | Rejects `409` if real `mp_access_token` is valid; returns `demoCsrfToken` in JSON        |
| `GET`                         | `/api/v1/demo/me`                                            |      **YES** **[IMPLEMENTED — D-03b]**       | `mp_demo_session`, `demoMeRateLimiter` (`120/15m/IP`)                              | Read `DemoSession`                                                                      | Returns sanitized demo principal + expiry (no `demoCsrfToken`)                           |
| `POST`                        | `/api/v1/demo/logout`                                        |      **YES** **[IMPLEMENTED — D-03b]**       | Strict `Origin`, conditional `X-CSRF-Token`, `demoLogoutRateLimiter` (`30/15m/IP`) | Update `DemoSession`, revoke pending `DemoHandoffTicket` (`consumedAt: null`)           | Idempotent when session cookie absent; clears both cookies                               |
| `POST`                        | `/api/v1/demo/handoff`                                       |       **YES** **[IMPLEMENTED — D-06]**       | `mp_demo_session`, strict `Origin` (`CLIENT_URL`), `X-CSRF-Token`, `20/15m/IP`     | Read `DemoSession`, insert `DemoHandoffTicket`                                          | Strict empty `{}` body; returns 60s single-use `/#demoTicket=<64-hex>` `handoffUrl`      |
| `POST`                        | `/api/v1/demo/handoff/exchange`                              | **YES** (w/ ticket) **[IMPLEMENTED — D-06]** | Strict `Origin` (`DEMO_WEBSITE_URL`), `30/15m/IP`                                  | Pre/post `DemoSession` liveness check + atomic `consumeTicket` w/ `parentDemoSessionId` | Strict `{ ticket, audience: "aurelia-erp" }`; returns no `Set-Cookie`, no raw tokens     |
| `GET`                         | `/api/v1/demo/erp/status`                                    |            **YES** **[DEFERRED]**            | `Authorization: Bearer <erpContextToken>`                                          | Read `DemoErpContext` + parent `DemoSession`                                            | Deferred — Aurelia currently uses tab-scoped `sessionStorage` context                    |
| `POST`                        | `/api/v1/demo/erp/logout`                                    |            **YES** **[DEFERRED]**            | `erpContextToken` + strict `Origin` (`DEMO_WEBSITE_URL`)                           | Revoke `DemoErpContext`                                                                 | Deferred                                                                                 |
| `POST`                        | `/api/v1/demo/events`                                        |            **YES** **[DEFERRED]**            | `erpContextToken` + strict `Origin` (`DEMO_WEBSITE_URL`) + rate limit              | Insert `DemoEvent` (capped 100/context)                                                 | Deferred — Aurelia currently suppresses all tracking/enquiry writes in demo mode         |
| `GET`                         | `/api/v1/demo/data/analytics/overview`                       |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `Contact`, `Lead`, `Campaign`                                           | Full demo-DB scope (`all` over fictional data only)                                      |
| `GET`                         | `/api/v1/demo/data/analytics/charts`                         |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `Lead`, `DemoUser`, `Campaign`, `CampaignAccount`, `Enquiry`            | Fictional rep names only                                                                 |
| `GET`                         | `/api/v1/demo/data/companies`                                |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `DemoUser`                                                              | Reuses `listCompaniesQuerySchema`                                                        |
| `GET`                         | `/api/v1/demo/data/companies/:id`                            |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `DemoUser`                                                              | Reuses `getCompanyByIdQuerySchema`                                                       |
| `GET`                         | `/api/v1/demo/data/companies/:id/activities`                 |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `Activity`                                                              | Reuses `listCompanyActivitiesQuerySchema`                                                |
| `GET`                         | `/api/v1/demo/data/companies/:id/campaigns`                  |                   **YES**                    | `mp_demo_session`                                                                  | Read `Company`, `CampaignAccount`, `Campaign`                                           | Read-only associations                                                                   |
| `GET`                         | `/api/v1/demo/data/contacts`                                 |                   **YES**                    | `mp_demo_session`                                                                  | Read `Contact`, `Company`, `DemoUser`                                                   | Reuses `listContactsQuerySchema` (applies `archivedAt: null` on company filter!)         |
| `GET`                         | `/api/v1/demo/data/contacts/:id`                             |                   **YES**                    | `mp_demo_session`                                                                  | Read `Contact`, `Company`, `DemoUser`                                                   | Reuses `getContactByIdQuerySchema`                                                       |
| `GET`                         | `/api/v1/demo/data/leads`                                    |                   **YES**                    | `mp_demo_session`                                                                  | Read `Lead`, `Company`, `Contact`, `DemoUser`                                           | Reuses `listLeadsQuerySchema`                                                            |
| `GET`                         | `/api/v1/demo/data/leads/:id`                                |                   **YES**                    | `mp_demo_session`                                                                  | Read `Lead`, `Company`, `Contact`, `DemoUser`                                           | Reuses `getLeadByIdQuerySchema`                                                          |
| `GET`                         | `/api/v1/demo/data/campaigns`                                |                   **YES**                    | `mp_demo_session`                                                                  | Read `Campaign`, `CampaignAccount`, `DemoUser`                                          | Reuses `listCampaignsQuerySchema`                                                        |
| `GET`                         | `/api/v1/demo/data/campaigns/:id`                            |                   **YES**                    | `mp_demo_session`                                                                  | Read `Campaign`, `CampaignAccount`, `DemoUser`                                          | Reuses `getCampaignByIdQuerySchema`                                                      |
| `GET`                         | `/api/v1/demo/data/campaigns/:id/audience`                   |                   **YES**                    | `mp_demo_session`                                                                  | Read `Campaign`, `CampaignAccount`, `Company`                                           | Reuses `listCampaignAudienceQuerySchema`                                                 |
| `GET`                         | `/api/v1/demo/data/campaigns/:id/analytics`                  |       **YES** **[IMPLEMENTED — D-04]**       | `mp_demo_session`, `240/15m/IP`                                                    | Read `Campaign`, `CampaignAccount`, `Company`, `Contact`, `Enquiry`, `Lead`             | Reuses `campaignAnalyticsQuerySchema`                                                    |
| `GET`                         | `/api/v1/demo/data/activities`                               |       **YES** **[IMPLEMENTED — D-04]**       | `mp_demo_session`, `240/15m/IP`                                                    | Read `Activity`, `Company`                                                              | `listDemoActivitiesQuerySchema` (`page`, `limit`, `companyId`, `eventType`)              |
| `GET`                         | `/api/v1/demo/data/enquiries`                                |       **YES** **[IMPLEMENTED — D-04]**       | `mp_demo_session`, `240/15m/IP`                                                    | Read `Enquiry`, `Company`, `Contact`, `Lead`                                            | `listDemoEnquiriesQuerySchema` (`matchStatus`, `processingState`, `companyId`, `search`) |
| `GET`                         | `/api/v1/demo/data/enquiries/:id`                            |       **YES** **[IMPLEMENTED — D-04]**       | `mp_demo_session`, `240/15m/IP`                                                    | Read `Enquiry`, `Company`, `Contact`, `Lead`                                            | Strict ObjectId param validation; safe public projection                                 |
| `POST`/`PATCH`/`PUT`/`DELETE` | `/api/v1/demo/data/*`                                        |               **DENY (`403`)**               | —                                                                                  | None                                                                                    | `DEMO_READ_ONLY`                                                                         |
| **ALL**                       | `/api/v1/{users,audit-logs,auth/invitations}/*`              |            **DENY (`401`/`403`)**            | —                                                                                  | None                                                                                    | Demo cookie not scoped to path & rejected if sent                                        |
| **ALL**                       | `/api/v1/{companies,contacts,leads,campaigns,analytics}/*`   |            **DENY (`401`/`403`)**            | —                                                                                  | None                                                                                    | Demo cookie not scoped to path & rejected by `verifyAccessToken()`                       |
| **ALL**                       | `/api/v1/companies/:id/{recalculate-intent,recover-scoring}` |            **DENY (`401`/`403`)**            | —                                                                                  | None                                                                                    | Production Admin-only                                                                    |

---

## 8. Complete Demo API Contracts & Error Responses

All responses follow the existing TDD Section 9 envelopes **[VERIFIED]**:

- Success: `{ "success": true, "data": { ... }, "message": "...", "meta": { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [] }, "requestId": "..." }`

### 8.1 `GET /api/v1/demo/status`

- **200 OK:** `{ enabled: true, available: true, sessionTtlMinutes: 60 }` (or `{ enabled: false, available: false }` when flag off — no internal error details leaked).

### 8.2 `POST /api/v1/demo/session`

- **Headers:** `Origin` must equal `CLIENT_URL` (strict — missing `Origin` denied with `403 DEMO_ORIGIN_DENIED`).
- **Body:** `{}` (empty strict object — rejects unexpected fields).
- **201 Created:**
  - Sets `mp_demo_session` (`HttpOnly`, `path: "/api/v1/demo"`) and `mp_demo_csrf` (`path: "/"`).
  - Body `data`:
    ```json
    {
      "user": {
        "id": "demo_ds_...",
        "principalType": "demo",
        "isDemo": true,
        "mode": "read_only",
        "firstName": "Demo",
        "lastName": "Explorer",
        "role": "demo_viewer",
        "roleLabel": "Demo Workspace (Read-Only)"
      },
      "demo": {
        "sessionId": "ds_...",
        "startedAt": "...",
        "expiresAt": "...",
        "remainingSeconds": 3600
      },
      "demoCsrfToken": "<64-hex>"
    }
    ```
- **Errors:** `403 DEMO_ORIGIN_DENIED`, `409 ACTIVE_REAL_SESSION`, `429 RATE_LIMIT_EXCEEDED`, `503 DEMO_UNAVAILABLE`.

### 8.3 `GET /api/v1/demo/me`

- **200 OK:** Same `data: { user, demo }` shape (does not re-issue `demoCsrfToken`).
- **Errors:** `401 DEMO_SESSION_REQUIRED`, `401 DEMO_SESSION_EXPIRED`, `401 DEMO_SESSION_REVOKED`, `503 DEMO_UNAVAILABLE`.

### 8.4 `POST /api/v1/demo/logout` **[IMPLEMENTED — D-03b]**

- **Headers:** `Origin === CLIENT_URL`, `X-CSRF-Token` (required whenever `mp_demo_session` cookie is present).
- **200 OK:** `{}` + clears `mp_demo_session` and `mp_demo_csrf` (idempotent when `mp_demo_session` is absent).
- **Errors:** `403 DEMO_ORIGIN_DENIED`, `403 DEMO_CSRF_INVALID`, `503 DEMO_UNAVAILABLE` (still clears browser cookies when DB unavailable or disabled).

### 8.5 `POST /api/v1/demo/handoff` **[IMPLEMENTED — D-06]**

- **Headers:** `Origin === CLIENT_URL`, `X-CSRF-Token`, Cookie `mp_demo_session`.
- **Rate limit:** `DEMO_HANDOFF_RATE_LIMIT_CONFIG.create` (`20 / 15m / IP`).
- **Body:** `{}` (strict empty object — rejects any client-supplied audience, origin, or session ID).
- **201 Created:** `{ ticket: "<64-hex>", audience: "aurelia-erp", targetOrigin: "<DEMO_WEBSITE_URL origin>", handoffUrl: "<DEMO_WEBSITE_URL>/#demoTicket=<64-hex>", expiresAt: "<ISO <= min(now+60s, parent.expiresAt)>", returnUrl: "<CLIENT_URL>/demo/dashboard" }`.
- **Errors:** `401 DEMO_SESSION_*`, `403 DEMO_ORIGIN_DENIED`, `403 DEMO_CSRF_INVALID`, `429 RATE_LIMIT_EXCEEDED`, `503 DEMO_UNAVAILABLE`.
- **Log redaction:** `*.ticket`, `*.ticketHash`, and `*.handoffUrl` are redacted in `server/src/config/logger.js`.

### 8.6 `POST /api/v1/demo/handoff/exchange` **[IMPLEMENTED — D-06]**

- **Headers:** `Origin === DEMO_WEBSITE_URL` (strict).
- **Rate limit:** `DEMO_HANDOFF_RATE_LIMIT_CONFIG.exchange` (`30 / 15m / IP`).
- **Body:** `{ "ticket": "<64-hex>", "audience": "aurelia-erp" }` (strict Zod).
- **200 OK:** (zero `Set-Cookie` headers; zero raw session tokens)
  ```json
  {
    "active": true,
    "mode": "read_only",
    "audience": "aurelia-erp",
    "sessionId": "ds_...",
    "expiresAt": "<ISO parentDemoSession.expiresAt>",
    "returnUrl": "<CLIENT_URL>/demo/dashboard"
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 DEMO_HANDOFF_INVALID` (unknown, expired, already consumed, wrong audience/origin, or mismatched parent session), `401 DEMO_SESSION_EXPIRED` (parent session revoked or expired), `403 DEMO_ORIGIN_DENIED`, `429 RATE_LIMIT_EXCEEDED`, `503 DEMO_UNAVAILABLE`.
- **Aurelia return URL validation (`VITE_CLIENT_URL`):** `demo-website` validates `returnUrl` strictly against `VITE_CLIENT_URL` (`https://` required in production builds; local development defaults to `http://localhost:5173`). Arbitrary HTTP(S) origins are rejected.

### 8.7 `GET /api/v1/demo/erp/status`, `POST /api/v1/demo/erp/logout`, `POST /api/v1/demo/events`

- **Auth:** `Authorization: Bearer <contextToken>` (ephemeral memory token bound to `DemoErpContext`, avoiding cross-domain cookies entirely!) + strict `Origin === DEMO_WEBSITE_URL` on `POST`.
- **`GET /api/v1/demo/erp/status` → 200:** `{ active: true, mode: "read_only", expiresAt, returnUrl, restrictions }`.
- **`POST /api/v1/demo/erp/logout` → 200:** `{}` (revokes `DemoErpContext` only).
- **`POST /api/v1/demo/events` → 202:** `{ accepted: true }` — strict Zod allowlist (`eventType` in `["sandbox_page_view", "sandbox_brochure_click", "sandbox_enquiry_blocked"]`, `page` max 100 chars); returns `429` if `sandboxEventsCount >= 100`.

### 8.8 Demo Read Data Endpoints (`/api/v1/demo/data/*`)

- Reuse exact **existing Zod query schemas** and **existing JSON response envelopes** from production modules **[VERIFIED]**:
  - `companies`: `listCompaniesQuerySchema` (`page`, `limit`, `archived`, `search`, `industry`, `location`, `companySize`, `status`, `sortBy`, `sortOrder`), `getCompanyByIdQuerySchema` (`includeArchived`)
  - `companies/:id/activities`: `listCompanyActivitiesQuerySchema` (`page`, `limit`, `eventType`)
  - `companies/:id/campaigns`: no extra query params
  - `contacts`: `listContactsQuerySchema` (`page`, `limit`, `archived`, `companyId`, `search`, `sortBy`, `sortOrder`), `getContactByIdQuerySchema`
  - `leads`: `listLeadsQuerySchema` (`page`, `limit`, `archived`, `companyId`, `assignedTo`, `status`, `followUpDue`, `search`, `sortBy`, `sortOrder`), `getLeadByIdQuerySchema`
  - `campaigns`: `listCampaignsQuerySchema`, `getCampaignByIdQuerySchema`, `listCampaignAudienceQuerySchema`, `campaignAnalyticsQuerySchema` (`from`, `to`, `includeArchived`)
  - `analytics`: `analyticsOverviewQuerySchema`, `analyticsChartsQuerySchema` (`from`, `to`, `highIntentLimit`)
- **All list endpoints enforce `API-01` pagination** (`page=1`, `limit=20`, `maxLimit=100`).
- **Any non-`GET` verb hitting `/api/v1/demo/data/*`** returns **`403 DEMO_READ_ONLY`**.

### 8.9 Standard Demo Error Codes

| HTTP Status | Error Code                          | Trigger                                                                              |
| :---------: | :---------------------------------- | :----------------------------------------------------------------------------------- |
|    `401`    | `DEMO_SESSION_REQUIRED`             | Missing `mp_demo_session` cookie                                                     |
|    `401`    | `DEMO_SESSION_EXPIRED`              | `DemoSession.expiresAt <= now`                                                       |
|    `401`    | `DEMO_SESSION_REVOKED`              | `DemoSession.revokedAt !== null`                                                     |
|    `401`    | `HANDOFF_TICKET_INVALID_OR_EXPIRED` | Missing, expired, already consumed, wrong audience/origin, or revoked parent session |
|    `403`    | `DEMO_READ_ONLY`                    | Any mutating HTTP method on `/api/v1/demo/data/*`                                    |
|    `403`    | `DEMO_FORBIDDEN`                    | Demo principal attempting Admin/production endpoint                                  |
|    `403`    | `DEMO_ORIGIN_DENIED`                | Missing or non-matching `Origin` / `Referer`                                         |
|    `403`    | `DEMO_CSRF_INVALID`                 | Missing or mismatched `X-CSRF-Token`                                                 |
|    `409`    | `ACTIVE_REAL_SESSION`               | Real authenticated user tries to start a demo session without logging out            |
|    `429`    | `RATE_LIMIT_EXCEEDED`               | Demo session / handoff / sandbox event limit exceeded                                |
|    `503`    | `DEMO_UNAVAILABLE`                  | `DEMO_ACCESS_ENABLED=false` or `marketpulse_demo` DB disconnected                    |

---

## 9. Cross-Application Handoff Protocol

1. **Ticket Generation:**
   - `rawTicket = generateOpaqueToken(32)` (256 bits of CSPRNG entropy, reused from [tokens.js](file:///Users/adityabathla9/Projects/MarketPulse/server/src/utils/tokens.js) **[VERIFIED]**).
   - `ticketHash = hashOpaqueToken(rawTicket)` (SHA-256).
   - Persist `DemoHandoffTicket` with `expiresAt = new Date(Date.now() + 60_000)`, `audience: "aurelia-erp"`, `targetOrigin: new URL(env.DEMO_WEBSITE_URL).origin`, `parentDemoSessionId`.
   - Cap active unconsumed tickets per `parentDemoSessionId` (e.g., max 5/min via rate limiter) and optionally revoke prior unconsumed tickets for the same session.
2. **Delivery:**
   - Return `redirectUrl = "${env.DEMO_WEBSITE_URL}/#demo_ticket=${rawTicket}"`.
   - Fragment (`#...`) is never sent in HTTP requests, server logs, proxy logs, or `Referer` headers.
   - `demo-website/src/App.jsx` reads `window.location.hash`, extracts `demo_ticket`, **immediately clears the URL** with `window.history.replaceState(null, "", window.location.pathname + window.location.search)` before awaiting the exchange network call.
3. **Atomic Single-Use Exchange:**
   - `DemoHandoffTicket.findOneAndUpdate({ ticketHash, audience: "aurelia-erp", targetOrigin: requestOrigin, consumedAt: null, revokedAt: null, expiresAt: { $gt: now } }, { $set: { consumedAt: now } }, { new: true })`.
   - MongoDB single-document atomic write guarantees **only one** caller wins even under concurrent replay.
   - Immediately fetch `DemoSession.findOne({ sessionId: ticket.parentDemoSessionId, revokedAt: null, expiresAt: { $gt: now } })`. If missing/revoked, fail with `401 HANDOFF_TICKET_INVALID_OR_EXPIRED` (ticket remains burned).
4. **Independent Aurelia Context & Logout Behavior:**
   - `exchange` returns an opaque `contextToken` stored **in React memory** (optionally mirrored to `sessionStorage` for soft reloads within the same tab, never `localStorage` so it dies with the tab and doesn't leak across windows).
   - **No cookie sharing** between MarketPulse and Aurelia ERP!
   - Clicking **"Exit Demo"** on Aurelia ERP calls `POST /api/v1/demo/erp/logout` (revokes `DemoErpContext` only, returns user to public showcase).
   - Clicking **"Sign out of Demo"** on MarketPulse revokes `DemoSession` **plus** all child `DemoHandoffTicket` and `DemoErpContext` documents.

---

## 10. CORS, CSRF & Origin Validation

- **CORS ([cors.js](file:///Users/adityabathla9/Projects/MarketPulse/server/src/config/cors.js) **[VERIFIED]**):**
  - Existing allowlist: `Set([env.CLIENT_URL, env.DEMO_WEBSITE_URL])`, `credentials: true`.
  - `"X-CSRF-Token"`, `"Authorization"`, and `"Content-Type"` are already allowed, so `cors.js` required **zero** modification for D-03b.
- **Strict Origin Validation (Proposed `requireDemoOrigin(allowedOrigin)`):**
  - Unlike production `validateOrigin` (which permits omitted `Origin` and `Referer` for Supertest/curl **[VERIFIED]**), demo state-changing endpoints (`POST /demo/session`, `/demo/logout`, `/demo/handoff`, `/demo/handoff/exchange`, `/demo/erp/logout`, `/demo/events`) **strictly require** a matching `Origin` header (falling back to `new URL(Referer).origin` only if `Origin` is absent; missing both → `403 DEMO_ORIGIN_DENIED`), matching the strict pattern already verified in [trackingSecurity.js](file:///Users/adityabathla9/Projects/MarketPulse/server/src/middleware/trackingSecurity.js).
  - Exact origin binding per endpoint:
    - `CLIENT_URL` only: `/demo/session`, `/demo/logout`, `/demo/handoff`
    - `DEMO_WEBSITE_URL` only: `/demo/handoff/exchange`, `/demo/erp/logout`, `/demo/events`
- **CSRF Protection (`demoCsrfProtection`):**
  - Timing-safe comparison (`crypto.timingSafeEqual`) of `X-CSRF-Token` against the dedicated `mp_demo_csrf` cookie (implemented in `demoCsrf.middleware.js` for D-03b). In cross-origin deployments where `document.cookie` cannot read the API host cookie, `POST /api/v1/demo/session` also returns `demoCsrfToken` in JSON for the client to retain in memory.
- **No Production Referer Leakage:** Add `Referrer-Policy: no-referrer` (or `strict-origin-when-cross-origin` via Helmet defaults) and ensure `requestLogger` never logs `authorization`, `cookie`, `x-demo-csrf-token`, or request body fields (`ticket`, `contextToken`).

---

## 11. Frontend Authentication State & Routing

### 11.1 MarketPulse Client (`client/`)

- **AuthProvider ([AuthProvider.jsx](file:///Users/adityabathla9/Projects/MarketPulse/client/src/app/providers/AuthProvider.jsx)):**
  - Extend context value with: `isDemo`, `demoMeta` (`{ sessionId, expiresAt, remainingSeconds }`), `demoCsrfToken` (memory ref/state), `startDemoSession()`, `openAureliaDemo()`.
  - On app mount (`restoreSession()`):
    1. Attempt `GET /api/v1/auth/me` (production).
    2. Only if `401` **and** user hasn't explicitly signed out (or if `demoService.isDemoHintSet()` is in `sessionStorage`), check `GET /api/v1/demo/me`. This avoids unnecessary `/demo/me` calls on unauthenticated landing visits while ensuring page reloads inside a demo stay in demo mode!
  - `logout()`: branches cleanly — calls `POST /api/v1/demo/logout` when `isDemo === true`, or existing `POST /api/v1/auth/logout` otherwise.
- **API Client ([api.js](file:///Users/adityabathla9/Projects/MarketPulse/client/src/services/api.js)):**
  - Add `/demo/` routes to `isAuthBypassRoute` so a `401` from `/demo/*` **never** triggers `/api/v1/auth/refresh`.
  - Provide a tiny URL selector helper (`dataPath(path, isDemo)`) returning `/demo/data${path}` when `isDemo === true`, or `${path}` for normal users — centralizing all demo API routing in one place.
  - Attach `X-CSRF-Token` on unsafe `/demo/*` requests.
  - On `401 DEMO_SESSION_EXPIRED` / `DEMO_SESSION_REVOKED`, invoke `onDemoExpiredHandler` → clear demo state and show clear expiry notice on `/login`.
  - On `403 DEMO_READ_ONLY`, surface a non-destructive toast/inline alert without logging the user out.
- **Route Guards ([ProtectedRoute.jsx](file:///Users/adityabathla9/Projects/MarketPulse/client/src/components/auth/ProtectedRoute.jsx) & [router.jsx](file:///Users/adityabathla9/Projects/MarketPulse/client/src/app/router.jsx)):**
  - Add `allowDemo` / `blockDemo` prop:
    - **Allowed in Demo:** `/dashboard`, `/companies`, `/companies/:id`, `/contacts`, `/leads`, `/leads/:id`, `/campaigns`, `/campaigns/:campaignId`, `/profile` (read-only Demo Workspace card, no password form).
    - **Blocked in Demo (redirect to `/dashboard` or render `UnauthorizedPage` with demo notice):** `/users`, `/audit-logs`, `/force-password-change`.
- **Note on Existing `usePermissions`:** Add `isDemo` boolean from `useAuth()`. When `isDemo === true`, `canReadDemoModule()` permits viewing Companies, Contacts, Leads, Campaigns, and Analytics, while `canMutate` is unconditionally `false`.

### 11.2 Aurelia ERP Showcase (`demo-website/`)

- **Routes unchanged:** `/`, `/product`, `/pricing`, `/about`, `/contact`.
- **`App.jsx` Demo Bootstrap:**
  - On mount, inspect `window.location.hash` for `#demo_ticket=...`, immediately strip fragment, call `POST /api/v1/demo/handoff/exchange`.
  - Store `{ contextToken, expiresAt, returnUrl, restrictions }` in React context/state (and mirror non-secret display state + `contextToken` optionally to `sessionStorage` with automatic cleanup on expiry/logout).
  - If an exchange fails (expired/replayed ticket), show a dismissible banner: _"Your demo handoff link has expired. Launch Aurelia ERP from MarketPulse Demo or continue browsing the public showcase."_
  - Poll/check expiry timer locally (`setTimeout` to `expiresAt`) so the UI transitions cleanly when expired without polling the server.

---

## 12. Demo-Mode UI & Interaction Requirements

### 12.1 MarketPulse Main App (`client/`)

| Surface                                              | Requirement in Demo Mode (`isDemo === true`)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login Page (`LoginPage.jsx`)**                     | Add secondary `"Continue as Demo User"` button (hidden or disabled gracefully if `GET /demo/status` reports `enabled: false`). Keep existing email/password form and split-screen layout intact (regression-checked by `e2e/login-page.spec.js`).                                                                                                                                                                                                                            |
| **Landing Page (`DemoSection.jsx`)**                 | Optional `"Try Live Demo"` CTA alongside `"Sign In"` pointing to `/login` or launching demo session directly (per D-03 polish choice).                                                                                                                                                                                                                                                                                                                                       |
| **Persistent Header Banner (`DashboardLayout.jsx`)** | Unmistakable subtle monochromatic/amber indicator: `"Demo Workspace · Read-Only · Expires in MM:SS"`, `"Open Aurelia ERP"` button (triggers handoff), and `"Exit Demo"` button.                                                                                                                                                                                                                                                                                              |
| **Sidebar Navigation**                               | Show: Dashboard, Companies, Contacts, Leads, Campaigns, Demo Info (`/profile`). Hide: User Management, Audit Logs.                                                                                                                                                                                                                                                                                                                                                           |
| **Companies / Contacts / Leads / Campaigns**         | Full search, filter, sort, pagination, tab switching, detail views, activity timeline, campaign attribution analytics, and read-only Campaign Associations panel work seamlessly. **Hide/disable:** Create, Edit, Assign, Archive, Restore, Status Transitions, Add Note, Recalculate Intent, Recover Scoring, Manage Audience (Add/Remove), and Bulk-Action mutation toolbars. CSV export disabled or explicitly labeled fictional/disabled per `permissions.canExportCsv`. |
| **Profile Page (`ProfilePage.jsx`)**                 | Display read-only Demo Explorer card (session start, expiry, read-only rules, exit demo). Hide password-change form. _(Coordinate any edit to `ProfilePage.jsx` with unmerged `d549698` before D-03.)_                                                                                                                                                                                                                                                                       |
| **Notifications Bell**                               | Remains non-interactive placeholder; tooltip shows `"Notifications unavailable in demo mode"`.                                                                                                                                                                                                                                                                                                                                                                               |
| **Accessibility**                                    | Banner uses `role="status"`/`aria-live="polite"`; disabled controls explain read-only state via `aria-label` or helper text.                                                                                                                                                                                                                                                                                                                                                 |

### 12.2 Aurelia ERP Showcase (`demo-website/`)

| Surface                             | Requirement in Demo Mode                                                                                                                                                                                                                                                           |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Top Demo Bar (`DemoLayout.jsx`)** | Slim banner: `"MarketPulse Demo Mode · Sandboxed Showcase (no live tracking or enquiries)"` + `"Return to MarketPulse"` link (`returnUrl`) + `"Exit Demo"` button.                                                                                                                 |
| **Consent Banner**                  | Suppressed/bypassed in demo mode (`trackingDisabled: true`) with footer badge displaying `"Tracking: Sandboxed (Demo)"`.                                                                                                                                                           |
| **Brochure Download**               | Static PDF remains downloadable; click emits optional bounded `POST /api/v1/demo/events` (`sandbox_brochure_click`) instead of real `/tracking/events`.                                                                                                                            |
| **Contact Page (`Contact.jsx`)**    | Form remains browsable; submit button displays `"Simulate Demo Enquiry (Disabled)"` or performs a pure client-side sandbox preview showing _"Demo mode: enquiries are sandboxed and are not submitted to MarketPulse."_ Never loads/calls Turnstile or `POST /tracking/enquiries`. |

---

## 13. Tracking & Enquiry Isolation

| Action                                   | Normal (Non-Demo) Flow **[VERIFIED]**                                                                                          | Demo Mode Flow **[PROPOSED]**                                                                                                                                |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page visit (`/`, `/product`, `/pricing`) | Consent-gated `POST /api/v1/tracking/events` → production `Activity` + scoring                                                 | Real event queue **never** enqueued/flushed; optional bounded `POST /api/v1/demo/events` → `marketpulse_demo.demoevents`                                     |
| Brochure download                        | Consent-gated `brochure_download` event → production `Activity`                                                                | Static PDF served locally; real tracking suppressed; optional sandbox event                                                                                  |
| Contact enquiry submit                   | Turnstile + `POST /api/v1/tracking/enquiries` → matches production `Contact`/`Company` → creates `Enquiry`, `Activity`, `Lead` | Real API **not called**; Turnstile **not loaded**; pure local sandbox feedback                                                                               |
| Background scoring sweeper               | `reconcilePendingAndDriftedScoring()` runs every 60s on production `mongoose.connection`                                       | **Never connects to `marketpulse_demo`**                                                                                                                     |
| Server-side defense-in-depth             | Public tracking endpoints keep `requireTrackingOrigin`, `verifyTrackingSiteKey`, 16KB limit, rate limit, Turnstile             | Demo DB holds only `.invalid` contact emails, so even an accidental un-sandboxed enquiry cannot match fictional demo contacts in production (and vice versa) |
| Lifecycle logging                        | Production `AuditLog` (`auditLog.model.js`)                                                                                    | Separate `marketpulse_demo.demoevents` (30d TTL) + Pino logs with `principalType: "demo"`                                                                    |

---

## 14. Threat Model & Security Mitigations

| Threat                                               | Vector                                                                                                     | Mitigation                                                                                                                                                                                                                        |
| :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **T-01: Production Data Leakage**                    | Missing query filter, `$lookup`, `.populate()`, or aggregation reading real CRM data.                      | Dedicated `marketpulse_demo` DB + separate Mongoose connection + separate `/api/v1/demo/data/*` routes + DB-isolation integration tests.                                                                                          |
| **T-02: Privilege Escalation / Token Confusion**     | Replaying `mp_demo_session` against production APIs or forging `role: "admin"`.                            | Distinct cookie (`mp_demo_session`, `path: "/api/v1/demo"`), opaque DB-backed session (never a JWT accepted by `verifyAccessToken()`), zero fifth role in `ROLES`, default-deny `demoPolicy`.                                     |
| **T-03: Write Bypass via Raw HTTP / DevTools**       | Bypassing disabled UI buttons and sending `POST`/`PATCH`/`DELETE` to `/api/v1/demo/data/*` or `/api/v1/*`. | Backend-enforced fail-closed route allowlist returns `403 DEMO_READ_ONLY`; demo cookie not even sent outside `/api/v1/demo`.                                                                                                      |
| **T-04: Handoff Ticket Theft / Replay**              | Interception via `Referer`, logs, history, or concurrent double-exchange.                                  | 256-bit CSPRNG opaque token, SHA-256 stored hash, `#demo_ticket=` URL fragment, immediate `history.replaceState` strip, 60s TTL, atomic `findOneAndUpdate`, exact `Origin` + `audience` + active `parentDemoSessionId` binding.   |
| **T-05: CSRF on Demo Session/Handoff/Logout**        | Malicious site triggering `POST /demo/session` or `/demo/handoff` from victim browser.                     | Strict `Origin` validation (missing `Origin` rejected) + timing-safe `X-CSRF-Token` double-submit verification.                                                                                                                   |
| **T-06: Abuse / DoS / Collection Bloat**             | Automated bots flooding `POST /api/v1/demo/session`, `/handoff`, or `/events`.                             | Strict IP rate limiters (`demoSessionRateLimiter`, `demoHandoffRateLimiter`, `demoEventsRateLimiter`), TTL indexes on all 4 new collections, 100-event cap per `DemoErpContext`, instant kill switch `DEMO_ACCESS_ENABLED=false`. |
| **T-07: Production Tracking/Enquiry Poisoning**      | Demo visitors triggering fake leads, intent score jumps, or exhausting Turnstile.                          | Complete client suppression in demo mode + Turnstile skipped + isolated `marketpulse_demo` DB + zero demo contact emails in production.                                                                                           |
| **T-08: Seed Script Accidentally Wiping Production** | Operator runs `seedDemoDatabase.js --reset` with wrong URI.                                                | `assertSafeDemoMongoUri()` refuses any DB name ≠ `marketpulse_demo` or matching `MONGODB_URI`, verifies live `connection.name`, validates schemas & index properties, supports `--dry-run`.                                       |
| **T-09: Audit Trail Pollution / PII Retention**      | Demo events flooding production `AuditLog` or storing raw visitor IPs.                                     | Separate `demoevents` collection with 30-day TTL and HMAC-SHA256 IP hash prefix only.                                                                                                                                             |
| **T-10: Production Session Clobbering**              | Signed-in employee clicks Demo button and loses real context or gets confused.                             | `POST /api/v1/demo/session` checks for valid `mp_access_token` and returns `409 ACTIVE_REAL_SESSION`.                                                                                                                             |
| **T-11: Open Redirect via Handoff**                  | Manipulated target URL redirects user to phishing site.                                                    | `redirectUrl` is constructed strictly server-side from allowlisted `env.DEMO_WEBSITE_URL` (never from client input).                                                                                                              |
| **T-12: ReDoS / Unbounded Queries in Demo Reads**    | Malicious regex search or massive `limit` query on demo endpoints.                                         | Reuses existing `escapeRegex`, `API-01` pagination (`maxLimit: 100`), and strict Zod query schemas.                                                                                                                               |

---

## 15. Testing & Acceptance Strategy

### 15.1 Required Test Suites (For D-03+ Implementation)

| Layer                        | Suite File **[PROPOSED]**                            | Key Assertions                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :--------------------------- | :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Server Unit**              | `server/tests/unit/d03a-demo-foundation.test.js`     | D-03a foundation, `assertSafeDemoMongoUri`, `env.js` validation, DB lifecycle mutex/abort, model guards, `consumeTicket` fail-closed, seed schema/FK/index property checks, relative/absolute CLI detection, `Activity` immutability hook execution.                                                                                                                                                                                                                         |
| **Server Integration (API)** | `server/tests/integration/demo-access-api.test.js`   | `POST /demo/session` happy/origin-denied/disabled/409-real-session; `GET /demo/me`; `POST /demo/logout` revokes parent + children; every mutation verb on `/demo/data/*` returns `403 DEMO_READ_ONLY`; handoff ticket happy/expired/replay/concurrent-race/wrong-origin/wrong-audience/revoked-parent; `mp_demo_session` rejected on production routes; `mp_access_token` rejected on demo routes.                                                                           |
| **Server Real-DB Isolation** | `server/tests/integration/demo-db-isolation.test.js` | Runs against isolated local replica set (`marketpulse_test` + `marketpulse_test_demo` — never Atlas); seeds sentinel doc in prod DB and fictional doc in demo DB; asserts **zero** sentinel leakage across every `/api/v1/demo/data/*` endpoint, `analytics/overview`, `analytics/charts`, and `campaigns/:id/analytics`; asserts `AuditLog` in prod DB receives **zero** demo writes; asserts scoring sweeper ignores demo DB; asserts `seedDemoDatabase.js` is idempotent. |
| **Client Unit / RTL**        | `client/tests/DemoAccessFlow.test.jsx`               | `"Continue as Demo User"` login flow; `dataPath()` switching; read-only UI control hiding across Dashboard/Companies/Contacts/Leads/Campaigns/Profile; Admin nav hidden; `403 DEMO_READ_ONLY` non-logout handling; expiry banner & logout flow; existing `LoginPage.test.jsx` & `AuthFlow.test.jsx` stay green.                                                                                                                                                              |
| **Demo Website RTL**         | `demo-website/tests/demoHandoff.test.jsx`            | `#demo_ticket=` extraction & immediate `history.replaceState` strip; valid exchange renders banner & return link; expired/invalid ticket shows safe fallback; tracking events suppressed & `POST /tracking/enquiries` never invoked in demo mode; existing `tracking.test.js` & `demoWebsite.test.jsx` stay green.                                                                                                                                                           |
| **Playwright E2E**           | `e2e/demo-access.spec.js`                            | Full journey: `/login` → Continue as Demo User → browse Dashboard, Companies, Contacts, Leads, Campaigns → verify mutation buttons absent → click Open Aurelia ERP → verify fragment stripped & banner visible → visit `/contact` (verify sandboxed) → Exit Demo → verify MarketPulse logout redirects to `/login`.                                                                                                                                                          |
| **CI Gate**                  | `.github/workflows/ci.yml`                           | Add `npm test --workspace=demo-website` + demo API/isolation tests (requires explicit approval for protected stabilization file).                                                                                                                                                                                                                                                                                                                                            |

### 15.2 D-02 Completion & Future Release Acceptance Gates

- Zero production DB queries executed by any `/api/v1/demo/*` request.
- Zero demo records written to production `AuditLog`, `Activity`, `Enquiry`, `Lead`, `Contact`, `Company`, `User`, or `RefreshToken`.
- Zero regressions across all existing server, client, demo-website, and Playwright test suites.
- `DEMO_ACCESS_ENABLED=false` cleanly disables demo access while keeping production 100% healthy.
- Manual desktop & mobile responsive verification of Demo banner, Login button, and Aurelia ERP demo bar.

---

## 16. Detailed File-Level Implementation Roadmap

_(Sequential phases for future D-03+ execution. Each phase requires its own test pass and review gate.)_

| Phase                                       | Goal                                                                                                            | Exact Files (Verified Existing vs. **[NEW]**)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| :------------------------------------------ | :-------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D-03a: Config, Demo DB & Safety Guard**   | Env flags, isolated connection, non-breaking schema exports, seed guard, cookie helpers                         | _Edit:_ `server/src/config/env.js`, `server/src/config/cookies.js`, `server/src/config/cors.js`, `server/src/middleware/rateLimiter.js`, additive `export { *Schema }` in existing model files (`user`, `company`, `contact`, `lead`, `activity`, `enquiry`, `campaign`, `campaignAccount`).<br>_[NEW]:_ `server/src/config/demoDatabase.js`, `server/src/modules/demo/demoSession.model.js`, `server/src/modules/demo/demoHandoffTicket.model.js`, `server/src/modules/demo/demoErpContext.model.js`, `server/src/modules/demo/demoEvent.model.js`, `server/src/scripts/seedDemoDatabase.js`, `server/tests/unit/demo-policy.test.js`.                                 |
| **D-03b: Demo Auth, Handoff & Read APIs**   | Session lifecycle, fail-closed policy, handoff protocol, `/api/v1/demo/data/*` reusing existing helpers/schemas | _Edit:_ `server/src/app.js` (mount `/api/v1/demo`), optional pure-helper/model-injection refactor in read functions where safe.<br>_[NEW]:_ `server/src/middleware/demoPolicy.js`, `server/src/modules/demo/demo.validation.js`, `server/src/modules/demo/demo.service.js`, `server/src/modules/demo/demoData.service.js`, `server/src/modules/demo/demo.controller.js`, `server/src/modules/demo/demo.routes.js`, `server/tests/integration/demo-access-api.test.js`, `server/tests/integration/demo-db-isolation.test.js`.                                                                                                                                            |
| **D-03c: MarketPulse Client Integration**   | Passwordless entry, auth state, route guards, read-only banner & controls across all modules                    | _Edit:_ `client/src/services/api.js`, `client/src/app/providers/AuthProvider.jsx`, `client/src/components/auth/ProtectedRoute.jsx`, `client/src/app/router.jsx`, `client/src/modules/auth/LoginPage.jsx`, `client/src/layouts/DashboardLayout.jsx`, module pages (`CompaniesPage`, `CompanyDetailsPage`, `ContactsPage`, `LeadsPage`, `LeadDetailsPage`, `CampaignsPage`, `CampaignDetailsPage`, `ProfilePage` — _resolve `d549698` first!_), module service files (apply `dataPath` helper), optional `DemoSection.jsx`.<br>_[NEW]:_ `client/src/modules/auth/demo.service.js`, `client/src/components/common/DemoBanner.jsx`, `client/tests/DemoAccessFlow.test.jsx`. |
| **D-03d: Aurelia ERP Showcase Integration** | Ticket fragment consumption, demo awareness banner, sandboxed tracking/enquiry                                  | _Edit:_ `demo-website/src/App.jsx`, `demo-website/src/components/DemoLayout.jsx`, `demo-website/src/pages/Contact.jsx`, `demo-website/src/tracking/tracker.js`.<br>_[NEW]:_ `demo-website/src/services/demoSessionApi.js`, `demo-website/tests/demoHandoff.test.jsx`.                                                                                                                                                                                                                                                                                                                                                                                                   |
| **D-03e: E2E, CI & Documentation Sync**     | Full Playwright flow, CI updates, synchronize existing repo docs                                                | _Edit:_ `.env.example`, `.github/workflows/ci.yml` _(approval required)_, `docs/API_DOCUMENTATION.md`, `docs/openapi.yaml`, `docs/DATABASE_DESIGN.md`, `docs/SECURITY_AND_RBAC.md`, `docs/MARKETPULSE_CONTEXT.md`.<br>_[NEW]:_ `e2e/demo-access.spec.js`.                                                                                                                                                                                                                                                                                                                                                                                                               |

> **Pre-D-03 Prerequisite:** Explicitly decide how to handle unmerged commit `d549698` on `stabilization/batch-2a-db-safety` (touches `ProfilePage.jsx` and `globals.css`) and confirm production deployment origins (`CLIENT_URL`, `DEMO_WEBSITE_URL`, API origin).

---

## 17. Deployment & Operational Requirements

### 17.1 Environment Variables **[PROPOSED]** (Add to `.env.example` in D-03)

| Variable                      | Required When              | Default   | Validation / Notes                                                                                                      |
| :---------------------------- | :------------------------- | :-------- | :---------------------------------------------------------------------------------------------------------------------- |
| `DEMO_ACCESS_ENABLED`         | Always                     | `"false"` | Boolean string (`"true" \| "false"`). Fail-closed default.                                                              |
| `MONGODB_DEMO_URI`            | `DEMO_ACCESS_ENABLED=true` | `""`      | Must match `^mongodb(\+srv)?:\/\/.+`; database name **must** be `marketpulse_demo`; **must** differ from `MONGODB_URI`. |
| `DEMO_SESSION_TTL_MINUTES`    | Optional                   | `60`      | Integer `15..120` (approved baseline: `60`; empty string resolves to `60`).                                             |
| `DEMO_HANDOFF_TTL_SECONDS`    | Optional                   | `60`      | Strict fixed `60` seconds (`DEMO_HANDOFF_TTL_MS = DEMO_HANDOFF_MAX_TTL_MS = 60_000`).                                   |
| `DEMO_COOKIE_SAME_SITE`       | Optional                   | `"lax"`   | Enum `strict \| lax \| none` (`none` requires `COOKIE_SECURE=true`).                                                    |
| `DEMO_RATE_LIMIT_SESSION_MAX` | Optional                   | `10`      | Per IP per 15 minutes on `POST /api/v1/demo/session`.                                                                   |
| `DEMO_RATE_LIMIT_HANDOFF_MAX` | Optional                   | `10`      | Per session per 5 minutes on `POST /api/v1/demo/handoff`.                                                               |
| `VITE_DEMO_ACCESS_ENABLED`    | Optional (client)          | `"false"` | Public UI hint only; server always enforces `DEMO_ACCESS_ENABLED`.                                                      |

### 17.2 Atlas & Hosting Configuration

- **Atlas DB Separation:** Create `marketpulse_demo` database inside the Atlas cluster (or a dedicated cluster tier for higher isolation) with a **separate least-privilege DB user** that has `readWrite` strictly on `marketpulse_demo` and **zero privileges on `marketpulse`**!
- **TLS / Node Runtime:** Local dev requires Node `24.x` LTS (`/usr/local/bin/node`) for Atlas TLS compatibility **[VERIFIED]**.
- **Reverse Proxy / Trust Proxy:** Respect existing `TRUST_PROXY` rules in `env.js` (never `"true"` **[VERIFIED]**) so IP-based demo rate limiters see real client IPs accurately.
- **Monitoring & Alerting:** Track structured Pino counts for `DEMO_SESSION_STARTED`, `DEMO_HANDOFF_REJECTED`, `DEMO_POLICY_DENIED`, and `429` spikes. Alert if `DEMO_POLICY_DENIED` spikes abnormally (potential write/escalation probing).
- **Operational Runbook:**
  - _Instant Kill Switch:_ Set `DEMO_ACCESS_ENABLED=false` and restart server — all demo endpoints immediately return `503 DEMO_UNAVAILABLE`; production traffic is unaffected.
  - _Refresh Fictional Data:_ Run `node server/src/scripts/seedDemoDatabase.js --dry-run` first, inspect counts, then `--reset` (strictly guarded against production).
  - _Backup Scope:_ Production backups target `marketpulse` only; `marketpulse_demo` is reproducible from `seedDemoDatabase.js`.
  - _Zero Secrets in Logs:_ Verify Pino redaction covers `authorization`, `cookie`, `x-demo-csrf-token`, `ticket`, `contextToken`, and `demoCsrfToken`.
