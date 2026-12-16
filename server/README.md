# Portfolio OS — Server

The backend for **Portfolio OS**: an Express 5 REST API plus a Socket.IO real-time hub. It serves portfolio data, live GitHub PR changelog, chat, guestbook, arcade leaderboard, notes, files, snippets, system telemetry and a terminal command endpoint.

The front end lives in [`../client`](../client/README.md).

- **Production API:** https://portfolio-os-api-5c7z.onrender.com
- **Interactive docs (Scalar / OpenAPI 3.1):** `/docs` and `/api/docs`
- **OpenAPI JSON:** `/api/openapi.json`

---

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Runtime | Node.js 18+ (ESM) |
| HTTP | Express 5, `cors`, `compression` |
| Real-time | Socket.IO 4 |
| Database | MongoDB Atlas via Mongoose, with automatic in-memory fallback |
| API docs | `@scalar/express-api-reference` + OpenAPI 3.1 |
| Utilities | `nanoid`, `dotenv`, `@dicebear/*` |
| Hosting | Render Web Service; Docker + `docker-compose.yml` also provided |

The active entry point is **`index.js`**. The `src/` NestJS scaffold is a separate, parallel experiment (`dev:nest`) and is not what production runs.

---

## Getting started

```bash
cd server
npm install
cp .env.example .env     # then fill in values
npm start                # or: npm run dev  (check package.json for exact scripts)
```

The server listens on `PORT` (default `4000`). Check it:

```bash
curl http://localhost:4000/api/health
```

### With Docker

```bash
docker compose up --build
```

The container health check hits `/api/health`.

---

## Environment variables

| Variable | Required | Purpose |
| :--- | :-: | :--- |
| `PORT` | no | HTTP port (default `4000`) |
| `MONGODB_URI` | no | MongoDB Atlas connection string. If unset or unreachable, the server runs in memory-only mode and retries every 15 s |
| `CLIENT_URL` | no | Extra allowed CORS/Socket.IO origin(s), comma-separated |
| `RENDER_EXTERNAL_URL` | no | Set automatically on Render; added to the origin allowlist |
| `ADMIN_API_KEY` | recommended | Admin credential, sent as `x-admin-key` or `Authorization: Bearer <key>`. If unset, admin checks always fail |
| `GITHUB_TOKEN` | no | Raises the GitHub API rate limit for PR sync |
| `YOUTUBE_API_KEY` | no | Enables `/api/music/youtube-search` |
| `NODE_ENV` | no | Environment label shown in `/api` |

Never commit `.env`.

---

## REST API overview

Full details and request/response schemas are in the Scalar docs at `/docs`.

| Domain | Endpoints |
| :--- | :--- |
| **Core** | `GET /`, `/api/health`, `/api/activity/feed`, `/api/search`, `/api/analytics` |
| **Projects** | `GET /api/projects`, `/api/projects/likes`, `/api/projects/stats`; `POST /api/projects/:id/like`; `GET/POST /api/projects/:id/feedback` |
| **Updates (GitHub PRs)** | `GET /api/updates`, `/api/updates/stats`, `/api/updates/reactions`; `POST /api/updates`, `/api/updates/sync`, `/api/updates/:id/react`, `/api/updates/:id/pin`; `DELETE /api/updates/:id`; `GET /api/github/stats` |
| **Chat** | `GET /api/chat/users`, `/api/chat/pinned`, `/api/chat/export`; `POST /api/chat/:id/pin`; `DELETE /api/chat/:id` |
| **System telemetry** | `/api/system/info`, `diagnostics`, `ping`, `benchmark`, `metrics`, `network`, `logs`, `processes`, `storage`; `POST` process restart/kill and logs clear |
| **Notes & files** | `/api/notes` (+ `/sync`), `/api/files` (+ `/stats`) |
| **CodePlay & calc** | `/api/snippets` (+ `/run`), `/api/calc/constants`, `/api/calc/convert` |
| **Arcade & guestbook** | `/api/games/leaderboard`, `/api/guestbook` (+ `/stats`, `/:id/react`) |
| **Utilities** | `POST /api/terminal/exec`, `GET /api/browser/search`, `/api/browser/themes`, `/api/weather`, `/api/music/search`, `/api/music/youtube-search`, `POST /api/contact`, `GET /api/contact/inquiries` (admin) |

---

## Real-time events (Socket.IO)

**Client → server:** `chat:join`, `chat:rename`, `chat:message`, `chat:react`, `chat:delete`, `chat:typing`

**Server → client (chat):** `chat:init`, `chat:message`, `chat:reacted`, `chat:presence`, `chat:users_updated`, `chat:pinned`, `chat:typing`, `chat:rate_limited`, `chat:message_removed`, `chat:message_deleted`

**Server → client (OS-wide):** `update:*`, `project:liked`, `project:feedback`, `guestbook:*`, `game:score_submitted`, `notes:*`, `files:*`, `snippet:*`, `system:log`, `system:logs_cleared`, `system:process_updated`, `activity:entry`

---

## Persistence

MongoDB (`dbName: portfolio_os`, see `db.js`) stores:

| Model | Data |
| :--- | :--- |
| `ChatModel` | chat messages, reactions, replies, pins, soft-deletes |
| `GameScoreModel` | arcade high scores |
| `GuestbookModel` | guestbook entries |
| `ContactInquiryModel` | contact form submissions |

On every (re)connect the server hydrates its in-memory cache from these collections.

> **Heads up:** Notes, cloud files, custom snippets, project likes/feedback and update reactions are currently **in-memory only** and reset when the server restarts (Render free instances sleep). Health output shows whether the database is connected.

---

## Security

Currently implemented:

- Hardened response headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS) and `x-powered-by` disabled.
- Strict CORS and Socket.IO origin allowlist.
- Bounded in-memory rate limiters (general 200/min, submissions 25/min, leaderboard 240/min per IP) with `Retry-After`.
- Socket.IO chat flood protection (5 messages / 3 s per socket).
- 512 KB body limit; input sanitizers for text, URLs, avatars and emails.
- Timing-safe admin key comparison (`isAdminRequest`).
- Chat message deletion restricted to the sender or an admin.
- `/api/snippets/run` performs static analysis only and never executes submitted code.

Review before exposing wider: which mutating routes should require admin, what the chat ownership identifier exposes to other visitors, and the terminal `calc` command's expression handling. Report vulnerabilities per `SECURITY.md`.

---

## Project structure

```text
server/
├── index.js          # Express app, routes, Socket.IO handlers (active entry point)
├── db.js             # Mongoose models, connect/retry, in-memory fallback
├── data/             # seed data: projects, updates, guestbook, snippets,
│                     # feedback, leaderboard, files, openapi.js
├── src/              # NestJS scaffold (parallel, not used in production)
├── Dockerfile
└── package.json
```

---

## Deployment

- **Render:** deploy `server/` as a Web Service, set the environment variables above, and use `/api/health` as the health check path.
- **CORS:** add your front-end origin to `CLIENT_URL` if it isn't on the built-in allowlist.
- **Docker:** `docker-compose.yml` at the repo root builds `server/Dockerfile`.

---

## Contributing

See `CONTRIBUTING.md` at the repo root. Please run `node --check index.js` and test affected routes before opening a PR.
