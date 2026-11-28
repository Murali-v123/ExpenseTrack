# ExpenseTrack Hardening & Production Readiness Progress

## Phase 0: Baseline & Git Safety
- **Status**: Completed & Verified
- **Git Branch**: `hardening`
- **Baseline Test Suite**: 18 tests passed, 0 failed (`audit-tests.js` / `server/test-suite.js`)
- **Baseline Client Build**: Success (Vite 8.4.0, JS bundle: 982.65 kB, gzip: 270.42 kB)
- **Baseline Client Lint**: 65 warnings, 0 errors (oxlint)

## Phase 1: Critical Security Hardening
- **Status**: Completed & Verified
- **JWT Hardening**:
  - Validates `JWT_SECRET` at startup; fails fast if missing, < 32 characters, or contains placeholders (`validateEnv`).
  - Startup message provides safe generation command: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
  - Removed all hardcoded fallback secrets. Explicit `HS256` algorithm enforced.
  - Excluded token from JSON response bodies; tokens sent via `HttpOnly`, `SameSite=Lax`, `Secure` in production cookies.
- **Token Invalidation & Session Management**:
  - Added `tokenVersion` to `User` schema.
  - JWT embeds `tokenVersion` and `protect` middleware compares it against DB.
  - `POST /api/auth/logout`: Clears session cookie only.
  - `POST /api/auth/logout-all`: Increments `tokenVersion` and clears cookie.
  - Password change and account deletion increment `tokenVersion`.
- **Authentication & Authorization**:
  - Registration password length enforced: 8 to 128 characters.
  - Login accommodates legacy accounts without locking out valid users.
  - All protected routes verified: ownership enforced via `req.user._id`.
- **CORS & Trust Proxy**:
  - Strict allowlist configured (`CLIENT_URL`, localhost); wildcards rejected.
  - `TRUST_PROXY_HOPS` configurable via environment variable (default: 1).
- **Rate Limiting & CSRF**:
  - Auth rate limiter: 10 attempts / 15 min keyed on IP + normalized email.
  - General rate limiter: 300 requests / 15 min.
  - CSRF protection: state-changing methods (`POST`, `PUT`, `DELETE`, `PATCH`) require `X-Requested-With: XMLHttpRequest` or `X-CSRF-Token`.
  - Client Axios instance configured with `X-Requested-With` and Render cold-start retry detection.
- **Error Handling**:
  - Malformed JSON -> 400.
  - Payload too large -> 413.
  - Stack traces hidden when `NODE_ENV` is unset or production.
- **Tests**:
  - Expanded test suite from 18 to 24 tests. All 24 tests passed.
- **Next Phase**: Phase 2 — Input Validation, API Safety & Data Sanitization.
