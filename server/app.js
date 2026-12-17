import crypto from "node:crypto";
import dns from "node:dns";
import http from "node:http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { Server } from "socket.io";
import { isDbConnected } from "./db.js";
import { createSessionManager } from "./lib/session.js";
import { createAdminAuth } from "./lib/auth.js";
import { createRateLimitManager } from "./lib/limits.js";
import { createSecurityLogger } from "./lib/securityLog.js";
import { createServerState } from "./lib/state.js";
import { createUpdatesRouter } from "./routes/updates.js";
import { createProjectsRouter } from "./routes/projects.js";
import { createWorkspaceRouter } from "./routes/workspace.js";
import { createSocialRouter } from "./routes/social.js";
import { createSystemRouter } from "./routes/system.js";
import { createTerminalRouter } from "./routes/terminal.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAssistantRouter } from "./routes/assistant.js";
import { registerChatSocket } from "./sockets/chat.js";

dns.setDefaultResultOrder("ipv4first");

export function buildCorsOptions() {
  const isProd = process.env.NODE_ENV === "production";
  const localhostOriginRe = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
  const extraAllowedOrigins = [
    ...String(process.env.CLIENT_URL || "").split(","),
    ...String(process.env.VERCEL_ALLOWED_ORIGINS || "").split(","),
  ]
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter((origin) => Boolean(origin) && (!isProd || !localhostOriginRe.test(origin)));

  const vercelProjectSlug = String(process.env.VERCEL_PROJECT_SLUG || "").trim().toLowerCase();
  const vercelTeamSlug = String(process.env.VERCEL_TEAM_SLUG || "").trim().toLowerCase();
  const vercelPreviewRe =
    vercelProjectSlug && vercelTeamSlug
      ? new RegExp(
          `^https:\\/\\/${vercelProjectSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:-[a-z0-9]+)?-${vercelTeamSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.vercel\\.app$`,
          "i"
        )
      : null;

  const allowedExactOrigins = new Set([
    "https://emman-os-portfolio.com",
    "https://www.emman-os-portfolio.com",
    "https://os-portfolio.mendozajamesemmanuel.workers.dev",
    "https://portfolio-os-api-5c7z.onrender.com",
    ...(process.env.RENDER_EXTERNAL_URL ? [String(process.env.RENDER_EXTERNAL_URL).trim().replace(/\/$/, "")] : []),
    ...extraAllowedOrigins,
  ]);

  function isAllowedOrigin(origin) {
    if (!origin) return true;
    const normalized = String(origin).replace(/\/$/, "");
    if (allowedExactOrigins.has(normalized)) return true;
    if (process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) {
      return true;
    }
    if (/^https:\/\/[a-z0-9-]*os[a-z0-9-]*\.mendozajamesemmanuel\.workers\.dev$/i.test(normalized)) return true;
    if (vercelPreviewRe && vercelPreviewRe.test(normalized)) return true;
    return false;
  }

  return {
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-key", "x-owner-token", "X-Request-Id"],
    exposedHeaders: ["X-Persistence", "X-Stale", "X-Total-Count", "X-Merged-Count", "X-Open-Count", "X-Request-Id"],
  };
}

export function createApp(options = {}) {
  const port = options.port ?? process.env.PORT ?? 4000;
  const sessionSecret =
    options.sessionSecret ??
    ((process.env.SESSION_SECRET || "").trim() || crypto.randomBytes(32).toString("hex"));
  const getAdminKey =
    typeof options.adminApiKey === "string"
      ? () => options.adminApiKey
      : () => (process.env.ADMIN_API_KEY || "").trim();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  const corsOptions = buildCorsOptions();

  const apiHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hsts: { maxAge: 31536000, includeSubDomains: true },
  });

  const docsHelmet = helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hsts: { maxAge: 31536000, includeSubDomains: true },
  });

  app.use((req, res, next) => {
    const incomingId = String(req.headers["x-request-id"] || "").trim();
    const requestId = /^[A-Za-z0-9_-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    const isDocsRoute =
      req.path === "/docs" ||
      req.path.startsWith("/docs/") ||
      req.path === "/api/docs" ||
      req.path.startsWith("/api/docs/");
    return (isDocsRoute ? docsHelmet : apiHelmet)(req, res, next);
  });

  app.use(cors(corsOptions));

  app.use((req, res, next) => {
    if (!isDbConnected) {
      res.setHeader("X-Persistence", "memory");
    }
    next();
  });

  if (typeof compression === "function") {
    app.use(compression({ threshold: 512 }));
  }

  app.use(express.json({ limit: "512kb" }));
  app.use(express.urlencoded({ extended: true, limit: "512kb" }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: corsOptions,
    maxHttpBufferSize: 16 * 1024,
  });

  const securityLog = createSecurityLogger();
  const sessionMgr = createSessionManager({ secret: sessionSecret });
  const adminAuth = createAdminAuth({ getAdminKey, signingSecret: sessionSecret, securityLog });
  const rateLimitMgr = createRateLimitManager({
    getVerifiedSessionFromReq: sessionMgr.getVerifiedSessionFromReq,
    securityLog,
  });
  const store = createServerState({ io, port });

  app.use((req, res, next) => {
    const reqStart = performance.now();
    res.on("finish", () => {
      if (req.path.startsWith("/api")) {
        const verified = sessionMgr.getVerifiedSessionFromReq(req);
        store.recordApiTelemetry({
          sessionId: verified?.sessionId || "",
          latencyMs: performance.now() - reqStart,
        });
      }
    });
    next();
  });

  app.use((req, res, next) => {
    const headerContentLength = Number(req.headers["content-length"]);
    const headerBytes = Buffer.byteLength(`${req.method} ${req.originalUrl || req.url || ""}`) + 128;
    const bodyBytes =
      Number.isFinite(headerContentLength) && headerContentLength > 0
        ? headerContentLength
        : req.body && typeof req.body === "object" && Object.keys(req.body).length > 0
          ? Buffer.byteLength(JSON.stringify(req.body))
          : 0;
    store.state.network.cumulativeRxBytes += headerBytes + bodyBytes;

    const origWrite = res.write;
    const origEnd = res.end;
    let resBytes = 0;

    res.write = function (chunk, ...args) {
      if (chunk) {
        resBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      }
      return origWrite.apply(res, [chunk, ...args]);
    };

    res.end = function (chunk, ...args) {
      if (chunk) {
        resBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      }
      store.state.network.cumulativeTxBytes += resBytes;
      return origEnd.apply(res, [chunk, ...args]);
    };

    next();
  });

  const limiters = {
    generalLimiter: rateLimitMgr.createRateLimiter({
      scope: "gen",
      windowMs: 60000,
      max: options.generalRateLimitMax ?? 200,
      message: "General API rate limit reached. Please wait a minute.",
    }),
    strictSubmissionLimiter: rateLimitMgr.createRateLimiter({
      scope: "sub",
      windowMs: 60000,
      max: options.strictRateLimitMax ?? 25,
      message: "Submission frequency limit reached. Please wait a minute before trying again.",
    }),
    leaderboardLimiter: rateLimitMgr.createRateLimiter({
      scope: "lb",
      windowMs: 60000,
      max: 240,
      message: "Leaderboard update rate limit reached.",
    }),
    youtubeLimiter: rateLimitMgr.createRateLimiter({
      scope: "yt",
      windowMs: 60000,
      max: 10,
      message: "YouTube search rate limit reached. Please wait a minute.",
    }),
    benchmarkLimiter: rateLimitMgr.createRateLimiter({
      scope: "bench",
      windowMs: 60000,
      max: 6,
      message: "Benchmark rate limit reached. Please wait a minute.",
    }),
    adminLoginLimiter: rateLimitMgr.createRateLimiter({
      scope: "admin-login",
      windowMs: 15 * 60 * 1000,
      max: options.adminLoginRateLimitMax ?? 5,
      ipOnly: true,
      message: "Too many admin login attempts. Please wait 15 minutes before trying again.",
    }),
    sessionMintLimiter: rateLimitMgr.createRateLimiter({
      scope: "session-mint",
      windowMs: 10 * 60 * 1000,
      max: options.sessionMintRateLimitMax ?? 15,
      ipOnly: true,
      message: "Session creation limit reached. Please reuse your existing session token.",
    }),
  };

  app.use("/api", limiters.generalLimiter);

  const updatesBundle = createUpdatesRouter({ io, store, sessionMgr, adminAuth, limiters, securityLog });
  app.use(updatesBundle.router);
  app.use(createProjectsRouter({ io, store, sessionMgr, adminAuth, limiters, securityLog }));
  app.use(createWorkspaceRouter({ io, store, sessionMgr, limiters, securityLog }));
  app.use(createSocialRouter({ io, store, sessionMgr, adminAuth, limiters, securityLog }));
  app.use(
    createSystemRouter({
      io,
      store,
      sessionMgr,
      adminAuth,
      limiters,
      port,
      securityLog,
      githubStatsFetcher: options.githubStatsFetcher,
    })
  );
  app.use(createTerminalRouter({ io, store, sessionMgr, adminAuth, rateLimitMgr, port, securityLog }));
  app.use(
    createAdminRouter({
      store,
      adminAuth,
      limiters,
      securityLog,
      syncGithubUpdates: updatesBundle.syncGithubUpdates,
    })
  );
  app.use(createAssistantRouter({ sessionMgr, rateLimitMgr, assistantProvider: options.assistantProvider }));

  registerChatSocket({ io, store, sessionMgr, adminAuth, securityLog });

  app.use("/api", (req, res) => {
    res.status(404).json({
      ok: false,
      error: `API route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  app.use((err, req, res, _next) => {
    console.error("[Portfolio OS Server Error]:", err);
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ ok: false, error: "Malformed JSON payload in request body." });
    }
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({
      ok: false,
      error: status >= 500 ? "An unexpected internal server error occurred." : (err.message || "Request error."),
    });
  });

  server.keepAliveTimeout = 120000;
  server.headersTimeout = 125000;

  let metricsTimer = null;
  let rateLimitPruneTimer = null;

  function startBackgroundTasks() {
    if (!metricsTimer) {
      metricsTimer = setInterval(() => store.sampleRealMetrics(), 2000);
      metricsTimer.unref?.();
    }
    if (!rateLimitPruneTimer) {
      rateLimitPruneTimer = setInterval(() => rateLimitMgr.pruneBuckets(), 300000);
      rateLimitPruneTimer.unref?.();
    }
    if (process.env.NODE_ENV !== "test" && process.env.SKIP_STARTUP_SYNC !== "true") {
      updatesBundle.syncGithubUpdates(true).catch(() => {});
    }
  }

  function stopBackgroundTasks() {
    if (metricsTimer) {
      clearInterval(metricsTimer);
      metricsTimer = null;
    }
    if (rateLimitPruneTimer) {
      clearInterval(rateLimitPruneTimer);
      rateLimitPruneTimer = null;
    }
  }

  return {
    app,
    server,
    io,
    store,
    sessionMgr,
    adminAuth,
    rateLimitMgr,
    hydrateFromDatabase: store.hydrateFromDatabase,
    syncGithubUpdates: updatesBundle.syncGithubUpdates,
    startBackgroundTasks,
    stopBackgroundTasks,
  };
}
