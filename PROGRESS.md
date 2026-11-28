# ExpenseTrack Hardening & Production Readiness Progress

## Phase 0: Baseline & Git Safety
- **Status**: Completed & Verified
- **Git Branch**: `hardening`
- **Baseline Test Suite**: 18 tests passed, 0 failed (`audit-tests.js` / `server/test-suite.js`)
- **Baseline Client Build**: Success (Vite 8.4.0, JS bundle: 982.65 kB, gzip: 270.42 kB)

## Phase 1: Critical Security Hardening
- **Status**: Completed & Verified
- **Commit**: `9ff362e security: harden authentication and API protections`
- Validated JWT secret >= 32 chars, token versioning, HttpOnly cookies, strict CORS, rate limiters, CSRF protection, error handler.

## Phase 2: Input Validation, API Safety & Data Sanitization
- **Status**: Completed & Verified
- **Commit**: `1ddca14 security: validate inputs and prevent injection`
- Centralized `money.js`, `roundTo2Decimals`, amount validation, regex escaping in search, CSV formula injection protection with UTF-8 BOM, category and recurring integrity checks.

## Phase 3: Financial Logic and Data Integrity
- **Status**: Completed & Verified
- **Commit**: `43f2374 fix: enforce financial separation and transaction integrity`
- Enforced strict Available Balance formula (Monthly Income - Monthly Expenses), savings withdrawal limits, clamping removed, deletion conflict checks (409), `reconcile-savings.js` utility created.

## Phase 4: Database, Migrations, Backup & Restore Safety
- **Status**: Completed & Verified
- **Schema Updates (Phase 4.1 & Addenda 2, 4)**:
  - Updated `Recurring` schema with `anchorDay: Number`.
  - Updated `Category` schema with `nameLower: String` and pre-save lowercase hook.
- **Migration Tooling (Phase 4.2 & 4.3)**:
  - Created `server/scripts/migrate-v2.js` with default `dry-run` and `--apply` mode.
  - Supports idempotent backfilling of `tokenVersion`, `timezone`, `anchorDay`, and `nameLower`.
  - Duplicate detection scans for colliding categories and reports them prior to unique index creation.
  - Guarded against MongoDB Atlas production execution (`--i-know-this-is-production` required if URI has `mongodb.net`).
- **Atomic Backup Restore Service (Phase 4.6 & Addendum 2)**:
  - Created `server/services/restoreService.js`.
  - Full payload validation before any deletion occurs.
  - Single atomic transaction for delete + insert with complete rollback on failure.
  - Generates fresh ObjectIds with relational remapping for `savings.goalId` and `expense.recurringId`.
  - Strict field whitelist ignoring untrusted fields.
  - Requires `confirmOverwrite === true`.
  - Body parser configured for 10MB limit on restore route, 1MB elsewhere.
- **Tests**:
  - Expanded test suite to 37 tests. All 37 tests passed.
- **Next Phase**: Phase 5 — Timezone, Date Handling & Recurring Transactions.
