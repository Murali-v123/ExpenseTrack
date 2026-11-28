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
- **Available Balance (Phase 3.1 & 3.3)**:
  - Strictly `Selected Month Income - Selected Month Expenses`.
  - Fully isolated from previous months, opening balance, carry forward, savings deposits, withdrawals, and goals.
- **Savings Isolation & Rules (Phase 3.2 & Addendum 1)**:
  - General withdrawals limited to `generalSavings = totalBalance - sum(goal.currentAmount)`.
  - Goal withdrawals limited to `Math.min(goal.currentAmount, totalBalance)`.
  - Clamping (`Math.max(0, ...)`) removed; raw value returned with `inconsistent: true` if balance < 0.
  - Deleting savings record returns 409 conflict if it would result in negative overall balance or negative goal balance.
  - Transactions & conditional atomic updates applied on savings and goal balances.
- **Savings Reconciliation Tool (Phase 3.8 & Addendum 1)**:
  - Added `server/scripts/reconcile-savings.js` with default `dry-run` mode and guarded `--fix` mode.
  - Guarded against MongoDB Atlas production execution (`--i-know-this-is-production` required if URI has `mongodb.net`).
- **Tests**:
  - Expanded test suite to 34 tests, including a `Promise.all` concurrency test proving concurrent withdrawals cannot overdraft available savings balance.
- **Next Phase**: Phase 4 — Database, Migrations, Backup & Restore Safety.
