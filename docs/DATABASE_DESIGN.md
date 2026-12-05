# MarketPulse — Database Design

> **Database:** MongoDB Atlas (`marketpulse`) via Mongoose ODM
> **Status:** Phase 2 (`Users`, `RefreshTokens`, `Invitations`, `AuditLogs`), Phase 3 (`Companies`), and Phase 4 (`Contacts`, `Leads`) Schemas Implemented; Phases 5–9 Collections Planned per TDD Section 7.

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

**Indexes:** `{ companyId: 1, archivedAt: 1 }`, `{ assignedTo: 1, status: 1, archivedAt: 1 }`, `{ status: 1, archivedAt: 1 }`, `{ nextFollowUpAt: 1 }`, `{ archivedAt: 1, createdAt: -1 }`.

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

**Indexes:** `{ companyId: 1, archivedAt: 1 }`, `{ assignedTo: 1, status: 1, archivedAt: 1 }`, `{ status: 1, archivedAt: 1 }`, `{ nextFollowUpAt: 1 }`, `{ archivedAt: 1, createdAt: -1 }`.
