# Portfolio OS — Client

The front end of **Portfolio OS** ([emman-os-portfolio.com](https://emman-os-portfolio.com)): a browser-based desktop environment that doubles as a developer portfolio. Visitors boot into a **macOS Sonoma** or **Windows 11** style desktop and explore projects, a resume, live GitHub changelog, games, a chat room and more through 17 built-in apps.

The API and real-time server live in [`../server`](../server/README.md).

---

## Tech stack

| Layer | Technology |
| :--- | :--- |
| UI | React 19, TypeScript |
| Build | Vite (Rolldown), `@vitejs/plugin-react` |
| Styling & motion | Tailwind CSS v4, Framer Motion / Motion |
| State | Zustand (`useOS`, `useDesktopStore`) |
| Real-time | `socket.io-client` |
| UI extras | `@gravity-ui/icons`, `@dicebear/*` (avatars), `sonner` (toasts), `react-loading-skeleton` |
| Lint | `oxlint` |
| Hosting | Cloudflare Workers Static Assets (primary), Vercel (secondary) via `wrangler` |

---

## Getting started

**Prerequisites:** Node.js 18+ and npm. For full functionality (chat, guestbook, leaderboard, notes, Activity Monitor) run the [server](../server/README.md) too.

```bash
cd client
npm install
npm run dev        # Vite dev server with HMR
```

Other common scripts (check `package.json` for the exact names in your checkout):

```bash
npm run build      # production bundle in dist/
npm run preview    # serve the production build locally
npx oxlint         # lint
npx tsc --noEmit   # type-check
```

### Environment

Point the client at your API with an environment variable in `client/.env` (confirm the exact variable name in your API helper / `.env.example`):

```env
VITE_API_URL=http://localhost:4000
```

When the API is unreachable, the OS still loads. Features that depend on it show offline states, and the Chats app falls back to the offline Portfolio Bot.

---

## What's inside

### Desktop shell

- **Boot & power:** animated boot splash, OS picker (macOS / Windows), sleep screen, power off / restart.
- **Window compositor:** draggable, resizable, multi-instance windows with focus stacking, minimize, maximize, snap layouts, reopen last closed window (`Ctrl/Cmd+Shift+T`).
- **macOS shell:** menu bar, configurable Dock (bottom/left/right), Control Center, Dynamic Island (music, chat previews, alerts).
- **Windows 11 shell:** taskbar (center/left), Start / Search / Task View, weather chip, Widgets Board, calendar flyout.
- **Spotlight & Mission Control:** `Ctrl/Cmd+K` search across apps, projects and commands; `F3` / `Ctrl/Cmd+Shift+M` window overview.
- **Desktop:** drag-and-drop icons, folders, context menus, Get Info, and `?app=<id>&mode=<mac|win>` deep links.
- **Widgets:** Clock, Weather, Calendar, Photo, Agenda, Note, Shortcut Tiles.
- **Theming:** accent color harmonization, dark/night modes, glass opacity, reduced motion, WebAudio UI sounds, Live Show screensaver.
- **Resilience:** stale-chunk recovery (`vite:preloadError`), error boundaries, responsive layouts for desktop, tablet and mobile.

### Apps (17)

| App | What it does |
| :--- | :--- |
| Library | Project showcase with GitHub sync, likes, reviews |
| Updates | Live GitHub PR changelog with reactions and pinning |
| Chats | Real-time multi-user chat (Socket.IO) |
| Browser | Simulated multi-tab browser over a portfolio knowledge base |
| Terminal | UNIX-style CLI backed by `/api/terminal/exec` |
| CodePlay | HTML/CSS/JS, JS/TS, Python, SQL and Markdown playground |
| Games | Block Blast, 2048, Snake, Minesweeper + global leaderboard |
| Music | Audio player with visualizer, iTunes / YouTube search |
| Notes | Markdown notes with tags and cloud sync |
| Files | Virtual cloud file explorer |
| Gallery | Project screenshots with lightbox |
| Resume | Interactive CV with one-click PDF export |
| PDF Viewer | In-OS viewer for the generated resume |
| Calculator | Standard and scientific, unit conversion |
| Activity Monitor | Live server telemetry, process table, logs |
| Guestbook | Visitor wall with avatars and reactions |
| Settings | OS persona, wallpaper, theme, dock/taskbar, sounds |

All apps are lazy-loaded.

---

## Project structure

```text
client/
├── public/               # favicons, manifest, sitemap.xml, robots.txt, _headers
├── src/
│   ├── components/
│   │   ├── apps/         # the 17 apps (+ apps/games/*)
│   │   ├── win/          # Windows 11 shell (taskbar, widgets board)
│   │   ├── widgets/      # desktop widgets
│   │   ├── icons/        # logo and icon components
│   │   └── ui/           # ErrorBoundary, GitHubMarkdown, shared UI
│   ├── data/             # gallery, code templates, browser knowledge
│   └── lib/              # soundFx, codeRunner, resumePdf, avatar,
│                         # colorHarmonizer, chunkRecovery, useMediaQuery
├── index.html            # SEO metadata, Open Graph, JSON-LD
├── vercel.json
└── wrangler.jsonc
```

State lives in two Zustand stores: `useOS` (windows, OS mode, theme, notifications) and `useDesktopStore` (icon layout, folders, widgets).

---

## Deployment

| Target | How |
| :--- | :--- |
| **Cloudflare Workers** (production) | `wrangler.jsonc` with SPA fallback; deployed by `.github/workflows/deploy-cloudflare.yml` |
| **Vercel** | `vercel.json`; deployed by `.github/workflows/deploy-vercel.yml` |

`public/_headers` sets security headers and caching: `no-cache` for `/` and `/index.html`, immutable one-year caching for `/assets/*`.

---

## Security notes

- Markdown from GitHub is rendered by `GitHubMarkdown.tsx` into React elements. It does not use `dangerouslySetInnerHTML`.
- CodePlay previews run client-side inside an isolated iframe. Use `sandbox="allow-scripts"` without `allow-same-origin`.
- A Content-Security-Policy is not set yet. If you add one, start in Report-Only mode and allow the API origin (HTTP and WSS), `api.github.com`, `api.open-meteo.com` and the YouTube embed hosts.

---

## Contributing

See the repository's `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` and `SECURITY.md`. Before opening a PR, run lint, type-check and a production build.
