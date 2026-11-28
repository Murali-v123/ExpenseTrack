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
- **Commit**: `f3d521d feat: add safe database migrations and recovery tools`
- Schema updates, `migrate-v2.js`, atomic `restoreService.js`, relational remapping, field whitelist.

## Phase 5: Timezone, Date Handling & Recurring Transactions
- **Status**: Completed & Verified
- **Standardized Timezone (Phase 5.1 & 5.2)**:
  - Created `server/utils/dateUtils.js` with `Asia/Kolkata` as default timezone.
  - Implemented `getMonthBoundaries(year, month, timezone)` ensuring exact UTC boundaries (00:00 IST = 18:30 UTC previous day; 23:59:59 IST = 18:29:59 UTC).
  - Configured MongoDB aggregation operators (`$year`, `$month`) to use the user's timezone.
- **Frontend Date Preservation (Phase 5.3)**:
  - Updated `formatDate` in `client/src/utils/currency.js` to prevent off-by-one UTC day shift on date inputs and displays.
- **Anchor-Day Recurring Automation (Phase 5.4 & Addendum 4)**:
  - Monthly recurrence uses `anchorDay` to preserve intended billing days across months of different lengths (Jan 31 -> Feb 28 -> Mar 31).
  - Added `recurringCycleDay` and compound unique sparse index `{ userId: 1, recurringId: 1, recurringCycleDay: 1 }` to `Expense` schema.
  - Created `server/services/recurringJob.js` for idempotent background execution when `RECURRING_AUTORUN=true`.
- **Tests**:
  - Expanded test suite to 40 tests. All 40 tests passed.
- **Next Phase**: Phase 6 — Backend Performance, Reliability & API Quality.
