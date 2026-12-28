<div align="center">

<h1>Portfolio OS</h1>

<p><strong>Interactive Full-Stack Web Operating System, Real-Time Workspace &amp; Developer Portfolio</strong></p>

<p>
  <a href="https://emman-os-portfolio.com">
    <img src="https://img.shields.io/badge/LIVE_APP-CLOUDFLARE-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Live App on Cloudflare" />
  </a>
  <a href="https://portfolio-os-api-5c7z.onrender.com/docs">
    <img src="https://img.shields.io/badge/API-RENDER-46E3B7?style=for-the-badge&logo=render&logoColor=0f172a" alt="API on Render" />
  </a>
  <img src="https://img.shields.io/badge/LICENSE-MIT-2563EB?style=for-the-badge" alt="MIT License" />
  <img src="https://img.shields.io/badge/REACT-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TYPESCRIPT-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/EXPRESS-5-111827?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
</p>

<blockquote>
  <em>"Don't just list projects on a static page. Experience a living desktop operating system with real-time chat, live GitHub engineering logs, sandboxed code execution, and seasonal atmosphere in one workspace."</em>
</blockquote>

</div>

---

## About Portfolio OS

**Portfolio OS** is a full-stack interactive web desktop environment uniting a **React 19 + TypeScript + Vite 8 + Tailwind CSS 4** client with a hardened **Express 5 + Socket.IO 4 + MongoDB Atlas** backend.

Unlike static portfolio templates or mock UI clones, Portfolio OS runs real server-backed services—including **HMAC-SHA256 stateless sessions**, **live GitHub Pull Request synchronization**, **multi-channel Socket.IO messaging**, **anti-cheat arcade leaderboards**, **AI-assisted Spotlight search**, **per-session cloud Notes, Files, and CodePlay snippets**, and a **Philippine Events & Occasions seasonal effects engine**—all inside switchable **macOS** and **Windows 11** desktop interfaces.

---

## Key Features

### 1. Dual Desktop Environments & Physics Window Manager
- **Instant OS Style Switching**: Boot into or toggle anytime between **macOS** (top `MenuBar`, magnifying `Dock` with bottom/left/right placement, traffic-light controls) and **Windows 11** (`WinTaskbar` with centered/left alignment, Start Menu, Widgets Board, system tray flyouts, and squared window controls).
- **Full Window Lifecycle**: Smooth pointer dragging, 8-direction edge/corner resizing, double-click titlebar maximize/restore, **Snap Layouts** (`left`, `right`, `center`, `maximize`), genie minimize animations, dynamic Z-index layering, recently-closed window restore, and responsive mobile full-bleed adaptation.
- **Desktop Workspace & Power States**: Draggable/arrangeable desktop app icons and folders, right-click context menus, **Sleep / Lock Screen** (with optional Dark Nature `LiveShowWallpaper` screensaver), **Restart**, **Shut Down**, and a dedicated **404 Route Resolver** (`NotFoundPage`).

### 2. Philippine Seasonal & Occasion Effects Engine (`SeasonalEffectsOverlay`)
- **Automated Year-Round Philippine Calendar (`philippineOccasions.ts`)**: Categorizes official `Regular Holiday`, `Special Non-Working`, and `Special Working` dates alongside festivals, cultural observances, religious feasts, and school events (`HOLIDAY`, `NATIONAL_EVENT`, `RELIGIOUS`, `CULTURAL`, `SCHOOL_EVENT`, `INTERNATIONAL`, `AWARENESS`, `MONTH_LONG`, `WEEK_LONG`, `FESTIVAL`, `POPULAR`).
- **Dynamic Movable Date Calculation**: Automatically computes exact dates across years for `Chinese New Year` (`2024–2040`), `Holy Week` / `Easter Sunday` / `Ash Wednesday` (Gregorian Computus), `Mother's Day`, `Father's Day`, `National Heroes Day`, and `Children's Day`.
- **12 Handcrafted Canvas Visual Effects**:
  - `snow` — December / Christmas falling snow with bottom snowbank drift, realistic snow caps stuck on desktop widgets, `MiniPlayer`, `Dock`, and subtle icon dusting, plus real-time **cursor clear/erase** interaction and window occlusion detection.
  - `new-year` & `chinese-new-year` — Multi-style rising fireworks (`chrysanthemum`, `double-ring`, `willow`), click-to-launch bursts, and crimson-gold lantern embers for Lunar New Year.
  - `patriotic`, `hearts`, `petals`, `confetti`, `sacred`, `nature`, `pride`, `spooky`, and `candles` — Tailored ambient effects for `Independence Day`, `EDSA`, `Rizal Day`, `Valentine's Day`, `Flores de Mayo`, `Sinulog`, `Holy Week`, `Earth Day`, `Pride Month`, `Halloween`, and `Undas`.
- **Live Controls & Preview**: Defaults to `Auto` with instant previewing and an **Upcoming Philippine Occasions** picker inside `Settings → Appearance` and `ControlCenter`.

### 3. Real-Time Multi-Channel Chat (`Chats`)
- **Multi-Channel Socket.IO Messaging**: Live `#general`, `#projects`, and `#feedback` channels with presence rosters, typing indicators, quoted replies, pinned messages, message search, unread `NEW` dividers, and transcript export.
- **10 Curated Gradient Themes (`chatThemes.ts`)**: 5 Dark Gradients (`Midnight Indigo`, `Ocean Slate`, `Aurora Borealis`, `Cyber Violet`, `Obsidian Gold`) and 5 Light Gradients (`Soft Paper`, `Sky Frost`, `Sunset Sand`, `Sakura Bloom`, `Matcha Sage`) with theme-aware contrast for light and dark surfaces.
- **Premium Vector Icons & UX Enhancements**: Crisp `GravityIcons` quick-action buttons and reaction bursts, one-click message `Copy`, floating `Latest` scroll-to-bottom pill, composer character counter, safe Markdown rendering (`SafeChatMarkdown`), and an automatic **Portfolio Bot** offline fallback.

### 4. Design System, Adaptive Glassmorphism & Web Audio
- **Color Harmonization & Glass Surfaces**: WCAG-checked accent color harmonization (`colorHarmonizer.ts`), customizable `--glass-alpha` translucency, `Dark` & `Night` (OLED) theme modes, `DynamicIsland` status pill, and custom pointer cursor styles (`customCursor.ts`).
- **Unified Atmospheric Canvas (`StarfieldCanvas`)**: Synchronized background particle engine supporting `fireflies`, `stars`, `embers`, and `off` modes across wallpapers and the inactivity `LiveShowWallpaper` screensaver.
- **Procedural Sound Engine (`soundFx.ts`)**: Zero-dependency synthesized UI sounds (clicks, pops, chimes, minimize, power-down) powered by the Web Audio API.

### 5. Spotlight Search, AI Portfolio Assistant & Guided Tour
- **Global Spotlight (`Ctrl+K` / `Cmd+K`)**: Instant keyboard-driven launcher for apps, files, projects, settings, and quick actions.
- **Portfolio-Scoped AI Assistant**: Toggle **Ask AI** inside Spotlight (`POST /api/assistant`) with OpenAI or Gemini provider support, daily token/request budget caps (`AI_DAILY_BUDGET`), and graceful instant-search fallback.
- **30-Second Guided Tour**: Interactive first-visit onboarding (`Resume → Library → Updates → Contact`), replayable anytime from Settings or Spotlight.

### 6. Security, Persistence & Hidden Owner Console (`ADMIN_001`)
- **Stateless HMAC-SHA256 Sessions**: Server-issued anonymous `sessionId` tokens verified with `crypto.timingSafeEqual` for isolated per-session Notes, Cloud Files, Code Snippets, likes, and reactions.
- **Hidden Owner Console**: Unlock in **Settings** by clicking `Portfolio OS v2.0` 5 times or pressing `Alt+Shift+O`. Exchanges `ADMIN_API_KEY` for a 12-hour in-memory signed owner token, upgrades chat identity to `ADMIN_001` with verified `Admin` badges, and unlocks inquiry management, chat/guestbook moderation, security logs, and update publishing.
- **Hardened Express 5 Backend**: Helmet CSP headers, Zod 4 request validation on routes, IPv6 `/64` + per-session rate limiting, prototype-pollution guards, safe recursive-descent math parser (`mathParser.ts`, zero `eval`/`Function`), signed anti-cheat arcade sessions, and MongoDB Atlas persistence with automatic in-memory fallback (`X-Persistence: memory`).

---

## Built-In Applications

| Application | Category | Capabilities |
| :--- | :--- | :--- |
| **Browser (`Safari` / `Chrome`)** | Web | Multi-tab browsing, bookmarks bar, live search suggestions, developer knowledge portal, and shareable deep links. |
| **Library (`Projects`)** | Portfolio | Full-stack & frontend project showcase with live URLs, previews, per-session likes, view counts, and feedback threads. |
| **Resume** | Portfolio | Interactive CV with experience timeline, system-accented skill bars, education, and direct PDF download. |
| **Contact / Hire Me** | Portfolio | Inquiry workspace with live availability badge, honeypot + optional Cloudflare Turnstile, and Resend/Discord/Telegram alerts. |
| **Updates** | Engineering | Live GitHub Pull Request tracker (`Ememman/OS`) with category parsing, pagination, search, reactions, and pinned posts. |
| **Chats** | Real-Time | Multi-channel Socket.IO chat with 10 gradient themes, `GravityIcons` reactions, copy/reply/pin tools, and offline bot. |
| **Terminal** | Developer | UNIX-style shell with tab completion, history, `neofetch`, `ps`, `top`, `kill`, `calc`, `weather`, `updates`, `matrix`, and `open <app>`. |
| **CodePlay** | Developer | Sandboxed in-browser code playground (`iframe sandbox="allow-scripts"`) with React/TS/HTML/CSS/JS support and cloud snippets. |
| **Files** | Workspace | Virtual filesystem + per-session cloud files with sort/filter controls, grid/list views, and preview/edit modals. |
| **Notes** | Workspace | Per-session Markdown scratchpad with search, pinning, color tags, and cloud write-through persistence. |
| **Activity Monitor** | System | Live telemetry, virtual process table, RTT/FPS diagnostics, API/package inspector, logs, and Visitor Analytics. |
| **Music Player** | Media | Dual-mode search (iTunes previews + YouTube Data API v3 with quota guard & LRU cache), visualizer, and floating `MiniPlayer`. |
| **Games** | Arcade | **Block Blast**, **2048**, **Snake Retro**, and **Minesweeper Retro** with signed anti-cheat runs and leaderboards. |
| **Guestbook** | Social | Visitor ledger with DiceBear/allowlisted avatars, per-session reactions, and author/admin removal. |
| **Gallery** | Media | Curated project and photography gallery with lightbox inspection. |
| **Calculator** | Utility | Keyboard-enabled calculator with history and unit/constant conversion endpoints. |
| **PDF Viewer** | Utility | Built-in resume and document viewer. |
| **Settings** | System | Central hub for OS style, themes, accent palettes, cursors, wallpapers, `PH Seasonal FX`, Live Show, workspace JSON/share-code export & import, and Owner Console. |

---

## Desktop Widgets & Quick Utilities

- **Desktop Widgets**: `PhotoWidget`, `WeatherWidget` (live weather lookup), `ClockWidget`, `AgendaWidget` + expandable `CalendarWidget`, `NoteWidget`, and `ShortcutTiles`.
- **System Overlays**: `MenuBar` (macOS), `Dock` (macOS), `WinTaskbar` + `WinWidgetsBoard` (Windows 11), `ControlCenter` (Quick Settings), `DynamicIsland`, `MissionControl`, `SpotlightSearch`, `NotificationToast`, and `SeasonalEffectsOverlay`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open **Spotlight Search** & **Ask AI** Assistant |
| `F3` / `Shift+Cmd+M` | Toggle **Mission Control** / **Task View** |
| `Ctrl+/` / `Cmd+/` | Open **Keyboard Shortcut Cheat Sheet** |
| `Ctrl+,` / `Cmd+,` | Open **Settings** |
| `Ctrl+D` / `Cmd+D` | Toggle **Show Desktop** |
| `Ctrl+M` / `Cmd+M` | Minimize focused window |
| `Alt+Cmd+M` / `Ctrl+Alt+M` | Minimize all windows |
| `Alt+Cmd+←` / `→` / `C` | Snap focused window **Left** / **Right** / **Center** |
| `Ctrl+W` / `Cmd+W` | Close focused window (`Shift` / `Alt` closes all) |
| `Shift+Cmd+T` / `Ctrl+Shift+T` | Reopen last closed window |
| `Shift+Cmd+C` / `Ctrl+Shift+C` | Copy shareable portfolio URL to clipboard |
| `Alt+Shift+O` | Unlock hidden **Owner Console** inside Settings |

---

## API & Real-Time Overview

Interactive Scalar OpenAPI documentation is served at **`/docs`** (raw schema at `/api/openapi.json`).

| Route Group | Key Endpoints | Purpose |
| :--- | :--- | :--- |
| **System & Health** | `GET /api/health`, `/api/ready`, `/api/system/info`, `/api/system/metrics`, `/api/system/diagnostics`, `/api/system/benchmark`, `/api/weather`, `/api/github/stats`, `/api/search` | Health probes, telemetry, live weather, GitHub stats, and global search. |
| **Sessions & Owner** | `POST /api/session`, `POST /api/admin/auth`, `GET /api/admin/verify`, `/api/admin/overview`, `/api/admin/security-logs` | HMAC-SHA256 guest sessions and 12h signed owner console authentication. |
| **Portfolio & Updates** | `GET /api/projects`, `/api/projects/stats`, `POST /api/projects/:id/like`, `/api/contact`, `GET /api/availability`, `GET /api/updates`, `POST /api/updates/sync` | Project metrics, inquiries, availability badge, and live GitHub PR updates. |
| **Workspace** | `GET/POST/DELETE /api/notes`, `/api/files`, `/api/snippets`, `POST /api/terminal/exec` | Per-session cloud Notes, Files, CodePlay snippets, and server terminal commands. |
| **Social, Games & Media** | `GET/POST/DELETE /api/guestbook`, `GET /api/chat/*`, `POST /api/games/run-start`, `GET/POST /api/games/leaderboard`, `GET /api/music/search` | Guestbook, chat moderation/export, signed arcade runs, and music search. |
| **AI Assistant** | `POST /api/assistant` | Portfolio-scoped OpenAI / Gemini assistant with daily budget enforcement. |
| **Socket.IO (`sockets/chat.js`)** | `chat:init`, `chat:send`, `chat:react`, `chat:remove`, `chat:typing`, `chat:presence` | Real-time multi-channel messaging, presence tracking, reactions, and owner moderation. |

---

## Project Architecture

```text
OS/
├── client/                              # React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── public/                          # Wallpapers, audio, icons, sw.js, manifest, _headers
│   └── src/
│       ├── components/
│       │   ├── apps/                    # 18 window apps + OwnerConsoleSection + SafeChatMarkdown
│       │   │   └── games/               # BlockBlast, Game2048, SnakeRetro, MinesweeperRetro, ArcadeLeaderboard
│       │   ├── icons/                   # Gravity UI icon wrappers & PortfolioLogo
│       │   ├── ui/                      # CustomDropdown, CraftMotion, GlobalHoverTooltip, ErrorBoundary
│       │   ├── widgets/                 # Clock, Weather, Calendar, Agenda, Note, Photo, ShortcutTiles
│       │   ├── win/                     # WinTaskbar, WinTaskbarContextMenu, WinTaskbarSettingsModal, WinWidgetsBoard
│       │   ├── ControlCenter.tsx        # Quick Settings + PH Seasonal FX strip
│       │   ├── Dock.tsx                 # macOS magnifying dock
│       │   ├── DynamicIsland.tsx        # Floating live activity & media pill
│       │   ├── GuidedTour.tsx           # 30-second interactive walkthrough
│       │   ├── LiveShowWallpaper.tsx    # Dark Nature screensaver & live wallpaper
│       │   ├── MenuBar.tsx              # macOS top menu bar
│       │   ├── SeasonalEffectsOverlay.tsx # 12 PH seasonal canvas effects + cursor snow eraser
│       │   ├── SpotlightSearch.tsx      # Global Cmd/Ctrl+K launcher + Ask AI assistant
│       │   ├── StarfieldCanvas.tsx      # Fireflies / Stars / Embers ambient canvas
│       │   ├── Wallpaper.tsx            # Wallpaper scene switcher
│       │   └── Window.tsx               # Drag, resize, snap layouts, minimize animations
│       ├── data/                        # philippineOccasions, projects, resume, gallery, music, darkNatureScenes
│       ├── lib/                         # seasonalEffects, chatThemes, session, ownerAuth, socket, colorHarmonizer, customCursor, soundFx, mathParser, workspaceShare
│       └── store/                       # Zustand stores (useOS, useDesktopStore, usePlayer)
│
├── server/                              # Node ESM + Express 5 + Socket.IO 4 + Mongoose 9 + Zod 4
│   ├── app.js                           # Express + Socket.IO createApp() factory, Helmet CSP, CORS
│   ├── server.js                        # Boot checks, graceful SIGTERM shutdown, HTTP listener
│   ├── db.js                            # Mongoose schemas, indexes, connection lifecycle
│   ├── lib/                             # auth.js, session.js, limits.js, sanitize.js, mathParser.js, validate.js, state.js
│   ├── routes/                          # admin, assistant, projects, social, system, terminal, updates, workspace
│   ├── sockets/                         # chat.js (Socket.IO auth, channels, presence, moderation)
│   ├── data/                            # OpenAPI specification & seed data
│   └── tests/                           # Vitest + Supertest + Socket.IO & Node integration tests
│
├── docker-compose.yml                   # Local full-stack container orchestration
├── DEPLOYMENT.md                        # Cloudflare Workers, Vercel & Render deployment guide
└── .github/workflows/                   # Automated CI/CD deployment workflows
```

---

## Local Setup & Development

### Prerequisites
- **Node.js** `>= 22.0.0` (matches `server/package.json` `engines`)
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
# Create server/.env using the template below
npm run dev
```
The API and Socket.IO server runs on `http://localhost:4000` (interactive Scalar API docs at `http://localhost:4000/docs`).

### 3. Configure & Start the Frontend (`client/`)
In a separate terminal:
```bash
cd client
npm install
# Create client/.env with VITE_API_URL=http://localhost:4000
npm run dev
```
Open **`http://localhost:5173`** in your browser.

---

## Configuration & Environment Variables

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

# Optional MongoDB Atlas URI (falls back cleanly to in-memory storage if unset)
MONGODB_URI=

# Optional GitHub PR sync & live /api/github/stats
GITHUB_TOKEN=
GITHUB_USERNAME=Ememman
GITHUB_REPO=Ememman/OS

# Optional public canonical URL for OpenAPI docs
PUBLIC_API_URL=https://portfolio-os-api-5c7z.onrender.com

# Optional Contact / Hire Me availability badge, Turnstile, and alerts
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

Generate cryptographically strong 64-character hex secrets with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Client (`client/.env`)

```env
VITE_API_URL=http://localhost:4000
```

### Client Persisted Preferences (`localStorage`)
User customizations—including `os_mode`, `os_theme_mode`, `os_accent`, `os_cursor_style`, `os_wallpaper`, `os_glass_alpha`, `os_seasonal_effect_mode`, `os_chat_bg`, `os_chat_quick_emoji`, `os_liveshow_*`, `os_dock_*`, and `portfolio_os_win_taskbar_cfg`—persist automatically in `localStorage` and can be exported/imported via **Settings → Workspace Share** or cleared via **Reset Defaults**.

---

## Verification & Testing

```bash
# Client TypeScript check, production build, and linter (enforces no-eval & no-new-func)
npx --prefix client tsc -p client/tsconfig.json --noEmit
npm --prefix client run build
npm --prefix client run lint

# Server syntax check, Vitest/Supertest/Socket.IO suite, and Node integration suite
npm --prefix server test
```

---

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full production deployment guide.

- **CI & Security Scanning**: Automated checks via [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and [`.github/workflows/codeql.yml`](.github/workflows/codeql.yml).
- **Cloudflare Workers (Primary Frontend)**: Automated via [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml) to `https://emman-os-portfolio.com`.
- **Vercel (Mirror & Preview Deploys)**: Automated via [`.github/workflows/deploy-vercel.yml`](.github/workflows/deploy-vercel.yml).
- **Render (Backend API & Socket.IO)**: Containerized via `server/Dockerfile` to `https://portfolio-os-api-5c7z.onrender.com`. Set `SESSION_SECRET` and `ADMIN_API_KEY` (`32+` characters each) in Render's **Environment Variables** dashboard.
- **Docker Compose (Local Full Stack)**:
  ```bash
  docker compose up --build
  ```
  Exposes the client on `http://localhost:8080` and the API on `http://localhost:4000`.

---

## License

This project is open-source and distributed under the **MIT License**. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for community and security guidelines.
