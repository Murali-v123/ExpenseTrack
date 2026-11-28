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
- **Money Handling & Validation (Addendum 6)**:
  - Created centralized `server/utils/money.js` with `roundTo2Decimals` helper used on all writes.
  - Enforced `validateAmount` across Expense, Income, Budget, Recurring, and Savings controllers: rejects NaN, Infinity, negative values, amounts > 1B, and > 2 decimal places.
- **Search Safety (Phase 2.4)**:
  - Implemented `escapeRegex` in `searchController.js`, `expenseController.js`, and `incomeController.js` to protect against ReDoS and query injection.
  - Constrained search string length (<= 100 characters).
- **CSV Formula Injection Prevention (Phase 2.7)**:
  - Implemented `sanitizeCsvCell` in `exportController.js`: prepends single quote to any value starting with `=`, `+`, `-`, `@`, tab, or carriage return.
  - Added UTF-8 BOM (`\uFEFF`) to exported CSV files for Excel compatibility.
- **Category & Recurring Integrity (Addendum 4)**:
  - Renaming custom categories cascades to active transactions and `Recurring` schedules.
  - Deleting an in-use category is refused (409) unless reassigned (`reassignTo`).
  - Paused recurring schedules cannot record payments.
  - Removed all hardcoded rupee symbols (`₹`) from server response messages.
- **Tests**:
  - Expanded test suite from 24 to 28 tests. All 28 tests passed.
- **Next Phase**: Phase 3 — Financial Logic and Data Integrity.
