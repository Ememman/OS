# Deployment Guide — Portfolio OS

This guide covers how to deploy both the **Client (Frontend)** and **Server (Backend)** using **Cloudflare Workers**, **Vercel**, and **Render**.

---

## Architecture Overview

| Component | Stack | Output / Artifact | Production Host | Deployment Method |
| :--- | :--- | :--- | :--- | :--- |
| **Client (Primary)** | React 19 + Vite + Tailwind v4 | Static SPA (`client/dist`) | **Cloudflare Workers** (`emman-os-portfolio.com`) | Cloudflare Workers Git Integration / `.github/workflows/deploy-cloudflare.yml` |
| **Client (Preview / Mirror)** | React 19 + Vite + Tailwind v4 | Static SPA (`client/dist`) | **Vercel** | Vercel Git Integration / `.github/workflows/deploy-vercel.yml` |
| **Server (API & WebSockets)** | Node.js + Express + Socket.IO | Docker image & REST/WS API | **Render** (`portfolio-os-api-5c7z.onrender.com`) | Render Auto-Deploy (`server/Dockerfile`) |

---

## 1. Deploying the Client (Frontend)

### Cloudflare Workers (Primary Production)
- Configured via `client/wrangler.jsonc` and `.github/workflows/deploy-cloudflare.yml`.
- Production domain: **`https://emman-os-portfolio.com/`**
- Previews deploy on `dev` / pull requests; production deploys automatically on push to `main`.
- Set `VITE_API_URL=https://portfolio-os-api-5c7z.onrender.com` in your Cloudflare build environment.

### Vercel
- Configured via `client/vercel.json` and `.github/workflows/deploy-vercel.yml`.
- Production deploys on `main`, and preview builds run on `dev` and pull requests.

---

## 2. Deploying the Server (Backend on Render)

The backend runs Express, Socket.IO, MongoDB Atlas, and Scalar OpenAPI docs (`/docs` & `/api/openapi.json`).

1. Connect this repository in **Render** as a Web Service using `server/Dockerfile` (Root Directory: `server`).
2. Configure Environment Variables in the Render dashboard (see `server/.env.example` for the complete list):
   - `NODE_ENV=production`
   - `SESSION_SECRET`: Random secret (>= 32 characters; backend refuses to boot in production if shorter or missing)
   - `ADMIN_API_KEY`: Random secret (>= 32 characters; protects admin endpoints and Owner Console login)
   - `MONGODB_URI`: MongoDB Atlas connection string (use a least-privilege DB user scoped to the Portfolio OS database)
   - `REQUIRE_DB_FOR_CRITICAL_WRITES` *(recommended `true` in production)*: Returns HTTP `503` on critical writes (`POST /api/contact`) if MongoDB is temporarily unavailable instead of accepting unpersisted memory-only writes
   - `SECURITY_LOG_STDOUT` *(recommended `true` in production)*: Emits structured JSON security events (`auth_failed`, `admin_unauthorized`, `rate_limit_exceeded`, `injection_attempt`, etc.) to Render log streams for alerting
   - `PUBLIC_API_URL`: Canonical backend URL (`https://portfolio-os-api-5c7z.onrender.com`) so OpenAPI does not rely on request `Host` headers
   - `CLIENT_URL` / `VERCEL_ALLOWED_ORIGINS`: Optional comma-separated extra allowed CORS origins (`localhost` origins are automatically disabled when `NODE_ENV=production`)
   - `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` *(optional)*: Cloudflare Turnstile bot verification for `POST /api/contact`
   - `YOUTUBE_API_KEY`, `GITHUB_TOKEN`, `GEMINI_API_KEY` / `OPENAI_API_KEY` *(optional)*: External integrations
3. Live backend endpoints:
   - Liveness / health check: `https://portfolio-os-api-5c7z.onrender.com/api/health`
   - Readiness check (returns `503` in production if `MONGODB_URI` is configured but disconnected): `https://portfolio-os-api-5c7z.onrender.com/api/ready`
   - Scalar API Docs: `https://portfolio-os-api-5c7z.onrender.com/docs`
   - OpenAPI 3.1 Spec: `https://portfolio-os-api-5c7z.onrender.com/api/openapi.json`

---

## 3. Database Backup & Recovery (MongoDB Atlas)

Portfolio OS persists chat messages (30-day TTL), contact inquiries (180-day TTL), guestbook entries, leaderboard scores, notes, cloud files, code snippets, project likes, project feedback, update reactions, custom admin updates, update pins, and daily visitor analytics in MongoDB Atlas.

### Automated Backups
- **Atlas M10+ clusters:** Enable **Continuous Cloud Backup** (snapshot every 6h, 7-day retention, Point-in-Time Restore enabled).
- **Atlas M0 / Flex free tier:** Automated snapshots are not included; run a scheduled weekly `mongodump` (e.g., via a private encrypted backup job or local operator machine) and store compressed archives in encrypted storage (never in git).

```bash
# Logical backup (replace URI with a read-only backup user in Atlas)
mongodump --uri="$MONGODB_BACKUP_URI" --gzip --archive="portfolio-os-$(date +%Y%m%d).archive.gz"
```

### Restoration Procedure
1. **Verify the archive** against a staging database before touching production:
   ```bash
   mongorestore --uri="$MONGODB_STAGING_URI" --gzip --archive="portfolio-os-YYYYMMDD.archive.gz" --dryRun
   ```
2. **Restore to production** (use `--drop` only when performing a full point-in-time rollback):
   ```bash
   mongorestore --uri="$MONGODB_RESTORE_URI" --gzip --archive="portfolio-os-YYYYMMDD.archive.gz" --drop
   ```
3. **Restart or verify hydration:** Restart the Render service so `hydrateFromDatabase()` reloads memory caches cleanly, then verify `GET /api/ready` returns `200` with `"dbConnected": true` and spot-check `GET /api/health` (`"persistence": "mongodb"`).
4. **Incident credential rotation:** If a database password or API key is ever exposed, immediately rotate the Atlas DB user password, `ADMIN_API_KEY`, and `SESSION_SECRET` in Render Environment Variables and redeploy.

---

## 4. Local Deployment via Docker Compose

```bash
# Start both client and server containers
docker compose up --build

# Client:       http://localhost:8080
# Server:       http://localhost:4000
# Health check: http://localhost:4000/api/health
# Readiness:    http://localhost:4000/api/ready
# Scalar docs:  http://localhost:4000/docs
```

---

## 5. GitHub Actions Workflows

| Workflow | File | Trigger | Description |
| :--- | :--- | :--- | :--- |
| **CI** | `.github/workflows/ci.yml` | Push & PR to `main`/`master` | Runs client (`oxlint`, `tsc`, `build`, `npm audit --omit=dev --audit-level=high`) and server (`check`, `test`, `npm audit --omit=dev --audit-level=high`). |
| **CodeQL Security Analysis** | `.github/workflows/codeql.yml` | Push & PR to `main`/`master`, Weekly | Static application security testing (SAST) for JavaScript & TypeScript via GitHub CodeQL. |
| **Deploy to Cloudflare Workers** | `.github/workflows/deploy-cloudflare.yml` | Push to `main`/`dev`, PR to `main`, Dispatch | Builds `client` and deploys/verifies Cloudflare Workers. |
| **Deploy to Vercel** | `.github/workflows/deploy-vercel.yml` | Push to `main`/`dev`, PR to `main`, Dispatch | Builds `client` and deploys/verifies Vercel. |
