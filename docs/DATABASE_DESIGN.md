# MarketPulse — Database Design

> **Database:** MongoDB Atlas (`marketpulse`) via Mongoose ODM
> **Status:** Phase 2 (`Users`, `RefreshTokens`, `Invitations`, `AuditLogs`), Phase 3 (`Companies`), Phase 4 (`Contacts`, `Leads`), Phase 5 (`Activities`, `Enquiries`), and Phase 7 Foundation (`Campaigns`, `CampaignAccounts`) Schemas Implemented; Phases 8–9 Collections Planned per TDD Section 7.

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : "owns sessions"
  USERS ||--o{ INVITATIONS : "invitedBy"
  USERS ||--o{ AUDIT_LOGS : "actorId"
  USERS ||--o{ USERS : "managerId (Team)"
  USERS ||--o{ COMPANIES : "assignedTo / createdBy"
  COMPANIES ||--o{ CONTACTS : "companyId"
  COMPANIES ||--o{ LEADS : "companyId"
  CONTACTS ||--o{ LEADS : "contactId (optional)"
  USERS ||--o{ LEADS : "assignedTo / createdBy"
  USERS ||--o{ CAMPAIGNS : "createdBy"
  CAMPAIGNS ||--o{ CAMPAIGN_ACCOUNTS : "campaignId"
  COMPANIES ||--o{ CAMPAIGN_ACCOUNTS : "companyId"
```

---

## 2. Implemented Collections (Phase 2)

### 2.1 `Users` (`server/src/modules/users/user.model.js`)

| Field                    | Type       | Required | Constraints / Notes                                                         |
| :----------------------- | :--------- | :------- | :-------------------------------------------------------------------------- |
| `_id`                    | `ObjectId` | Yes      | Primary key                                                                 |
| `firstName`              | `String`   | Yes      | Trimmed, 1–60 chars                                                         |
| `lastName`               | `String`   | Yes      | Trimmed, 1–60 chars                                                         |
| `email`                  | `String`   | Yes      | Trimmed, lowercase, max 254 chars, **unique index**                         |
| `passwordHash`           | `String`   | Yes      | bcrypt hash, `select: false`, stripped in `toJSON`/`toObject`               |
| `role`                   | `String`   | Yes      | Enum: `admin`, `sales_manager`, `sales_representative`, `marketing_manager` |
| `managerId`              | `ObjectId` | No       | Ref `Users`, reporting `sales_manager` for team scope                       |
| `isActive`               | `Boolean`  | Yes      | Default `true`; inactive users cannot authenticate or refresh               |
| `mustChangePassword`     | `Boolean`  | Yes      | Default `false`; set `true` on Admin reset, cleared on password change      |
| `emailVerifiedAt`        | `Date`     | No       | Set on invitation acceptance / bootstrap                                    |
| `invitedBy`              | `ObjectId` | No       | Ref `Users`                                                                 |
| `lastLoginAt`            | `Date`     | No       | Updated on successful login                                                 |
| `createdAt`, `updatedAt` | `Date`     | Yes      | Mongoose timestamps                                                         |

**Indexes:** `{ email: 1 }` (unique), `{ role: 1 }`, `{ managerId: 1 }`, `{ isActive: 1 }`.

### 2.2 `RefreshTokens` (`server/src/modules/auth/refreshToken.model.js`)

| Field                    | Type       | Required | Constraints / Notes                                                                            |
| :----------------------- | :--------- | :------- | :--------------------------------------------------------------------------------------------- |
| `_id`                    | `ObjectId` | Yes      | Primary key                                                                                    |
| `userId`                 | `ObjectId` | Yes      | Ref `Users`                                                                                    |
| `tokenHash`              | `String`   | Yes      | SHA-256 hex digest of opaque token, **unique index**                                           |
| `familyId`               | `String`   | Yes      | UUID grouping rotations of a login session                                                     |
| `expiresAt`              | `Date`     | Yes      | 7-day TTL (`expireAfterSeconds: 0`)                                                            |
| `revokedAt`              | `Date`     | No       | `null` while active                                                                            |
| `revokedReason`          | `String`   | No       | `rotated`, `logout`, `reuse_detected`, `password_changed`, `user_deactivated`, `admin_revoked` |
| `replacedByTokenHash`    | `String`   | No       | Hash of next token in family                                                                   |
| `userAgent`, `ipAddress` | `String`   | No       | Session metadata                                                                               |

**Indexes:** `{ tokenHash: 1 }` (unique), `{ userId: 1, expiresAt: 1 }`, `{ familyId: 1 }`, `{ expiresAt: 1 }` (TTL).

### 2.3 `Invitations` (`server/src/modules/auth/invitation.model.js`)

| Field                 | Type       | Required | Constraints / Notes                                       |
| :-------------------- | :--------- | :------- | :-------------------------------------------------------- |
| `_id`                 | `ObjectId` | Yes      | Primary key                                               |
| `email`               | `String`   | Yes      | Trimmed, lowercase                                        |
| `role`                | `String`   | Yes      | Frozen V1 role enum                                       |
| `managerId`           | `ObjectId` | No       | Optional reporting `sales_manager`                        |
| `tokenHash`           | `String`   | Yes      | SHA-256 hex digest of single-use token, **unique index**  |
| `invitedBy`           | `ObjectId` | Yes      | Ref `Users` (Admin)                                       |
| `expiresAt`           | `Date`     | Yes      | Configurable via `INVITATION_EXPIRES_HOURS` (default 48h) |
| `usedAt`, `revokedAt` | `Date`     | No       | Enforces single-use atomic consumption                    |

**Indexes:** `{ tokenHash: 1 }` (unique), `{ email: 1, usedAt: 1 }`, `{ expiresAt: 1 }`.

### 2.4 `AuditLogs` (`server/src/modules/audit/auditLog.model.js`)

Append-only security and administrative audit trail (`actorId`, `action`, `entityType`, `entityId`, `before`, `after`, `timestamp`, `requestId`, `ipAddress`, `userAgent`). Mongoose pre-hooks block `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, `findOneAndDelete`.

**Indexes:** `{ actorId: 1, timestamp: -1 }`, `{ entityType: 1, entityId: 1, timestamp: -1 }`, `{ action: 1, timestamp: -1 }`, `{ timestamp: -1 }`.

---

## 3. Implemented Collections (Phase 3)

### 3.1 `Companies` (`server/src/modules/companies/company.model.js`)

| Field                    | Type       | Required | Constraints / Notes                                           |
| :----------------------- | :--------- | :------- | :------------------------------------------------------------ |
| `_id`                    | `ObjectId` | Yes      | Primary key                                                   |
| `name`                   | `String`   | Yes      | Trimmed, 1–150 chars                                          |
| `website`                | `String`   | No       | Trimmed, max 255 chars, validated `http://`/`https://` in API |
| `industry`               | `String`   | No       | Trimmed, max 100 chars                                        |
| `location`               | `Object`   | No       | `{ city, state, country }` (trimmed strings, `_id: false`)    |
| `employeeCount`          | `Number`   | No       | `min: 0`, default `null`                                      |
| `annualRevenue`          | `Number`   | No       | `min: 0`, default `null`                                      |
| `companySize`            | `String`   | Yes      | Enum: `Small`, `Medium`, `Large` (default `Small`)            |
| `status`                 | `String`   | Yes      | Enum: `Prospect`, `Customer`, `Inactive` (default `Prospect`) |
| `intentScore`            | `Number`   | Yes      | `0–100`, default `0` (backend-controlled)                     |
| `intentClassification`   | `String`   | Yes      | Enum: `Low`, `Medium`, `High` (default `Low`)                 |
| `assignedTo`             | `ObjectId` | No       | Ref `Users`, default `null`                                   |
| `createdBy`              | `ObjectId` | Yes      | Ref `Users`                                                   |
| `archivedAt`             | `Date`     | No       | Default `null`; soft-archive timestamp (`DB-01`)              |
| `createdAt`, `updatedAt` | `Date`     | Yes      | Mongoose timestamps                                           |

**Indexes:** `{ name: 1 }`, `{ industry: 1 }`, `{ "location.city": 1, "location.state": 1, "location.country": 1 }`, `{ status: 1 }`, `{ companySize: 1 }`, `{ intentScore: -1 }`, `{ assignedTo: 1 }`, `{ archivedAt: 1, status: 1 }`.

---

## 4. Implemented Collections (Phase 4)

### 4.1 `Contacts` (`server/src/modules/contacts/contact.model.js`)

| Field                    | Type       | Required | Constraints / Notes                              |
| :----------------------- | :--------- | :------- | :----------------------------------------------- |
| `_id`                    | `ObjectId` | Yes      | Primary key                                      |
| `firstName`              | `String`   | Yes      | Trimmed, 1–60 chars                              |
| `lastName`               | `String`   | Yes      | Trimmed, 1–60 chars                              |
| `email`                  | `String`   | Yes      | Trimmed, lowercase, max 254 chars                |
| `phone`                  | `String`   | No       | Trimmed, max 30 chars, default `""`              |
| `designation`            | `String`   | No       | Trimmed, max 100 chars, default `""`             |
| `companyId`              | `ObjectId` | Yes      | Ref `Companies` (must exist and not be archived) |
| `createdBy`              | `ObjectId` | Yes      | Ref `Users`                                      |
| `archivedAt`             | `Date`     | No       | Default `null`; soft-archive timestamp (`DB-01`) |
| `createdAt`, `updatedAt` | `Date`     | Yes      | Mongoose timestamps                              |

**Indexes:** `{ companyId: 1, archivedAt: 1 }`, `{ email: 1 }`, `{ firstName: 1, lastName: 1 }`, `{ archivedAt: 1, createdAt: -1 }`.

### 4.2 `Leads` (`server/src/modules/leads/lead.model.js`)

| Field                    | Type       | Required | Constraints / Notes                                                                                               |
| :----------------------- | :--------- | :------- | :---------------------------------------------------------------------------------------------------------------- |
| `_id`                    | `ObjectId` | Yes      | Primary key                                                                                                       |
| `title`                  | `String`   | Yes      | Trimmed, 1–150 chars                                                                                              |
| `companyId`              | `ObjectId` | Yes      | Ref `Companies` (must exist and not be archived)                                                                  |
| `contactId`              | `ObjectId` | No       | Ref `Contacts`, default `null` (must belong to same `companyId`)                                                  |
| `assignedTo`             | `ObjectId` | Yes      | Ref `Users` (active `admin`, `sales_manager`, or `sales_representative`)                                          |
| `status`                 | `String`   | Yes      | Enum (`LEAD-01`): `New`, `Contacted`, `Qualified`, `Proposal`, `Negotiation`, `Converted`, `Lost` (default `New`) |
| `estimatedValue`         | `Number`   | No       | `min: 0`, default `0`                                                                                             |
| `currency`               | `String`   | No       | Trimmed, uppercase, max 10 chars, default `"INR"`                                                                 |
| `nextFollowUpAt`         | `Date`     | No       | Default `null`; optional follow-up date (full Tasks deferred to Phase 9)                                          |
| `notes`                  | `Array`    | No       | Subdocuments `{ _id, text (1–2000), createdBy (Ref `Users`), createdAt }`                                         |
| `statusHistory`          | `Array`    | No       | Subdocuments `{ fromStatus, toStatus, changedBy (Ref `Users`), changedAt, note }`                                 |
| `convertedAt`            | `Date`     | No       | Default `null`; set automatically when entering `Converted`                                                       |
| `createdBy`              | `ObjectId` | Yes      | Ref `Users`                                                                                                       |
| `archivedAt`             | `Date`     | No       | Default `null`; soft-archive timestamp (`DB-01`)                                                                  |
| `createdAt`, `updatedAt` | `Date`     | Yes      | Mongoose timestamps                                                                                               |

**Indexes:** `{ companyId: 1, archivedAt: 1 }`, `{ companyId: 1, archivedAt: 1, createdAt: -1 }`, `{ assignedTo: 1, status: 1, archivedAt: 1 }`, `{ status: 1, archivedAt: 1 }`, `{ nextFollowUpAt: 1 }`, `{ archivedAt: 1, createdAt: -1 }`, `{ sourceEventId: 1 }` (unique partial index where `sourceEventId` is a string).

---

## 5. Implemented Collections (Phase 5 — Website Activity Tracking)

### 5.1 `Activities` (`server/src/modules/activities/activity.model.js`)

Immutable website engagement events. Phase 5 persists `pointsAwarded: 0`, `processingStatus: "pending_scoring"`, and `scoredAt: null`; Phase 6 transitions scoring fields via `{ _allowScoringUpdate: true }`.

| Field              | Type       | Required | Constraints / Notes                                                                                                                                     |
| :----------------- | :--------- | :------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `_id`              | `ObjectId` | Yes      | Primary key                                                                                                                                             |
| `eventId`          | `String`   | Yes      | Trimmed, max 128 chars, **unique index**, `immutable: true`                                                                                             |
| `companyId`        | `ObjectId` | No       | Ref `Companies`, default `null`, `immutable: true`                                                                                                      |
| `enquiryId`        | `ObjectId` | No       | Ref `Enquiries`, default `null`, `immutable: true`                                                                                                      |
| `visitorId`        | `String`   | Yes      | Pseudonymous browser ID, max 128 chars, `immutable: true`                                                                                               |
| `sessionId`        | `String`   | Yes      | Session ID, max 128 chars, `immutable: true`                                                                                                            |
| `eventType`        | `String`   | Yes      | Enum: `homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `contact_form_submission`, `repeated_visit`, `immutable: true` |
| `page`             | `String`   | Yes      | Relative path, max 255 chars, `immutable: true`                                                                                                         |
| `metadata`         | `Mixed`    | No       | Sanitized non-PII metadata, default `{}`, `immutable: true`                                                                                             |
| `pointsAwarded`    | `Number`   | Yes      | `0–100`, default `0` (server-authoritative)                                                                                                             |
| `processingStatus` | `String`   | Yes      | Enum: `pending_scoring`, `scored`, `scoring_failed` (default `pending_scoring`)                                                                         |
| `processingError`  | `String`   | No       | Max 500 chars, default `""`                                                                                                                             |
| `occurredAt`       | `Date`     | Yes      | `immutable: true`                                                                                                                                       |
| `processedAt`      | `Date`     | Yes      | Ingestion timestamp, `immutable: true`                                                                                                                  |
| `scoredAt`         | `Date`     | No       | Default `null` (populated in Phase 6)                                                                                                                   |
| `createdAt`        | `Date`     | Yes      | Mongoose timestamp (`updatedAt: false`)                                                                                                                 |

**Indexes:** `{ eventId: 1 }` (unique), `{ companyId: 1, occurredAt: -1 }`, `{ visitorId: 1, sessionId: 1 }`, `{ eventType: 1, occurredAt: -1 }`, `{ processingStatus: 1, companyId: 1, occurredAt: 1 }`.

### 5.2 `Enquiries` (`server/src/modules/tracking/enquiry.model.js`)

Stores website contact form submissions separately from anonymous browsing events, including deterministic matching status and fenced processing-lease recovery fields.

| Field                                            | Type       | Required | Constraints / Notes                                                                                                |
| :----------------------------------------------- | :--------- | :------- | :----------------------------------------------------------------------------------------------------------------- |
| `_id`                                            | `ObjectId` | Yes      | Primary key                                                                                                        |
| `eventId`                                        | `String`   | Yes      | Trimmed, max 128 chars, **unique index**, `immutable: true`                                                        |
| `visitorId`, `sessionId`                         | `String`   | Yes      | Max 128 chars, `immutable: true`                                                                                   |
| `firstName`, `lastName`                          | `String`   | Yes      | Trimmed, 1–60 chars                                                                                                |
| `email`                                          | `String`   | Yes      | Trimmed, lowercase, max 254 chars                                                                                  |
| `phone`, `designation`                           | `String`   | No       | Trimmed, max 30 / 100 chars                                                                                        |
| `companyName`                                    | `String`   | Yes      | Trimmed, 1–150 chars                                                                                               |
| `companyWebsite`                                 | `String`   | No       | Trimmed, max 255 chars                                                                                             |
| `message`                                        | `String`   | Yes      | Trimmed, 1–2000 chars                                                                                              |
| `matchStatus`                                    | `String`   | Yes      | Enum: `matched`, `unmatched`, `ambiguous`                                                                          |
| `matchReason`                                    | `String`   | No       | e.g., `existing_crm_contact`, `corporate_domain_unverified`, `multiple_matching_companies`, `conflicting_evidence` |
| `processingState`                                | `String`   | Yes      | Enum: `received`, `processing`, `contact_linked`, `lead_created`, `completed`, `unmatched_completed`, `failed`     |
| `processingLockId`                               | `String`   | No       | Fenced lease lock UUID (`null` when released)                                                                      |
| `processingLockedAt`                             | `Date`     | No       | Lease acquisition timestamp                                                                                        |
| `processingLeaseExpiresAt`                       | `Date`     | No       | Lease expiration timestamp (30s TTL)                                                                               |
| `lastError`                                      | `String`   | No       | Max 500 chars                                                                                                      |
| `companyId`, `contactId`, `leadId`, `activityId` | `ObjectId` | No       | Resolved CRM/activity references (`null` for unmatched/ambiguous)                                                  |
| `submittedAt`                                    | `Date`     | Yes      | Default `Date.now`                                                                                                 |

**Indexes:** `{ eventId: 1 }` (unique), `{ matchStatus: 1, submittedAt: -1 }`, `{ companyId: 1, submittedAt: -1 }`, `{ processingState: 1, processingLeaseExpiresAt: 1 }`.

---

## 6. Implemented Collections (Phase 7 Foundation — `P7-01`)

### 6.1 `Campaigns` (`server/src/modules/campaigns/campaign.model.js`)

| Field                    | Type       | Required | Constraints / Notes                                                            |
| :----------------------- | :--------- | :------- | :----------------------------------------------------------------------------- |
| `_id`                    | `ObjectId` | Yes      | Primary key                                                                    |
| `name`                   | `String`   | Yes      | Trimmed, 1–150 chars                                                           |
| `description`            | `String`   | No       | Trimmed, max 2000 chars, default `""`                                          |
| `targetIndustry`         | `String`   | No       | Trimmed, max 100 chars, default `""`                                           |
| `targetLocation`         | `Object`   | No       | `{ city, state, country }` (trimmed strings, `_id: false`)                     |
| `minimumIntentScore`     | `Number`   | No       | `0–100`, default `0`                                                           |
| `targetCompanySize`      | `Array`    | No       | Enum values: `Small`, `Medium`, `Large`, default `[]`                          |
| `startDate`              | `Date`     | No       | Default `null`                                                                 |
| `endDate`                | `Date`     | No       | Default `null`; must be `>= startDate` when both effective dates are present   |
| `status`                 | `String`   | Yes      | Enum: `Draft`, `Active`, `Completed` (default `Draft`)                         |
| `targetCompanyCount`     | `Number`   | No       | Optional positive integer (`>= 1`) or `null` (`CAMP-01`)                       |
| `createdBy`              | `ObjectId` | Yes      | Ref `Users`                                                                    |
| `archivedAt`             | `Date`     | No       | Default `null`; soft-archive timestamp (excluded via `includeArchived` filter) |
| `createdAt`, `updatedAt` | `Date`     | Yes      | Mongoose timestamps                                                            |

**Indexes:** `{ status: 1, archivedAt: 1 }`, `{ createdBy: 1, archivedAt: 1 }`, `{ startDate: 1, endDate: 1 }`, `{ archivedAt: 1, createdAt: -1 }`.

### 6.2 `CampaignAccounts` (`server/src/modules/campaigns/campaignAccount.model.js`)

Associates target companies with campaigns under `ANA-02` using Option B historical preservation (`archivedAt: Date | null`). Removing a company from a campaign's active audience soft-archives the `CampaignAccount` record (`archivedAt: new Date()`); re-adding creates a new `CampaignAccount` record with a fresh `targetedAt` rather than reactivating or overwriting the archived period. Each document represents one distinct attribution period `[targetedAt, min(archivedAt, campaignEndExclusive))` (inclusive `targetedAt`, exclusive `archivedAt` and campaign end).

| Field        | Type       | Required | Constraints / Notes                                                   |
| :----------- | :--------- | :------- | :-------------------------------------------------------------------- |
| `_id`        | `ObjectId` | Yes      | Primary key                                                           |
| `campaignId` | `ObjectId` | Yes      | Ref `Campaigns`                                                       |
| `companyId`  | `ObjectId` | Yes      | Ref `Companies`                                                       |
| `targetedAt` | `Date`     | Yes      | Default `Date.now`; inclusive start of `ANA-02` window                |
| `addedBy`    | `ObjectId` | Yes      | Ref `Users`                                                           |
| `archivedAt` | `Date`     | No       | Default `null`; exclusive end of `ANA-02` period on removal (`DB-01`) |
| `createdAt`  | `Date`     | Yes      | Mongoose timestamp (`updatedAt: false`)                               |

**Indexes:** `{ campaignId: 1, companyId: 1 }` (**unique partial index** where `archivedAt: null`), `{ companyId: 1, archivedAt: 1 }`, `{ campaignId: 1, archivedAt: 1, targetedAt: -1 }`.

> **Index Migration Note:** Changing from an unconditional `{ campaignId: 1, companyId: 1 }` unique index to a partial unique index (`partialFilterExpression: { archivedAt: null }`) requires explicitly dropping the old `campaignId_1_companyId_1` index in any existing MongoDB Atlas database before creating the partial unique index; Mongoose does not drop existing indexes automatically.
