# MarketPulse — Database Design (Phase 2 Baseline)

> **Database:** MongoDB Atlas (`marketpulse`) via Mongoose ODM
> **Status:** Phase 2 Collections Implemented (`Users`, `RefreshTokens`, `Invitations`, `AuditLogs`); Phases 3–9 Collections Planned per TDD Section 7.

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : "owns sessions"
  USERS ||--o{ INVITATIONS : "invitedBy"
  USERS ||--o{ AUDIT_LOGS : "actorId"
  USERS ||--o{ USERS : "managerId (Team)"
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
