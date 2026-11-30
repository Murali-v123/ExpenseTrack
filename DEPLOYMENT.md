# DEPLOYMENT.md — ExpenseTrack Deployment Guide

## Architecture

| Layer    | Technology | Platform |
|----------|-----------|---------|
| Frontend | React 19 + Vite | Vercel |
| Backend  | Node.js + Express | Render |
| Database | MongoDB Atlas | Atlas (M0 free tier ok) |

---

## Backend — Render

### 1. Create a Web Service
1. Connect your GitHub repo to Render.
2. Set **Root Directory** → `server`
3. **Build Command** → `npm install`
4. **Start Command** → `node server.js`
5. **Environment** → `Node`
6. **Region** → Choose closest to your users

### 2. Environment Variables (Render Dashboard → Environment)

| Variable | Description | Required |
|----------|-------------|----------|
| `NODE_ENV` | Set to `production` | ✅ |
| `JWT_SECRET` | 64-char random hex. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` | ✅ |
| `MONGODB_URI` | Full MongoDB Atlas connection string | ✅ |
| `CLIENT_URL` | Your Vercel frontend URL e.g. `https://expensetrack.vercel.app` | ✅ |
| `TRUST_PROXY_HOPS` | `1` (Render sits behind 1 proxy) | ✅ |
| `COOKIE_SECURE` | `true` | ✅ |
| `COOKIE_SAMESITE` | `lax` | ✅ |

> **CAUTION**: Never commit secrets to git. Use Render's secret environment variables.

### 3. MongoDB Atlas Setup
1. Create a free M0 cluster on [cloud.mongodb.com](https://cloud.mongodb.com).
2. Add a database user with `readWrite` role.
3. Allowlist Render's outbound IP ranges (or use `0.0.0.0/0` for free tier).
4. Copy the connection string — set as `MONGODB_URI` on Render.

### 4. Run Migrations (one-time, after first deploy)
SSH into your Render service or use the Shell tab:
```bash
node scripts/migrate-v2.js --i-know-this-is-production
```

---

## Frontend — Vercel

### 1. Create a Project
1. Import from GitHub — point to this repo.
2. Set **Root Directory** → `client`
3. **Build Command** → `npm run build`
4. **Output Directory** → `dist`
5. **Framework Preset** → `Vite`

### 2. Environment Variables (Vercel Dashboard → Settings → Environment Variables)

| Variable | Value |
|----------|-------|
| `VITE_API_URL` | Leave blank (proxied via `vercel.json`) |

> The `client/vercel.json` file already rewrites `/api/*` to your Render backend URL.
> Update the `destination` in `vercel.json` to your actual Render service URL before deploying.

### 3. Update vercel.json
Edit `client/vercel.json` and replace the placeholder:
```json
"destination": "https://YOUR-APP-NAME.onrender.com/api/:path*"
```

---

## Cold Start Warning (Render Free Tier)
Render's free tier spins down after 15 minutes of inactivity.  
The first request after inactivity may take 20–30 seconds.  
The app shows a **"Server is waking up…"** banner automatically (P12).

---

## Health Check
- Backend health endpoint: `GET /api/health`
- Returns `{ "status": "ok", "database": "connected" }` when healthy.
- Configure Render's health check path to `/api/health`.
