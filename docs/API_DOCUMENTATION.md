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

Most endpoints require `authenticate` + `authorize("admin")`; `/users/assignable` is also accessible to `sales_manager` (team-scoped).

| Method  | Endpoint                    | CSRF | Pagination                       | Description                                                                                                  |
| :------ | :-------------------------- | :--- | :------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `GET`   | `/users/assignable`         | No   | —                                | Lists active eligible sales users (`admin`: all; `sales_manager`: team-scoped)                               |
| `GET`   | `/users`                    | No   | `page=1`, `limit=20` (max `100`) | Lists users with optional `role`, `isActive`, `search` filters (`admin` only)                                |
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

| Method  | Endpoint                   | CSRF | Role / Ownership Scope (`RBAC-02` Option A)                                                                      | Description                                                                              |
| :------ | :------------------------- | :--- | :--------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `POST`  | `/companies`               | Yes  | `admin` (`all`), `sales_manager` (`team`; defaults `assignedTo` to self if omitted)                              | Creates a company; validates active sales assignee; logs `COMPANY_CREATED`               |
| `GET`   | `/companies`               | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`), `marketing_manager` (`campaign`) | Lists companies (`archived=false` default; `archived=true` for archived-only)            |
| `GET`   | `/companies/:id`           | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`), `marketing_manager` (`campaign`) | Returns company profile (`includeArchived=true` allows read-only archived view)          |
| `GET`   | `/companies/:id/campaigns` | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`), `marketing_manager` (`campaign`) | Read-only list of active `CampaignAccount` associations joined to non-archived campaigns |
| `PATCH` | `/companies/:id`           | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`, cannot change `assignedTo`)       | Updates editable company fields; logs `COMPANY_UPDATED`                                  |
| `PATCH` | `/companies/:id/assign`    | Yes  | `admin` (`all`), `sales_manager` (`team` — both current and target assignee must be in team)                     | Assigns/reassigns company to active sales user; logs `COMPANY_ASSIGNED`                  |
| `PATCH` | `/companies/:id/archive`   | Yes  | `admin` (`all`), `sales_manager` (`team`)                                                                        | Soft-archives company (`archivedAt = now`); logs `COMPANY_ARCHIVED`                      |
| `PATCH` | `/companies/:id/restore`   | Yes  | `admin` (`all`), `sales_manager` (`team`)                                                                        | Restores archived company (`archivedAt = null`); logs `COMPANY_RESTORED`                 |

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

## 6. Contact Management (`/api/v1/contacts`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie). State-changing `POST`/`PATCH` endpoints require `csrfProtection`. Archived contacts (`archivedAt != null`) are excluded from default listings (`DB-01`).

| Method  | Endpoint                | CSRF | Role / Ownership Scope (`RBAC-02`)                                                                                         | Description                                                                                |
| :------ | :---------------------- | :--- | :------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `POST`  | `/contacts`             | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned_companies`)                                   | Creates contact for an active company; logs `CONTACT_CREATED`                              |
| `GET`   | `/contacts`             | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned_companies`), `marketing_manager` (`campaign`) | Lists contacts (`archived=false` default; `archived=true` for archived-only)               |
| `GET`   | `/contacts/:id`         | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned_companies`), `marketing_manager` (`campaign`) | Returns contact details (`includeArchived=true` allows read-only archived view)            |
| `PATCH` | `/contacts/:id`         | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned_companies`)                                   | Updates contact; if `companyId` changes, validates target company scope; `CONTACT_UPDATED` |
| `PATCH` | `/contacts/:id/archive` | Yes  | `admin` only (`RBAC-02`)                                                                                                   | Soft-archives contact (`archivedAt = now`); logs `CONTACT_ARCHIVED`                        |
| `PATCH` | `/contacts/:id/restore` | Yes  | `admin` only (`RBAC-02`)                                                                                                   | Restores archived contact (`archivedAt = null`); logs `CONTACT_RESTORED`                   |

### Query Parameters (`GET /api/v1/contacts`, `API-01`)

- **Pagination:** `page` (int `>= 1`, default `1`), `limit` (int `1..100`, default `20`). Returns `meta: { page, limit, total, totalPages }`.
- **Filters:** `archived` (`"false"` | `"true"`, default `"false"`), `companyId` (24-char ObjectId), `search` (case-insensitive across `firstName`, `lastName`, `email`, `designation`, `phone`).
- **Sorting (allowlisted):** `sortBy` (`createdAt` | `firstName` | `lastName` | `email`, default `createdAt`), `sortOrder` (`asc` | `desc`, default `desc`).

### Error Cases

- `400 VALIDATION_ERROR` (strict Zod schema), `400 INVALID_ID` (malformed `:id`), `403 PERMISSION_DENIED` / `403 FORBIDDEN` (cross-company, cross-team, or non-Admin archive/restore), `404 COMPANY_NOT_FOUND` / `404 CONTACT_NOT_FOUND`, `409 CONTACT_NOT_ARCHIVED`.

## 7. Lead Management (`/api/v1/leads`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie). State-changing `POST`/`PATCH` endpoints require `csrfProtection`. Marketing Managers have no access (`403 PERMISSION_DENIED`). Archived leads (`archivedAt != null`) are excluded from default listings (`DB-01`).

| Method  | Endpoint             | CSRF | Role / Ownership Scope (`RBAC-02`)                                             | Description                                                                                               |
| :------ | :------------------- | :--- | :----------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `POST`  | `/leads`             | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Creates lead for active company (validates optional same-company `contactId`); `LEAD_CREATED`             |
| `GET`   | `/leads`             | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Lists leads (`archived=false` default; `archived=true` for archived-only)                                 |
| `GET`   | `/leads/:id`         | No   | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Returns lead details including `notes` and `statusHistory` (`includeArchived=true` supported)             |
| `PATCH` | `/leads/:id`         | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Updates `title`, `contactId`, `estimatedValue`, `currency`, `nextFollowUpAt`; `LEAD_UPDATED`              |
| `PATCH` | `/leads/:id/status`  | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Transitions status per `LEAD-01` (`409` on invalid transition); sets `convertedAt`; `LEAD_STATUS_CHANGED` |
| `PATCH` | `/leads/:id/assign`  | Yes  | `admin` (`all`), `sales_manager` (`team`)                                      | Assigns/reassigns lead to active sales user (`422` if inactive/non-sales); `LEAD_ASSIGNED`                |
| `POST`  | `/leads/:id/notes`   | Yes  | `admin` (`all`), `sales_manager` (`team`), `sales_representative` (`assigned`) | Appends timestamped note (`text`, `createdBy`, `createdAt`); `LEAD_NOTE_ADDED`                            |
| `PATCH` | `/leads/:id/archive` | Yes  | `admin` only (`RBAC-02`)                                                       | Soft-archives lead (`archivedAt = now`); logs `LEAD_ARCHIVED`                                             |
| `PATCH` | `/leads/:id/restore` | Yes  | `admin` only (`RBAC-02`)                                                       | Restores archived lead (`archivedAt = null`); logs `LEAD_RESTORED`                                        |

### `LEAD-01` Allowed Status Transitions

- `New` → `Contacted`, `Lost`
- `Contacted` → `Qualified`, `Lost`
- `Qualified` → `Proposal`, `Lost`
- `Proposal` → `Negotiation`, `Lost`
- `Negotiation` → `Converted`, `Lost`
- `Lost` → `Contacted`
- `Converted` → _(none; terminal in V1)_

### Query Parameters (`GET /api/v1/leads`, `API-01`)

- **Pagination:** `page` (int `>= 1`, default `1`), `limit` (int `1..100`, default `20`).
- **Filters:** `archived` (`"false"` | `"true"`), `companyId`, `assignedTo`, `status` (`New`..`Lost`), `followUpDue` (`"true"` | `"false"`), `search` (`title`).
- **Sorting (allowlisted):** `sortBy` (`createdAt` | `updatedAt` | `estimatedValue` | `nextFollowUpAt` | `title` | `status`, default `createdAt`), `sortOrder` (`asc` | `desc`, default `desc`).

### Error Cases

- `400 VALIDATION_ERROR` (strict Zod schema), `400 INVALID_ID`, `403 PERMISSION_DENIED` / `403 FORBIDDEN`, `404 COMPANY_NOT_FOUND` / `404 LEAD_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION` / `409 LEAD_NOT_ARCHIVED`, `422 INVALID_CONTACT` (cross-company or archived contact) / `422 INVALID_ASSIGNEE`.

## 8. Website Activity Tracking (`/api/v1/tracking` & `/api/v1/companies/:id/activities`)

Public tracking endpoints enforce `validateOrigin` (`DEMO_WEBSITE_URL` / `CLIENT_URL`), `trackingRateLimiter` (60 req/min/IP), a `16KB` payload limit, and strict Zod validation. Persisted activities are scored deterministically by the Phase 6 scoring engine (`scoreActivityById`) after ingestion commits.

| Method | Endpoint                    | Auth   | Origin / CSRF                | Description                                                                                                                                                                                                                                                                                            |
| :----- | :-------------------------- | :----- | :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/tracking/events`          | Public | `validateOrigin`             | Ingests anonymous browsing/brochure events (`homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `repeated_visit`) idempotently (`201` new, `200` duplicate `eventId`); anonymous events score `0` points under Option A                                                 |
| `POST` | `/tracking/enquiries`       | Public | `validateOrigin`             | Persists contact enquiry; associates strictly on existing active CRM Contact without conflicts; creates `Lead` + `AuditLog` + `Activity` transactionally (or via fenced lease recovery); scores matched `contact_form_submission` (`+30`); preserves unmatched/ambiguous enquiries (`companyId: null`) |
| `GET`  | `/companies/:id/activities` | Cookie | `RBAC-02` (`VIEW_COMPANIES`) | Lists paginated activities for an active company (`API-01`: `page`, `limit`, optional `eventType`)                                                                                                                                                                                                     |

## 9. Buying-Intent Scoring & Admin Recovery (`/api/v1/companies/:id/*`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie), `authorize("admin")`, and `csrfProtection`. Archived companies (`archivedAt != null`) return `404 COMPANY_NOT_FOUND`.

| Method | Endpoint                            | CSRF | Role    | Description                                                                                                                                                                                                                                                                                                     |
| :----- | :---------------------------------- | :--- | :------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/companies/:id/recalculate-intent` | Yes  | `admin` | Chronologically re-evaluates all company activities, updates `Company.intentScore` (0–100) and `intentClassification` (`Low`/`Medium`/`High`), and logs `COMPANY_INTENT_RECALCULATED`                                                                                                                           |
| `POST` | `/companies/:id/recover-scoring`    | Yes  | `admin` | Bounded per-company recovery (`limit` `1..50`, default `25`) for `pending_scoring` and `scoring_failed` activities; returns `eligibleFound`, `selectedCount`, `processedCount`, `skippedCount`, `failedCount`, fresh post-processing `remainingEligibleCount`, `hasMore`, `auditRecorded`, and sanitized errors |

## 10. Marketing Campaign Management (`/api/v1/campaigns`, Phase 7 `P7-02` & `P7-03`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie) and `authorizeCapability` (`MANAGE_CAMPAIGNS` / `MANAGE_CAMPAIGN_AUDIENCE` — `admin` and `marketing_manager` only; `sales_manager` and `sales_representative` receive `403 PERMISSION_DENIED`). State-changing `POST`/`PATCH`/`DELETE` endpoints require `csrfProtection`.

| Method   | Endpoint                             | CSRF | Role                         | Description                                                                                                                                                                                                                                                                                                                                                                          |
| :------- | :----------------------------------- | :--- | :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/campaigns`                         | Yes  | `admin`, `marketing_manager` | Creates a campaign (`Draft`/`Active`/`Completed`), validates `BUSINESS_TIMEZONE` dates & optional `targetCompanyCount` (`CAMP-01`); logs `CAMPAIGN_CREATED`                                                                                                                                                                                                                          |
| `GET`    | `/campaigns`                         | No   | `admin`, `marketing_manager` | Lists campaigns with active `associatedCompanyCount` (`includeArchived=false` default; `includeArchived=true` includes archived); supports `status`, `search`, allowlisted `sortBy`/`sortOrder`, `API-01` paging                                                                                                                                                                     |
| `GET`    | `/campaigns/:id`                     | No   | `admin`, `marketing_manager` | Returns campaign details + `associatedCompanyCount` (`includeArchived=true` supported)                                                                                                                                                                                                                                                                                               |
| `PATCH`  | `/campaigns/:id`                     | Yes  | `admin`, `marketing_manager` | Partially updates active campaign; validates effective dates via `validateEffectiveCampaignDates()`; logs `CAMPAIGN_UPDATED` & checks `CAMPAIGN_TARGET_REACHED`                                                                                                                                                                                                                      |
| `PATCH`  | `/campaigns/:id/archive`             | Yes  | `admin`, `marketing_manager` | Soft-archives campaign via `archivedAt` (preserves historical `CampaignAccount` rows; excludes from Marketing Manager scope); logs `CAMPAIGN_ARCHIVED`                                                                                                                                                                                                                               |
| `PATCH`  | `/campaigns/:id/restore`             | Yes  | `admin`, `marketing_manager` | Restores archived campaign (`409 CAMPAIGN_NOT_ARCHIVED` if active); logs `CAMPAIGN_RESTORED`                                                                                                                                                                                                                                                                                         |
| `GET`    | `/campaigns/:id/audience`            | No   | `admin`, `marketing_manager` | Returns `associatedCompanies` and paginated `matchingCompanies` (non-archived companies matching industry, location, `minimumIntentScore`, `targetCompanySize`)                                                                                                                                                                                                                      |
| `POST`   | `/campaigns/:id/audience`            | Yes  | `admin`, `marketing_manager` | Associates 1–100 active companies idempotently (`E11000`-safe); returns `200` (`partialSuccess: false`) on full success, `207` (`partialSuccess: true`, `addedCompanyIds`, `skippedDuplicateIds`, `failedCompanyId`, `associatedCount`, `targetReached`) on mid-batch partial failure, or `500` (`CAMPAIGN_AUDIENCE_AUDIT_FAILED` details if secondary audit fails after insertions) |
| `DELETE` | `/campaigns/:id/audience/:companyId` | Yes  | `admin`, `marketing_manager` | Soft-archives company association (`CampaignAccount.archivedAt`) from active campaign without deleting historical `CampaignAccount` or CRM/history records; logs `CAMPAIGN_AUDIENCE_UPDATED`                                                                                                                                                                                         |
| `GET`    | `/campaigns/:id/analytics`           | No   | `admin`, `marketing_manager` | Returns `ANA-02` campaign attribution metrics (`activeAssociatedCompanyCount`, `historicalAssociationCount`, `targetedContactCount`, `enquiriesCount`, `eligibleLeadsCreated`, `convertedLeads`, `conversionRate`, `leadsByStatus`) via MongoDB aggregation; supports `from`, `to` (`BUSINESS_TIMEZONE`), and `includeArchived=true`                                                 |

## 11. Analytics Dashboard (`/api/v1/analytics`, Phase 8 `P8-02` & `P8-03`)

All endpoints require `authenticate` (HTTP-only `mp_access_token` cookie) and `authorizeCapability(CAPABILITIES.VIEW_ANALYTICS)`. Data visibility is strictly enforced by `RBAC-02` before MongoDB aggregation (`admin`: `all`; `sales_manager`: `team` via `getTeamMemberIds` including historical inactive direct reports; `sales_representative`: `own`; `marketing_manager`: `campaign` via `getCampaignScopedCompanyIds`). Hidden KPI and chart keys are omitted from responses (never returned as `0`).

| Method | Endpoint              | CSRF | Role / Scope (`RBAC-02`)                                                                                                                                | Description                                                                                                                                                                                                            |
| :----- | :-------------------- | :--- | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/analytics/overview` | No   | `admin` (`all`), `sales_manager` (`team`, no campaigns), `sales_representative` (`own`, no campaigns), `marketing_manager` (`campaign`, no sales leads) | Returns permitted snapshot & `ANA-01` cohort KPIs (`totalCompanies`, `totalContacts`, `totalLeads`, `highIntentCompanies`, `activeCampaigns`, `convertedLeads`, `conversionRate`, `estimatedRevenuePipeline` INR-only) |
| `GET`  | `/analytics/charts`   | No   | Same `RBAC-02` matrix                                                                                                                                   | Returns permitted chart datasets (`leadsByStatus`, `companiesByIndustry`, `monthlyLeadGeneration`, `campaignPerformance`, `highIntentCompanies`, `salesRepPerformance`)                                                |

### Query Parameters

- `from` (optional `YYYY-MM-DD` or ISO-8601 datetime with explicit offset/`Z`): `YYYY-MM-DD` normalizes to inclusive local day start in `BUSINESS_TIMEZONE` (`Asia/Kolkata` default); ISO datetime preserves the exact UTC instant.
- `to` (optional `YYYY-MM-DD` or ISO-8601 datetime with explicit offset/`Z`): `YYYY-MM-DD` normalizes to exclusive next-day UTC boundary in `BUSINESS_TIMEZONE`; ISO datetime preserves the exact UTC instant. Normalized range must satisfy `to > from` (`400 VALIDATION_ERROR` otherwise).
- `highIntentLimit` (`/analytics/charts` only, optional integer `1..20`, default `10`): Top-N limit for `highIntentCompanies`.
