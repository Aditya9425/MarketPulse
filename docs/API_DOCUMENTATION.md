# MarketPulse — API Documentation

> **Base URL:** `/api/v1`
> **Machine-Readable Spec:** [openapi.yaml](file:///Users/adityabathla9/Projects/MarketPulse/docs/openapi.yaml)
> **Response Envelopes:** `{ success: true, data, message, meta }` / `{ success: false, error: { code, message, details }, requestId }`

---

## 1. Health

- `GET /api/v1/health` — Public. Returns `200` when MongoDB Atlas ping succeeds, `503 SERVICE_UNAVAILABLE` otherwise.

## 2. Authentication (`/api/v1/auth`)

| Method   | Endpoint                   | Auth   | CSRF   | Role    | Description                                                                                  |
| :------- | :------------------------- | :----- | :----- | :------ | :------------------------------------------------------------------------------------------- |
| `GET`    | `/auth/csrf`               | Public | No     | Any     | Issues `mp_csrf_token` cookie                                                                |
| `POST`   | `/auth/login`              | Public | Origin | Any     | Authenticates user, sets HttpOnly `mp_access_token`, `mp_refresh_token`, and `mp_csrf_token` |
| `POST`   | `/auth/refresh`            | Cookie | Yes    | Any     | Atomically rotates refresh token; detects reuse and revokes family                           |
| `POST`   | `/auth/logout`             | Cookie | Yes    | Any     | Revokes active refresh token and clears cookies                                              |
| `GET`    | `/auth/me`                 | Cookie | No     | Any     | Returns current active user (no `passwordHash`)                                              |
| `POST`   | `/auth/change-password`    | Cookie | Yes    | Any     | Verifies current password, updates hash, revokes all active sessions                         |
| `GET`    | `/auth/invitations/verify` | Public | No     | Any     | Validates `?token=` without consuming it                                                     |
| `POST`   | `/auth/invitations/accept` | Public | Origin | Any     | Atomically consumes single-use invitation, creates user, starts session                      |
| `POST`   | `/auth/invitations`        | Cookie | Yes    | `admin` | Creates expiring invitation; returns raw `inviteToken` once                                  |
| `GET`    | `/auth/invitations`        | Cookie | No     | `admin` | Lists recent invitations (without `tokenHash`)                                               |
| `DELETE` | `/auth/invitations/:id`    | Cookie | Yes    | `admin` | Revokes unused invitation                                                                    |

## 3. User Management (`/api/v1/users`)

All endpoints require `authenticate` + `authorize("admin")`.

| Method  | Endpoint                    | CSRF | Pagination                       | Description                                                                                                  |
| :------ | :-------------------------- | :--- | :------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `GET`   | `/users`                    | No   | `page=1`, `limit=20` (max `100`) | Lists users with optional `role`, `isActive`, `search` filters                                               |
| `PATCH` | `/users/:id/role`           | Yes  | —                                | Updates `role` and optional `managerId` (guards against self-demotion)                                       |
| `PATCH` | `/users/:id/status`         | Yes  | —                                | Activates/deactivates user (revokes all refresh tokens on deactivation)                                      |
| `POST`  | `/users/:id/password-reset` | Yes  | —                                | Generates one-time temp password, sets `mustChangePassword=true`, revokes sessions (blocks self-reset `409`) |

## 4. Audit Logs (`/api/v1/audit-logs`)

- `GET /api/v1/audit-logs` — `admin` only.
  - **Server-supported query parameters:** `page` (default `1`), `limit` (default `20`, max `100`), `action` (exact match), `entityType` (exact match).
  - **Client-side scope:** [AuditLogsPage.jsx](file:///Users/adityabathla9/Projects/MarketPulse/client/src/modules/audit/AuditLogsPage.jsx) filters by `actor`/`entityId` and `fromDate`/`toDate` strictly within the currently fetched page (bounded to `limit=20`). Full-collection search/date-range filtering would require a future backend query-parameter enhancement.
  - **Immutability:** Read-only; updates and deletes are blocked at both API and Mongoose layers.

## 5. Company Management (`/api/v1/companies`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie). State-changing `POST`/`PATCH` endpoints require `csrfProtection` (`mp_csrf_token` cookie + `X-CSRF-Token` header + Origin allowlist). Archived companies (`archivedAt != null`) are excluded from all standard list, detail, update, assign, and archive operations (`DB-01`).

| Method  | Endpoint                 | CSRF | Role / Ownership Scope (`RBAC-02` Option A)                                                                      | Description                                                                     |
| :------ | :----------------------- | :--- | :--------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `POST`  | `/companies`             | Yes  | `admin` (`all`), `sales_manager` (`team`; defaults `assignedTo` to self if omitted)                              | Creates a company; validates active sales assignee; logs `COMPANY_CREATED`      |
| `GET`   | `/companies`             | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`), `marketing_manager` (`campaign`) | Lists companies (`archived=false` default; `archived=true` for archived-only)   |
| `GET`   | `/companies/:id`         | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`), `marketing_manager` (`campaign`) | Returns company profile (`includeArchived=true` allows read-only archived view) |
| `PATCH` | `/companies/:id`         | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`, cannot change `assignedTo`)       | Updates editable company fields; logs `COMPANY_UPDATED`                         |
| `PATCH` | `/companies/:id/assign`  | Yes  | `admin` (`all`), `sales_manager` (`team` — both current and target assignee must be in team)                     | Assigns/reassigns company to active sales user; logs `COMPANY_ASSIGNED`         |
| `PATCH` | `/companies/:id/archive` | Yes  | `admin` (`all`), `sales_manager` (`team`)                                                                        | Soft-archives company (`archivedAt = now`); logs `COMPANY_ARCHIVED`             |
| `PATCH` | `/companies/:id/restore` | Yes  | `admin` (`all`), `sales_manager` (`team`)                                                                        | Restores archived company (`archivedAt = null`); logs `COMPANY_RESTORED`        |

### Query Parameters (`GET /api/v1/companies`, `API-01`)

- **Pagination:** `page` (int `>= 1`, default `1`), `limit` (int `1..100`, default `20`). Returns `meta: { page, limit, total, totalPages }`.
- **Archival Filter:** `archived` (`"false"` | `"true"`, default `"false"`). `"false"` returns active companies (`archivedAt: null`); `"true"` returns archived companies (`archivedAt != null`). `GET /companies/:id` supports `includeArchived` (`"false"` | `"true"`, default `"false"`).
- **Search & Filters:** `search` (case-insensitive across `name`, `industry`, `website`, `location.city`, `location.country`), `industry` (case-insensitive), `location` (case-insensitive across `city`, `state`, `country`), `companySize` (`Small` | `Medium` | `Large`), `status` (`Prospect` | `Customer` | `Inactive`).
- **Sorting (allowlisted):** `sortBy` (`intentScore` | `annualRevenue` | `createdAt` | `name`, default `createdAt`), `sortOrder` (`asc` | `desc`, default `desc`).

### Validation & Error Responses

- **Mass-assignment protection:** `.strict()` Zod schemas reject `intentScore`, `intentClassification`, `createdBy`, and `archivedAt` (`400 VALIDATION_ERROR`).
- **Invalid `:id`:** Non-ObjectId `:id` returns `400 INVALID_ID`.
- **Invalid assignee:** Inactive or non-sales user (`marketing_manager`) returns `422 INVALID_ASSIGNEE`.
- **Cross-scope / unauthorized access:** Returns `403 PERMISSION_DENIED` (capability) or `403 FORBIDDEN` (record ownership).
- **Missing / archived company:** Returns `404 COMPANY_NOT_FOUND`.
- **Already active on restore:** `PATCH /companies/:id/restore` returns `409 COMPANY_NOT_ARCHIVED` if the company is not archived.
