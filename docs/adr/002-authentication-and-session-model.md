# ADR 002: Authentication, CSRF & Session Revocation Model

**Status:** Accepted  
**Date:** 2026-12-03

## Context
Early versions stored JWTs in `localStorage`, cleared cookies on logout without server-side revocation, and allowed a CSRF header bypass when the `XSRF-TOKEN` cookie was absent.

## Decision
1. **HttpOnly Cookie Delivery**: JWTs are signed with `HS256` (minimum 32-char `JWT_SECRET`) and delivered strictly in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies. Tokens are never returned in JSON bodies or persisted in `localStorage`.
2. **Per-Device Session Revocation**: Every login/registration creates a MongoDB `Session` document keyed by a unique `jti` (`crypto.randomUUID()`) with TTL expiry. `POST /api/auth/logout` revokes only that session's `jti`, immediately invalidating stolen tokens for that device without logging out other devices. `POST /api/auth/logout-all` and password changes increment `User.tokenVersion` and revoke all active sessions.
3. **Double-Submit CSRF Protection**: `authController` issues an `XSRF-TOKEN` cookie alongside auth responses and `GET /api/auth/csrf-token`. `csrfProtection` validates `X-CSRF-Token` / `X-XSRF-TOKEN` against `XSRF-TOKEN` using `crypto.timingSafeEqual` with no bypass when the cookie is missing, while supporting `X-Requested-With: XMLHttpRequest` for same-origin/CORS-gated clients.
4. **Account Lockout**: 5 consecutive failed password attempts lock login for 15 minutes (`HTTP 429`).

## Consequences
- Stolen tokens cannot be reused after logout.
- Cross-site request forgery and XSS token theft vectors are mitigated.
