/**
 * OpenAPI 3.1.0 specification builder for Portfolio OS Backend API.
 * Served at GET /api/openapi.json and rendered interactively via Scalar at /docs & /api/docs.
 */

const PROD_SERVER_URL = "https://portfolio-os-api-5c7z.onrender.com";
const LOCAL_SERVER_URL = "http://localhost:4000";

const jsonContent = (schema, example) => ({
  "application/json": {
    schema,
    ...(example !== undefined ? { example } : {}),
  },
});

const okJson = (description = "Successful response", schema = { type: "object" }, example) => ({
  "200": {
    description,
    content: jsonContent(schema, example),
  },
});

const pathParam = (name, description, example, type = "string") => ({
  name,
  in: "path",
  required: true,
  description,
  schema: { type },
  example,
});

const queryParam = (name, description, schema = { type: "string" }, example) => ({
  name,
  in: "query",
  required: false,
  description,
  schema,
  ...(example !== undefined ? { example } : {}),
});

export function buildOpenApiSpec(currentServerUrl) {
  const normalizedCurrent = String(currentServerUrl || "").replace(/\/$/, "");
  const servers = [];

  if (normalizedCurrent) {
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(normalizedCurrent);
    servers.push({
      url: normalizedCurrent,
      description: isLocal ? "Current Local Server" : "Current Production Server",
    });
  }

  if (normalizedCurrent !== PROD_SERVER_URL) {
    servers.push({ url: PROD_SERVER_URL, description: "Render Production" });
  }
  if (normalizedCurrent !== LOCAL_SERVER_URL) {
    servers.push({ url: LOCAL_SERVER_URL, description: "Local Development" });
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Portfolio OS API",
      version: "3.2.0",
      description:
        "Interactive REST & Real-time API reference for **Portfolio OS** (James Emmanuel Mendoza).\n\n" +
        "Includes system telemetry, portfolio projects & feedback, live GitHub-synced updates, guestbook, real-time chat management, cloud notes & files, CodePlay snippet runner, arcade leaderboard, terminal command executor, and external music/weather proxies.\n\n" +
        "### Authentication\n" +
        "- **Admin routes** (such as `GET /api/contact/inquiries` or admin moderation on `DELETE /api/chat/{id}`): pass `x-admin-key` header or `Authorization: Bearer <ADMIN_API_KEY>`.\n" +
        "- **Chat message ownership**: pass `x-client-id` matching the sender's session client ID.",
      contact: {
        name: "James Emmanuel Mendoza",
        url: "https://emman-os-portfolio.com",
      },
    },
    servers,
    tags: [
      { name: "System & Health", description: "Health checks, kernel diagnostics, live metrics, processes, logs, storage, and activity feed" },
      { name: "Projects & Feedback", description: "Portfolio projects, star likes, stats, and visitor reviews" },
      { name: "Updates & Changelog", description: "Live GitHub PR-synced changelog updates, reactions, and pins" },
      { name: "Chat", description: "Real-time chatroom users, pinned messages, removal, and transcript export" },
      { name: "Guestbook", description: "Visitor guestbook entries, reactions, stats, and moderation" },
      { name: "Contact", description: "Contact inquiry submission and admin inquiry inbox" },
      { name: "Notes & Cloud Files", description: "Markdown notes sync and virtual cloud file system CRUD" },
      { name: "CodePlay Snippets", description: "Code playground snippets and server-side validation/runner" },
      { name: "Arcade Leaderboard", description: "Global high scores for Block Blast, 2048, Snake, and Minesweeper" },
      { name: "Utilities & Proxies", description: "Unified search, browser search/themes, unit converter, weather, GitHub stats, music search, and terminal execution" },
    ],
    components: {
      securitySchemes: {
        AdminApiKey: {
          type: "apiKey",
          in: "header",
          name: "x-admin-key",
          description: "Admin API key matching `ADMIN_API_KEY` on the server.",
        },
        AdminBearer: {
          type: "http",
          scheme: "bearer",
          description: "Bearer token matching `ADMIN_API_KEY` on the server.",
        },
        ClientId: {
          type: "apiKey",
          in: "header",
          name: "x-client-id",
          description: "Chat client session identifier used to verify message ownership.",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            ok: { type: "boolean", example: false },
            error: { type: "string", example: "Invalid request" },
          },
        },
        UpdateInput: {
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string", example: "Add Scalar API Documentation" },
            tag: { type: "string", enum: ["feature", "fix", "launch", "enhancement", "chore"], example: "feature" },
            body: { type: "string", example: "Mounted interactive OpenAPI 3.1 docs powered by Scalar at /docs." },
            date: { type: "string", example: "2026-12-02" },
            pinned: { type: "boolean", example: false },
          },
        },
        FeedbackInput: {
          type: "object",
          required: ["comment"],
          properties: {
            author: { type: "string", example: "Alex" },
            role: { type: "string", example: "Frontend Engineer" },
            rating: { type: "integer", minimum: 1, maximum: 5, example: 5 },
            comment: { type: "string", example: "Super smooth desktop OS experience!" },
          },
        },
        ContactInput: {
          type: "object",
          required: ["name", "email", "message"],
          properties: {
            name: { type: "string", example: "Jane Doe" },
            email: { type: "string", format: "email", example: "jane@example.com" },
            subject: { type: "string", example: "Project Collaboration" },
            message: { type: "string", example: "Hi Emman, would love to discuss an engineering opportunity." },
          },
        },
        GuestbookInput: {
          type: "object",
          required: ["name", "message"],
          properties: {
            name: { type: "string", example: "Sam" },
            role: { type: "string", example: "Developer" },
            avatar: { type: "string", example: "lorelei:sam" },
            message: { type: "string", example: "Love the macOS & Windows 11 dual-mode UI!" },
            link: { type: "string", example: "https://github.com/sam" },
            location: { type: "string", example: "Manila, PH" },
          },
        },
        NoteInput: {
          type: "object",
          properties: {
            id: { type: "string", example: "note-1" },
            title: { type: "string", example: "Architecture Ideas" },
            body: { type: "string", example: "# Ideas\n- Add interactive Scalar API explorer" },
            pinned: { type: "boolean", example: false },
          },
        },
        SnippetInput: {
          type: "object",
          required: ["title", "code"],
          properties: {
            title: { type: "string", example: "Fibonacci Memoized" },
            language: { type: "string", example: "javascript" },
            code: { type: "string", example: "const fib = (n, m = {}) => n <= 1 ? n : (m[n] ??= fib(n-1, m) + fib(n-2, m));\nconsole.log(fib(10));" },
            description: { type: "string", example: "Top-down dynamic programming Fibonacci" },
            category: { type: "string", example: "Algorithms" },
          },
        },
        LeaderboardScoreInput: {
          type: "object",
          required: ["game", "player", "score"],
          properties: {
            game: { type: "string", enum: ["blockblast", "2048", "snake", "minesweeper"], example: "2048" },
            player: { type: "string", example: "Emman" },
            score: { type: "number", example: 4096 },
            details: { type: "string", example: "Max tile 512" },
            time: { type: "string", example: "02:14" },
          },
        },
        CloudFileInput: {
          type: "object",
          required: ["name"],
          properties: {
            id: { type: "string", example: "file-custom-1" },
            name: { type: "string", example: "hello.md" },
            path: { type: "string", example: "/Documents" },
            content: { type: "string", example: "# Hello from Portfolio OS Cloud" },
            type: { type: "string", enum: ["file", "folder", "markdown", "code", "text"], example: "markdown" },
          },
        },
      },
    },
    paths: {
      // ---------- System & Health ----------
      "/": {
        get: {
          tags: ["System & Health"],
          summary: "Service status landing",
          description: "Returns basic service availability metadata and links to health check, API spec, and Scalar docs.",
          responses: okJson("Service online status", {
            type: "object",
            properties: {
              ok: { type: "boolean" },
              service: { type: "string" },
              status: { type: "string" },
              healthCheck: { type: "string" },
              spec: { type: "string" },
              docs: { type: "string" },
              openapi: { type: "string" },
            },
          }),
        },
      },
      "/api/health": {
        get: {
          tags: ["System & Health"],
          summary: "Health check",
          description: "Returns server uptime, MongoDB connection status, memory stats, and active Socket.IO clients.",
          responses: okJson("Server health telemetry"),
        },
      },
      "/api": {
        get: {
          tags: ["System & Health"],
          summary: "API catalog overview",
          description: "Returns a compact JSON catalog of available endpoints.",
          responses: okJson("API catalog JSON"),
        },
      },
      "/api/spec": {
        get: {
          tags: ["System & Health"],
          summary: "API catalog alias",
          description: "Alias of `/api` returning the compact endpoint directory.",
          responses: okJson("API catalog JSON"),
        },
      },
      "/api/openapi.json": {
        get: {
          tags: ["System & Health"],
          summary: "OpenAPI 3.1 JSON specification",
          description: "Machine-readable OpenAPI 3.1.0 schema powering the Scalar UI (also importable in Swagger/Postman/Insomnia).",
          responses: okJson("OpenAPI 3.1.0 JSON document"),
        },
      },
      "/api/activity/feed": {
        get: {
          tags: ["System & Health"],
          summary: "Live activity feed",
          description: "Returns the 50 most recent system and user events.",
          responses: okJson("List of activity events", { type: "array", items: { type: "object" } }),
        },
      },
      "/api/analytics": {
        get: {
          tags: ["System & Health"],
          summary: "Platform analytics summary",
          description: "Returns aggregated statistics across projects, guestbook, chat, updates, leaderboard, and cloud files.",
          responses: okJson("Analytics snapshot"),
        },
      },
      "/api/system/info": {
        get: {
          tags: ["System & Health"],
          summary: "Host system information",
          description: "Returns host OS architecture, Node.js runtime, CPU cores, and memory statistics.",
          responses: okJson("Host hardware & runtime info"),
        },
      },
      "/api/system/diagnostics": {
        get: {
          tags: ["System & Health"],
          summary: "Kernel diagnostics",
          description: "Returns Portfolio OS virtual kernel diagnostics, compositor status, and runtime telemetry.",
          responses: okJson("Kernel diagnostics snapshot"),
        },
      },
      "/api/system/ping": {
        get: {
          tags: ["System & Health"],
          summary: "Latency ping",
          description: "Lightweight round-trip latency probe returning server timestamp.",
          responses: okJson("Pong response"),
        },
      },
      "/api/system/benchmark": {
        get: {
          tags: ["System & Health"],
          summary: "Run server benchmark (GET)",
          description: "Executes CPU prime calculation, array sorting, and JSON serialization benchmarks.",
          responses: okJson("Benchmark results"),
        },
        post: {
          tags: ["System & Health"],
          summary: "Run server benchmark (POST)",
          description: "Executes server-side compute benchmarks and logs results to the activity feed.",
          responses: okJson("Benchmark results"),
        },
      },
      "/api/system/metrics": {
        get: {
          tags: ["System & Health"],
          summary: "Live telemetry metrics series",
          description: "Returns historical CPU, memory, and event-loop telemetry for Activity Monitor graphs.",
          responses: okJson("Metrics time series"),
        },
      },
      "/api/system/network": {
        get: {
          tags: ["System & Health"],
          summary: "Network interfaces & throughput",
          description: "Returns network interface telemetry, simulated throughput, and active Socket.IO connections.",
          responses: okJson("Network telemetry"),
        },
      },
      "/api/system/logs": {
        get: {
          tags: ["System & Health"],
          summary: "System & kernel logs",
          description: "Returns recent server logs with optional filtering by log level or module.",
          parameters: [
            queryParam("level", "Filter by log severity", { type: "string", enum: ["info", "warn", "error", "debug"] }),
            queryParam("module", "Filter by subsystem module name", { type: "string" }, "SYSTEM"),
          ],
          responses: okJson("Filtered log entries"),
        },
      },
      "/api/system/logs/clear": {
        post: {
          tags: ["System & Health"],
          summary: "Clear system logs",
          description: "Clears the in-memory system log buffer.",
          responses: okJson("Logs cleared"),
        },
      },
      "/api/system/processes": {
        get: {
          tags: ["System & Health"],
          summary: "List virtual OS processes",
          description: "Returns active virtual system processes with live CPU and RAM usage.",
          responses: okJson("Process table"),
        },
      },
      "/api/system/process/{pid}/restart": {
        post: {
          tags: ["System & Health"],
          summary: "Restart virtual process",
          parameters: [pathParam("pid", "Process ID to restart", 101, "integer")],
          responses: okJson("Process restarted"),
        },
      },
      "/api/system/process/{pid}/kill": {
        post: {
          tags: ["System & Health"],
          summary: "Terminate virtual process",
          parameters: [pathParam("pid", "Process ID to terminate", 101, "integer")],
          responses: okJson("Process terminated"),
        },
      },
      "/api/system/storage": {
        get: {
          tags: ["System & Health"],
          summary: "Virtual partition storage",
          description: "Returns virtual disk partitions and MongoDB/in-memory storage usage breakdown.",
          responses: okJson("Storage allocations"),
        },
      },

      // ---------- Projects & Feedback ----------
      "/api/projects": {
        get: {
          tags: ["Projects & Feedback"],
          summary: "List portfolio projects",
          description: "Returns all showcased portfolio projects with tech stacks, descriptions, and live links.",
          responses: okJson("Projects array", { type: "array", items: { type: "object" } }),
        },
      },
      "/api/projects/likes": {
        get: {
          tags: ["Projects & Feedback"],
          summary: "Get project star counts",
          description: "Returns a map of project IDs to their current star/like counts.",
          responses: okJson("Project likes map"),
        },
      },
      "/api/projects/{id}/like": {
        post: {
          tags: ["Projects & Feedback"],
          summary: "Like or unlike a project",
          parameters: [pathParam("id", "Project ID", "portfolio-os")],
          requestBody: {
            required: false,
            content: jsonContent({
              type: "object",
              properties: {
                action: { type: "string", enum: ["like", "unlike"], default: "like" },
              },
            }),
          },
          responses: okJson("Updated project like count"),
        },
      },
      "/api/projects/stats": {
        get: {
          tags: ["Projects & Feedback"],
          summary: "Aggregated project stats",
          description: "Returns total projects, total likes, reviews count, and average ratings.",
          responses: okJson("Project statistics"),
        },
      },
      "/api/projects/{id}/feedback": {
        get: {
          tags: ["Projects & Feedback"],
          summary: "List feedback for a project",
          parameters: [pathParam("id", "Project ID", "portfolio-os")],
          responses: okJson("Project feedback list", { type: "array", items: { type: "object" } }),
        },
        post: {
          tags: ["Projects & Feedback"],
          summary: "Submit feedback for a project",
          parameters: [pathParam("id", "Project ID", "portfolio-os")],
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/FeedbackInput" }),
          },
          responses: {
            "201": { description: "Feedback created" },
            "400": { description: "Validation error" },
            "429": { description: "Rate limited" },
          },
        },
      },

      // ---------- Updates & Changelog ----------
      "/api/updates": {
        get: {
          tags: ["Updates & Changelog"],
          summary: "List changelog updates",
          description: "Returns changelog entries synced with GitHub PRs, with optional filtering and sorting.",
          parameters: [
            queryParam("tag", "Filter by tag (e.g. feature, fix, launch)"),
            queryParam("category", "Filter by category"),
            queryParam("priority", "Filter by priority"),
            queryParam("status", "Filter by status"),
            queryParam("q", "Search query across title and body"),
            queryParam("sort", "Sort order", { type: "string", enum: ["newest", "oldest", "reactions"] }),
          ],
          responses: okJson("Updates list"),
        },
        post: {
          tags: ["Updates & Changelog"],
          summary: "Publish a new update",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/UpdateInput" }),
          },
          responses: {
            "201": { description: "Update published" },
            "400": { description: "Validation error" },
          },
        },
      },
      "/api/updates/stats": {
        get: {
          tags: ["Updates & Changelog"],
          summary: "Updates & GitHub PR stats",
          description: "Returns total updates, reaction totals, and synced GitHub PR counts.",
          responses: okJson("Update stats"),
        },
      },
      "/api/updates/sync": {
        post: {
          tags: ["Updates & Changelog"],
          summary: "Force GitHub PR sync",
          description: "Triggers a fresh sync of Pull Requests from `Ememman/OS` on GitHub.",
          responses: okJson("Sync result"),
        },
      },
      "/api/updates/reactions": {
        get: {
          tags: ["Updates & Changelog"],
          summary: "Get all update reactions",
          responses: okJson("Reaction counts per update ID"),
        },
      },
      "/api/updates/{id}/react": {
        post: {
          tags: ["Updates & Changelog"],
          summary: "React to an update",
          parameters: [pathParam("id", "Update ID", "u-1")],
          requestBody: {
            required: false,
            content: jsonContent({
              type: "object",
              properties: {
                type: { type: "string", enum: ["heart", "fire", "rocket", "party"], default: "heart" },
              },
            }),
          },
          responses: okJson("Updated reaction breakdown"),
        },
      },
      "/api/updates/{id}/pin": {
        post: {
          tags: ["Updates & Changelog"],
          summary: "Toggle pin on an update",
          parameters: [pathParam("id", "Update ID", "u-1")],
          responses: okJson("Updated pin status"),
        },
      },
      "/api/updates/{id}": {
        delete: {
          tags: ["Updates & Changelog"],
          summary: "Delete an update",
          parameters: [pathParam("id", "Update ID", "u-1")],
          responses: okJson("Update deleted"),
        },
      },

      // ---------- Chat ----------
      "/api/chat/users": {
        get: {
          tags: ["Chat"],
          summary: "List online chat users",
          description: "Returns currently connected visitors in the real-time chatroom.",
          responses: okJson("Online users list"),
        },
      },
      "/api/chat/pinned": {
        get: {
          tags: ["Chat"],
          summary: "List pinned chat messages",
          responses: okJson("Pinned messages list"),
        },
      },
      "/api/chat/{id}/pin": {
        post: {
          tags: ["Chat"],
          summary: "Toggle pin on a chat message",
          parameters: [pathParam("id", "Chat message ID", "msg-1")],
          responses: okJson("Pin status updated"),
        },
      },
      "/api/chat/{id}": {
        delete: {
          tags: ["Chat"],
          summary: "Remove a chat message",
          description: "Marks a chat message as removed (and masks it inside any replies). Requires matching `x-client-id` or Admin API key.",
          security: [{ ClientId: [] }, { AdminApiKey: [] }, { AdminBearer: [] }],
          parameters: [pathParam("id", "Chat message ID", "msg-1")],
          responses: {
            ...okJson("Message marked as removed"),
            "403": { description: "Not message owner or admin" },
            "404": { description: "Message not found" },
          },
        },
      },
      "/api/chat/export": {
        get: {
          tags: ["Chat"],
          summary: "Export chat transcript",
          description: "Downloads the full chatroom history as a JSON attachment.",
          responses: okJson("Chat transcript JSON"),
        },
      },

      // ---------- Guestbook ----------
      "/api/guestbook": {
        get: {
          tags: ["Guestbook"],
          summary: "List guestbook entries",
          parameters: [
            queryParam("search", "Search by name, role, or message"),
            queryParam("role", "Filter by visitor role"),
            queryParam("sort", "Sort order", { type: "string", enum: ["newest", "oldest", "popular"] }),
          ],
          responses: okJson("Guestbook entries"),
        },
        post: {
          tags: ["Guestbook"],
          summary: "Sign the guestbook",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/GuestbookInput" }),
          },
          responses: {
            "201": { description: "Guestbook entry created" },
            "400": { description: "Validation error" },
            "429": { description: "Rate limited" },
          },
        },
      },
      "/api/guestbook/stats": {
        get: {
          tags: ["Guestbook"],
          summary: "Guestbook statistics",
          responses: okJson("Total entries, reactions, and role distribution"),
        },
      },
      "/api/guestbook/{id}/react": {
        post: {
          tags: ["Guestbook"],
          summary: "React to a guestbook entry",
          parameters: [pathParam("id", "Guestbook entry ID", "gb-1")],
          requestBody: {
            required: false,
            content: jsonContent({
              type: "object",
              properties: {
                action: { type: "string", enum: ["like", "unlike"], default: "like" },
              },
            }),
          },
          responses: okJson("Updated reaction count"),
        },
      },
      "/api/guestbook/{id}": {
        delete: {
          tags: ["Guestbook"],
          summary: "Delete a guestbook entry",
          parameters: [pathParam("id", "Guestbook entry ID", "gb-1")],
          responses: okJson("Entry removed"),
        },
      },

      // ---------- Contact ----------
      "/api/contact": {
        post: {
          tags: ["Contact"],
          summary: "Submit a contact inquiry",
          description: "Validates and stores a contact/hire inquiry in MongoDB (with in-memory fallback).",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/ContactInput" }),
          },
          responses: {
            "201": { description: "Inquiry submitted" },
            "400": { description: "Validation error" },
            "429": { description: "Rate limited" },
          },
        },
      },
      "/api/contact/inquiries": {
        get: {
          tags: ["Contact"],
          summary: "List submitted contact inquiries (Admin)",
          description: "Protected endpoint requiring `x-admin-key` header or `Authorization: Bearer <ADMIN_API_KEY>`.",
          security: [{ AdminApiKey: [] }, { AdminBearer: [] }],
          responses: {
            ...okJson("List of contact inquiries"),
            "401": { description: "Unauthorized — missing or invalid admin API key" },
          },
        },
      },

      // ---------- Notes & Cloud Files ----------
      "/api/notes": {
        get: {
          tags: ["Notes & Cloud Files"],
          summary: "List cloud notes",
          responses: okJson("Notes list"),
        },
        post: {
          tags: ["Notes & Cloud Files"],
          summary: "Create or update a note",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/NoteInput" }),
          },
          responses: okJson("Saved note"),
        },
      },
      "/api/notes/sync": {
        post: {
          tags: ["Notes & Cloud Files"],
          summary: "Two-way notes synchronization",
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              properties: {
                notes: { type: "array", items: { $ref: "#/components/schemas/NoteInput" } },
              },
            }),
          },
          responses: okJson("Merged notes collection"),
        },
      },
      "/api/notes/{id}": {
        delete: {
          tags: ["Notes & Cloud Files"],
          summary: "Delete a note",
          parameters: [pathParam("id", "Note ID", "note-1")],
          responses: okJson("Note deleted"),
        },
      },
      "/api/files": {
        get: {
          tags: ["Notes & Cloud Files"],
          summary: "List cloud files",
          parameters: [
            queryParam("path", "Filter by folder path", { type: "string" }, "/Documents"),
            queryParam("search", "Search by filename or content"),
          ],
          responses: okJson("Cloud files list"),
        },
        post: {
          tags: ["Notes & Cloud Files"],
          summary: "Create or update a cloud file",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/CloudFileInput" }),
          },
          responses: {
            "201": { description: "File saved" },
            "400": { description: "Invalid payload" },
          },
        },
      },
      "/api/files/stats": {
        get: {
          tags: ["Notes & Cloud Files"],
          summary: "Cloud storage statistics",
          responses: okJson("File count and storage distribution"),
        },
      },
      "/api/files/{id}": {
        get: {
          tags: ["Notes & Cloud Files"],
          summary: "Get a single cloud file",
          parameters: [pathParam("id", "File ID", "f-readme")],
          responses: {
            ...okJson("File metadata and content"),
            "404": { description: "File not found" },
          },
        },
        delete: {
          tags: ["Notes & Cloud Files"],
          summary: "Delete a cloud file",
          parameters: [pathParam("id", "File ID", "f-readme")],
          responses: okJson("File deleted"),
        },
      },

      // ---------- CodePlay Snippets ----------
      "/api/snippets": {
        get: {
          tags: ["CodePlay Snippets"],
          summary: "List code snippets",
          parameters: [
            queryParam("lang", "Filter by programming language", { type: "string" }, "javascript"),
            queryParam("q", "Search query"),
          ],
          responses: okJson("Snippets array"),
        },
        post: {
          tags: ["CodePlay Snippets"],
          summary: "Save a new code snippet",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/SnippetInput" }),
          },
          responses: {
            "201": { description: "Snippet saved" },
            "400": { description: "Validation error" },
          },
        },
      },
      "/api/snippets/{id}": {
        delete: {
          tags: ["CodePlay Snippets"],
          summary: "Delete a code snippet",
          parameters: [pathParam("id", "Snippet ID", "snip-1")],
          responses: okJson("Snippet deleted"),
        },
      },
      "/api/snippets/run": {
        post: {
          tags: ["CodePlay Snippets"],
          summary: "Validate & analyze code snippet",
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["code"],
              properties: {
                id: { type: "string" },
                code: { type: "string", example: "const sum = (a, b) => a + b;\nconsole.log(sum(2, 3));" },
              },
            }),
          },
          responses: okJson("Analysis & validation output"),
        },
      },

      // ---------- Arcade Leaderboard ----------
      "/api/games/leaderboard": {
        get: {
          tags: ["Arcade Leaderboard"],
          summary: "Get arcade leaderboard scores",
          parameters: [
            queryParam("game", "Filter by game key", { type: "string", enum: ["blockblast", "2048", "snake", "minesweeper"] }),
            queryParam("limit", "Maximum number of scores to return", { type: "integer", default: 20 }, 20),
          ],
          responses: okJson("Leaderboard entries"),
        },
        post: {
          tags: ["Arcade Leaderboard"],
          summary: "Submit an arcade high score",
          requestBody: {
            required: true,
            content: jsonContent({ $ref: "#/components/schemas/LeaderboardScoreInput" }),
          },
          responses: {
            "201": { description: "Score recorded" },
            "400": { description: "Validation error" },
            "429": { description: "Rate limited" },
          },
        },
      },

      // ---------- Utilities & Proxies ----------
      "/api/search": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Global Spotlight search",
          description: "Searches across projects, updates, snippets, files, notes, and guestbook entries.",
          parameters: [queryParam("q", "Search query", { type: "string" }, "react")],
          responses: okJson("Grouped search results"),
        },
      },
      "/api/browser/search": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Browser predictive search",
          parameters: [
            queryParam("q", "Search query", { type: "string" }, "portfolio"),
            queryParam("category", "Search category filter", { type: "string", default: "all" }, "all"),
          ],
          responses: okJson("Browser search suggestions"),
        },
      },
      "/api/browser/themes": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "List browser themes",
          responses: okJson("Available browser themes"),
        },
      },
      "/api/calc/constants": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Scientific & math constants",
          responses: okJson("List of mathematical, physical, and chemical constants"),
        },
      },
      "/api/calc/convert": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Unit converter",
          description: "Converts values across length, weight, digital data, and temperature units.",
          parameters: [
            queryParam("type", "Conversion category", { type: "string", enum: ["length", "weight", "data", "temp"] }, "length"),
            queryParam("from", "Source unit (e.g. km, lb, gb, c)", { type: "string" }, "km"),
            queryParam("to", "Target unit (e.g. m, kg, mb, f)", { type: "string" }, "m"),
            queryParam("value", "Numeric value to convert", { type: "number" }, 5),
          ],
          responses: okJson("Conversion result"),
        },
      },
      "/api/github/stats": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "GitHub profile & repository stats",
          responses: okJson("GitHub metrics"),
        },
      },
      "/api/weather": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Live weather forecast proxy",
          description: "Fetches current conditions, hourly, and daily weather via Open-Meteo (defaults to Manila).",
          parameters: [
            queryParam("lat", "Latitude", { type: "number" }, 14.5995),
            queryParam("lon", "Longitude", { type: "number" }, 120.9842),
          ],
          responses: okJson("Weather forecast payload"),
        },
      },
      "/api/music/search": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Search songs (iTunes preview proxy)",
          parameters: [queryParam("q", "Song or artist query", { type: "string" }, "Daft Punk")],
          responses: okJson("iTunes tracks with 30-second previews"),
        },
      },
      "/api/music/youtube-search": {
        get: {
          tags: ["Utilities & Proxies"],
          summary: "Search music videos (YouTube proxy)",
          parameters: [queryParam("q", "Search query", { type: "string" }, "lofi beats")],
          responses: okJson("YouTube video search results"),
        },
      },
      "/api/terminal/exec": {
        post: {
          tags: ["Utilities & Proxies"],
          summary: "Execute virtual terminal command",
          description: "Runs supported server-side Portfolio OS terminal commands (`sysinfo`, `ping`, `weather`, `analytics`, `benchmark`, `leaderboard`, `files`, `uptime`, `ps`, `logs`, `storage`, `notes`, `quote`, `joke`, etc.).",
          requestBody: {
            required: true,
            content: jsonContent({
              type: "object",
              required: ["command"],
              properties: {
                command: { type: "string", example: "sysinfo" },
              },
            }),
          },
          responses: okJson("Terminal command output"),
        },
      },
    },
  };
}
