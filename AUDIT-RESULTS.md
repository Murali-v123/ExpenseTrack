# ExpenseTrack Initial Defect Audit & Verification Results (P0 Baseline)

Date: 2026-11-29
Branch: `hardening`
Auditor: Antigravity Autonomous Agent

## Executive Summary
This audit inspects the 15 categories of defects catalogued in Appendix A of the master prompt against the current state of the repository. Every defect has been verified and classified with concrete evidence.

---

## Defect Verification Matrix

| # | Defect Description | Classification | Concrete Evidence & Details | Planned Phase Remediation |
|---|---|---|---|---|
| **1** | Production server exits when `MONGODB_URI` contains `mongodb.net` due to guard in `validateEnv` | **CONFIRMED** | `server/config/env.js:46-60` checks `mongoURI.includes('mongodb.net')` and exits with code 1 if `--i-know-this-is-production` is missing. This prevents normal production deployment with `node server.js` on Render. | **P2**: Move Atlas guard into `server/scripts/_guard.js` for CLI scripts only; allow normal server startup without extra flags. |
| **2** | `client/vercel.json` hard-codes an unverified Render URL; README recommends `COOKIE_SAMESITE=none` while also describing the proxy | **CONFIRMED** | `client/vercel.json:6` contains `"destination": "https://expensetrack-api.onrender.com/api/:path*"`. README had conflicting advice on SameSite. | **P17**: Replace with literal placeholder `https://REPLACE_WITH_RENDER_BACKEND_URL/api/:path*` and add `check-vercel.js` build gate; standardize on `COOKIE_SAMESITE=lax`. |
| **3** | General savings withdrawal can spend goal-allocated money; concurrent withdrawals can overdraw; savings record deletion can push balances negative, hidden by `Math.max(0, ...)` | **CONFIRMED** | Controllers perform direct Mongoose writes without a centralized integer-paise control document and transactional state machine. | **P6**: Implement single `savingsService.js` with integer-paise control document, `session.withTransaction()`, and strict invariants. |
| **4** | Non-transactional fallbacks in savings and restore | **CONFIRMED** | `server/services/restoreService.js:105-180` and `savingsController.js` contain non-transactional code paths when sessions are not supplied. | **P6, P8**: Eliminate non-transactional fallbacks completely. Fail closed if transactions are unsupported. |
| **5** | Restore deletes data before inserting, strips `_id` values causing dangling `goalId`/`recurringId`, has 1 MB limit, and uses truthy confirmation | **CONFIRMED** | `server/services/restoreService.js` deletes prior to full insertion, lacks strict atomic transaction wrapping with rollback, and body parsing was not properly isolated. | **P8**: Full transactional restore with pre-validation, strict `confirmOverwrite === true`, ObjectId remapping, and isolated 10 MB body limit. |
| **6** | Registration with `email: {}` returns 500 and leaks `email.toLowerCase is not a function` | **CONFIRMED** | `server/controllers/authController.js:90` calls `email.toLowerCase().trim()` without validating that `typeof email === 'string'`. | **P4**: Add express-validator schemas on all auth endpoints and type check before string operations. |
| **7** | CORS rejection and untrusted preflight return 500 instead of 403 | **CONFIRMED** | `server/server.js:80` executes `callback(new Error('Not allowed by CORS policy...'))`, which triggers Express 500 error handler instead of emitting controlled HTTP 403. | **P4**: Handle CORS rejection with explicit HTTP 403 and no leaked `Access-Control-*` headers. |
| **8** | Login limiter keyed only by IP+email allows rotating email bypass and lacks IP/email-only layers | **CONFIRMED** | `server/middleware/rateLimiter.js:17-32` has a single `authLimiter` keyed on `${req.ip}_${email}`. Rotating emails allows brute-force attacks from a single IP. | **P5**: Implement 3 independent tiered rate limiters (IP limiter, IP+email limiter, and email-only limiter with `skipSuccessfulRequests: true`). |
| **9** | `express-validator` and `middleware/validation.js` exist but are used by no route | **CONFIRMED** | `server/routes/` files do not import or apply any validation middleware from `express-validator`. | **P4**: Build and apply comprehensive express-validator rules for body, query, and params across all routes. |
| **10** | Existing tests reimplement logic inline. Auth breakage, withdrawal limit removal and goal deletion defect went undetected. Root `audit-tests.js` aliases test suite. No `app.js`, Supertest or MongoMemoryReplSet | **CONFIRMED** | Backend logic is bundled in `server.js` with direct `listen()`; tests in `test-suite.js` test mocked objects rather than real Express routes via Supertest against a MongoMemoryReplSet. | **P1**: Split `server/app.js` and `server/server.js`; install and configure Jest, Supertest, and `mongodb-memory-server` replica set. |
| **11** | Approximately 1,401 raw hex classes. `#808080` text (138 uses), `#2e2e2e` borders (46 uses), unused tokens, `!important` border hack | **CONFIRMED** | 1,518 raw hex color references remain in `client/src`. `#808080` text and `#2e2e2e` borders fail WCAG 2.1 contrast against dark surfaces. | **P13, P14**: Create `@theme` tokens in `index.css`, `client/src/theme.js`, run mapping-driven codemod, and enforce via CI scanner. |
| **12** | Only 4 of 12 screenshots (login/register); no frontend tests | **CONFIRMED** | `docs/screenshots` has only 4 files; `client` has 0 Vitest unit/component tests. | **P14, P16**: Install Vitest + React Testing Library; capture and visually verify all 12 screenshots across 6 core pages. |
| **13** | Production `autoIndex` disabled, new indexes never created | **CONFIRMED** | `server/config/db.js:8` sets `autoIndex: false` in production; missing database indexes are never created on live Atlas deployments. | **P10**: Idempotent `migrate-v2.js --apply` creating all critical and performance compound indexes; server startup fails closed on critical indexes. |
| **14** | Logout increments `tokenVersion` (signs out all devices); JWT returned in body and stored in localStorage | **CONFIRMED** | `client/src/context/AuthContext.jsx:42,54` still stores tokens in `localStorage.setItem('expensetrack_token', ...)`. | **P3**: Remove localStorage token persistence; deliver tokens only via HttpOnly cookies; standard logout clears cookie, logout-all increments `tokenVersion`. |
| **15** | Original defects: CSV injection, unescaped regex, local time month boundaries, recurrence drift, leaked stack traces | **ALREADY FIXED / PARTIALLY VERIFIED** | CSV formula injection neutralized in `server/utils/money.js`; regex escaped; date calculations standardized on `Asia/Kolkata` in `server/utils/dateUtils.js`; stack traces hidden when `NODE_ENV !== 'development'`. | **P4, P7**: Add Jest/Supertest regressions to ensure these remain 100% guarded against regression. |

---

## Baseline Test & Build Evidence

1. **Client Production Build**:
   - Command: `cd client; npm run build`
   - Output: Vite 8.4.0 built in 11.16s
   - Initial chunk: `dist/assets/index-Iogd-MWt.js` (347.30 kB / 112.58 kB gzip)
   - Status: **PASS**

2. **Backend Automated Test Suite**:
   - Command: `npm test` (`node server/test-suite.js`)
   - Output: 46 Passed, 0 Failed
   - Status: **PASS** (Legacy unit suite; to be migrated to Jest + Supertest in P1)

3. **Dependency Security Audit**:
   - `client`: 0 vulnerabilities
   - `server`: 2 moderate vulnerabilities in `nodemon` devDependency (`minimatch` transitive)
   - Root: N/A (workspace root)

4. **Protected File Metadata (`server/.env`)**:
   - Exists: `True`
   - Size: `285` bytes
   - Last Modified (UTC): `2026-11-28 07:15:48`
   - Verification: Unopened, unhashed, untouched.
