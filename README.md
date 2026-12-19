# ExpenseTrack — Hardened Personal Finance Tracker

[![Continuous Integration](https://github.com/expensetrack/expensetrack/actions/workflows/ci.yml/badge.svg)](https://github.com/expensetrack/expensetrack/actions/workflows/ci.yml)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![WCAG 2.1](https://img.shields.io/badge/WCAG%202.1-AA%20Compliant-emerald.svg)](https://www.w3.org/WAI/standards-guidelines/wcag/)

ExpenseTrack is a full-stack, hardened, and accessible personal finance platform engineered for mobile, tablet, and desktop devices. Built with a high-contrast charcoal fintech aesthetic (`#141414`), emerald green accents (`#10b981`), and dark forest typography (`#0b1f17`) for verified WCAG 2.1 compliance.

---

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [Hardened Architecture & Security Model](#2-hardened-architecture--security-model)
3. [Strict Financial Accounting Model](#3-strict-financial-accounting-model)
4. [Timezone & Recurring Transaction Engine](#4-timezone--recurring-transaction-engine)
5. [Database Migrations & Disaster Recovery](#5-database-migrations--disaster-recovery)
6. [Testing & Quality Assurance](#6-testing--quality-assurance)
7. [Environment Variables Dictionary](#7-environment-variables-dictionary)
8. [Local Development Setup](#8-local-development-setup)
9. [Production Deployment Guide](#9-production-deployment-guide)
10. [Folder Structure](#10-folder-structure)

---

## 1. Tech Stack

- **Frontend**:
  - React 19.3 & React Router DOM 7.18 (Route code-splitting via `React.lazy` + `Suspense`)
  - Vite 8.4 (Initial gzipped bundle: ~112 kB, reduced from 270 kB)
  - Tailwind CSS 4.3 with custom design system tokens and high-contrast accessible inputs
  - Recharts 3.11 (Area charts, Bar trends, Doughnut distributions)
  - Lucide Icons (Accessible interactive icons)
  - Custom `ErrorBoundary` & `ConfirmModal` (Accessible modal replacing native `window.confirm`)
- **Backend**:
  - Node.js (>= 20.0.0 required) & Express 4.21
  - MongoDB Atlas / Mongoose 8.12
  - Helmet 8.0 with explicit Content Security Policy (CSP)
  - Express Rate Limit (Tiered rate limiters: General API, Auth endpoints, Sensitive operations)
  - Strict CORS allowlist with credentials support
  - Cookie-Parser (HttpOnly, SameSite, Secure)
- **Deployment**:
  - Frontend: Vercel with custom `vercel.json` SPA routing and API proxy rewrites
  - Backend: Render Node.js Web Service behind configured reverse proxy (`trust proxy`)

---

## 2. Hardened Architecture & Security Model

ExpenseTrack implements a defense-in-depth security model:

```
[ Client Browser (Vercel) ]
          │
          │ HTTPS + HttpOnly Cookies (SameSite=Lax / None; Secure)
          │ Custom Header: X-Requested-With / X-CSRF-Token
          ▼
[ Express Reverse Proxy (Render / Nginx) ]
          │
          │ Strict IP Resolution via configurable TRUST_PROXY_HOps
          ▼
[ Security Middleware Layer ]
   ├── 1. Helmet (CSP, Frameguard DENY, Nosniff, Referrer-Policy)
   ├── 2. Strict CORS Allowlist (Rejects unauthorized external origins)
   ├── 3. Rate Limiters (General, Authentication, Sensitive)
   ├── 4. CSRF Protection Middleware (Requires custom header on all state mutations)
   ├── 5. Body Limit Filter (10MB for disaster recovery restore; 1MB all other routes)
   └── 6. Error Handler (Sanitizes stack traces, catches malformed JSON with 400 status)
          │
          ▼
[ Authentication & Authorization Controller ]
   ├── JWT Verification (HMAC-SHA256, minimum 32-character key requirement)
   ├── Token Versioning (`tokenVersion` check invalidates past sessions upon logout/password reset)
   ├── Zero Token Exposure (Tokens delivered ONLY via HttpOnly cookies; never in JSON response bodies)
   └── Multi-Tenant Data Isolation (All queries mandate `user: req.user.id` at database level)
```

### Key Security Features
- **JWT Invalidation**: User schema stores an integer `tokenVersion`. When a user logs out or updates their password, `tokenVersion` increments, immediately invalidating all older issued tokens.
- **CSRF Defense**: All state-changing endpoints (`POST`, `PUT`, `DELETE`, `PATCH`) enforce the presence of an `X-Requested-With` or `X-CSRF-Token` header, immune to cross-site script request forged submissions.
- **Input Sanitization & Injection Prevention**:
  - Regex queries escape special characters (`[\^$.*+?()|[\]{}]`).
  - Money amounts validated against `NaN`, `Infinity`, negatives, and clamped to 2 decimal places.
  - CSV Exports protect against Spreadsheet Formula Injection by prepending single quotes to formulas starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.

---

## 3. Strict Financial Accounting Model

ExpenseTrack strictly isolates cash flow tracking from long-term asset storage:

### The Mathematical Formula
```
┌────────────────────────────────────────────────────────────────────────┐
│ Selected Month Available Balance = Month Inflow − Month Outflow       │
│                                                                        │
│   Where:                                                               │
│     Month Inflow  = Σ(Income recorded in target month)                 │
│     Month Outflow = Σ(Expenses recorded in target month)               │
└────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────┐
│ Total Savings Vault Balance = All-Time Deposits − All-Time Withdrawals │
│                                                                        │
│   Where:                                                               │
│     General Vault   = Total Vault − Σ(Active Goals Current Amounts)    │
│     Goal Allocation = Explicitly linked deposits − goal withdrawals    │
└────────────────────────────────────────────────────────────────────────┘
```

### Non-Negotiable Accounting Rules:
1. **Zero Double-Counting**: Savings deposits are asset transfers into your Vault; they are **never** treated as monthly expenses.
2. **Deficit Accuracy**: When monthly expenses exceed income, the Available Balance displays the real negative deficit (e.g. `-₹7,000`). Values are never falsely clamped to `0`.
3. **Account Baseline Independence**: Starting baseline balances configure initial pre-existing funds. They are **never** counted as monthly income and never distort cash flow analytics.
4. **Non-Destructive Goal Deletion**: Deleting a savings goal unlinks associated deposit history (`goalId = null`), automatically returning all funds into General Savings without data loss.

---

## 4. Timezone & Recurring Transaction Engine

To prevent date-shift bugs across different timezones, ExpenseTrack enforces deterministic timezone handling:

- **Default Timezone**: `Asia/Kolkata` (Indian Standard Time, UTC+05:30), configurable per user.
- **Zoned Month Boundaries**: Month start (`2026-01-01 00:00:00.000 IST` = `2025-12-31 18:30:00.000 UTC`) and end (`2026-01-31 23:59:59.999 IST` = `2026-01-31 18:29:59.999 UTC`) computed using exact minute offsets.
- **Anchor-Day Recurring Engine**: Schedules preserve the original anchor day across short months. A recurring transaction anchored on the 31st will advance:
  `Jan 31 -> Feb 28 (non-leap) -> Mar 31 -> Apr 30 -> May 31`.

---

## 5. Database Migrations & Disaster Recovery

### Safe Schema Migrations
```bash
# Execute dry-run migration to inspect schema adjustments:
node server/scripts/migrate-v2.js --dry-run

# Apply migration to MongoDB:
node server/scripts/migrate-v2.js
```
The migration script is idempotent and adds `tokenVersion`, `timezone`, `isDeleted`, and normalized decimal indexes.

### Disaster Recovery: Atomic Backup & Restore
- **Backup (`/api/export/backup`)**: Downloads an encrypted/portable JSON archive containing all User profile data, expenses, income, savings, goals, recurring schedules, and categories.
- **Restore (`/api/export/restore`)**:
  - Requires explicit `confirmOverwrite: true`.
  - Performs validation on all imported entities before executing any destructive operations.
  - Generates fresh `ObjectId`s and remaps relationships (e.g. `savings.goalId`, `expense.recurringId`) to prevent ID collisions.
  - Executes inside an atomic MongoDB transaction (session-managed) where available.

---

## 6. Testing & Quality Assurance

ExpenseTrack includes an automated 46-test logic suite and WCAG contrast validator:

```bash
# Run full automated test suite:
npm test

# Run contrast ratio audit (verifies all 15 token pairs exceed WCAG 2.1 AA 4.5:1 / 3:1):
node server/scripts/verify-contrast.js

# Build client production bundle:
npm run build:client
```

### Test Suite Coverage:
- **Authentication & Security**: Password hashing, JWT signing/verifying, secret length checks, CSRF protection, error handler JSON syntax handling, token omitted from response body, CORS origin allowlist.
- **Accounting Scenarios**: Scenarios 1–5 verifying mathematical independence between expenses, income, and savings vault.
- **Input Sanitization**: Money precision validation, regex escape, CSV formula injection neutralization.
- **Concurrency & Protection**: Simultaneous savings withdrawal race-condition protection.
- **Timezone Calculations**: Asia/Kolkata boundary exact offsets and anchor-day recurrence.
- **Disaster Recovery**: Backup validation, foreign key remapping, overwrite confirmation safeguards.

---

## 7. Environment Variables Dictionary

### Server (`server/.env`)

| Variable | Type | Required | Default | Description & Security Constraint |
| :--- | :---: | :---: | :---: | :--- |
| `NODE_ENV` | String | Yes | `development` | `'development'`, `'test'`, or `'production'` |
| `PORT` | Number | No | `5000` | Port for Express web server |
| `MONGODB_URI` | String | Yes | - | MongoDB connection URI (`mongodb://...` or `mongodb+srv://...`) |
| `JWT_SECRET` | String | Yes | - | Secret key for signing tokens. **Must be >= 32 characters**; server fails to start if insecure or placeholder |
| `JWT_EXPIRES_IN`| String | No | `30d` | JWT token validity lifespan (e.g. `30d`, `7d`, `24h`) |
| `CLIENT_URL` | String | Yes | `http://localhost:5173` | Allowed frontend origin for CORS allowlist and cookie domain checks |
| `COOKIE_SAMESITE`| String | No | `lax` | Cookie SameSite policy (`'lax'`, `'strict'`, or `'none'`) |
| `COOKIE_SECURE` | Boolean | No | `false` | Must be `true` in production when using HTTPS |
| `TRUST_PROXY_HOPS`| Number | No | `1` | Depth of reverse proxies (1 for Render / Heroku / Nginx) |
| `RATE_LIMIT_WINDOW_MS` | Number | No | `900000` | Rate limit window in milliseconds (default: 15 mins) |
| `RATE_LIMIT_MAX`| Number | No | `100` | Max requests per IP within the rate limit window |

### Client (`client/.env`)

| Variable | Type | Required | Default | Description |
| :--- | :---: | :---: | :---: | :--- |
| `VITE_API_URL` | String | No | `/api` | Base API route. In local dev, `/api` is proxied by Vite to port 5000. In production on Vercel, leave as `/api` to use `vercel.json` proxy rewrites. |

---

## 8. Local Development Setup

### Prerequisites
- **Node.js**: `>= 20.0.0`
- **npm**: `>= 9.0.0`
- **MongoDB**: Local MongoDB instance or free MongoDB Atlas cluster

### Quickstart

```bash
# 1. Clone repository and install dependencies
git clone https://github.com/your-username/ExpenseTrack.git
cd ExpenseTrack

# 2. Setup Server
cd server
cp .env.example .env
# Edit server/.env and provide MONGODB_URI and a 64-char JWT_SECRET
npm install
cd ..

# 3. Setup Client
cd client
cp .env.example .env
npm install
cd ..

# 4. Run Automated Test Suite
npm test

# 5. Run Development Servers (in separate terminals)
# Terminal 1:
npm run dev:server

# Terminal 2:
npm run dev:client
```
Access the application at `http://localhost:5173`.

---

## 9. Production Deployment Guide

### A. Deploy Backend to Render

1. Create a **New Web Service** on [Render](https://render.com) connected to your repository.
2. Settings:
   - **Root Directory**: `server`
   - **Environment**: `Node`
   - **Build Command**: `npm ci`
   - **Start Command**: `node server.js`
3. Add Environment Variables:
   - `NODE_ENV`: `production`
   - `PORT`: `5000`
   - `MONGODB_URI`: `<Atlas Connection String>`
   - `JWT_SECRET`: `<Generate via node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">`
   - `CLIENT_URL`: `https://your-frontend.vercel.app`
   - `COOKIE_SAMESITE`: `none`
   - `COOKIE_SECURE`: `true`
   - `TRUST_PROXY_HOPS`: `1`

### B. Deploy Frontend to Vercel

1. Create a **New Project** on [Vercel](https://vercel.com).
2. Settings:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Configure `vercel.json`:
   - Update `client/vercel.json` to replace `REPLACE_WITH_RENDER_BACKEND_URL` with your deployed Render backend hostname (`prebuild` via `client/scripts/check-vercel.cjs` blocks placeholder URLs in production builds).
4. Set Environment Variable:
   - `VITE_API_URL`: `/api` (proxied through `vercel.json` in production or `vite.config.js` in development).
5. Deploy and add the assigned Vercel URL back to your Render `CLIENT_URL` configuration.

---

## 10. Testing, Verification & Operations

### Backend Tests
```bash
cd server
node test-suite.js
npx jest --runInBand --forceExit --coverage
node scripts/verify-contrast.js
```

### Frontend Tests, Design Token Scan & E2E
```bash
cd client
node scripts/check-hex.cjs
npm run lint
npm test
npm run build
npx playwright test
```

### Architecture Decision Records & Operational Docs
- [Financial Money Model ADR](docs/adr/001-financial-money-model.md)
- [Authentication & Session Model ADR](docs/adr/002-auth-and-session-model.md)
- [Savings Architecture ADR](docs/adr/003-savings-architecture.md)
- [Backup & Restore Strategy ADR](docs/adr/004-backup-and-restore-strategy.md)
- [Recurring Transaction Architecture ADR](docs/adr/005-recurring-transaction-architecture.md)
- [Backup & Restore Runbook](docs/BACKUP-STRATEGY.md)
- [Release Process](docs/RELEASE-PROCESS.md)
- [Changelog](CHANGELOG.md)

---

## 11. Folder Structure

```
ExpenseTrack/
├── .github/workflows/ci.yml   # GitHub Actions automated test & build pipeline
├── package.json               # Root workspace scripts & engine constraints
├── audit-tests.js             # Root test runner delegation wrapper
├── README.md                  # Comprehensive architectural and operational guide
│
├── client/                    # React 19 + Vite Frontend
│   ├── vercel.json            # Vercel deployment SPA rewrite and headers
│   ├── vite.config.js         # Vite proxy configuration
│   └── src/
│       ├── layouts/           # Sidebar, MobileNav, AppLayout
│       ├── components/common/ # ConfirmModal, ErrorBoundary, StatCard, etc.
│       ├── pages/             # Lazy-loaded Dashboard, Expenses, Savings, Income, etc.
│       └── utils/             # Money formatting and currency handling
│
└── server/                    # Node.js + Express + Mongoose Backend
    ├── server.js              # Express entry with Helmet, CORS, and Rate Limiting
    ├── test-suite.js          # 46 Automated unit, logic, security, and integrity tests
    ├── config/                # Database pooling & environment validator
    ├── middleware/            # CSRF, JWT authentication, rate limiters, error handling
    ├── models/                # User, Expense, Income, Savings, SavingsGoal, Budget
    ├── controllers/           # Isolated business logic controllers
    └── scripts/               # Migration scripts, backup reconciliation, and contrast checker
```

---

## License

Distributed under the MIT License. See `LICENSE` for more information.
