# TESTING.md — ExpenseTrack Test Suite Guide

## Overview

ExpenseTrack has three test layers:

| Layer | Runner | Location | Coverage |
|-------|--------|----------|---------|
| Legacy integration tests | Node.js (custom) | `server/test-suite.js` | API routes, auth, CRUD |
| Backend unit tests | Jest | `server/tests/` | P1–P10 security/financial hardening |
| Frontend component tests | Vitest + RTL | `client/src/tests/` | P16 UI components |

---

## Running Tests

### Backend — Legacy Suite
```bash
node server/test-suite.js
# Expected: 46/46 passed
```

### Backend — Jest Unit Tests (P1–P10)
```bash
cd server
npm test
# or: npx jest --runInBand --forceExit
# Expected: 8 suites, 44+ tests
```

**Test files:**
| File | Phase | Tests |
|------|-------|-------|
| `tests/env-decoy.test.js` | P1 | Proves .env not auto-loaded |
| `tests/app-health.test.js` | P1 | Replica set + atomic transactions |
| `tests/p2-env-startup.test.js` | P2 | JWT/Atlas guards |
| `tests/p3-auth-csrf.test.js` | P3 | CSRF + JWT middleware |
| `tests/p4-cors-error.test.js` | P4 | CORS allowlist + error handler |
| `tests/p7-financial-rules.test.js` | P7 | Money validation, IST boundaries, CSV injection |
| `tests/p8-restore.test.js` | P8 | Backup restore validation |
| `tests/savings-writer-scan.test.js` | P6 | Savings mutation gate |

> **Note:** `app-health.test.js` requires the MongoDB 7.0.14 binary (~590 MB) cached at  
> `server/.mongodb-binaries/mongodb-windows-x86_64-7.0.14.zip`.  
> On first run, set `MONGODB_MEMORY_SERVER_DOWNLOAD_DIR` or allow auto-download.

### Frontend — Vitest Component Tests (P16)
```bash
cd client
npm test
# Expected: 5 test files, 28 tests
```

**Test files:**
| File | Tests |
|------|-------|
| `src/tests/smoke.test.jsx` | Smoke: renders a DOM element |
| `src/tests/LoginPage.test.jsx` | Form render, validation, login flow, error display |
| `src/tests/StatCard.test.jsx` | Title, value, subtitle, trend, icon, variant |
| `src/tests/ConfirmModal.test.jsx` | WCAG dialog, callbacks, loading state |
| `src/tests/ServerHealthBanner.test.jsx` | Health states, ARIA attributes |

---

## Running All Tests (Full Suite)

```bash
# 1. Backend legacy
node server/test-suite.js

# 2. Backend Jest (skip app-health to avoid 590MB download in CI)
cd server && npx jest --testPathIgnorePatterns="app-health" --runInBand --forceExit

# 3. Frontend Vitest
cd client && npm test

# 4. Frontend build check
cd client && npm run build

# 5. WCAG contrast check
node server/scripts/verify-contrast.js
```

---

## Test Environment Rules

- Tests **never** connect to MongoDB Atlas (blocked by env guard).
- Backend Jest tests use `MongoMemoryReplSet` for transaction support.
- `server/.env` is never loaded by tests (enforced by `env-decoy.test.js`).
- Frontend tests use `jsdom` environment via Vitest.
- No test weakens or mocks real business logic.

---

## CI
See `.github/workflows/ci.yml` — runs on Node.js 20 and 22, on every push to `main`/`hardening`.
