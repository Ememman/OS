# Portfolio OS

![React 19](https://img.shields.io/badge/React-19-20232A?style=flat&logo=react&logoColor=61DAFB)
![Express 5](https://img.shields.io/badge/Express-5-000000?style=flat&logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat&logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Socket.IO 4](https://img.shields.io/badge/Socket.IO-4-010101?style=flat&logo=socketdotio&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat&logo=mongodb&logoColor=white)
![License MIT](https://img.shields.io/badge/License-MIT-3B82F6?style=flat)

A full-stack **Interactive Web Operating System & Developer Portfolio** built with **React 19 (Vite 8)**, **Express 5**, **Socket.IO 4**, and **MongoDB Atlas**. Features dual desktop interfaces (**macOS** & **Windows 11**), HMAC-signed session and owner authentication, real-time multi-channel chat with theme-linked quick reactions, live <kbd>Ctrl</kbd> + <kbd>K</kbd> Spotlight & AI Portfolio Assistant search, sandboxed in-browser code execution, 18 built-in applications, and an adaptive glassmorphic design system.

**Live Production:** [emman-os-portfolio.com](https://emman-os-portfolio.com) · **API Reference:** [portfolio-os-api-5c7z.onrender.com/docs](https://portfolio-os-api-5c7z.onrender.com/docs)

---

## Key Features & Highlights

### Dual Desktop Environments & Window Manager
- **On-the-Fly OS Switching**: Choose between **macOS Style** (top menu bar, magnifying dock with bottom/left/right placement, traffic-light controls) and **Windows 11 Style** (centered/left taskbar with spring hover magnification, Start menu, Widgets board, system tray flyouts, and squared window controls) on boot or anytime from Settings, Menu Bar, or Control Center.
- **Physics-Driven Windowing**: Smooth dragging, 8-direction edge/corner resizing, double-click titlebar maximize/restore, maximize-hover **Snap Layouts** (Left/Right 50/50, Top/Bottom, Center Stage, Fullscreen), genie minimize animations, automatic Z-index layering, and mobile full-bleed adaptation.
- **Power & Session Lifecycle**: Functional Sleep/Lock Screen (with optional Dark Nature Live Show screensaver), Restart, Shut Down, and a dedicated **404 Route Resolver** screen for unknown URL paths.
- **30-Second Guided Tour**: Interactive walkthrough (`Resume -> Library -> Updates -> Contact`) shown once on first visit and replayable anytime from Settings or Spotlight.

### Design System, Motion & Audio
- **Adaptive Glassmorphism & Color Harmonization**: Customizable translucent glass surfaces (`--glass-alpha`), Slate Dark & OLED Night themes, Dynamic Island pill hub, and WCAG-checked accent color harmonization.
- **Unified Atmospheric Particles**: Synchronized particle canvas across all wallpapers and Live Show screensaver supporting **Fireflies**, **Stars**, **Embers**, and **Off** modes.
- **Synthesized Web Audio (`soundFx.ts`)**: Zero-dependency procedural sound effects (clicks, pops, window chimes, minimize, power-down) generated via the Web Audio API.
- **PWA & Keyboard Shortcuts**: Service worker with network-first HTML shell and cache-first hashed asset caching, install prompt, and a <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>/</kbd> shortcut cheat sheet.

### Security, Persistence & Owner Console
- **Stateless HMAC-SHA256 Sessions**: Server-issued anonymous `sessionId` tokens verified via `crypto.timingSafeEqual` for per-session isolation of Notes, Cloud Files, Code Snippets, Activity Monitor overrides, likes, and reactions.
- **Hidden Owner / Admin Console (`ADMIN_001`)**: Unlock in **Settings** by clicking `Portfolio OS v2.0` 5 times (or <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd>). Exchanges `ADMIN_API_KEY` for a 12-hour signed owner token stored in memory only (persists across window minimize/restore, clears on page reload), sets chat identity to `ADMIN_001` with verified `Admin` badges, and manages inquiries, chat moderation, guestbook entries, and all GitHub/custom updates.
- **Hardened Express 5 API**: Helmet CSP headers, Zod request validation on every route, IPv6 `/64` + per-session rate limiting, prototype-pollution guards, safe recursive-descent math parser (zero `eval`/`Function`), signed anti-cheat arcade runs (`POST /api/games/run-start`), and automatic MongoDB Atlas persistence with graceful in-memory fallback (`X-Persistence: memory`).

---

## Built-In Applications

| Application | Category | Capabilities |
| :--- | :--- | :--- |
| **Browser (Safari / Chrome)** | Web | Multi-tab browsing, bookmarks bar, live search suggestions, developer knowledge portal, and shareable deep links. |
| **Library (Projects)** | Portfolio | Showcase of full-stack & frontend projects (`Portfolio OS`, `DevTrack`, `Reneverse`, etc.) with live links, per-session likes, feedback, and preview modals. |
| **Resume** | Portfolio | Interactive curriculum vitae with experience timeline, system-accented skill bars, education, and direct PDF resume viewer/download. |
| **Contact / Hire Me** | Portfolio | Responsive desktop/fullscreen inquiry workspace, live freelance & part-time availability badge, honeypot + optional Cloudflare Turnstile, and best-effort Resend/Discord/Telegram alerts. |
| **Updates** | Engineering | Live GitHub Pull Request tracker (`Ememman/OS`) from first PR to latest with accurate category parsing, full pagination, search, GitHub avatars, reactions, and pinned announcements. |
| **Chats** | Real-Time | Multi-channel (`#general`, `#projects`, `#feedback`) Socket.IO chat with 5 themes, Messenger-style theme-linked & customizable quick emoji button, jumbo emoji rendering, replies, reactions, safe React Markdown/code blocks, and offline bot fallback. |
| **Terminal** | Developer | Interactive UNIX-style shell with tab completion, command history, `neofetch`, `ps`, `top`, `kill`, safe `calc`, `weather`, `guestbook`, `updates`, `matrix`, and `open <app>`. |
| **CodePlay** | Developer | Sandboxed in-browser code playground (`iframe sandbox="allow-scripts"`) supporting React, TypeScript, HTML/CSS/JS, and custom per-session snippets. |
| **Files** | Workspace | Virtual filesystem + per-session cloud file storage with glassmorphic sort dropdown (`Name A–Z/Z–A`, `File Type`, `Size`), search filter, grid/list views, and preview/edit modals. |
| **Notes** | Workspace | Per-session Markdown scratchpad and note organizer with search, pinning, color tags, and cloud write-through sync. |
| **Activity Monitor** | System | Live telemetry, virtual process table with per-session demo kill/restart, API & package directory, live logs, real-time RTT/FPS diagnostics, and Visitor Analytics. |
| **Music Player** | Media | Dual-mode search (iTunes previews + YouTube Data API v3 with quota guard & LRU cache), Web Audio visualizer, and persistent floating MiniPlayer. |
| **Games** | Arcade | **Block Blast**, **2048**, **Snake Retro**, and **Minesweeper Retro** backed by anti-cheat signed runs and server-verified leaderboards. |
| **Guestbook** | Social | Visitor ledger with DiceBear/allowlisted avatars, per-session reactions, and author/admin deletion. |
| **Gallery** | Media | Curated photography and project gallery viewer with lightbox inspection. |
| **Calculator** | Utility | Desktop calculator with keyboard support and calculation history. |
| **PDF Viewer** | Utility | Built-in resume and document viewer. |
| **Settings** | System | Central configuration for themes, wallpapers, atmospheric particles, glass opacity, widgets, Guided Tour replay, workspace JSON/share-code export & import, and the hidden Owner Console. |

---

## System Utilities & Shortcuts

| Shortcut | Action |
| :--- | :--- |
| <kbd>Ctrl</kbd> + <kbd>K</kbd> / <kbd>Cmd</kbd> + <kbd>K</kbd> | Open **Spotlight Search** & **Ask AI** Portfolio Assistant |
| <kbd>F3</kbd> / <kbd>Cmd</kbd> + <kbd>M</kbd> | Toggle **Mission Control** / **Task View** |
| <kbd>Ctrl</kbd> + <kbd>/</kbd> / <kbd>Cmd</kbd> + <kbd>/</kbd> | Open **Keyboard Shortcut Cheat Sheet** |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd> | Unlock hidden **Owner Console** inside Settings |

---

## Project Architecture

```text
OS/
├── client/                              # React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── public/                          # Static assets (wallpapers, audio, icons, sw.js, _headers)
│   └── src/
│       ├── components/
│       │   ├── apps/                    # 18 native window apps + OwnerConsoleSection + SafeChatMarkdown
│       │   │   └── games/               # BlockBlast, Game2048, SnakeRetro, MinesweeperRetro, ArcadeLeaderboard
│       │   ├── icons/                   # Gravity UI icon wrappers & PortfolioLogo
│       │   ├── ui/                      # CustomDropdown, DockTooltip, GlobalHoverTooltip, ErrorBoundary
│       │   ├── widgets/                 # Clock, Weather, Calendar, Agenda, Note, Photo, ShortcutTiles
│       │   ├── win/                     # WinTaskbar, StartMenu, WinWidgetsBoard, WeatherChip
│       │   ├── Dock.tsx                 # macOS magnifying dock
│       │   ├── MenuBar.tsx              # macOS top menu bar
│       │   ├── Window.tsx               # Drag, resize, snap layouts, minimize animations
│       │   ├── SpotlightSearch.tsx      # Global search + Ask AI assistant
│       │   ├── GuidedTour.tsx           # 30-second interactive tour
│       │   ├── NotFoundPage.tsx         # 404 Route Resolver screen
│       │   └── Wallpaper.tsx            # Wallpaper scenes + StarfieldCanvas / LiveShowWallpaper
│       ├── data/                        # Projects, resume, browser knowledge, music, files, templates
│       ├── lib/                         # session, ownerAuth, socket, mathParser, soundFx, workspaceShare
│       └── store/                       # Zustand stores (useOS, useDesktopStore, usePlayer)
│
└── server/                              # Node ESM + Express 5 + Socket.IO 4 + Mongoose 9 + Zod 4
    ├── app.js                           # Express + Socket.IO createApp() factory, Helmet CSP, CORS
    ├── server.js                        # Boot checks, graceful SIGTERM shutdown, HTTP listener
    ├── db.js                            # Mongoose schemas, unique/TTL indexes, connection lifecycle
    ├── lib/                             # auth.js, session.js, limits.js, sanitize.js, mathParser.js, validate.js, state.js
    ├── routes/                          # admin, assistant, projects, social, system, terminal, updates, workspace
    ├── sockets/                         # chat.js (Socket.IO auth, channels, presence, owner moderation)
    ├── data/                            # OpenAPI specification & seed data
    └── tests/                           # Vitest + Supertest + Socket.IO & Node integration tests
```

---

## Local Setup & Development

### Prerequisites
- **Node.js** `>= 18.0.0` (Node 20 LTS recommended)
- **npm** `>= 9.0.0`

### 1. Clone the Repository
```bash
git clone https://github.com/Ememman/OS.git
cd OS
```

### 2. Configure & Start the Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm run dev
```
The API and Socket.IO server runs on `http://localhost:4000` (interactive API docs at `http://localhost:4000/docs`).

### 3. Configure & Start the Frontend (`client/`)
In a separate terminal:
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Open **`http://localhost:5173`** in your browser.

---

## Environment Variables

### Server (`server/.env`)

```env
PORT=4000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# Optional scoped Vercel preview CORS
VERCEL_ALLOWED_ORIGINS=
VERCEL_PROJECT_SLUG=
VERCEL_TEAM_SLUG=

# Required in production (minimum 32 random characters each)
SESSION_SECRET=replace-with-a-random-secret-at-least-32-characters-long
ADMIN_API_KEY=replace-with-a-random-admin-key-at-least-32-characters-long

# Optional MongoDB Atlas URI (gracefully falls back to in-memory storage if unset)
MONGODB_URI=

# Optional GitHub PR sync & live /api/github/stats
GITHUB_TOKEN=
GITHUB_USERNAME=Ememman
GITHUB_REPO=Ememman/OS

# Optional public canonical URL for OpenAPI docs
PUBLIC_API_URL=https://portfolio-os-api-5c7z.onrender.com

# Optional Contact / Hire Me availability badge, Turnstile, and webhook alerts
AVAILABILITY_STATUS=open
AVAILABILITY_LABEL=Open for Freelance & Part-Time Work
AVAILABILITY_RESPONSE_TIME=Usually replies within 24h
AVAILABILITY_LOCATION=Manila, PH (Remote Friendly)
AVAILABILITY_JSON=
TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
RESEND_API_KEY=
RESEND_FROM_EMAIL=Portfolio OS <onboarding@resend.dev>
CONTACT_NOTIFY_EMAIL=
DISCORD_WEBHOOK_URL=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=

# Optional AI Portfolio Assistant in Spotlight
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
AI_DAILY_BUDGET=100

# Optional YouTube Data API v3 key for Music app search
YOUTUBE_API_KEY=
```

Generate strong 64-character hex secrets with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Client (`client/.env`)

```env
VITE_API_URL=http://localhost:4000
```

---

## Verification & Testing

```bash
# Client typecheck, production build, and linter (enforces no-eval & no-new-func)
npx --prefix client tsc -p client/tsconfig.json --noEmit
npm --prefix client run build
npm --prefix client run lint

# Server syntax check, Vitest/Supertest/Socket.IO suite, and Node integration suite
npm --prefix server test
```

---

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full deployment walkthrough.

- **Cloudflare Workers (Primary Frontend)**: Automated via [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml) to `https://emman-os-portfolio.com`.
- **Vercel (Mirror & Preview Deploys)**: Automated via [`.github/workflows/deploy-vercel.yml`](.github/workflows/deploy-vercel.yml).
- **Render (Backend API & Socket.IO)**: Containerized via `server/Dockerfile` to `https://portfolio-os-api-5c7z.onrender.com`. Set `SESSION_SECRET` and `ADMIN_API_KEY` (32+ chars each) in Render's **Environment Variables** dashboard.
- **Docker Compose (Local Full Stack)**:
  ```bash
  docker compose up --build
  ```

---

## License

This project is open-source and available under the [MIT License](LICENSE).
