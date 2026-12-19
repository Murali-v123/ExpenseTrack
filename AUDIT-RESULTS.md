# ExpenseTrack — Security & Engineering Audit Results

This document records the defects identified during the Phase 0 baseline inspection, their root causes, the implemented fixes, modified files, regression tests, and observed verification results.

---

## 1. Authentication, Validation & Security

### 1.1 Unvalidated Auth Inputs & NoSQL Injection Surface
- **Description:** Calling `.toLowerCase()` / `.trim()` on unvalidated request fields could throw 500 errors, and routes lacked uniform `express-validator` schemas and NoSQL operator sanitization.
- **Root Cause:** Missing input type validation and object-key sanitization before controller execution.
- **Fix Implemented:** Created `server/middleware/sanitize.js` to reject `$`-prefixed, dotted, and prototype-pollution keys with HTTP 400; expanded `server/middleware/validation.js` with `express-validator` schemas across all 12 route files in `server/routes/*.js`; added explicit type checks and safe, non-disclosing registration conflict handling plus 5-attempt account lockout (HTTP 429) in `server/controllers/authController.js`.
- **Files Changed:** `server/middleware/sanitize.js`, `server/middleware/validation.js`, `server/routes/*.js`, `server/controllers/authController.js`, `server/models/User.js`, `server/app.js`.
- **Regression Test:** `server/tests/p1-validation-security.test.js`, `server/tests/p3-auth-csrf.test.js`.
- **Verification Result:** `PASS`

### 1.2 CSRF Bypass When Cookie Missing
- **Description:** The CSRF middleware previously accepted any `X-XSRF-TOKEN` header of sufficient length when the CSRF cookie was absent.
- **Root Cause:** Insecure fallback branch (`!xsrfCookie`) in `server/middleware/csrf.js`.
- **Fix Implemented:** Removed the bypass branch and enforced constant-time double-submit cookie/header verification (`issueCsrfCookie` + `csrfProtection`), wired with `GET /api/auth/csrf-token` and `client/src/services/api.js`.
- **Files Changed:** `server/middleware/csrf.js`, `server/controllers/authController.js`, `server/routes/authRoutes.js`, `client/src/services/api.js`.
- **Regression Test:** `server/tests/p3-auth-csrf.test.js` (missing, mismatched, invalid, and valid tokens).
- **Verification Result:** `PASS`

### 1.3 Session Revocation on Logout
- **Description:** Logout only cleared the browser cookie without invalidating the issued JWT session server-side.
- **Root Cause:** Stateless JWT verification without per-device session tracking.
- **Fix Implemented:** Added `server/models/Session.js` keyed by `jti` with TTL expiry; `protect` in `server/middleware/auth.js` verifies both `tokenVersion` and active non-revoked `Session`; `logout` revokes the specific `jti`, while `logoutAll` and `changePassword` revoke all sessions and increment `tokenVersion`.
- **Files Changed:** `server/models/Session.js`, `server/middleware/auth.js`, `server/controllers/authController.js`.
- **Regression Test:** `server/tests/p3-auth-csrf.test.js`.
- **Verification Result:** `PASS`

### 1.4 Hardcoded Backend URL in `client/vercel.json` & CI Secret/Dependency Checks
- **Description:** `client/vercel.json` contained a hardcoded production Render URL, and CI lacked secret scanning and runtime dependency auditing.
- **Root Cause:** Static rewrite URL committed directly and missing CI gates.
- **Fix Implemented:** Replaced hardcoded URL in `client/vercel.json` with `https://REPLACE_WITH_RENDER_BACKEND_URL/api/:path*`, added `client/scripts/check-vercel.cjs` (`prebuild` guard), and added Gitleaks + `npm audit --omit=dev` to `.github/workflows/ci.yml`.
- **Files Changed:** `client/vercel.json`, `client/scripts/check-vercel.cjs`, `client/package.json`, `.github/workflows/ci.yml`.
- **Regression Test:** `node client/scripts/check-vercel.cjs` (via `npm run build`), `npm audit --omit=dev`.
- **Verification Result:** `PASS` (0 runtime vulnerabilities in `server/` and `client/`).

---

## 2. Financial Correctness & Data Integrity

### 2.1 Silent Financial Clamps (`Math.max(0, ...)`)
- **Description:** Financial services and controllers silently clamped negative/inconsistent balances to zero, hiding invariant violations.
- **Root Cause:** Defensive `Math.max(0, ...)` / `Math.min` clamps in `savingsService.js`, `restoreService.js`, `reconcile-savings.js`, and multiple controllers.
- **Fix Implemented:** Removed inappropriate clamps, added `inconsistent` and `inconsistentReason` flags on `SavingsControl`, and preserved/reported actual calculated values when invariants break.
- **Files Changed:** `server/models/SavingsControl.js`, `server/services/savingsService.js`, `server/services/restoreService.js`, `server/scripts/reconcile-savings.js`, `server/controllers/analyticsController.js`, `expenseController.js`, `incomeController.js`, `calendarController.js`, `exportController.js`, `recurringController.js`, `savingsGoalController.js`, `searchController.js`.
- **Regression Test:** `server/tests/p7-financial-rules.test.js`, `server/tests/p2-financial-concurrency.test.js`.
- **Verification Result:** `PASS`

### 2.2 Floating-Point Money Arithmetic
- **Description:** Monetary totals and conversions relied on IEEE-754 floating-point math.
- **Root Cause:** Lack of standardized integer paise arithmetic across services and controllers.
- **Fix Implemented:** Standardized `toPaise`, `fromPaise`, and `sumPaise` in `server/utils/money.js` and applied across financial calculations, CSV exports, analytics, and backup/restore validation.
- **Files Changed:** `server/utils/money.js` and financial services/controllers.
- **Regression Test:** `server/tests/p7-financial-rules.test.js`, `server/tests/p2-financial-concurrency.test.js`.
- **Verification Result:** `PASS`

### 2.3 `getOrCreateControl` First-Write Race Condition
- **Description:** Concurrent first-time requests to create a user's `SavingsControl` document could fail with duplicate-key (`11000`) errors surfaced as 400s.
- **Root Cause:** Unhandled `11000` race between `findOne` and `create`.
- **Fix Implemented:** Caught `11000` in `getOrCreateControl` and re-read the existing document inside/outside session.
- **Files Changed:** `server/services/savingsService.js`.
- **Regression Test:** `server/tests/p2-financial-concurrency.test.js` (`MongoMemoryReplSet` parallel `getOrCreateControl`).
- **Verification Result:** `PASS`

### 2.4 Recurring Expense Index & Worker Concurrency
- **Description:** Sparse unique index on `{ userId, recurringId, recurringCycleDay }` did not behave reliably across ordinary expenses, and `recurringJob.js` separated duplicate lookup from insertion.
- **Root Cause:** Sparse index on compound key containing `userId` and non-atomic worker claim.
- **Fix Implemented:** Replaced with partial unique index (`partialFilterExpression: { recurringId: { $type: 'objectId' }, recurringCycleDay: { $type: 'string' } }`) in `Expense.js`, timezone-safe `calculateNextRecurringDate` (handling Jan 31 -> Feb 28/29 -> Mar 31) in `server/utils/dateUtils.js`, and transactional `findOneAndUpdate` atomic claim + `11000` handling in `recurringJob.js` + `migrate-v2.js`.
- **Files Changed:** `server/models/Expense.js`, `server/utils/dateUtils.js`, `server/services/recurringJob.js`, `server/scripts/migrate-v2.js`.
- **Regression Test:** `server/tests/p2-financial-concurrency.test.js`, `server/tests/p7-financial-rules.test.js`.
- **Verification Result:** `PASS`

### 2.5 Non-Transactional Restore Fallback & Unvalidated Backups
- **Description:** `restoreService.js` could fall back to non-transactional deletes/inserts if transactions failed, risking partial data loss.
- **Root Cause:** Fallback path outside MongoDB transaction session and insufficient pre-write invariant checks.
- **Fix Implemented:** Removed non-transactional fallback (fails closed with HTTP 503 if replica-set transactions are unavailable); added `validateBackupPayload` rejecting withdrawals exceeding deposits, over-allocated goals, negative amounts, duplicate IDs, broken references, and cross-user ownership.
- **Files Changed:** `server/services/restoreService.js`.
- **Regression Test:** `server/tests/p8-restore.test.js`.
- **Verification Result:** `PASS`

---

## 3. Reliability, Testing & Frontend UX

### 3.1 Simulated Tests Replaced with Real `MongoMemoryReplSet` & `app.js` Integration Tests
- **Description:** `test-suite.js` and `p7-financial-rules.test.js` previously verified synthetic calculations instead of production services, and `app-health.test.js` was excluded.
- **Root Cause:** Lack of isolated replica-set and Supertest wiring against `server/app.js`.
- **Fix Implemented:** Rewrote `test-suite.js` and `p7-financial-rules.test.js` to invoke real modules; added `p2-financial-concurrency.test.js`, `p3-routes-integration.test.js`, `p3-controllers-services-coverage.test.js`, `p5-health-logging-outage.test.js`, and enabled `app-health.test.js` in CI.
- **Verification Result:** `PASS` (13/13 Jest suites, 61/61 tests; `test-suite.js` 7/7).

### 3.2 `/api/health`, Outage Handling & Structured Logging
- **Description:** Health endpoint lacked real DB ping and index diagnostics, and logging used unstructured `console`/`morgan`.
- **Fix Implemented:** Added `server/utils/logger.js` (Pino with secret redaction), `server/utils/errorTracker.js` (optional `SENTRY_DSN`), `verifyCriticalIndexes`/`getIndexDiagnostics` in `server/config/db.js`, real `admin().ping()` + 503 outage guard in `server/app.js` and `server/middleware/errorHandler.js`.
- **Regression Test:** `server/tests/p5-health-logging-outage.test.js`, `server/tests/app-health.test.js`.
- **Verification Result:** `PASS`

### 3.3 Cold-Start Login UX, Design Tokens & Accessibility
- **Description:** Login page exposed Render free-tier technical messaging, codebase contained hardcoded hex colors, and Settings inputs lacked accessible labels.
- **Fix Implemented:** Updated `useServerHealth.js`, `ServerHealthBanner.jsx`, `api.js`, and `LoginPage.jsx` with clean non-technical status messages, bounded exponential backoff, and mutation blocking; centralized CSS `@theme` tokens with `client/scripts/check-hex.cjs` (0 unauthorized hex colors); refactored `SavingsPage.jsx`, `ExpensesPage.jsx`, and `SettingsPage.jsx`; added `htmlFor`/`id` labels across Settings form controls.
- **Regression Test:** Vitest (8/8 files, 35/35 tests) + Playwright E2E + `axe-core` (`client/e2e/expensetrack.spec.js`).
- **Verification Result:** `PASS` (Vitest 35/35; Playwright E2E 1/1; `axe-core` 0 critical violations; 12 screenshots generated in `docs/screenshots/`).
