# MarketPulse — Security & RBAC Specification

## 1. Approved Phase 2 Decisions

- **SEC-01 (Registration Policy):** Invitation-based registration only. Public registration is disabled. Only `admin` can invite users; invitations are tied to an email and role, expire, and use SHA-256 hashed single-use tokens. Initial `admin` is created via the idempotent CLI (`npm run bootstrap:admin --workspace=server`).
- **SEC-02 (Access Tokens):** 15-minute HS256 JWT stored in HTTP-only cookie `mp_access_token` (`path: /api/v1`), signed with `JWT_ACCESS_SECRET`, validated for signature, expiry, `iss`, `aud`, `type: "access"`, and active `User.isActive` status. Never stored in `localStorage` or `sessionStorage`.
- **SEC-03 (Refresh Tokens):** 7-day opaque token stored as a SHA-256 hash in `RefreshTokens`, delivered in HTTP-only cookie `mp_refresh_token` (`path: /api/v1/auth`). Atomically rotated via `findOneAndUpdate`; reuse of an already-rotated token revokes the entire `familyId` and logs `TOKEN_REFRESH_REUSE_DETECTED`.
- **SEC-04 (CSRF Protection):** Double-submit CSRF cookie (`mp_csrf_token`, `httpOnly: false`) paired with `X-CSRF-Token` header verified using `crypto.timingSafeEqual`, plus strict `Origin`/`Referer` allowlist validation (`validateOrigin`) on all state-changing requests including `/auth/login` and `/auth/invitations/accept`.
- **SEC-05 (Admin-Controlled Password Reset):** Email-based Forgot Password / email delivery is deferred out of V1 scope. Admins trigger `POST /api/v1/users/:id/password-reset` (self-reset rejected `409`), generating a 16-char CSPRNG temporary password returned once, stored as a bcrypt hash with `mustChangePassword: true`, revoking all active sessions, and restricting the user to `/auth/me`, `/auth/change-password`, and `/auth/logout` (`403 PASSWORD_CHANGE_REQUIRED` elsewhere) until changed.

## 2. RBAC-02 Permission Matrix & Ownership Rules

Roles: `admin`, `sales_manager`, `sales_representative`, `marketing_manager`.

| Capability                   | Admin           | Sales Manager | Sales Rep          | Marketing Manager |
| :--------------------------- | :-------------- | :------------ | :----------------- | :---------------- |
| Manage users & roles         | All             | No            | No                 | No                |
| View companies               | All             | Team          | Assigned           | Campaign          |
| Create companies             | All             | Team          | No                 | No                |
| Edit companies               | All             | Team          | Assigned           | No                |
| Archive/restore companies    | All             | Team          | No                 | No                |
| Archive/delete other records | All             | No            | No                 | No                |
| Assign/reassign leads        | All             | Team          | No                 | No                |
| View leads                   | All             | Team          | Assigned           | No                |
| Create/update leads          | All             | Team          | Assigned           | No                |
| View contacts                | All             | Team          | Assigned companies | Campaign          |
| Manage campaigns & audience  | All             | No            | No                 | All               |
| View analytics               | All             | Team          | Own                | Campaign          |
| Manage tasks                 | All             | Team          | Own/assigned       | No                |
| View notifications           | Own + oversight | Own           | Own                | Own               |
| View audit logs              | All             | No            | No                 | No                |

Ownership enforcement resides in `server/src/services/authorization/ownership.service.js` and must be invoked on all single-record, bulk, and export operations.
