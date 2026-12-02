# Contributing to Portfolio OS

Thank you for your interest in contributing to **Portfolio OS**! Bug reports, UI/UX refinements, accessibility improvements, and feature pull requests are all welcome.

---

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [How to Contribute](#how-to-contribute)
- [Local Development Setup](#local-development-setup)
- [Branching & Commit Guidelines](#branching--commit-guidelines)
- [Pull Request Checklist](#pull-request-checklist)
- [Project Structure](#project-structure)

---

## Code of Conduct

Please keep all issues, discussions, and pull requests respectful, constructive, and welcoming to developers of all skill levels.

---

## How to Contribute

### Reporting Bugs
Before opening a new issue, check [existing issues](https://github.com/Ememman/OS/issues) to avoid duplicates. When filing a bug report, please include:
- **OS mode & device**: macOS mode or Windows 11 mode, desktop or mobile viewport, and browser version.
- **Steps to reproduce**: Clear, minimal steps to trigger the issue.
- **Expected vs. actual behavior**: Screenshots or screen recordings are very helpful for UI bugs.

### Suggesting Features or Enhancements
Open an issue describing:
- The problem or user experience gap you want to solve.
- How it fits into the macOS / Windows 11 desktop experience.
- Any visual mockups or interaction details if applicable.

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 18` (Node `20+` or `22+` recommended)
- **npm** `>= 9`

### 1. Fork & Clone
```bash
git clone https://github.com/<your-username>/OS.git
cd OS
```

### 2. Install & Run the Backend (`server/`)
```bash
cd server
npm install
```
Create a `server/.env` file if you want MongoDB persistence (otherwise the server automatically falls back to in-memory storage for local testing):
```env
PORT=4000
# Optional for local dev (falls back to in-memory storage if omitted):
# MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/portfolio_os?retryWrites=true&w=majority
# ADMIN_API_KEY=your_local_admin_key
# YOUTUBE_API_KEY=your_youtube_api_key
```
Start the backend in watch mode:
```bash
npm run dev
```
- API Server: `http://localhost:4000`
- Health Check: `http://localhost:4000/api/health`
- Interactive Scalar API Docs: `http://localhost:4000/docs`

### 3. Install & Run the Frontend (`client/`)
In a separate terminal:
```bash
cd client
npm install
npm run dev
```
By default in development, the client connects to `http://localhost:4000` (or `VITE_API_URL` if configured in `client/.env`).

---

## Branching & Commit Guidelines

### Branch Strategy
- `main` — Production branch (auto-deploys frontend to Cloudflare Workers / Vercel and backend to Render).
- `dev` — Integration branch for upcoming changes.
- Create feature/fix branches off `dev` (or `main` if hotfixing):
  - `feat/<short-description>` — New features or apps
  - `fix/<short-description>` — Bug fixes
  - `chore/<short-description>` — Tooling, dependencies, or documentation updates
  - `perf/<short-description>` — Performance improvements

### Commit Messages
Follow [Conventional Commits](https://www.conventionalcommits.org/):
```text
feat(client): add flip animation to desktop View context submenu
fix(win): prevent desktop context menu from overlapping taskbar menu
feat(server): add Scalar interactive API docs and OpenAPI 3.1 spec
docs: add contributing and security guidelines
```

---

## Pull Request Checklist

Before opening a pull request, please verify:

- [ ] **TypeScript check passes** (`client/`):
  ```bash
  npx --prefix client tsc -p client/tsconfig.json --noEmit
  ```
- [ ] **Production client build succeeds**:
  ```bash
  npm --prefix client run build
  ```
- [ ] **Server syntax check passes** (if modifying `server/`):
  ```bash
  node --check server/index.js
  ```
- [ ] Tested in both **macOS** and **Windows 11** modes (and responsive mobile view for UI changes).
- [ ] No secrets, `.env` files, or build artifacts (`dist/`, `node_modules/`) are included in the commit.
- [ ] Pull request template sections are filled out clearly, with screenshots for UI changes.

---

## Project Structure

```text
OS/
├── client/                  # React 19 + TypeScript + Vite + Tailwind CSS v4 frontend
│   ├── public/              # Favicons, SEO assets (robots.txt, sitemap.xml, _headers)
│   └── src/
│       ├── components/      # Desktop shell, apps, widgets, macOS/Windows taskbars & menus
│       ├── data/            # Projects, gallery, browser search index, app metadata
│       ├── lib/             # Config, Socket.IO client, sound effects, utilities
│       └── store/           # Zustand state stores (useOS, useDesktopStore)
├── server/                  # Node.js + Express 5 + Socket.IO + MongoDB Atlas backend
│   ├── data/                # Static catalogs & OpenAPI 3.1 spec (openapi.js)
│   ├── db.js                # Mongoose schemas & auto-retry connection manager
│   └── index.js             # REST endpoints, Scalar docs (/docs), and WebSocket server
├── DEPLOYMENT.md            # Cloudflare Workers, Vercel, and Render deployment guide
└── docker-compose.yml       # Local full-stack container setup
```
