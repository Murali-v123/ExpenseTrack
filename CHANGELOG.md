# Changelog

All notable changes to ExpenseTrack are documented in this file.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-03
### Security & Authentication
- Wired `express-validator` schemas across all 12 API route modules (`server/middleware/validation.js`).
- Added global NoSQL operator (`$`, `.`) and prototype-pollution rejection (`server/middleware/sanitize.js`).
- Removed insecure CSRF bypass when `XSRF-TOKEN` cookie was absent; added constant-time double-submit validation (`server/middleware/csrf.js`).
- Added per-device `Session` (`jti`) revocation on `logout`, global revocation on `logout-all` & `change-password`, and 5-attempt account lockout (`server/models/Session.js`, `server/controllers/authController.js`).
- Replaced hardcoded Render URL in `client/vercel.json` with placeholder + build-time secret/placeholder validation (`client/scripts/check-vercel.cjs`).
- Added Gitleaks secret scanning and `npm audit --omit=dev` to `.github/workflows/ci.yml`.

### Financial Correctness & Integrity
- Standardized integer-paise arithmetic (`toPaise`, `fromPaise`, `sumPaise`) in `server/utils/money.js`.
- Removed inappropriate `Math.max(0, ...)` / `Math.min` clamps across `savingsService.js`, `restoreService.js`, `analyticsController.js`, `expenseController.js`, `exportController.js`, and `reconcile-savings.js`.
- Fixed `getOrCreateControl` first-write duplicate-key race (`11000` recovery).
- Replaced `Expense` sparse recurring index with partial unique index (`partialFilterExpression` on `recurringId` ObjectId and `recurringCycleDay` string).
- Fixed `recurringJob.js` worker concurrency with atomic `findOneAndUpdate` claims inside transactions and timezone-safe `dateUtils.js` anchor-day calendar math.
- Removed non-transactional restore fallback in `restoreService.js` and added strict pre-write referential & ledger integrity validation.
- Added `reconcileScheduler.js` and PII-free reconciliation reporting.

### Reliability, Testing & Frontend UX
- Added Pino structured logging with request IDs and secret redaction (`server/utils/logger.js`), `/api/health` DB ping + critical index diagnostics, and 503 DB outage guard.
- Improved cold-start UX (`useServerHealth.js`, `ServerHealthBanner.jsx`, `api.js`) with bounded exponential backoff, non-technical status messaging, and mutation blocking while unavailable.
- Eliminated remaining unauthorized hardcoded hex colors (`client/scripts/check-hex.cjs` CI guard).
- Extracted reusable hooks/components (`useSavingsData.js`, `useExpensesData.js`, `SettingsRemindersCard.jsx`).
- Added comprehensive Jest integration/concurrency/restore/coverage tests, Vitest component tests, Playwright E2E + Axe accessibility tests, and 12 responsive screenshots.
- Added ADRs (`docs/adr/`), `docs/BACKUP-STRATEGY.md`, `docs/RELEASE-PROCESS.md`, and `CHANGELOG.md`.

## [1.0.0] - 2026-11-30
- Initial hardened release baseline (`v1.0-hardened`).
