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
