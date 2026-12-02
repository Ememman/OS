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
2. Configure Environment Variables in the Render dashboard:
   - `MONGODB_URI`: MongoDB Atlas connection string
   - `ADMIN_API_KEY`: Secret key protecting admin endpoints (e.g. `GET /api/contact/inquiries`)
   - `CLIENT_URL`: Optional comma-separated extra allowed CORS origins (production origins including `https://emman-os-portfolio.com` are already allowlisted)
   - `YOUTUBE_API_KEY` *(optional)*: For YouTube music search
3. Live backend endpoints:
   - Health check: `https://portfolio-os-api-5c7z.onrender.com/api/health`
   - Scalar API Docs: `https://portfolio-os-api-5c7z.onrender.com/docs`
   - OpenAPI 3.1 Spec: `https://portfolio-os-api-5c7z.onrender.com/api/openapi.json`

---

## 3. Local Deployment via Docker Compose

```bash
# Start both client and server containers
docker compose up --build

# Client:       http://localhost:8080
# Server:       http://localhost:4000
# Health check: http://localhost:4000/api/health
# Scalar docs:  http://localhost:4000/docs
```

---

## 4. GitHub Actions Workflows

| Workflow | File | Trigger | Description |
| :--- | :--- | :--- | :--- |
| **Deploy to Cloudflare Workers** | `.github/workflows/deploy-cloudflare.yml` | Push to `main`/`dev`, PR to `main`, Dispatch | Builds `client` and deploys/verifies Cloudflare Workers. |
| **Deploy to Vercel** | `.github/workflows/deploy-vercel.yml` | Push to `main`/`dev`, PR to `main`, Dispatch | Builds `client` and deploys/verifies Vercel. |
