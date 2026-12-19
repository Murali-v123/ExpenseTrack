# Backup, Retention & Personal Deployment Guide (Phase 5.6 & Phase 8)

## Off-Instance Backup Strategy
Render free-tier web services use ephemeral local filesystems. **Never store permanent backups on the backend server filesystem.**

### Recommended Personal Backup Workflow
1. **In-App Full JSON Backup**:
   - Navigate to **Export Data -> Download Account Archive (.json)** (`GET /api/export/backup`).
   - Store the downloaded `.json` file in encrypted personal cloud storage (e.g., Google Drive / Proton Drive / local encrypted disk) — never inside Git.
2. **Database-Level Backups**:
   - MongoDB Atlas M0 free tier supports `mongodump` / Atlas snapshots (manual export on M0):
     ```bash
     mongodump --uri="$MONGODB_URI" --archive=expensetrack-$(date +%F).gz --gzip
     ```
3. **Retention Policy**:
   - Keep **4 weekly** JSON backups + **3 monthly** archives; delete older exports after verifying newer ones.

## Restore Verification Drill (Isolated Test DB Only)
1. Never run restore drills against production Atlas.
2. Test restore locally against `MongoMemoryReplSet` via:
   ```bash
   cd server
   npx jest tests/p8-restore.test.js --runInBand
   ```
3. Verify `Summary` counts, `SavingsControl` paise totals, and remapped `goalId`/`recurringId` references.

## Personal Free-Tier Deployment Checklist (Render + Vercel + Atlas)
- **Backend (Render Free Tier)**:
  - Sleeps after ~15 min inactivity; cold-start requests automatically retry with bounded exponential backoff (`1s -> 2s`) and display a calm connection indicator (`ServerHealthBanner`).
  - Set `NODE_ENV=production`, `JWT_SECRET` (64+ hex chars), `MONGODB_URI`, `CLIENT_URL`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `TRUST_PROXY_HOPS=1`.
  - Health Check Path: `/api/health`.
- **Frontend (Vercel Hobby Tier)**:
  - Set `client/vercel.json` rewrite destination to your Render backend URL (or set `VITE_API_URL`) before deploying.
- **Database (MongoDB Atlas M0)**:
  - Persistent cloud storage; data survives Render restarts and redeployments.
  - Session tokens (`Session` collection) persist in MongoDB across backend restarts/sleep cycles until expiry (`30d`) or explicit logout.
