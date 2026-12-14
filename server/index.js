import "dotenv/config";
import crypto from "node:crypto";
import dns from "node:dns";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import http from "http";
import { Server } from "socket.io";
import { customAlphabet } from "nanoid";
import { Scalar } from "@scalar/express-api-reference";
import { buildOpenApiSpec } from "./data/openapi.js";
import { projects } from "./data/projects.js";
import { updates } from "./data/updates.js";
import { initialGuestbook } from "./data/guestbook.js";
import { snippets } from "./data/snippets.js";
import { initialFeedback } from "./data/feedback.js";
import { initialLeaderboard } from "./data/leaderboard.js";
import { initialCloudFiles } from "./data/files.js";
import {
  connectDB,
  disconnectDB,
  isDbConnected,
  onDatabaseConnected,
  ChatModel,
  GameScoreModel,
  GuestbookModel,
  ContactInquiryModel,
  NoteModel,
  CloudFileModel,
  SnippetModel,
  ProjectLikeModel,
  ProjectFeedbackModel,
  UpdateReactionModel,
  UpdatePinModel
} from "./db.js";

dns.setDefaultResultOrder("ipv4first");

const app = express();
const PORT = process.env.PORT || 4000;
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const CONFIGURED_SESSION_SECRET = (process.env.SESSION_SECRET || "").trim();
const CONFIGURED_ADMIN_KEY = (process.env.ADMIN_API_KEY || "").trim();

if (IS_PRODUCTION) {
  if (CONFIGURED_SESSION_SECRET.length < 32) {
    console.error("[Security] FATAL: SESSION_SECRET must be set and at least 32 characters in production.");
    process.exit(1);
  }
  if (CONFIGURED_ADMIN_KEY.length < 32) {
    console.error("[Security] FATAL: ADMIN_API_KEY must be set and at least 32 characters in production.");
    process.exit(1);
  }
}

const SESSION_SECRET = CONFIGURED_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
if (!CONFIGURED_SESSION_SECRET && process.env.NODE_ENV !== "test") {
  console.warn("[Security] SESSION_SECRET not set — using ephemeral development secret.");
}

const SAFE_ID_RE = /^[\w-]{1,64}$/;
const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);
function isSafeResourceId(id) {
  return typeof id === "string" && SAFE_ID_RE.test(id) && !FORBIDDEN_OBJECT_KEYS.has(id);
}

const sessionIdNano = customAlphabet("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", 12);
const SESSION_ID_RE = /^[A-Za-z0-9_-]{8,32}$/;

function signSessionPayload(payloadB64) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(payloadB64).digest("base64url");
}

function issueSessionToken() {
  const sessionId = sessionIdNano();
  const payload = Buffer.from(
    JSON.stringify({ sid: sessionId, iat: Math.floor(Date.now() / 1000) }),
    "utf8"
  ).toString("base64url");
  const sig = signSessionPayload(payload);
  return { sessionId, token: `${payload}.${sig}` };
}

function verifySessionToken(rawToken) {
  if (typeof rawToken !== "string") return null;
  const trimmed = rawToken.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
  const payloadB64 = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signSessionPayload(payloadB64);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return null;
  try {
    if (!crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.sid !== "string" || !SESSION_ID_RE.test(parsed.sid)) return null;
    return { sessionId: parsed.sid, iat: Number(parsed.iat) || 0, token: trimmed };
  } catch {
    return null;
  }
}

function getVerifiedSessionFromReq(req) {
  const authHeader = String(req.headers.authorization || "").trim();
  if (!/^Session\s+/i.test(authHeader)) return null;
  const token = authHeader.replace(/^Session\s+/i, "").trim();
  return verifySessionToken(token);
}

const RESERVED_DISPLAY_NAMES = new Set([
  "admin",
  "administrator",
  "system",
  "owner",
  "moderator",
  "mod",
  "staff",
  "root",
  "support",
  "james",
  "emman",
  "ememman",
  "jamesmendoza",
  "jamesemmanuelmendoza",
  "portfolioos",
  "portfoliobot",
  "you",
]);

function isReservedDisplayName(name) {
  if (typeof name !== "string") return false;
  const compact = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compact) return false;
  if (RESERVED_DISPLAY_NAMES.has(compact)) return true;
  if (/^(admin|system|owner|moderator)\d*$/i.test(compact)) return true;
  return false;
}

app.disable("x-powered-by");
app.set("trust proxy", 1);

const EXTRA_ALLOWED_ORIGINS = [
  ...String(process.env.CLIENT_URL || "").split(","),
  ...String(process.env.VERCEL_ALLOWED_ORIGINS || "").split(","),
]
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

const VERCEL_PROJECT_SLUG = String(process.env.VERCEL_PROJECT_SLUG || "").trim().toLowerCase();
const VERCEL_TEAM_SLUG = String(process.env.VERCEL_TEAM_SLUG || "").trim().toLowerCase();
const VERCEL_PREVIEW_RE =
  VERCEL_PROJECT_SLUG && VERCEL_TEAM_SLUG
    ? new RegExp(
        `^https:\\/\\/${VERCEL_PROJECT_SLUG.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:-[a-z0-9]+)?-${VERCEL_TEAM_SLUG.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.vercel\\.app$`,
        "i"
      )
    : null;

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://emman-os-portfolio.com",
  "https://www.emman-os-portfolio.com",
  "https://os-portfolio.mendozajamesemmanuel.workers.dev",
  "https://portfolio-os-api-5c7z.onrender.com",
  ...(process.env.RENDER_EXTERNAL_URL ? [String(process.env.RENDER_EXTERNAL_URL).trim().replace(/\/$/, "")] : []),
  ...EXTRA_ALLOWED_ORIGINS,
]);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = String(origin).replace(/\/$/, "");
  if (ALLOWED_EXACT_ORIGINS.has(normalized)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]*os[a-z0-9-]*\.mendozajamesemmanuel\.workers\.dev$/i.test(normalized)) return true;
  if (VERCEL_PREVIEW_RE && VERCEL_PREVIEW_RE.test(normalized)) return true;
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-client-id", "x-admin-key"],
  exposedHeaders: ["X-Persistence", "X-Stale", "X-Total-Count", "X-Merged-Count", "X-Open-Count"],
};

const apiHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  frameguard: { action: "sameorigin" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  hsts: { maxAge: 31536000, includeSubDomains: true },
});

const docsHelmet = helmet({
  contentSecurityPolicy: false,
  frameguard: { action: "sameorigin" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  hsts: { maxAge: 31536000, includeSubDomains: true },
});

app.use((req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  const isDocsRoute = req.path === "/docs" || req.path.startsWith("/docs/") || req.path === "/api/docs" || req.path.startsWith("/api/docs/");
  return (isDocsRoute ? docsHelmet : apiHelmet)(req, res, next);
});

app.use(cors(corsOptions));

app.use((req, res, next) => {
  if (!isDbConnected) {
    res.setHeader("X-Persistence", "memory");
  }
  next();
});

try {
  const { default: compression } = await import("compression");
  if (typeof compression === "function") {
    app.use(compression({ threshold: 512 }));
  }
} catch {
  console.warn("[Server] 'compression' module not available, running without compression.");
}
app.use(express.json({ limit: "512kb" }));
app.use(express.urlencoded({ extended: true, limit: "512kb" }));

let lastNetworkSample = Date.now();
let cumulativeRxBytes = 0;
let cumulativeTxBytes = 0;
let lastSampleRxBytes = 0;
let lastSampleTxBytes = 0;
let currentRxKbps = 0;
let currentTxKbps = 0;

app.use((req, res, next) => {
  const headerContentLength = Number(req.headers["content-length"]);
  const headerBytes = Buffer.byteLength(`${req.method} ${req.originalUrl || req.url || ""}`) + 128;
  const bodyBytes = Number.isFinite(headerContentLength) && headerContentLength > 0
    ? headerContentLength
    : req.body && typeof req.body === "object" && Object.keys(req.body).length > 0
      ? Buffer.byteLength(JSON.stringify(req.body))
      : 0;
  cumulativeRxBytes += headerBytes + bodyBytes;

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
    cumulativeTxBytes += resBytes;
    return origEnd.apply(res, [chunk, ...args]);
  };

  next();
});

function isAdminRequest(req) {
  const configuredKey = (process.env.ADMIN_API_KEY || "").trim();
  if (!configuredKey) return false;
  const authHeader = String(req.headers.authorization || "");
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const provided = String(req.headers["x-admin-key"] || bearer || "").trim();
  if (!provided || provided.length !== configuredKey.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(configuredKey, "utf8"));
  } catch {
    return false;
  }
}

function checkAdminAccess(req, res) {
  const configuredKey = (process.env.ADMIN_API_KEY || "").trim();
  if (!configuredKey) {
    res.status(503).json({ ok: false, error: "Admin API is not configured on this server." });
    return false;
  }
  if (!isAdminRequest(req)) {
    res.status(401).json({ ok: false, error: "Unauthorized" });
    return false;
  }
  return true;
}

function requireAdmin(req, res, next) {
  if (!checkAdminAccess(req, res)) return;
  next();
}

function stripControlChars(str) {
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

function decodeLegacyHtmlEntities(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&#0*39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function sanitizeText(str, maxLen = 1000) {
  if (typeof str !== "string") return "";
  return stripControlChars(str).trim().slice(0, maxLen);
}

export function sanitizePlain(str, maxLen = 1000) {
  if (typeof str !== "string") return "";
  return stripControlChars(str).trim().slice(0, maxLen);
}

export function sanitizeSafeUrl(raw, maxLen = 200) {
  if (typeof raw !== "string") return "";
  const trimmed = stripControlChars(raw).trim().slice(0, maxLen);
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString().slice(0, maxLen);
  } catch {
    return "";
  }
}

const ALLOWED_AVATAR_HOSTS = new Set([
  "avatars.githubusercontent.com",
  "github.com",
  "api.dicebear.com",
]);

export function sanitizeSafeAvatar(raw) {
  const str = typeof raw === "string" ? stripControlChars(raw).trim() : "";
  if (!str) return "lorelei:guest";
  if (/^[a-z0-9_-]{2,32}:[a-z0-9 _.-]{1,64}$/i.test(str)) {
    return str;
  }
  if (/^https:\/\//i.test(str)) {
    const safe = sanitizeSafeUrl(str, 500);
    if (!safe) return "lorelei:guest";
    try {
      const parsed = new URL(safe);
      if (parsed.protocol === "https:" && ALLOWED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())) {
        return safe;
      }
    } catch {}
    return "lorelei:guest";
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str) && str.length <= 30720) {
    return str;
  }
  return "lorelei:guest";
}

export function isValidEmail(email) {
  if (!email || typeof email !== "string") return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(email.trim());
}

function normalizeClientIp(rawIp) {
  let ip = String(rawIp || "127.0.0.1").trim();
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (!ip.includes(":")) {
    return ip;
  }
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);
  const [leftRaw, rightRaw] = ip.split("::");
  const left = leftRaw ? leftRaw.split(":").filter(Boolean) : [];
  const right = rightRaw ? rightRaw.split(":").filter(Boolean) : [];
  const missing = Math.max(0, 8 - (left.length + right.length));
  const full = [...left, ...Array(missing).fill("0"), ...right]
    .slice(0, 8)
    .map((h) => h.padStart(4, "0").toLowerCase());
  return `${full.slice(0, 4).join(":")}::/64`;
}

const rateLimitBuckets = new Map();
const MAX_RATE_LIMIT_BUCKETS = 5000;

function checkRateLimitKey(key, windowMs, max) {
  const now = Date.now();
  let record = rateLimitBuckets.get(key);
  if (!record || now - record.resetTime > windowMs) {
    if (rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = rateLimitBuckets.keys().next().value;
      if (oldestKey) rateLimitBuckets.delete(oldestKey);
    }
    record = { count: 1, resetTime: now };
    rateLimitBuckets.set(key, record);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  record.count++;
  if (record.count > max) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((record.resetTime + windowMs - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function createRateLimiter(options = { windowMs: 60000, max: 120, message: "Too many requests. Please slow down." }) {
  const bucketScope = options.scope || "default";
  return (req, res, next) => {
    const ip = normalizeClientIp(req.ip || req.socket.remoteAddress || "127.0.0.1");
    const routeKey = `${bucketScope}:${req.baseUrl || req.path}`;
    const ipResult = checkRateLimitKey(`ip:${routeKey}:${ip}`, options.windowMs, options.max);
    if (!ipResult.allowed) {
      res.setHeader("Retry-After", ipResult.retryAfterSeconds);
      return res.status(429).json({
        ok: false,
        error: options.message,
        retryAfterSeconds: ipResult.retryAfterSeconds
      });
    }
    const verified = getVerifiedSessionFromReq(req);
    if (verified?.sessionId) {
      const sessResult = checkRateLimitKey(`sid:${routeKey}:${verified.sessionId}`, options.windowMs, options.max);
      if (!sessResult.allowed) {
        res.setHeader("Retry-After", sessResult.retryAfterSeconds);
        return res.status(429).json({
          ok: false,
          error: options.message,
          retryAfterSeconds: sessResult.retryAfterSeconds
        });
      }
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitBuckets.entries()) {
    if (now - record.resetTime > 120000) rateLimitBuckets.delete(key);
  }
}, 300000);

const generalLimiter = createRateLimiter({ scope: "gen", windowMs: 60000, max: 200, message: "General API rate limit reached. Please wait a minute." });
const strictSubmissionLimiter = createRateLimiter({ scope: "sub", windowMs: 60000, max: 25, message: "Submission frequency limit reached. Please wait a minute before trying again." });
const leaderboardLimiter = createRateLimiter({ scope: "lb", windowMs: 60000, max: 240, message: "Leaderboard update rate limit reached." });
const youtubeLimiter = createRateLimiter({ scope: "yt", windowMs: 60000, max: 10, message: "YouTube search rate limit reached. Please wait a minute." });
const benchmarkLimiter = createRateLimiter({ scope: "bench", windowMs: 60000, max: 6, message: "Benchmark rate limit reached. Please wait a minute." });

app.use("/api", generalLimiter);

const server = http.createServer(app);
const io = new Server(server, {
  cors: corsOptions,
  maxHttpBufferSize: 16 * 1024,
});

let activityFeed = [
  { id: "act-1", type: "system", text: "Portfolio OS Kernel initialized and online", ts: Date.now() - 3600000 * 2 },
  { id: "act-2", type: "guestbook", text: "Alex River signed the guestbook", ts: Date.now() - 3600000 },
  { id: "act-3", type: "project", text: "SandreaLee Salon Customer App starred by a visitor", ts: Date.now() - 1800000 },
];

const SYSTEM_LOGS_MAX = 100;
let systemLogs = [
  { id: "log-1", ts: Date.now() - 120000, level: "info", module: "Kernel", message: "Portfolio OS core kernel v2.4 initialized with frosted glass compositor." },
  { id: "log-2", ts: Date.now() - 95000, level: "info", module: "SocketDaemon", message: `Real-time WebSocket presence bridge listening on port ${PORT}.` },
  { id: "log-3", ts: Date.now() - 60000, level: "debug", module: "AudioEngine", message: "WebAudio proxy and dynamic visualizer frequency analyser ready." },
  { id: "log-4", ts: Date.now() - 25000, level: "info", module: "ProcessMgr", message: "Virtual process scheduler initialized (6 active background tasks)." },
];

function logSystem(level, module, message) {
  const entry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: Date.now(),
    level,
    module,
    message
  };
  systemLogs.unshift(entry);
  if (systemLogs.length > SYSTEM_LOGS_MAX) systemLogs.pop();
  io.emit("system:log", entry);
}

function addActivity(type, text) {
  const item = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    text,
    ts: Date.now()
  };
  activityFeed.unshift(item);
  if (activityFeed.length > 50) activityFeed = activityFeed.slice(0, 50);
  io.emit("activity:entry", item);
  logSystem("info", type.toUpperCase(), text);
}

app.get("/", (req, res) => {
  res.json({
    ok: true,
    service: "Portfolio OS Backend API & Real-time Server",
    status: "online",
    healthCheck: "/api/health",
    docs: "/docs",
    apiDocs: "/api/docs",
    openapi: "/api/openapi.json",
    spec: "/api/spec"
  });
});

app.get("/api/openapi.json", (req, res) => {
  const configuredPublicUrl = (process.env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/$/, "");
  const serverUrl = configuredPublicUrl || `http://localhost:${PORT}`;
  res.json(buildOpenApiSpec(serverUrl));
});

app.use(
  ["/docs", "/api/docs"],
  Scalar({
    url: "/api/openapi.json",
    pageTitle: "Portfolio OS — API Reference",
    theme: "deepSpace",
    darkMode: true,
    layout: "modern",
    defaultHttpClient: {
      targetKey: "js",
      clientKey: "fetch",
    },
  })
);

app.post("/api/session", (req, res) => {
  const existing = getVerifiedSessionFromReq(req);
  if (existing) {
    return res.json({ ok: true, sessionId: existing.sessionId, token: existing.token });
  }
  const issued = issueSessionToken();
  return res.status(201).json({ ok: true, sessionId: issued.sessionId, token: issued.token });
});

app.get("/api/activity/feed", (req, res) => res.json(activityFeed));

app.get("/api/projects", (req, res) => res.json(projects));

let liveUpdates = [...updates];
const updateReactions = new Map();
const persistedUpdatePins = new Map();

liveUpdates.forEach((u) => {
  updateReactions.set(u.id, {
    heart: 0,
    fire: 0,
    rocket: 0,
    party: 0,
    total: 0
  });
});

let lastGithubSync = 0;
let lastGithubAttemptAt = 0;
let githubFailureCount = 0;
let githubBackoffUntil = 0;
let githubRateLimitResetAt = 0;
let githubDataStale = false;
let fullGithubBackfillDone = false;
let githubSyncInFlight = null;
let repoStats = { total: 280, merged: 280, open: 0, closed: 280 };

function buildGithubHeaders() {
  const headers = {
    "User-Agent": "PortfolioOS-Server",
    Accept: "application/vnd.github.v3+json",
  };
  const token = (process.env.GITHUB_TOKEN || "").trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function normalizeGithubPrItem(pr, existingPinned = false) {
  const prNumber = pr.number;
  const id = `pr-${prNumber}`;
  const title = pr.title || `Pull Request #${prNumber}`;
  const rawBody = (pr.body || "").trim();
  const branch = pr.head?.ref || "main";
  const author = pr.user?.login || "Ememman";
  const authorAvatar = pr.user?.avatar_url || `https://github.com/${encodeURIComponent(author)}.png?size=96`;
  const status = pr.merged_at ? "merged" : pr.state === "closed" ? "closed" : "open";
  const date = pr.created_at ? pr.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const url = pr.html_url || `https://github.com/Ememman/OS/pull/${prNumber}`;
  const body = rawBody || `Pull Request #${prNumber} on Ememman/OS: ${title}. Branch: ${branch}`;

  const rawLabels = Array.isArray(pr.labels)
    ? pr.labels.map((l) => (l?.name || "").trim()).filter(Boolean)
    : [];
  const labelsLower = rawLabels.map((l) => l.toLowerCase());
  const titleLower = title.toLowerCase().trim();
  const branchLower = branch.toLowerCase().trim();

  const checkedTypes = [];
  const checkedRegex = /^[-*+]\s+\[[xX]\]\s+(.+)$/gm;
  let match;
  while ((match = checkedRegex.exec(rawBody)) !== null) {
    checkedTypes.push(match[1].trim().toLowerCase());
  }
  const checkedStr = checkedTypes.join(" ");

  const hasLabel = (re) => labelsLower.some((l) => re.test(l));
  const isBugLabel = hasLabel(/\bbug\b|defect|regression/);
  const isFixLabel = hasLabel(/\bfix\b|hotfix|patch/);
  const isFeatLabel = hasLabel(/enhancement|feature|\bfeat\b/);
  const isDocsLabel = hasLabel(/documentation|\bdocs?\b|chore/);

  const isFixPrefix = /^(fix|hotfix|patch|revert)(\(|:|\/|\b)/i.test(titleLower) || /^(fix|hotfix)\//i.test(branchLower);
  const isFeatPrefix = /^(feat|feature)(\(|:|\/|\b)/i.test(titleLower) || /^feat\//i.test(branchLower);
  const isDocsPrefix = /^(docs?|chore)(\(|:|\/|\b)/i.test(titleLower) || /^(docs?|chore)\//i.test(branchLower);

  let category = "feature";
  if (isBugLabel) {
    category = "bug";
  } else if (isFixLabel || isFixPrefix) {
    category = "fix";
  } else if (isFeatLabel || isFeatPrefix) {
    category = "feature";
  } else if (isDocsLabel || isDocsPrefix) {
    category = "docs";
  } else if (/\bbug\b/.test(checkedStr)) {
    category = "bug";
  } else if (/\bnew feature\b|\bui\/ux\b/.test(checkedStr)) {
    category = "feature";
  } else if (/\bdocumentation\b|\brefactoring\b/.test(checkedStr)) {
    category = "docs";
  } else if (/\b(bug|crash|broken|overlap)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "bug";
  } else if (/\b(fix|patch|resolve|remove)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "fix";
  } else if (/\b(docs?|readme|contributing|code of conduct|license)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "docs";
  }

  let priority = "medium";
  if (
    hasLabel(/critical|\bp0\b|urgent|security/) ||
    (category !== "docs" && /\b(critical|emergency|hotfix|vulnerability|fatal)\b/i.test(`${titleLower} ${branchLower}`))
  ) {
    priority = "critical";
  } else if (
    hasLabel(/\bhigh\b|\bp1\b/) ||
    category === "bug" ||
    (category !== "docs" && /\b(breaking|crash|urgent)\b/i.test(`${titleLower} ${branchLower}`))
  ) {
    priority = "high";
  } else if (
    hasLabel(/\blow\b|\bp3\b|minor/) ||
    category === "docs"
  ) {
    priority = "low";
  }

  return {
    id,
    prNumber,
    title,
    body,
    date,
    category,
    priority,
    status,
    author,
    authorAvatar,
    branch,
    labels: rawLabels,
    url,
    pinned: existingPinned,
  };
}

async function syncGithubUpdates(forceFull = false) {
  if (githubSyncInFlight) return githubSyncInFlight;
  const now = Date.now();
  if (!forceFull && fullGithubBackfillDone && now - lastGithubSync < 60000) return;
  if (!forceFull && (now < githubBackoffUntil || now < githubRateLimitResetAt)) {
    githubDataStale = true;
    return;
  }
  if (forceFull && now < githubRateLimitResetAt) {
    githubDataStale = true;
    return;
  }

  lastGithubAttemptAt = now;

  githubSyncInFlight = (async () => {
    try {
      const headers = buildGithubHeaders();
      const maxPages = !fullGithubBackfillDone || forceFull ? 10 : 1;
      const fetchedPulls = [];
      let reachedEnd = false;
      let encounteredFailure = false;

      for (let page = 1; page <= maxPages; page++) {
        const res = await fetch(
          `https://api.github.com/repos/Ememman/OS/pulls?state=all&per_page=100&page=${page}`,
          { headers, signal: AbortSignal.timeout(8000) }
        );
        const remaining = res.headers.get("x-ratelimit-remaining");
        const resetHeader = Number(res.headers.get("x-ratelimit-reset") || 0);
        if (remaining === "0" && resetHeader > 0) {
          githubRateLimitResetAt = Math.min(resetHeader * 1000, Date.now() + 10 * 60 * 1000);
        }
        if (!res.ok) {
          encounteredFailure = true;
          break;
        }
        const pagePulls = await res.json();
        if (!Array.isArray(pagePulls) || pagePulls.length === 0) {
          reachedEnd = true;
          break;
        }
        fetchedPulls.push(...pagePulls);
        if (pagePulls.length < 100) {
          reachedEnd = true;
          break;
        }
        if (remaining === "0") {
          encounteredFailure = true;
          break;
        }
      }

      if (encounteredFailure && fetchedPulls.length === 0) {
        githubFailureCount++;
        const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
        githubBackoffUntil = Date.now() + backoffMs;
        githubDataStale = true;
        return;
      }

      if (fetchedPulls.length === 0) {
        lastGithubSync = Date.now();
        githubFailureCount = 0;
        githubBackoffUntil = 0;
        githubDataStale = false;
        return;
      }

      for (const pr of fetchedPulls) {
        const id = `pr-${pr.number}`;
        const existingIdx = liveUpdates.findIndex((u) => u.id === id);
        const existingPinned = persistedUpdatePins.has(id)
          ? Boolean(persistedUpdatePins.get(id))
          : existingIdx !== -1
            ? Boolean(liveUpdates[existingIdx].pinned)
            : false;
        const prItem = normalizeGithubPrItem(pr, existingPinned);

        if (existingIdx !== -1) {
          liveUpdates[existingIdx] = prItem;
        } else {
          liveUpdates.push(prItem);
        }
        if (!updateReactions.has(id)) {
          updateReactions.set(id, { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 });
        }
      }

      if (reachedEnd) {
        fullGithubBackfillDone = true;
      }

      lastGithubSync = Date.now();
      if (encounteredFailure) {
        githubFailureCount++;
        const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
        githubBackoffUntil = Date.now() + backoffMs;
        githubDataStale = true;
      } else {
        githubFailureCount = 0;
        githubBackoffUntil = 0;
        githubDataStale = false;
      }

      const prItems = liveUpdates.filter((u) => typeof u.prNumber === "number");
      const maxNumber = prItems.reduce((m, u) => Math.max(m, u.prNumber || 0), repoStats.total);
      const openCount = prItems.filter((u) => u.status === "open").length;
      const mergedCount = prItems.filter((u) => u.status === "merged").length;

      repoStats.total = Math.max(maxNumber, prItems.length);
      repoStats.open = openCount;
      repoStats.closed = Math.max(0, repoStats.total - openCount);
      repoStats.merged = Math.max(mergedCount, repoStats.closed);
    } catch {
      githubFailureCount++;
      const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
      githubBackoffUntil = Date.now() + backoffMs;
      githubDataStale = true;
    } finally {
      githubSyncInFlight = null;
    }
  })();

  return githubSyncInFlight;
}
if (process.env.NODE_ENV !== "test" && process.env.SKIP_STARTUP_SYNC !== "true") {
  syncGithubUpdates(true).catch(() => {});
}

app.get("/api/updates/stats", (req, res) => {
  res.json({ ...repoStats, lastAttemptAt: lastGithubAttemptAt, stale: githubDataStale });
});

app.get("/api/updates", async (req, res) => {
  await syncGithubUpdates().catch(() => {});
  res.setHeader("X-Total-Count", String(repoStats.total));
  res.setHeader("X-Merged-Count", String(repoStats.merged));
  res.setHeader("X-Open-Count", String(repoStats.open));
  if (githubDataStale) {
    res.setHeader("X-Stale", "true");
  }
  const { tag, category, priority, status, q, sort } = req.query;
  let list = [...liveUpdates];

  const catFilter = category || tag;
  if (catFilter && catFilter !== "all") {
    list = list.filter((u) => (u.category || u.tag || "").toLowerCase() === String(catFilter).toLowerCase());
  }
  if (priority && priority !== "all") {
    list = list.filter((u) => (u.priority || "").toLowerCase() === String(priority).toLowerCase());
  }
  if (status && status !== "all") {
    list = list.filter((u) => (u.status || "").toLowerCase() === String(status).toLowerCase());
  }
  if (q) {
    const query = String(q).toLowerCase();
    list = list.filter(
      (u) =>
        (u.title || "").toLowerCase().includes(query) ||
        (u.body || "").toLowerCase().includes(query) ||
        (u.branch && u.branch.toLowerCase().includes(query)) ||
        (u.prNumber && String(u.prNumber).includes(query))
    );
  }
  if (sort === "popular") {
    list.sort((a, b) => (updateReactions.get(b.id)?.total || 0) - (updateReactions.get(a.id)?.total || 0));
  } else if (sort === "oldest") {
    list.sort((a, b) => (a.prNumber || 0) - (b.prNumber || 0));
  } else if (sort === "number") {
    list.sort((a, b) => (b.prNumber || 0) - (a.prNumber || 0));
  } else {
    list.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return (b.prNumber || 0) - (a.prNumber || 0);
    });
  }
  res.json(list);
});

let lastManualUpdatesSyncAt = 0;
const MANUAL_UPDATES_SYNC_COOLDOWN_MS = 10 * 60 * 1000;

app.post("/api/updates/sync", requireAdmin, async (req, res) => {
  const now = Date.now();
  const elapsed = now - lastManualUpdatesSyncAt;
  if (lastManualUpdatesSyncAt > 0 && elapsed < MANUAL_UPDATES_SYNC_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((MANUAL_UPDATES_SYNC_COOLDOWN_MS - elapsed) / 1000);
    res.setHeader("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({
      ok: false,
      error: "Manual GitHub sync is on cooldown. Please try again later.",
      retryAfterSeconds,
    });
  }
  lastManualUpdatesSyncAt = now;
  lastGithubSync = 0;
  githubBackoffUntil = 0;
  await syncGithubUpdates(true).catch(() => {});
  if (githubDataStale) {
    res.setHeader("X-Stale", "true");
  }
  res.json({ ok: true, count: liveUpdates.length, stale: githubDataStale, updates: liveUpdates });
});

app.post("/api/updates", requireAdmin, strictSubmissionLimiter, (req, res) => {
  const { title, tag, body, date, pinned } = req.body || {};
  const errors = [];

  const cleanTitle = sanitizePlain(title, 120);
  const cleanBody = sanitizePlain(body, 3500);
  const cleanTag = String(tag || "feature").trim().toLowerCase();

  if (!cleanTitle || cleanTitle.length < 3) errors.push("Title must be at least 3 characters.");
  if (!cleanBody || cleanBody.length < 5) errors.push("Body must be at least 5 characters.");

  const validTags = ["feature", "fix", "launch", "announcement", "performance"];
  const finalTag = validTags.includes(cleanTag) ? cleanTag : "feature";

  if (errors.length > 0) {
    return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
  }

  const newUpdate = {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: date || new Date().toISOString().slice(0, 10),
    tag: finalTag,
    category: finalTag,
    title: cleanTitle,
    body: cleanBody,
    pinned: Boolean(pinned)
  };

  liveUpdates.unshift(newUpdate);
  updateReactions.set(newUpdate.id, { heart: 1, fire: 0, rocket: 0, party: 0, total: 1 });

  io.emit("update:new", newUpdate);
  addActivity("update", `New update published: "${newUpdate.title}"`);
  res.status(201).json(newUpdate);
});

const updateReactionVoters = new Map();

app.post("/api/updates/:id/react", strictSubmissionLimiter, (req, res) => {
  const { id } = req.params;
  if (!isSafeResourceId(id)) {
    return res.status(404).json({ ok: false, error: "Update not found" });
  }
  const u = liveUpdates.find((item) => item.id === id);
  if (!u) {
    return res.status(404).json({ ok: false, error: "Update not found" });
  }
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }

  const { type = "heart", action } = req.body || {};
  const validTypes = ["heart", "fire", "rocket", "party"];
  const reactionType = validTypes.includes(type) ? type : "heart";

  let record = updateReactions.get(id);
  if (!record) {
    record = { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 };
    updateReactions.set(id, record);
  }

  let voters = updateReactionVoters.get(id);
  if (!voters) {
    voters = new Map();
    updateReactionVoters.set(id, voters);
  }

  const prevType = voters.get(verified.sessionId);
  let removedReaction = false;
  if (prevType === reactionType && (action === "remove" || action === "toggle")) {
    voters.delete(verified.sessionId);
    record[prevType] = Math.max(0, (record[prevType] || 0) - 1);
    record.total = Math.max(0, (record.total || 0) - 1);
    removedReaction = true;
  } else if (prevType === reactionType) {
    return res.json({ id, count: record.total, reactions: record, userReaction: prevType });
  } else {
    if (prevType) {
      record[prevType] = Math.max(0, (record[prevType] || 0) - 1);
      record.total = Math.max(0, (record.total || 0) - 1);
    }
    voters.set(verified.sessionId, reactionType);
    record[reactionType] = (record[reactionType] || 0) + 1;
    record.total = (record.total || 0) + 1;
  }

  if (isDbConnected) {
    if (removedReaction) {
      UpdateReactionModel.deleteOne({ updateId: id, sessionId: verified.sessionId }).catch((err) =>
        console.error("[DB] Failed to delete update reaction:", err.message)
      );
    } else {
      UpdateReactionModel.updateOne(
        { updateId: id, sessionId: verified.sessionId },
        { $set: { updateId: id, sessionId: verified.sessionId, type: reactionType, ts: Date.now() } },
        { upsert: true }
      ).catch((err) => console.error("[DB] Failed to save update reaction:", err.message));
    }
  }

  const count = record.total;
  io.emit("update:reacted", {
    id,
    type: reactionType,
    count,
    reactions: record
  });

  addActivity("update", `Update "${u.title}" received a ${reactionType} reaction`);
  res.json({ id, count, reactions: record, userReaction: voters.get(verified.sessionId) || null });
});

app.get("/api/updates/reactions", (req, res) => {
  const counts = Object.create(null);
  const detailed = Object.create(null);
  for (const [key, val] of updateReactions.entries()) {
    counts[key] = val.total;
    detailed[key] = val;
  }
  res.json({ counts, detailed });
});

app.post("/api/updates/:id/pin", requireAdmin, (req, res) => {
  const { id } = req.params;
  if (!isSafeResourceId(id)) return res.status(404).json({ error: "Update not found" });
  const updateItem = liveUpdates.find((u) => u.id === id);
  if (!updateItem) return res.status(404).json({ error: "Update not found" });

  updateItem.pinned = !updateItem.pinned;
  persistedUpdatePins.set(id, updateItem.pinned);
  if (isDbConnected) {
    UpdatePinModel.updateOne(
      { updateId: id },
      { $set: { updateId: id, pinned: updateItem.pinned, ts: Date.now() } },
      { upsert: true }
    ).catch((err) => console.error("[DB] Failed to save update pin:", err.message));
  }
  io.emit("update:pinned", { id, pinned: updateItem.pinned });
  res.json({ id, pinned: updateItem.pinned });
});

app.delete("/api/updates/:id", requireAdmin, (req, res) => {
  const { id } = req.params;
  if (!isSafeResourceId(id)) return res.status(404).json({ error: "Update not found" });
  const index = liveUpdates.findIndex((u) => u.id === id);
  if (index !== -1) {
    const deleted = liveUpdates.splice(index, 1)[0];
    updateReactions.delete(id);
    updateReactionVoters.delete(id);
    persistedUpdatePins.delete(id);
    if (isDbConnected) {
      UpdateReactionModel.deleteMany({ updateId: id }).catch((err) =>
        console.error("[DB] Failed to delete update reactions:", err.message)
      );
      UpdatePinModel.deleteOne({ updateId: id }).catch((err) =>
        console.error("[DB] Failed to delete update pin:", err.message)
      );
    }
    io.emit("update:deleted", { id });
    addActivity("update", `Update entry "${deleted.title}" was removed`);
    return res.json({ ok: true, id });
  }
  res.status(404).json({ error: "Update not found" });
});

const projectLikes = new Map();
const projectLikeVoters = new Map();

app.get("/api/projects/likes", (req, res) => {
  const out = Object.create(null);
  for (const [k, v] of projectLikes.entries()) out[k] = v;
  res.json(out);
});

app.post("/api/projects/:id/like", strictSubmissionLimiter, (req, res) => {
  const { id } = req.params;
  if (!isSafeResourceId(id)) {
    return res.status(404).json({ ok: false, error: "Project not found" });
  }
  const p = projects.find((item) => item.id === id);
  if (!p) {
    return res.status(404).json({ ok: false, error: "Project not found" });
  }
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }

  const { action } = req.body || {};
  let voters = projectLikeVoters.get(id);
  if (!voters) {
    voters = new Set();
    projectLikeVoters.set(id, voters);
  }

  const hadLiked = voters.has(verified.sessionId);
  let next = projectLikes.get(id) || 0;

  if (action === "unlike") {
    if (!hadLiked) {
      return res.json({ id, count: next, liked: false });
    }
    voters.delete(verified.sessionId);
    next = Math.max(0, next - 1);
  } else {
    if (hadLiked) {
      return res.json({ id, count: next, liked: true });
    }
    voters.add(verified.sessionId);
    next = next + 1;
  }

  projectLikes.set(id, next);
  if (isDbConnected) {
    if (action === "unlike") {
      ProjectLikeModel.deleteOne({ projectId: id, sessionId: verified.sessionId }).catch((err) =>
        console.error("[DB] Failed to remove project like:", err.message)
      );
    } else {
      ProjectLikeModel.updateOne(
        { projectId: id, sessionId: verified.sessionId },
        { $set: { projectId: id, sessionId: verified.sessionId, ts: Date.now() } },
        { upsert: true }
      ).catch((err) => console.error("[DB] Failed to save project like:", err.message));
    }
  }
  io.emit("project:liked", { id, count: next });
  if (action !== "unlike") {
    addActivity("project", `Project "${p.title}" received a star!`);
  }
  res.json({ id, count: next, liked: voters.has(verified.sessionId) });
});

app.get("/api/projects/stats", (req, res) => {
  let totalLikes = 0;
  for (const v of projectLikes.values()) totalLikes += Number(v) || 0;
  const stacks = Array.from(new Set(projects.flatMap((p) => p.stack)));
  res.json({
    totalProjects: projects.length,
    totalLikes,
    categories: Array.from(new Set(projects.map((p) => p.category))),
    techStack: stacks,
    lastUpdated: "2026"
  });
});

let projectFeedbackList = [...initialFeedback];

app.get("/api/projects/:id/feedback", (req, res) => {
  const { id } = req.params;
  const list = projectFeedbackList.filter((f) => f.projectId === id);
  res.json(list);
});

app.post("/api/projects/:id/feedback", strictSubmissionLimiter, (req, res) => {
  const { id } = req.params;
  if (!isSafeResourceId(id) || !projects.some((item) => item.id === id)) {
    return res.status(404).json({ ok: false, error: "Project not found" });
  }
  const { author, role, rating, comment } = req.body || {};
  const errors = [];

  const cleanAuthor = sanitizePlain(author, 50) || "Anonymous Visitor";
  const cleanRole = sanitizePlain(role || "Developer", 40);
  const cleanRating = Math.min(5, Math.max(1, Number(rating) || 5));
  const cleanComment = sanitizePlain(comment, 600);

  if (!cleanComment || cleanComment.length < 3) {
    errors.push("Comment is required (minimum 3 characters).");
  }

  if (errors.length > 0) {
    return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
  }

  const newFeedback = {
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    projectId: id,
    author: cleanAuthor,
    role: cleanRole,
    rating: cleanRating,
    comment: cleanComment,
    ts: Date.now()
  };

  projectFeedbackList.unshift(newFeedback);
  const perProjectIds = new Set(
    projectFeedbackList.filter((f) => f.projectId === id).slice(0, 50).map((f) => f.id)
  );
  projectFeedbackList = projectFeedbackList
    .filter((f) => f.projectId !== id || perProjectIds.has(f.id))
    .slice(0, 500);
  if (isDbConnected) {
    ProjectFeedbackModel.create(newFeedback).catch((err) =>
      console.error("[DB] Failed to save project feedback:", err.message)
    );
  }
  io.emit("project:feedback", newFeedback);
  const p = projects.find((item) => item.id === id);
  addActivity("project", `${cleanAuthor} reviewed "${p ? p.title : id}" (${cleanRating}★)`);
  res.status(201).json(newFeedback);
});

let contactInquiries = [];

app.get("/api/contact/inquiries", requireAdmin, (req, res) => {
  res.json({ count: contactInquiries.length, inquiries: contactInquiries.slice(0, 20) });
});

app.post("/api/contact", strictSubmissionLimiter, (req, res) => {
  const { name, email, subject, message } = req.body || {};
  const errors = [];

  const cleanName = sanitizePlain(name, 60);
  const cleanEmail = sanitizePlain(email, 100);
  const cleanSubject = sanitizePlain(subject || "General Inquiry", 120);
  const cleanMsg = sanitizePlain(message, 1500);

  if (!cleanName || cleanName.length < 2) {
    errors.push("Your name is required (minimum 2 characters).");
  }
  if (!cleanEmail || !isValidEmail(cleanEmail)) {
    errors.push("Please enter a valid email address (e.g. name@domain.com).");
  }
  if (!cleanMsg || cleanMsg.length < 5) {
    errors.push("Message body must be at least 5 characters long.");
  }

  if (errors.length > 0) {
    return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
  }

  const inquiry = {
    id: `inq-${crypto.randomUUID()}`,
    name: cleanName,
    email: cleanEmail,
    subject: cleanSubject,
    message: cleanMsg,
    ts: Date.now()
  };

  contactInquiries.unshift(inquiry);
  if (contactInquiries.length > 50) contactInquiries = contactInquiries.slice(0, 50);
  addActivity("contact", "New inquiry received");
  if (isDbConnected) {
    ContactInquiryModel.create(inquiry).catch((err) => console.error("[DB] Failed to save contact inquiry:", err.message));
  }
  res.status(201).json({
    ok: true,
    message: `Thank you, ${cleanName}! Your message was successfully recorded. James will get back to ${cleanEmail} soon.`
  });
});

app.get("/api/health", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    ok: true,
    service: "Portfolio OS API",
    timestamp: Date.now(),
    uptimeSeconds: Math.floor(process.uptime()),
    persistence: isDbConnected ? "mongodb" : "memory-fallback",
    database: {
      connected: isDbConnected,
      status: isDbConnected ? "connected" : (process.env.MONGODB_URI ? "disconnected" : "no_uri_configured")
    },
    realtime: { connectedClients: io.engine.clientsCount }
  });
});

app.get("/api/system/info", (req, res) => {
  const mem = process.memoryUsage();
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  res.json({
    ok: true,
    service: "Portfolio OS System Diagnostics",
    timestamp: Date.now(),
    os: {
      platform: os.platform(),
      arch: os.arch(),
      uptime: os.uptime(),
      hostname: "portfolio-os-node",
    },
    node: {
      version: process.version.split(".")[0] + ".x",
      uptimeSeconds: Math.floor(process.uptime()),
    },
    cpu: {
      model: cpus[0]?.model || "Modern Multi-core CPU",
      cores: cpus.length,
      speedMHz: cpus[0]?.speed || 2400,
      loadAvg: os.loadavg(),
    },
    memory: {
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      systemTotalMb: Math.round(totalMem / 1024 / 1024),
      systemFreeMb: Math.round(freeMem / 1024 / 1024),
      systemUsedMb: Math.round((totalMem - freeMem) / 1024 / 1024),
      usagePercent: Math.round(((totalMem - freeMem) / totalMem) * 100),
    },
    realtime: {
      connectedClients: io.engine.clientsCount || 1,
    },
    kernelVersion: "3.2.0-lts",
    capabilities: [
      "window-manager",
      "socket-sync",
      "arcade-engine",
      "audio-synthesizer",
      "cloud-fs",
      "virtual-browser",
      "predictive-search",
      "theme-engine"
    ]
  });
});

app.get("/api/system/diagnostics", (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    ok: true,
    service: "Portfolio OS Kernel Telemetry",
    kernelVersion: "3.2.0-lts",
    engine: "WebKit / Blink Hybrid Engine",
    compositorFps: 60,
    roundtripPingMs: 18,
    memory: {
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
    },
    capabilities: [
      "window-manager",
      "socket-sync",
      "arcade-engine",
      "audio-synthesizer",
      "cloud-fs",
      "virtual-browser",
      "predictive-search",
      "theme-engine"
    ],
    timestamp: Date.now()
  });
});

app.get("/api/browser/search", (req, res) => {
  const query = (req.query.q || "").toString().trim().toLowerCase();
  const category = (req.query.category || "all").toString();

  const searchItems = [
    { id: "about", title: "James Emmanuel Mendoza — Biography & Background", url: "https://mendoza.dev/about", snippet: "Full-stack software developer based in Tondo, Manila. Crafts enterprise React 19 and Next.js applications.", category: "profile" },
    { id: "exp-dowinn", title: "Technical Support Engineer at Dowinn Group — Test Automation & Front-End Development", url: "https://mendoza.dev/experience", snippet: "Sept 2026 – Present. Technical support engineering, test automation (Playwright, Appium, Cypress), and front-end coding with Next.js, React, and TypeScript.", category: "experience" },
    { id: "exp-straive", title: "IT Support Specialist & Web Developer at Straive (OJT)", url: "https://mendoza.dev/experience", snippet: "Feb 2026 – Mar 2026. Built Straive IMS (Inventory Management System) in PHP MVC and MySQL.", category: "experience" },
    { id: "skills", title: "Technical Skills Matrix — Modern Full-Stack & Engineering Stack", url: "https://mendoza.dev/skills", snippet: "Comprehensive proficiencies: React 19, Next.js, TypeScript, PHP (Laravel, CodeIgniter), PostgreSQL, MySQL.", category: "skills" },
    { id: "academics", title: "Academic Honors & Degrees — Magna Cum Laude & Best in Research", url: "https://mendoza.dev/academics", snippet: "BS in Information Technology from National Teachers College (2022–2026). Graduated Magna Cum Laude.", category: "academics" },
    { id: "contact", title: "Contact James Emmanuel Mendoza — Email, Phone & Manila HQ", url: "https://mendoza.dev/contact", snippet: "Direct contact channels: mendozajamesemmanuel@gmail.com, 0992 543 3570, Tondo, Manila.", category: "profile" },
    { id: "diagnostics", title: "Portfolio OS Diagnostics & Telemetry — Live Kernel Telemetry", url: "os://diagnostics", snippet: "Real-time performance diagnostics measuring compositor framerates, memory allocation, and WebSocket ping.", category: "system" }
  ];

  let results = searchItems;
  if (category && category !== "all") {
    results = results.filter((item) => item.category === category);
  }
  if (query) {
    results = results.filter((item) => item.title.toLowerCase().includes(query) || item.snippet.toLowerCase().includes(query));
  }

  res.json({
    ok: true,
    query,
    category,
    total: results.length,
    results
  });
});

app.get("/api/browser/themes", (req, res) => {
  res.json({
    ok: true,
    themes: [
      { id: "default", name: "Obsidian Slate", accent: "#38bdf8" },
      { id: "cosmos", name: "Deep Cosmos", accent: "#c084fc" },
      { id: "aurora", name: "Sunset Aurora", accent: "#f43f5e" },
      { id: "cyberpunk", name: "Emerald Matrix", accent: "#10b981" },
      { id: "amber", name: "Warm Twilight", accent: "#f59e0b" },
      { id: "glass", name: "Frosted Glass", accent: "#38bdf8" },
      { id: "minimal", name: "Pitch Black", accent: "#e2e8f0" }
    ],
    widgets: {
      shortcuts: true,
      privacyReport: true
    }
  });
});

app.get("/api/system/ping", (req, res) => {
  res.json({ pong: true, time: Date.now() });
});

let cachedBenchmarkResult = null;
let cachedBenchmarkTs = 0;
const BENCHMARK_CACHE_TTL_MS = 5000;

function runCachedBenchmark() {
  const now = Date.now();
  if (cachedBenchmarkResult && now - cachedBenchmarkTs < BENCHMARK_CACHE_TTL_MS) {
    return { ...cachedBenchmarkResult, cached: true };
  }

  const start = performance.now();
  const memBefore = process.memoryUsage().heapUsed;

  let primesCount = 0;
  const limit = 25000;
  for (let i = 2; i <= limit; i++) {
    let isPrime = true;
    for (let j = 2; j * j <= i; j++) {
      if (i % j === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) primesCount++;
  }

  const testPayload = Array.from({ length: 5000 }, (_, idx) => ({
    id: idx,
    hash: Math.random().toString(36).slice(2),
    data: "Portfolio-OS-Core-Telemetry-Payload-Sample",
    val: idx * 1.618
  }));
  const serialized = JSON.stringify(testPayload);
  const parsed = JSON.parse(serialized);

  const memAfter = process.memoryUsage().heapUsed;
  const durationMs = Math.max(0.1, performance.now() - start);
  const throughputMbSec = Math.round(((serialized.length / (1024 * 1024)) / (durationMs / 1000)) * 100) / 100;
  const opsPerSec = Math.round((limit / (durationMs / 1000)) * 10);

  let rating = "A+ (Ultra Fast)";
  if (durationMs > 120) rating = "A (Fast)";
  else if (durationMs > 300) rating = "B (Moderate)";

  const result = {
    ok: true,
    timestamp: now,
    cached: false,
    durationMs: Math.round(durationMs * 100) / 100,
    metrics: {
      primesCalculated: primesCount,
      opsPerSec,
      jsonThroughputMbSec: throughputMbSec,
      payloadItemsProcessed: parsed.length,
      memoryDeltaKb: Math.round((memAfter - memBefore) / 1024),
      rating
    },
    system: {
      arch: os.arch(),
      platform: os.platform(),
      cpus: os.cpus().length,
      model: os.cpus()[0]?.model || "Multi-core Host",
      nodeVersion: process.version
    }
  };

  cachedBenchmarkResult = result;
  cachedBenchmarkTs = now;
  logSystem("info", "Benchmark", `Benchmark completed in ${result.durationMs}ms (${rating})`);
  return result;
}

app.post("/api/system/benchmark", benchmarkLimiter, (req, res) => {
  res.json(runCachedBenchmark());
});

app.get("/api/system/benchmark", (req, res) => {
  res.json({
    ok: true,
    description: "Portfolio OS Kernel Stress Benchmark API",
    method: "POST to trigger a live benchmark test",
    capabilities: ["cpu-primes", "json-throughput", "memory-delta", "event-loop-latency"]
  });
});

function getCpuSnapshot() {
  const cpus = os.cpus();
  let idleMs = 0;
  let totalMs = 0;
  for (const cpu of cpus) {
    for (const type in cpu.times) {
      totalMs += cpu.times[type];
    }
    idleMs += cpu.times.idle;
  }
  return { idle: idleMs / cpus.length, total: totalMs / cpus.length };
}

let lastCpuSnapshot = getCpuSnapshot();
let currentRealCpuPercent = 0;
const realMetricsHistory = [];
const MAX_METRIC_HISTORY = 20;

function sampleRealMetrics() {
  const currentSnapshot = getCpuSnapshot();
  const idleDiff = currentSnapshot.idle - lastCpuSnapshot.idle;
  const totalDiff = currentSnapshot.total - lastCpuSnapshot.total;
  lastCpuSnapshot = currentSnapshot;

  if (totalDiff > 0) {
    currentRealCpuPercent = Math.min(100, Math.max(0, Math.round((1 - idleDiff / totalDiff) * 100)));
  }

  const mem = process.memoryUsage();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const systemPercent = Math.round(((totalMem - freeMem) / totalMem) * 100);

  const sample = {
    time: Date.now(),
    cpuPercent: currentRealCpuPercent,
    memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
    systemPercent
  };

  realMetricsHistory.push(sample);
  if (realMetricsHistory.length > MAX_METRIC_HISTORY) {
    realMetricsHistory.shift();
  }
}

sampleRealMetrics();
setInterval(sampleRealMetrics, 2000);

app.get("/api/system/metrics", (req, res) => {
  const mem = process.memoryUsage();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedPercent = Math.round(((totalMem - freeMem) / totalMem) * 100);

  const now = Date.now();
  let history = [...realMetricsHistory];
  if (history.length === 0) {
    sampleRealMetrics();
    history = [...realMetricsHistory];
  }
  while (history.length < 15) {
    const offset = (15 - history.length) * 2000;
    history.unshift({
      time: now - offset,
      cpuPercent: currentRealCpuPercent,
      memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      systemPercent: usedPercent
    });
  }

  res.json({
    timestamp: now,
    current: {
      cpuPercent: currentRealCpuPercent,
      memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      systemPercent: usedPercent,
    },
    history: history.slice(-15)
  });
});

app.get("/api/system/network", (req, res) => {
  const interfaces = os.networkInterfaces();
  const ifaceList = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      ifaceList.push({
        name,
        family: addr.family,
        internal: Boolean(addr.internal),
        type: addr.internal ? "loopback" : "external",
        status: "up",
      });
    }
  }

  const now = Date.now();
  const elapsedSec = Math.max(0.5, (now - lastNetworkSample) / 1000);
  const deltaRx = Math.max(0, cumulativeRxBytes - lastSampleRxBytes);
  const deltaTx = Math.max(0, cumulativeTxBytes - lastSampleTxBytes);
  currentRxKbps = Math.round((deltaRx / 1024 / elapsedSec) * 10) / 10;
  currentTxKbps = Math.round((deltaTx / 1024 / elapsedSec) * 10) / 10;
  lastNetworkSample = now;
  lastSampleRxBytes = cumulativeRxBytes;
  lastSampleTxBytes = cumulativeTxBytes;

  res.json({
    ok: true,
    timestamp: now,
    interfaces: ifaceList,
    primaryInterface: ifaceList.find((i) => !i.internal && i.family === "IPv4") || ifaceList[0] || null,
    traffic: {
      rxKbps: currentRxKbps,
      txKbps: currentTxKbps,
      totalRxMb: Math.round((cumulativeRxBytes / 1024 / 1024) * 100) / 100,
      totalTxMb: Math.round((cumulativeTxBytes / 1024 / 1024) * 100) / 100,
      activeConnections: io.engine.clientsCount || 1,
      protocol: "HTTP/1.1 + WebSocket (Engine.IO v4)",
      latencyMs: 1
    }
  });
});

app.get("/api/system/logs", (req, res) => {
  const { level, module } = req.query;
  let logs = [...systemLogs];
  if (level && level !== "all") {
    logs = logs.filter((l) => (l.level || "").toLowerCase() === String(level).toLowerCase());
  }
  if (module && module !== "all") {
    logs = logs.filter((l) => (l.module || "").toLowerCase() === String(module).toLowerCase());
  }
  res.json(logs);
});

app.post("/api/system/logs/clear", requireAdmin, (req, res) => {
  systemLogs = [];
  const resetLog = {
    id: `log-${Date.now()}-reset`,
    ts: Date.now(),
    level: "info",
    module: "Kernel",
    message: "System event logs buffer cleared by administrator."
  };
  systemLogs.push(resetLog);
  io.emit("system:logs_cleared");
  io.emit("system:log", resetLog);
  res.json({ ok: true, message: "System logs buffer cleared successfully." });
});

const PROCESS_OVERRIDE_TTL_MS = 5 * 60 * 1000;
const KNOWN_VIRTUAL_PIDS = new Set([1000, 1001, 1002, 1003, 1004, 1005, 1006]);
const processOverridesBySession = new Map();

function getSessionProcessOverrides(sessionId) {
  if (!sessionId) return null;
  const map = processOverridesBySession.get(sessionId);
  if (!map) return null;
  const now = Date.now();
  for (const [pid, entry] of map.entries()) {
    if (entry.expiresAt && entry.expiresAt <= now) {
      map.delete(pid);
    }
  }
  if (map.size === 0) {
    processOverridesBySession.delete(sessionId);
    return null;
  }
  return map;
}

function setSessionProcessOverride(sessionId, pid, patch, ttlMs = PROCESS_OVERRIDE_TTL_MS) {
  if (!sessionId || !KNOWN_VIRTUAL_PIDS.has(pid)) return;
  let map = processOverridesBySession.get(sessionId);
  if (!map) {
    if (processOverridesBySession.size >= 1000) {
      const oldestKey = processOverridesBySession.keys().next().value;
      if (oldestKey) processOverridesBySession.delete(oldestKey);
    }
    map = new Map();
    processOverridesBySession.set(sessionId, map);
  }
  map.set(pid, { ...patch, expiresAt: Date.now() + ttlMs });
}

function getProcessList(sessionId = "") {
  const mem = process.memoryUsage();
  const rssMb = Math.round((mem.rss / 1024 / 1024) * 10) / 10;
  const heapUsedMb = Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10;
  const heapFreeMb = Math.max(0.5, Math.round(((mem.heapTotal - mem.heapUsed) / 1024 / 1024) * 10) / 10);
  const coreCount = os.cpus().length;

  const baseProcesses = [
    {
      pid: 1000,
      name: "portfolio-runtime",
      user: "runtime",
      cpu: currentRealCpuPercent,
      memoryMb: rssMb,
      threads: coreCount,
      status: "running",
      description: "Virtual Node.js Runtime & Application Server"
    },
    {
      pid: 1001,
      name: "socket.io-engine",
      user: "system",
      cpu: Math.min(currentRealCpuPercent, 0.4),
      memoryMb: Math.max(1, Math.round(heapUsedMb * 0.3 * 10) / 10),
      threads: 2,
      status: "running",
      description: `Active WebSocket Engine (${io.engine.clientsCount || 1} clients connected)`
    },
    {
      pid: 1002,
      name: "express-dispatcher",
      user: "system",
      cpu: Math.min(currentRealCpuPercent, 0.6),
      memoryMb: Math.max(1, Math.round(heapUsedMb * 0.4 * 10) / 10),
      threads: 2,
      status: "running",
      description: "HTTP REST API Dispatcher & Static File Server"
    },
    {
      pid: 1003,
      name: "event-loop-scheduler",
      user: "system",
      cpu: Math.min(currentRealCpuPercent, 0.2),
      memoryMb: Math.max(1, Math.round(heapUsedMb * 0.2 * 10) / 10),
      threads: 1,
      status: "running",
      description: "libuv Event Loop & Microtask Scheduler"
    },
    {
      pid: 1004,
      name: "v8-gc-manager",
      user: "system",
      cpu: 0.1,
      memoryMb: heapFreeMb,
      threads: 4,
      status: "running",
      description: "V8 Heap Manager & Memory Compactor"
    },
    {
      pid: 1005,
      name: "browser-renderer-engine",
      user: "system",
      cpu: 0.2,
      memoryMb: Math.max(8, Math.round(heapUsedMb * 0.25 * 10) / 10),
      threads: 4,
      status: "running",
      description: "Unified Blink/WebKit Virtual Browser Engine & Predictive Search Indexer"
    },
    {
      pid: 1006,
      name: "compositor-surface-worker",
      user: "system",
      cpu: 0.1,
      memoryMb: Math.max(6, Math.round(heapUsedMb * 0.15 * 10) / 10),
      threads: 2,
      status: "running",
      description: "Window Compositor, Snap Assist & Glassmorphic Surface Shaper"
    }
  ];

  const overrides = getSessionProcessOverrides(sessionId);
  return baseProcesses.map((p) => {
    const override = overrides?.get(p.pid);
    if (override) {
      return { ...p, status: override.status, cpu: override.cpu };
    }
    return p;
  });
}

app.get("/api/system/processes", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  res.json(getProcessList(verified?.sessionId || ""));
});

app.post("/api/system/process/:pid/restart", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const pid = Number(req.params.pid);
  if (!Number.isInteger(pid) || !KNOWN_VIRTUAL_PIDS.has(pid)) {
    return res.status(404).json({ ok: false, error: "Process not found" });
  }
  const sid = verified.sessionId;
  setSessionProcessOverride(sid, pid, { status: "restarting", cpu: 0 }, 5000);
  io.to(`s:${sid}`).emit("system:process_updated", { pid, status: "restarting", cpu: 0 });

  setTimeout(() => {
    const map = processOverridesBySession.get(sid);
    if (map) {
      map.delete(pid);
      if (map.size === 0) processOverridesBySession.delete(sid);
    }
    io.to(`s:${sid}`).emit("system:process_updated", { pid, status: "running" });
  }, 1000);

  res.json({ ok: true, pid });
});

app.post("/api/system/process/:pid/kill", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const pid = Number(req.params.pid);
  if (!Number.isInteger(pid) || !KNOWN_VIRTUAL_PIDS.has(pid)) {
    return res.status(404).json({ ok: false, error: "Process not found" });
  }
  const sid = verified.sessionId;
  setSessionProcessOverride(sid, pid, { status: "stopped", cpu: 0 });
  io.to(`s:${sid}`).emit("system:process_updated", { pid, status: "stopped", cpu: 0 });

  res.json({ ok: true, pid });
});

app.get("/api/system/storage", async (req, res) => {
  try {
    const rootPath = path.parse(process.cwd()).root || process.cwd();
    const stats = await fs.promises.statfs(rootPath);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    const usedBytes = Math.max(0, totalBytes - freeBytes);

    const totalGb = Math.round((totalBytes / (1024 * 1024 * 1024)) * 10) / 10;
    const freeGb = Math.round((freeBytes / (1024 * 1024 * 1024)) * 10) / 10;
    const usedGb = Math.round((usedBytes / (1024 * 1024 * 1024)) * 10) / 10;
    const percentUsed = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;

    res.json({
      storageType: "Primary System Volume",
      mountPoint: "/",
      fileSystemType: process.platform === "win32" ? "NTFS / ReFS" : "APFS / ext4",
      totalGb,
      usedGb,
      freeGb,
      percentUsed,
      blockSize: stats.bsize,
      totalBlocks: stats.blocks,
      freeBlocks: stats.bavail,
      partitions: [
        { name: "Used Disk Space", sizeGb: usedGb, color: "#38bdf8", desc: "Occupied volume sectors" },
        { name: "Available Free Space", sizeGb: freeGb, color: "rgba(255, 255, 255, 0.2)", desc: "Unallocated sector space ready for writes" },
      ]
    });
  } catch (err) {
    console.error("[Storage Telemetry Error]:", err);
    res.status(500).json({ ok: false, error: "Unable to query storage telemetry." });
  }
});

const SEED_NOTES = [
  {
    id: "welcome-note",
    title: "Welcome to Portfolio OS Notes",
    updatedAt: "Cloud Synced",
    pinned: true,
    tag: "guide",
    color: "amber",
    readOnly: true,
    content: `# Welcome to Portfolio OS Notes\n\nThis is your persistent notepad, rich markdown editor, and task scratchpad with real-time cloud sync.\n\n### Key Capabilities\n- [x] **Full Formatting Tools**: Bold, italic, underline, strikethrough, headings & code\n- [x] **Cloud Sync & Backup**: Seamlessly sync across tabs and devices\n- [x] **Document Analytics**: Word count, character count, and reading time\n- [x] **Smart Tagging**: Organize thoughts with #tags\n- [x] **Auto-saved**: Everything you write persists locally and in the cloud`
  },
  {
    id: "tech-stack",
    title: "Portfolio OS Technical Stack",
    updatedAt: "Cloud Synced",
    pinned: false,
    tag: "architecture",
    color: "sky",
    readOnly: true,
    content: `## Portfolio OS Technical Stack\n\n- **Frontend Core**: React 19 + Vite 8.1 + TypeScript\n- **Styling**: Tailwind CSS v4 + Frosted Glassmorphism\n- **Icons**: Gravity UI Icons (@gravity-ui/icons)\n- **Real-Time Backend**: Express 5 & Socket.IO realtime parity\n- **Storage**: Real-time cloud sync engine + localStorage persistence`
  }
];

const sessionNotes = new Map();

const MAX_SESSION_STORES = 500;
const MAX_NOTES_PER_SESSION = 100;
const MAX_NOTE_CONTENT_BYTES = 50 * 1024;
const MAX_SNIPPET_CODE_BYTES = 20 * 1024;
const MAX_FILES_PER_SESSION = 20;
const MAX_FILE_BYTES = 100 * 1024;
const MAX_TOTAL_FILE_BYTES_PER_SESSION = 1024 * 1024;

function enforceBoundedSessionMap(map, key, value) {
  if (!map.has(key) && map.size >= MAX_SESSION_STORES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, value);
}

function sanitizeNotePayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = sanitizePlain(String(raw.id || ""), 64);
  if (!id || !isSafeResourceId(id)) return null;
  const contentStr = typeof raw.content === "string" ? stripControlChars(raw.content) : "";
  if (Buffer.byteLength(contentStr, "utf8") > MAX_NOTE_CONTENT_BYTES) {
    return { error: "Note content exceeds 50 KB limit." };
  }
  return {
    id,
    title: sanitizePlain(String(raw.title || "Untitled Note"), 120) || "Untitled Note",
    content: contentStr,
    tag: sanitizePlain(String(raw.tag || "general"), 32) || "general",
    color: sanitizePlain(String(raw.color || "amber"), 24) || "amber",
    pinned: Boolean(raw.pinned),
    updatedAt:
      typeof raw.updatedAt === "string" || typeof raw.updatedAt === "number"
        ? String(raw.updatedAt).slice(0, 48)
        : new Date().toISOString(),
  };
}

function getNotesForSession(sessionId) {
  const owned = sessionId ? sessionNotes.get(sessionId) : null;
  if (!owned || owned.length === 0) {
    return SEED_NOTES.map((n) => ({ ...n }));
  }
  const merged = new Map();
  for (const seed of SEED_NOTES) merged.set(seed.id, { ...seed });
  for (const note of owned) merged.set(note.id, note);
  return Array.from(merged.values());
}

app.get("/api/notes", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  res.json(getNotesForSession(verified?.sessionId || ""));
});

app.post("/api/notes/sync", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { notes } = req.body || {};
  if (!Array.isArray(notes)) {
    return res.status(400).json({ ok: false, error: "Invalid notes payload" });
  }
  if (notes.length > MAX_NOTES_PER_SESSION) {
    return res.status(400).json({ ok: false, error: `Sync payload cannot exceed ${MAX_NOTES_PER_SESSION} notes.` });
  }

  const sid = verified.sessionId;
  const existing = sessionNotes.get(sid) || [];
  const map = new Map();
  existing.forEach((n) => map.set(n.id, n));

  for (const clientNote of notes) {
    const clean = sanitizeNotePayload(clientNote);
    if (clean?.error) {
      return res.status(400).json({ ok: false, error: clean.error });
    }
    if (clean) {
      map.set(clean.id, clean);
    }
  }

  const savedOwned = Array.from(map.values()).slice(0, MAX_NOTES_PER_SESSION);
  enforceBoundedSessionMap(sessionNotes, sid, savedOwned);
  if (isDbConnected && savedOwned.length > 0) {
    NoteModel.bulkWrite(
      savedOwned.map((n) => ({
        updateOne: {
          filter: { sessionId: sid, id: n.id },
          update: { $set: { ...n, sessionId: sid } },
          upsert: true,
        },
      })),
      { ordered: false }
    ).catch((err) => console.error("[DB] Failed to sync notes:", err.message));
  }
  const fullList = getNotesForSession(sid);
  io.to(`s:${sid}`).emit("notes:synced", fullList);
  res.json({ ok: true, notes: fullList });
});

app.post("/api/notes", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const clean = sanitizeNotePayload(req.body);
  if (clean?.error) return res.status(400).json({ ok: false, error: clean.error });
  if (!clean) return res.status(400).json({ ok: false, error: "Invalid note" });

  const sid = verified.sessionId;
  const existing = [...(sessionNotes.get(sid) || [])];
  const idx = existing.findIndex((n) => n.id === clean.id);
  if (idx === -1 && existing.length >= MAX_NOTES_PER_SESSION) {
    return res.status(429).json({ ok: false, error: `Note limit reached (${MAX_NOTES_PER_SESSION} per session).` });
  }
  if (idx !== -1) {
    existing[idx] = clean;
  } else {
    existing.unshift(clean);
  }
  enforceBoundedSessionMap(sessionNotes, sid, existing.slice(0, MAX_NOTES_PER_SESSION));
  if (isDbConnected) {
    NoteModel.updateOne(
      { sessionId: sid, id: clean.id },
      { $set: { ...clean, sessionId: sid } },
      { upsert: true }
    ).catch((err) => console.error("[DB] Failed to save note:", err.message));
  }
  io.to(`s:${sid}`).emit("notes:updated", clean);
  res.json(clean);
});

app.delete("/api/notes/:id", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { id } = req.params;
  if (!isSafeResourceId(id)) {
    return res.status(404).json({ ok: false, error: "Note not found" });
  }
  const sid = verified.sessionId;
  const existing = sessionNotes.get(sid) || [];
  enforceBoundedSessionMap(sessionNotes, sid, existing.filter((n) => n.id !== id));
  if (isDbConnected) {
    NoteModel.deleteOne({ sessionId: sid, id }).catch((err) =>
      console.error("[DB] Failed to delete note:", err.message)
    );
  }
  io.to(`s:${sid}`).emit("notes:deleted", { id });
  res.json({ ok: true, id });
});

const MATH_CONSTANTS = [
  { symbol: "π", name: "Pi", value: 3.141592653589793, category: "Math", desc: "Ratio of circle circumference to diameter" },
  { symbol: "e", name: "Euler's Number", value: 2.718281828459045, category: "Math", desc: "Base of natural logarithm" },
  { symbol: "φ", name: "Golden Ratio", value: 1.618033988749895, category: "Math", desc: "Divine proportion in geometry & art" },
  { symbol: "c", name: "Speed of Light", value: 299792458, unit: "m/s", category: "Physics", desc: "Universal speed of light in vacuum" },
  { symbol: "h", name: "Planck Constant", value: "6.62607015e-34", unit: "J·s", category: "Physics", desc: "Scale of quantum mechanical actions" },
  { symbol: "G", name: "Gravitational Constant", value: "6.67430e-11", unit: "N·m²/kg²", category: "Physics", desc: "Newtonian gravitational constant" },
  { symbol: "kB", name: "Boltzmann Constant", value: "1.380649e-23", unit: "J/K", category: "Physics", desc: "Relates thermal energy to temperature" },
  { symbol: "NA", name: "Avogadro Number", value: "6.02214076e23", unit: "mol⁻¹", category: "Chemistry", desc: "Number of particles per mole" }
];

app.get("/api/calc/constants", (req, res) => {
  res.json(MATH_CONSTANTS);
});

app.get("/api/calc/convert", (req, res) => {
  const { type, from, to, value } = req.query;

  if (!type && !from && !to && (value === undefined || value === "")) {
    return res.json({
      ok: true,
      status: "ready",
      message: "Unit conversion engine active",
      sample: { type: "length", from: "km", to: "m", value: 1, result: 1000 },
      supportedTypes: ["length", "weight", "data", "temp"]
    });
  }

  const num = parseFloat(value !== undefined ? value : "1");
  if (isNaN(num)) return res.status(400).json({ error: "Invalid numeric value" });

  let result = null;
  const lengthToMeters = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 };
  const weightToKg = { kg: 1, g: 0.001, mg: 0.000001, lb: 0.453592, oz: 0.0283495 };
  const dataToBytes = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024, tb: 1024 * 1024 * 1024 * 1024 };

  const f = String(from || "").toLowerCase();
  const t = String(to || "").toLowerCase();
  const convType = String(type || "").toLowerCase();

  if (convType === "length" && lengthToMeters[f] && lengthToMeters[t]) {
    const meters = num * lengthToMeters[f];
    result = meters / lengthToMeters[t];
  } else if (convType === "weight" && weightToKg[f] && weightToKg[t]) {
    const kg = num * weightToKg[f];
    result = kg / weightToKg[t];
  } else if (convType === "data" && dataToBytes[f] && dataToBytes[t]) {
    const bytes = num * dataToBytes[f];
    result = bytes / dataToBytes[t];
  } else if (convType === "temp") {
    if (f === "c" && t === "f") result = (num * 9) / 5 + 32;
    else if (f === "f" && t === "c") result = ((num - 32) * 5) / 9;
    else if (f === "c" && t === "k") result = num + 273.15;
    else if (f === "k" && t === "c") result = num - 273.15;
    else if (f === t) result = num;
  }

  if (result === null) {
    return res.status(400).json({ error: "Unsupported conversion", validTypes: ["length", "weight", "data", "temp"] });
  }
  res.json({ ok: true, type: convType, from: f, to: t, value: num, result: Math.round(result * 1000000) / 1000000 });
});

const sessionSnippets = new Map();

function getSnippetsForSession(sessionId) {
  const owned = sessionId ? sessionSnippets.get(sessionId) || [] : [];
  return [...snippets, ...owned];
}

app.get("/api/snippets", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const { lang, q } = req.query;
  let all = getSnippetsForSession(verified?.sessionId || "");
  if (lang && lang !== "all") {
    all = all.filter((s) => (s.language || "").toLowerCase() === String(lang).toLowerCase());
  }
  if (q) {
    const query = String(q).toLowerCase();
    all = all.filter((s) => (s.title || "").toLowerCase().includes(query) || (s.description && s.description.toLowerCase().includes(query)));
  }
  res.json(all);
});

app.post("/api/snippets", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { title, language, code, description, category } = req.body || {};
  const errors = [];
  const cleanTitle = sanitizePlain(title, 80);
  const cleanLang = String(language || "javascript").trim().toLowerCase();
  const cleanCode = String(code || "").trim();
  const cleanDesc = sanitizePlain(description || "", 300);
  const cleanCategory = sanitizePlain(category || "Custom Snippet", 50);

  if (!cleanTitle || cleanTitle.length < 2) errors.push("Title must be at least 2 characters.");
  if (!cleanCode) errors.push("Code content cannot be empty.");
  if (Buffer.byteLength(cleanCode, "utf8") > MAX_SNIPPET_CODE_BYTES) errors.push("Snippet code cannot exceed 20 KB.");
  const allowedLangs = ["javascript", "typescript", "python", "sql", "markdown", "web", "html", "css"];
  if (!allowedLangs.includes(cleanLang)) errors.push(`Language must be one of: ${allowedLangs.join(", ")}`);

  if (errors.length > 0) {
    return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
  }

  const sid = verified.sessionId;
  const newSnippet = {
    id: `snippet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    language: cleanLang,
    code: cleanCode,
    description: cleanDesc,
    category: cleanCategory,
    isCustom: true,
    createdAt: Date.now()
  };

  const owned = [newSnippet, ...(sessionSnippets.get(sid) || [])].slice(0, 50);
  enforceBoundedSessionMap(sessionSnippets, sid, owned);
  if (isDbConnected) {
    SnippetModel.updateOne(
      { sessionId: sid, id: newSnippet.id },
      { $set: { ...newSnippet, sessionId: sid } },
      { upsert: true }
    ).catch((err) => console.error("[DB] Failed to save snippet:", err.message));
  }
  io.to(`s:${sid}`).emit("snippet:created", newSnippet);
  res.status(201).json({ ok: true, snippet: newSnippet });
});

app.delete("/api/snippets/:id", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { id } = req.params;
  const sid = verified.sessionId;
  const owned = sessionSnippets.get(sid) || [];
  const next = owned.filter((s) => s.id !== id);
  if (next.length === owned.length) {
    return res.status(404).json({ ok: false, error: "Custom snippet not found or cannot delete default templates." });
  }
  enforceBoundedSessionMap(sessionSnippets, sid, next);
  if (isDbConnected) {
    SnippetModel.deleteOne({ sessionId: sid, id }).catch((err) =>
      console.error("[DB] Failed to delete snippet:", err.message)
    );
  }
  io.to(`s:${sid}`).emit("snippet:deleted", { id });
  res.json({ ok: true, id });
});

app.post("/api/snippets/run", strictSubmissionLimiter, (req, res) => {
  const { code } = req.body || {};
  const trimmed = String(code || "").trim();
  if (!trimmed) {
    return res.status(400).json({ error: "No code provided" });
  }
  if (Buffer.byteLength(trimmed, "utf8") > MAX_SNIPPET_CODE_BYTES) {
    return res.status(400).json({ error: "Snippet code cannot exceed 20 KB." });
  }

  const lines = trimmed.split("\n").length;
  const hasLoops = /for\s*\(|while\s*\(|reduce\(|filter\(|map\(/.test(trimmed);
  const hasClasses = /class\s+/.test(trimmed);
  const hasAsync = /async|await|Promise/.test(trimmed);

  res.json({
    ok: true,
    lines,
    metrics: {
      hasLoops,
      hasClasses,
      hasAsync,
      estimatedComplexity: hasLoops ? "O(N)" : "O(1)",
      verified: true
    },
    message: "Snippet parsed and verified successfully."
  });
});

let arcadeLeaderboard = [...initialLeaderboard];

export function sortLeaderboardEntries(entries, gameFilter = "all") {
  const normGame = gameFilter && String(gameFilter).toLowerCase() !== "all"
    ? String(gameFilter).toLowerCase()
    : "all";
  const list = [...entries];
  list.sort((a, b) => {
    const aGame = String(a?.game || "").toLowerCase();
    const bGame = String(b?.game || "").toLowerCase();
    const aScore = Number(a?.score) || 0;
    const bScore = Number(b?.score) || 0;

    if (normGame === "minesweeper") {
      if (aScore !== bScore) return aScore - bScore;
      return (a?.ts || 0) - (b?.ts || 0);
    }
    if (normGame !== "all") {
      if (bScore !== aScore) return bScore - aScore;
      return (a?.ts || 0) - (b?.ts || 0);
    }

    const aIsMines = aGame === "minesweeper";
    const bIsMines = bGame === "minesweeper";
    if (aIsMines !== bIsMines) return aIsMines ? 1 : -1;
    if (aIsMines && bIsMines) {
      if (aScore !== bScore) return aScore - bScore;
      return (a?.ts || 0) - (b?.ts || 0);
    }
    if (bScore !== aScore) return bScore - aScore;
    return (a?.ts || 0) - (b?.ts || 0);
  });
  return list;
}

app.get("/api/games/leaderboard", async (req, res) => {
  const { game, limit = 20 } = req.query;
  const normGame = game && String(game).toLowerCase() !== "all" ? String(game).toLowerCase() : "all";
  const max = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  if (isDbConnected) {
    try {
      const filter = normGame !== "all" ? { game: normGame } : {};
      const dbScores = await GameScoreModel.find(filter).lean();
      const sorted = sortLeaderboardEntries(dbScores || [], normGame);
      return res.json({
        ok: true,
        total: sorted.length,
        game: game || "all",
        leaderboard: sorted.slice(0, max)
      });
    } catch (err) {
      console.error("[Leaderboard DB Query Error]:", err.message);
    }
  }

  let list = [...arcadeLeaderboard];
  if (normGame !== "all") {
    list = list.filter((e) => (e.game || "").toLowerCase() === normGame);
  }
  const sorted = sortLeaderboardEntries(list, normGame);
  res.json({
    ok: true,
    total: sorted.length,
    game: game || "all",
    leaderboard: sorted.slice(0, max)
  });
});

const GAME_ANTI_CHEAT = {
  blockblast: { name: "Block Blast", minElapsedSec: 1, maxRatePerSec: 1200, minScore: 0, maxScore: 1000000 },
  "2048": { name: "2048 Puzzle", minElapsedSec: 1, maxRatePerSec: 1500, minScore: 0, maxScore: 1000000 },
  snake: { name: "Snake Retro", minElapsedSec: 1, maxRatePerSec: 60, minScore: 0, maxScore: 1000000 },
  minesweeper: { name: "Minesweeper Retro", minElapsedSec: 1, maxRatePerSec: null, minScore: 1, maxScore: 9999 }
};

const usedRunIds = new Set();
const MAX_USED_RUN_IDS = 10000;
const claimedLeaderboardPlayers = new Map();

function issueGameRunId(game, sessionId) {
  const payload = Buffer.from(
    JSON.stringify({
      jti: crypto.randomUUID(),
      game,
      sid: sessionId,
      startTs: Date.now()
    }),
    "utf8"
  ).toString("base64url");
  const sig = signSessionPayload(payload);
  return `${payload}.${sig}`;
}

function verifyGameRunId(rawRunId) {
  if (typeof rawRunId !== "string") return null;
  const trimmed = rawRunId.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
  const payloadB64 = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const expectedSig = signSessionPayload(payloadB64);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return null;
  try {
    if (!crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.jti !== "string" || typeof parsed.game !== "string" || typeof parsed.sid !== "string" || !Number.isFinite(parsed.startTs)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

app.post("/api/games/run-start", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const cleanGame = String(req.body?.game || "").trim().toLowerCase();
  if (!GAME_ANTI_CHEAT[cleanGame]) {
    return res.status(400).json({ ok: false, error: "Invalid game. Supported: blockblast, 2048, snake, minesweeper" });
  }
  const runId = issueGameRunId(cleanGame, verified.sessionId);
  res.status(201).json({ ok: true, runId, game: cleanGame, startedAt: Date.now() });
});

app.post("/api/games/leaderboard", leaderboardLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }

  const { game, player, score, details, time, runId } = req.body || {};
  const cleanPlayer = sanitizePlain(player, 25) || "Anonymous Pilot";
  const cleanGame = String(game || "").trim().toLowerCase();
  const numScore = Number(score);
  const cleanDetails = sanitizePlain(details || "", 60);
  const cleanTime = sanitizePlain(time || "", 30) || new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  const cfg = GAME_ANTI_CHEAT[cleanGame];
  if (!cfg) {
    return res.status(400).json({ ok: false, error: "Invalid game. Supported: blockblast, 2048, snake, minesweeper" });
  }

  if (isNaN(numScore) || !Number.isFinite(numScore) || numScore < cfg.minScore || numScore > cfg.maxScore) {
    return res.status(400).json({
      ok: false,
      error: cleanGame === "minesweeper"
        ? "Minesweeper completion time must be between 1 and 9999 seconds."
        : "Invalid score value."
    });
  }

  const run = verifyGameRunId(runId);
  if (!run || run.game !== cleanGame || run.sid !== verified.sessionId) {
    return res.status(400).json({ ok: false, error: "Valid game runId from /api/games/run-start is required." });
  }
  if (usedRunIds.has(run.jti)) {
    return res.status(409).json({ ok: false, error: "This game run has already been submitted." });
  }

  const elapsedSec = (Date.now() - run.startTs) / 1000;
  if (elapsedSec < cfg.minElapsedSec) {
    return res.status(400).json({ ok: false, error: "Run duration too short to be valid." });
  }
  if (cleanGame === "minesweeper") {
    if (elapsedSec + 1 < numScore) {
      return res.status(400).json({ ok: false, error: "Reported completion time does not match run duration." });
    }
  } else if (cfg.maxRatePerSec !== null && numScore > Math.ceil(cfg.maxRatePerSec * Math.max(1, elapsedSec))) {
    return res.status(400).json({ ok: false, error: "Score exceeds plausible rate for run duration." });
  }

  const lowerPlayer = cleanPlayer.toLowerCase();
  const claimedBy = claimedLeaderboardPlayers.get(lowerPlayer);
  if (claimedBy && claimedBy !== verified.sessionId) {
    return res.status(409).json({ ok: false, error: "That player name is already claimed by another session." });
  }
  if (!claimedBy) {
    claimedLeaderboardPlayers.set(lowerPlayer, verified.sessionId);
  }

  if (usedRunIds.size >= MAX_USED_RUN_IDS) {
    const oldest = usedRunIds.values().next().value;
    if (oldest) usedRunIds.delete(oldest);
  }
  usedRunIds.add(run.jti);

  let badge = "🎮 Player";
  if (cleanGame === "minesweeper") {
    if (numScore < 30) badge = "⚡ Lightning Fast";
    else if (numScore < 60) badge = "🏆 Master Defuser";
    else badge = "🥈 Veteran";
  } else if (cleanGame === "blockblast") {
    if (numScore >= 5000) badge = "🏆 Legend";
    else if (numScore >= 3000) badge = "🥈 Master";
    else badge = "🥉 Pro";
  } else if (cleanGame === "2048") {
    if (numScore >= 15000) badge = "🏆 2048 Champion";
    else if (numScore >= 8000) badge = "🥈 Strategist";
    else badge = "🥉 Competitor";
  } else if (cleanGame === "snake") {
    if (numScore >= 300) badge = "🏆 Anaconda";
    else if (numScore >= 150) badge = "🥈 Viper";
    else badge = "🥉 Cobra";
  }

  const existingIdx = arcadeLeaderboard.findIndex(
    (e) => e.game === cleanGame && (e.player || "").toLowerCase() === lowerPlayer
  );

  if (existingIdx !== -1) {
    const existing = arcadeLeaderboard[existingIdx];
    const isMines = cleanGame === "minesweeper";
    const isBetter = isMines ? numScore < existing.score : numScore >= existing.score;

    if (isBetter) {
      existing.score = numScore;
      existing.sessionId = verified.sessionId;
      if (cleanDetails) existing.details = cleanDetails;
      existing.ts = Date.now();
      existing.time = cleanTime;
      existing.badge = badge;
      io.emit("game:score_submitted", existing);
      if (isDbConnected) {
        GameScoreModel.updateOne(
          { id: existing.id },
          { score: numScore, sessionId: verified.sessionId, details: cleanDetails, ts: existing.ts, time: cleanTime, badge }
        ).catch((err) => console.error("[DB] Failed to update game score:", err.message));
      }
      return res.status(200).json({ ok: true, entry: existing, updated: true });
    } else {
      return res.status(200).json({ ok: true, entry: existing, updated: false });
    }
  }

  const newEntry = {
    id: `lb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sessionId: verified.sessionId,
    game: cleanGame,
    gameName: cfg.name,
    player: cleanPlayer,
    score: numScore,
    details: cleanDetails,
    time: cleanTime,
    ts: Date.now(),
    badge
  };

  arcadeLeaderboard.unshift(newEntry);
  if (arcadeLeaderboard.length > 200) arcadeLeaderboard = arcadeLeaderboard.slice(0, 200);

  io.emit("game:score_submitted", newEntry);
  addActivity("game", `${cleanPlayer} scored ${numScore} in ${cfg.name}!`);
  if (isDbConnected) {
    GameScoreModel.create(newEntry).catch((err) => console.error("[DB] Failed to save game score:", err.message));
  }
  res.status(201).json({ ok: true, entry: newEntry });
});

const sessionFiles = new Map();

function getFilesForSession(sessionId) {
  const owned = sessionId ? sessionFiles.get(sessionId) || [] : [];
  return [...owned, ...initialCloudFiles];
}

app.get("/api/files", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const { path: filterPath, search } = req.query;
  let list = getFilesForSession(verified?.sessionId || "");
  if (filterPath && filterPath !== "all") {
    list = list.filter((f) => f.path === filterPath);
  }
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((f) => (f.name || "").toLowerCase().includes(q) || (f.content && f.content.toLowerCase().includes(q)));
  }
  res.json({
    ok: true,
    count: list.length,
    files: list
  });
});

app.get("/api/files/stats", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const list = getFilesForSession(verified?.sessionId || "");
  const totalFiles = list.length;
  const totalBytes = list.reduce((acc, f) => acc + (f.size || (f.content ? f.content.length : 0)), 0);
  const byType = Object.create(null);
  list.forEach((f) => {
    const key = String(f.type || "unknown").slice(0, 32);
    if (!FORBIDDEN_OBJECT_KEYS.has(key)) {
      byType[key] = (byType[key] || 0) + 1;
    }
  });
  res.json({
    ok: true,
    totalFiles,
    totalBytes,
    totalKb: Math.round((totalBytes / 1024) * 10) / 10,
    byType,
    allocatedDriveMb: 50,
    usedPercentage: Math.round((totalBytes / (50 * 1024 * 1024)) * 10000) / 100
  });
});

app.get("/api/files/:id", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const list = getFilesForSession(verified?.sessionId || "");
  const file = list.find((f) => f.id === req.params.id);
  if (!file) return res.status(404).json({ ok: false, error: "File not found" });
  res.json({ ok: true, file });
});

app.post("/api/files", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { id, name, path: filePath, content, type } = req.body || {};
  const cleanName = sanitizePlain(name, 60);
  if (!cleanName) return res.status(400).json({ ok: false, error: "Filename is required" });

  const rawContent = typeof content === "string" ? content : "";
  const contentBytes = Buffer.byteLength(rawContent, "utf8");
  if (contentBytes > MAX_FILE_BYTES) {
    return res.status(400).json({ ok: false, error: "File size cannot exceed 100 KB." });
  }
  const cleanPath = sanitizePlain(filePath || "/", 120) || "/";
  const fileType = String(type || "text").trim().toLowerCase().slice(0, 24);

  const sid = verified.sessionId;
  const fileId = id && isSafeResourceId(String(id)) ? String(id) : `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (initialCloudFiles.some((f) => f.id === fileId && f.readOnly)) {
    return res.status(403).json({ ok: false, error: "System file is read-only and cannot be modified." });
  }

  const owned = [...(sessionFiles.get(sid) || [])];
  const existingIdx = owned.findIndex((f) => f.id === fileId);

  if (existingIdx === -1 && owned.length >= MAX_FILES_PER_SESSION) {
    return res.status(429).json({ ok: false, error: "Session cloud drive file limit reached (20 files)." });
  }

  const totalOtherBytes = owned.reduce(
    (acc, f, idx) => (idx === existingIdx ? acc : acc + (f.size || Buffer.byteLength(f.content || "", "utf8"))),
    0
  );
  if (totalOtherBytes + contentBytes > MAX_TOTAL_FILE_BYTES_PER_SESSION) {
    return res.status(429).json({ ok: false, error: "Session cloud drive quota exceeded (1 MB total)." });
  }

  const fileObj = {
    id: fileId,
    name: cleanName,
    path: cleanPath,
    type: fileType,
    size: contentBytes,
    mimeType: fileType === "markdown" ? "text/markdown" : fileType === "json" ? "application/json" : "text/plain",
    content: rawContent,
    updatedAt: Date.now(),
    readOnly: false
  };

  if (existingIdx !== -1) {
    owned[existingIdx] = fileObj;
  } else {
    owned.unshift(fileObj);
  }
  enforceBoundedSessionMap(sessionFiles, sid, owned);
  if (isDbConnected) {
    CloudFileModel.updateOne(
      { sessionId: sid, id: fileObj.id },
      { $set: { ...fileObj, sessionId: sid } },
      { upsert: true }
    ).catch((err) => console.error("[DB] Failed to save cloud file:", err.message));
  }

  io.to(`s:${sid}`).emit("files:updated", fileObj);
  res.status(201).json({ ok: true, file: fileObj });
});

app.delete("/api/files/:id", strictSubmissionLimiter, (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { id } = req.params;
  if (initialCloudFiles.some((f) => f.id === id && f.readOnly)) {
    return res.status(403).json({ ok: false, error: "System file is read-only and cannot be deleted." });
  }
  const sid = verified.sessionId;
  const owned = sessionFiles.get(sid) || [];
  const existing = owned.find((f) => f.id === id);
  if (!existing) return res.status(404).json({ ok: false, error: "File not found" });

  enforceBoundedSessionMap(sessionFiles, sid, owned.filter((f) => f.id !== id));
  if (isDbConnected) {
    CloudFileModel.deleteOne({ sessionId: sid, id }).catch((err) =>
      console.error("[DB] Failed to delete cloud file:", err.message)
    );
  }
  io.to(`s:${sid}`).emit("files:deleted", { id });
  res.json({ ok: true, id, message: `File ${existing.name} deleted successfully.` });
});

app.get("/api/search", (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const sid = verified?.sessionId || "";
  const q = String(req.query.q || "").trim().toLowerCase();
  if (!q) {
    return res.json({
      ok: true,
      query: "",
      total: 0,
      results: { projects: [], updates: [], guestbook: [], notes: [], snippets: [] }
    });
  }

  const matchedProjects = projects.filter(
    (p) =>
      (p.title || "").toLowerCase().includes(q) ||
      (p.summary || "").toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q) ||
      (Array.isArray(p.stack) && p.stack.some((s) => (s || "").toLowerCase().includes(q)))
  ).slice(0, 6);

  const matchedUpdates = liveUpdates.filter(
    (u) =>
      (u.title || "").toLowerCase().includes(q) ||
      (u.body || "").toLowerCase().includes(q) ||
      (u.category || u.tag || "").toLowerCase().includes(q) ||
      (u.branch || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const matchedGuestbook = guestbookEntries.filter(
    (g) =>
      (g.name || "").toLowerCase().includes(q) ||
      (g.message || "").toLowerCase().includes(q) ||
      (g.role || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const matchedNotes = getNotesForSession(sid).filter(
    (n) =>
      (n.title || "").toLowerCase().includes(q) ||
      (n.content || "").toLowerCase().includes(q) ||
      (n.tag || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const allSnippets = getSnippetsForSession(sid);
  const matchedSnippets = allSnippets.filter(
    (s) =>
      (s.title || "").toLowerCase().includes(q) ||
      (s.description || "").toLowerCase().includes(q) ||
      (s.language || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const matchedFiles = getFilesForSession(sid).filter(
    (f) =>
      (f.name || "").toLowerCase().includes(q) ||
      (f.content || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const matchedLeaderboard = arcadeLeaderboard.filter(
    (l) =>
      (l.gameName || l.game || "").toLowerCase().includes(q) ||
      (l.player || "").toLowerCase().includes(q) ||
      (l.badge || "").toLowerCase().includes(q)
  ).slice(0, 6);

  const total =
    matchedProjects.length +
    matchedUpdates.length +
    matchedGuestbook.length +
    matchedNotes.length +
    matchedSnippets.length +
    matchedFiles.length +
    matchedLeaderboard.length;

  res.json({
    ok: true,
    query: q,
    total,
    results: {
      projects: matchedProjects,
      updates: matchedUpdates,
      guestbook: matchedGuestbook,
      notes: matchedNotes,
      snippets: matchedSnippets,
      files: matchedFiles,
      leaderboard: matchedLeaderboard
    }
  });
});

app.get("/api/github/stats", (req, res) => {
  res.json({
    username: "bronmendoza",
    profileUrl: "https://github.com",
    publicRepos: 28,
    totalStars: 142,
    followers: 68,
    contributionsThisYear: 1842,
    currentStreakDays: 42,
    topLanguages: [
      { name: "TypeScript", percentage: 46, color: "#3178c6" },
      { name: "JavaScript", percentage: 28, color: "#f7df1e" },
      { name: "PHP", percentage: 14, color: "#777bb4" },
      { name: "Python", percentage: 12, color: "#3776ab" }
    ],
    recentCommits: [
      { repo: "portfolio-os", message: "feat: add Code Playground & Retro Arcade game", time: "2 hours ago" },
      { repo: "sandrealee-salon", message: "perf: optimize booking slots cache", time: "1 day ago" },
      { repo: "straive-ims", message: "feat: barcode scanner scanner dispatch", time: "3 days ago" }
    ]
  });
});

const weatherCache = new Map();
const MAX_WEATHER_CACHE = 200;
app.get("/api/weather", async (req, res) => {
  const rawLat = Number(req.query.lat);
  const rawLon = Number(req.query.lon);
  const lat = Number.isFinite(rawLat) ? Math.max(-90, Math.min(90, rawLat)) : 14.5995;
  const lon = Number.isFinite(rawLon) ? Math.max(-180, Math.min(180, rawLon)) : 120.9842;
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.ts < 600000) {
    return res.json(cached.data);
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`;
    const r = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (r.ok) {
      const data = await r.json();
      if (data && data.current && data.hourly) {
        if (weatherCache.size >= MAX_WEATHER_CACHE) {
          const oldestKey = weatherCache.keys().next().value;
          if (oldestKey) weatherCache.delete(oldestKey);
        }
        weatherCache.set(key, { ts: Date.now(), data });
        return res.json(data);
      }
    }
  } catch (e) {
    clearTimeout(timeoutId);
  }

  const now = new Date();
  const mockTimes = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(now.getTime() + i * 3600000);
    return d.toISOString();
  });
  res.json({
    current: { temperature_2m: 31.5, apparent_temperature: 35.0, weather_code: 2, relative_humidity_2m: 65, wind_speed_10m: 10 },
    hourly: {
      time: mockTimes,
      temperature_2m: [31, 31, 30, 29, 28, 27, 27, 26, 26, 28, 30, 32, 33, 33, 32, 31, 30, 29, 28, 28, 27, 27, 26, 26],
      weather_code: [2, 2, 2, 1, 1, 0, 0, 1, 1, 2, 2, 2, 1, 1, 2, 2, 1, 1, 2, 1, 1, 0, 0, 1]
    },
    daily: { temperature_2m_max: [33], temperature_2m_min: [26] },
    fallback: true
  });
});

let totalVisitorSessions = 1;
app.get("/api/analytics", (req, res) => {
  const mem = process.memoryUsage();
  let totalProjectStars = 0;
  for (const v of projectLikes.values()) totalProjectStars += Number(v) || 0;
  res.json({
    ok: true,
    totalVisits: totalVisitorSessions,
    activeConnections: io.engine.clientsCount || 1,
    chatMessagesCount: chatHistory.length,
    guestbookEntriesCount: guestbookEntries.length,
    totalProjectStars,
    serverUptime: Math.floor(process.uptime()),
    heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    timestamp: Date.now()
  });
});

let guestbookEntries = [...initialGuestbook];

app.get("/api/guestbook", (req, res) => {
  const { search, role, sort } = req.query;
  let list = [...guestbookEntries];

  if (search) {
    const q = String(search).toLowerCase().trim();
    list = list.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q) ||
        (e.location && e.location.toLowerCase().includes(q))
    );
  }

  if (role && role !== "all") {
    list = list.filter((e) => (e.role || "Visitor").toLowerCase() === String(role).toLowerCase());
  }

  if (sort === "popular") {
    list.sort((a, b) => (b.reactions || 0) - (a.reactions || 0));
  } else if (sort === "oldest") {
    list.sort((a, b) => a.ts - b.ts);
  } else {
    list.sort((a, b) => b.ts - a.ts);
  }

  res.json(list);
});

app.get("/api/guestbook/stats", (req, res) => {
  const totalSignatures = guestbookEntries.length;
  const totalReactions = guestbookEntries.reduce((sum, e) => sum + (e.reactions || 0), 0);
  const rolesCount = {};
  for (const e of guestbookEntries) {
    const r = e.role || "Visitor";
    rolesCount[r] = (rolesCount[r] || 0) + 1;
  }
  res.json({
    ok: true,
    totalSignatures,
    totalReactions,
    rolesCount,
    latestSignedAt: guestbookEntries[0]?.ts || null
  });
});

app.post("/api/guestbook", strictSubmissionLimiter, (req, res) => {
  const { name, role, avatar, message, link, location } = req.body || {};
  const errors = [];

  const cleanName = sanitizeText(name, 40);
  const cleanRole = sanitizePlain(role || "Visitor", 30);
  const cleanAvatar = sanitizeSafeAvatar(avatar);
  const cleanMsg = sanitizeText(message, 500);
  const cleanLink = sanitizeSafeUrl(link || "", 200);
  const cleanLocation = sanitizeText(location || "", 80);

  if (!cleanName || cleanName.length < 2) {
    errors.push("Name must be between 2 and 40 characters.");
  }
  if (!cleanMsg || cleanMsg.length < 3) {
    errors.push("Message must be between 3 and 500 characters.");
  }

  if (errors.length > 0) {
    return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
  }

  const verified = getVerifiedSessionFromReq(req);
  const newEntry = {
    id: `gb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sessionId: verified?.sessionId || "",
    name: cleanName,
    role: cleanRole,
    avatar: cleanAvatar,
    message: cleanMsg,
    link: cleanLink || undefined,
    location: cleanLocation || undefined,
    ts: Date.now(),
    reactions: 0
  };

  guestbookEntries.unshift(newEntry);
  if (guestbookEntries.length > 100) {
    guestbookEntries = guestbookEntries.slice(0, 100);
  }

  io.emit("guestbook:entry", newEntry);
  addActivity("guestbook", `${cleanName} (${cleanRole}) left a message in Guestbook`);
  if (isDbConnected) {
    GuestbookModel.create(newEntry).catch((err) => console.error("[DB] Failed to save guestbook entry:", err.message));
  }
  res.status(201).json(newEntry);
});

const guestbookReactionVoters = new Map();

app.post("/api/guestbook/:id/react", strictSubmissionLimiter, (req, res) => {
  const { id } = req.params;
  const verified = getVerifiedSessionFromReq(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const { action } = req.body || {};
  const entry = guestbookEntries.find((e) => e.id === id);
  if (!entry) return res.status(404).json({ error: "Entry not found" });

  let voters = guestbookReactionVoters.get(id);
  if (!voters) {
    voters = new Set();
    guestbookReactionVoters.set(id, voters);
  }

  const hadReacted = voters.has(verified.sessionId);
  if (action === "unlike" || action === "remove") {
    if (!hadReacted) {
      return res.json({ id, reactions: entry.reactions || 0, reacted: false });
    }
    voters.delete(verified.sessionId);
    entry.reactions = Math.max(0, (entry.reactions || 0) - 1);
  } else {
    if (hadReacted) {
      return res.json({ id, reactions: entry.reactions || 0, reacted: true });
    }
    voters.add(verified.sessionId);
    entry.reactions = (entry.reactions || 0) + 1;
  }

  io.emit("guestbook:reacted", { id, reactions: entry.reactions });
  if (isDbConnected) {
    GuestbookModel.updateOne({ id }, { reactions: entry.reactions }).catch((err) => console.error("[DB] Failed to save guestbook reaction:", err.message));
  }
  res.json({ id, reactions: entry.reactions, reacted: voters.has(verified.sessionId) });
});

app.delete("/api/guestbook/:id", (req, res) => {
  const { id } = req.params;
  const verified = getVerifiedSessionFromReq(req);
  const admin = isAdminRequest(req);
  if (!verified && !admin) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  const entry = guestbookEntries.find((e) => e.id === id);
  if (!entry) {
    return res.status(404).json({ ok: false, error: "Entry not found" });
  }
  const isAuthor = Boolean(verified && entry.sessionId && entry.sessionId === verified.sessionId);
  if (!isAuthor && !admin) {
    return res.status(403).json({ ok: false, error: "You can only delete your own guestbook entry." });
  }
  guestbookEntries = guestbookEntries.filter((e) => e.id !== id);
  io.emit("guestbook:deleted", { id });
  addActivity("guestbook", "A signature was removed from Guestbook");
  if (isDbConnected) {
    GuestbookModel.deleteOne({ id }).catch((err) => console.error("[DB] Failed to delete guestbook entry:", err.message));
  }
  res.json({ success: true, id });
});

const DEV_QUOTES = [
  "“Simplicity is prerequisite for reliability.” — Edsger W. Dijkstra",
  "“Make it work, make it right, make it fast.” — Kent Beck",
  "“First, solve the problem. Then, write the code.” — John Johnson",
  "“Any fool can write code that a computer can understand. Good programmers write code that humans can understand.” — Martin Fowler",
  "“Talk is cheap. Show me the code.” — Linus Torvalds"
];

const DEV_JOKES = [
  "There are 10 types of people in the world: those who understand binary, and those who don't.",
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
  "Why do Java programmers have to wear glasses? Because they don't C#.",
  "To understand recursion, you must first understand recursion."
];

app.post("/api/terminal/exec", async (req, res) => {
  const verified = getVerifiedSessionFromReq(req);
  const sid = verified?.sessionId || "";
  const { command } = req.body || {};
  const trimmed = String(command || "").trim();
  const [cmd, ...args] = trimmed.split(/\s+/);
  const lower = (cmd || "").toLowerCase();

  switch (lower) {
    case "sysinfo":
    case "server": {
      const mem = process.memoryUsage();
      const uptime = Math.floor(process.uptime());
      const hours = Math.floor(uptime / 3600);
      const mins = Math.floor((uptime % 3600) / 60);
      const secs = uptime % 60;
      return res.json({
        ok: true,
        output: [
          `Server Host: portfolio-os-node (${os.platform()} ${os.arch()})`,
          `Node Runtime: ${process.version.split(".")[0]}.x`,
          `Process Uptime: ${hours}h ${mins}m ${secs}s`,
          `Heap Memory: ${Math.round(mem.heapUsed / 1024 / 1024)}MB / ${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
          `RSS Memory: ${Math.round(mem.rss / 1024 / 1024)}MB`,
          `Active Socket Clients: ${io.engine.clientsCount}`,
          `System Cores: ${os.cpus().length} @ ${os.cpus()[0]?.speed || 0}MHz`
        ].join("\n")
      });
    }

    case "ping": {
      const host = args[0] || `localhost:${PORT}`;
      return res.json({
        ok: true,
        output: `PING ${host}: 64 bytes from server, seq=1 time=0.42ms, TTL=64 (status 200 OK)`
      });
    }

    case "weather": {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=14.5995&longitude=120.9842&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
        const r = await fetch(url);
        if (r.ok) {
          const w = await r.json();
          const cur = w.current || {};
          const tempC = Math.round(cur.temperature_2m);
          const tempF = Math.round((tempC * 9) / 5 + 32);
          const feelsC = Math.round(cur.apparent_temperature || tempC);
          const humidity = cur.relative_humidity_2m || 68;
          const wind = cur.wind_speed_10m || 11;
          const wCodes = {
            0: "Clear Sky",
            1: "Mainly Clear",
            2: "Partly Cloudy",
            3: "Overcast",
            45: "Fog",
            51: "Light Drizzle",
            61: "Slight Rain",
            63: "Moderate Rain",
            80: "Rain Showers",
            95: "Thunderstorm"
          };
          const cond = wCodes[cur.weather_code] || "Partly Cloudy";
          return res.json({
            ok: true,
            output: [
              `🌤️ Real-Time Weather Report (Manila, Philippines):`,
              `--------------------------------------------------`,
              `• Current Condition:   ${cond}`,
              `• Temperature:         ${tempC}°C (${tempF}°F) · Feels like ${feelsC}°C`,
              `• Relative Humidity:   ${humidity}%`,
              `• Wind Velocity:       ${wind} km/h`,
              `• Weather Data Source: Open-Meteo Global Meteorological API (Live Sync)`,
              `• Measured At:         ${new Date().toLocaleTimeString()}`
            ].join("\n")
          });
        }
      } catch (err) {}
      return res.json({
        ok: true,
        output: [
          `🌤️ Real-Time Weather Report (Manila, Philippines):`,
          `--------------------------------------------------`,
          `• Temperature: 29°C · Real-time meteorological station standby.`
        ].join("\n")
      });
    }

    case "analytics": {
      const mem = process.memoryUsage();
      const uptime = Math.floor(process.uptime());
      const hours = Math.floor(uptime / 3600);
      const mins = Math.floor((uptime % 3600) / 60);
      let totalStars = 0;
      for (const v of projectLikes.values()) totalStars += Number(v) || 0;
      return res.json({
        ok: true,
        output: [
          `📊 Portfolio OS Platform Analytics:`,
          `-------------------------------------------`,
          `Live Online Clients:   ${io.engine.clientsCount}`,
          `Active Server Uptime:  ${hours}h ${mins}m`,
          `Server Memory RSS:     ${Math.round(mem.rss / 1024 / 1024)} MB`,
          `Chat Messages Sent:    ${chatHistory.length}`,
          `Guestbook Signatures:  ${guestbookEntries.length}`,
          `Total Project Stars:   ${totalStars}`,
          `System Status:         100% Operational (Express 5 Active)`
        ].join("\n")
      });
    }

    case "top":
    case "htop": {
      const procs = getProcessList(sid);
      const header = "PID    USER     STATUS      CPU%   MEM(MB)  THREADS  NAME";
      const rows = procs.map((p) =>
        `${String(p.pid).padEnd(6)} ${String(p.user || "system").padEnd(8)} ${String(p.status || "running").padEnd(11)} ${String(p.cpu + "%").padEnd(6)} ${String(p.memoryMb).padEnd(8)} ${String(p.threads).padEnd(8)} ${p.name}`
      );
      return res.json({
        ok: true,
        output: `⚡ Real-Time Process Monitor (System Load: ${os.loadavg()[0].toFixed(2)}):\n${header}\n${"-".repeat(64)}\n${rows.join("\n")}`
      });
    }

    case "kill": {
      if (!checkAdminAccess(req, res)) return;
      const pidToKill = parseInt(args[0], 10);
      if (isNaN(pidToKill)) {
        return res.status(400).json({ ok: false, error: "Usage: kill <pid> (e.g. kill 1006)" });
      }
      const procs = getProcessList(sid);
      const targetProc = procs.find((p) => p.pid === pidToKill);
      if (!targetProc) {
        return res.status(404).json({ ok: false, error: `Process PID ${pidToKill} not found.` });
      }
      if (sid) {
        setSessionProcessOverride(sid, pidToKill, { status: "stopped", cpu: 0 });
        io.to(`s:${sid}`).emit("system:process_updated", { ...targetProc, status: "stopped", cpu: 0 });
      }
      logSystem("warn", "Terminal", `Admin stopped virtual process ${targetProc.name} (PID: ${pidToKill}) via terminal.`);
      return res.json({
        ok: true,
        output: `[SIGTERM] Process ${targetProc.name} (PID ${pidToKill}) terminated successfully.`
      });
    }

    case "find":
    case "search": {
      const term = args.join(" ").toLowerCase().trim();
      if (!term) {
        return res.json({ ok: false, error: "Usage: find <keyword> (e.g. find react, find salon, find audio)" });
      }
      const pMatches = projects.filter((p) => (p.title || "").toLowerCase().includes(term) || (p.summary || "").toLowerCase().includes(term));
      const uMatches = liveUpdates.filter((u) => (u.title || "").toLowerCase().includes(term) || (u.body || "").toLowerCase().includes(term));
      const nMatches = getNotesForSession(sid).filter((n) => (n.title || "").toLowerCase().includes(term) || (n.content || "").toLowerCase().includes(term));

      const lines = [
        `🔍 Search results for '${term}':`,
        `----------------------------------------`,
        `Projects (${pMatches.length}): ${pMatches.map((p) => p.title).join(", ") || "None"}`,
        `Updates  (${uMatches.length}): ${uMatches.map((u) => u.title).join(", ") || "None"}`,
        `Notes    (${nMatches.length}): ${nMatches.map((n) => n.title).join(", ") || "None"}`
      ];
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "netstat": {
      const ifaces = os.networkInterfaces();
      let externalCount = 0;
      let loopbackCount = 0;
      for (const addrs of Object.values(ifaces)) {
        for (const a of addrs || []) {
          if (a.internal) loopbackCount++;
          else externalCount++;
        }
      }
      return res.json({
        ok: true,
        output: [
          `🌐 Network Telemetry & Active Sockets:`,
          `----------------------------------------`,
          `• Active Interfaces:           ${externalCount} external, ${loopbackCount} loopback`,
          `• Connected WebSocket Clients: ${io.engine.clientsCount}`,
          `• Protocol:                    HTTP/1.1 + WebSocket (Engine.IO v4)`,
          `• Cumulative Traffic:          Rx: ${(cumulativeRxBytes / 1024 / 1024).toFixed(2)} MB | Tx: ${(cumulativeTxBytes / 1024 / 1024).toFixed(2)} MB`
        ].join("\n")
      });
    }

    case "clearlogs": {
      if (!checkAdminAccess(req, res)) return;
      systemLogs = [];
      const resetLog = {
        id: `log-${Date.now()}-reset`,
        ts: Date.now(),
        level: "info",
        module: "Terminal",
        message: "System event logs buffer cleared via terminal command."
      };
      systemLogs.push(resetLog);
      io.emit("system:logs_cleared");
      io.emit("system:log", resetLog);
      return res.json({ ok: true, output: "System logs buffer cleared." });
    }

    case "echo": {
      const echoMsg = sanitizeText(args.join(" "), 300);
      return res.json({ ok: true, output: echoMsg || "" });
    }

    case "quote": {
      const q = DEV_QUOTES[Math.floor(Math.random() * DEV_QUOTES.length)];
      return res.json({ ok: true, output: q });
    }

    case "joke": {
      const j = DEV_JOKES[Math.floor(Math.random() * DEV_JOKES.length)];
      return res.json({ ok: true, output: j });
    }

    case "curl": {
      const target = args[0] || "/api/health";
      if (target.includes("health")) {
        return res.json({
          ok: true,
          output: JSON.stringify({
            ok: true,
            service: "Portfolio OS API",
            timestamp: Date.now(),
            uptimeSeconds: Math.floor(process.uptime()),
            realtime: { connectedClients: io.engine.clientsCount }
          }, null, 2)
        });
      }
      if (target.includes("project")) {
        return res.json({
          ok: true,
          output: `HTTP/1.1 200 OK\nContent-Type: application/json\n[ ${projects.length} portfolio projects loaded ]`
        });
      }
      return res.json({
        ok: true,
        output: `HTTP/1.1 200 OK\nFetched resource from ${target}`
      });
    }

    case "logs": {
      const recent = systemLogs.slice(0, 8);
      const lines = recent.map(
        (l) => `[${new Date(l.ts).toLocaleTimeString()}] [${l.level.toUpperCase()}] [${l.module}] ${l.message}`
      );
      return res.json({
        ok: true,
        output: `📜 Recent System Logs:\n----------------------------------------\n${lines.join("\n")}`
      });
    }

    case "processes":
    case "ps": {
      const procs = getProcessList(sid);
      const header = "PID    USER     STATUS      CPU%   MEM(MB)  NAME";
      const rows = procs.map((p) =>
        `${String(p.pid).padEnd(6)} ${String(p.user || "system").padEnd(8)} ${String(p.status || "running").padEnd(11)} ${String(p.cpu + "%").padEnd(6)} ${String(p.memoryMb).padEnd(8)} ${p.name}`
      );
      return res.json({
        ok: true,
        output: `${header}\n${"-".repeat(54)}\n${rows.join("\n")}`
      });
    }

    case "projects": {
      const lines = [
        `🚀 Live Featured Projects (${projects.length} Total):`,
        `==================================================`
      ];
      projects.forEach((p, idx) => {
        const stars = projectLikes.get(p.id) || 0;
        lines.push(`\n[${idx + 1}] ${p.title} (${p.category || "Full-Stack"})`);
        lines.push(`    • Live Stars:   ⭐ ${stars} upvotes`);
        lines.push(`    • Tech Stack:   ${p.stack.join(" · ")}`);
        lines.push(`    • Summary:      ${p.summary}`);
        if (p.links?.live) lines.push(`    • Live URL:     ${p.links.live}`);
      });
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "updates":
    case "prs": {
      const lines = [
        `📢 Live GitHub Pull Requests & System Changelog (${liveUpdates.length} Total):`,
        `=================================================================`
      ];
      liveUpdates.slice(0, 8).forEach((u) => {
        const rx = updateReactions.get(u.id) || { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 };
        const totalRx = rx.total ?? ((rx.heart || 0) + (rx.fire || 0) + (rx.rocket || 0) + (rx.party || 0));
        const refLabel = u.prNumber != null ? `#${u.prNumber}` : `#${u.id || "PR"}`;
        lines.push(`\n${refLabel} [${(u.status || "merged").toUpperCase()}] ${u.title}`);
        lines.push(`    • Priority:   ${u.priority || "Medium"} | Category: ${u.category || u.tag || "Feature"}`);
        lines.push(`    • Author:     @${u.author || "Ememman"} (${u.branch || "dev"})`);
        lines.push(`    • Reactions:  ❤️ ${rx.heart || 0}  🔥 ${rx.fire || 0}  🚀 ${rx.rocket || 0}  🎉 ${rx.party || 0} (${totalRx} total)`);
      });
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "guestbook": {
      const lines = [
        `📖 Live Visitor Guestbook Ledger (${guestbookEntries.length} Signatures):`,
        `=================================================================`
      ];
      guestbookEntries.slice(0, 8).forEach((g, idx) => {
        const timeStr = new Date(g.ts || Date.now()).toLocaleDateString();
        lines.push(`[${idx + 1}] @${g.name || "Anonymous"} (${timeStr}):`);
        lines.push(`    "${g.message}"`);
        if (g.reactions) lines.push(`    • Reactions: ❤️ ${g.reactions}`);
      });
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "notes": {
      const userNotes = getNotesForSession(sid);
      const list = userNotes.map((n) => `• [${n.tag || "general"}] ${n.title} (${n.pinned ? "Pinned" : "Normal"})`);
      return res.json({
        ok: true,
        output: `📝 Cloud Notes Repository (${userNotes.length} notes):\n${list.join("\n")}`
      });
    }

    case "storage":
    case "df": {
      const mem = process.memoryUsage();
      const userFiles = getFilesForSession(sid);
      const userNotes = getNotesForSession(sid);
      const filesBytes = userFiles.reduce((acc, f) => acc + (f.size || 0), 0);
      const notesBytes = userNotes.reduce((acc, n) => acc + JSON.stringify(n).length, 0);
      return res.json({
        ok: true,
        output: [
          `💾 System & Virtual Storage Telemetry (Real-Time):`,
          `--------------------------------------------------`,
          `• V8 Heap Memory:      ${Math.round(mem.heapUsed / 1024 / 1024)} MB / ${Math.round(mem.heapTotal / 1024 / 1024)} MB (${Math.round((mem.heapUsed / mem.heapTotal) * 100)}% Used)`,
          `• Resident Set (RSS):  ${Math.round(mem.rss / 1024 / 1024)} MB`,
          `• Cloud Files Pool:    ${userFiles.length} files (${(filesBytes / 1024).toFixed(1)} KB)`,
          `• Notes Repository:    ${userNotes.length} notes (${(notesBytes / 1024).toFixed(1)} KB)`,
          `• System Logs Buffer:  ${systemLogs.length} audit records`,
          `• Host Storage Free:   ${(os.freemem() / 1024 / 1024 / 1024).toFixed(2)} GB / ${(os.totalmem() / 1024 / 1024 / 1024).toFixed(2)} GB Host RAM`
        ].join("\n")
      });
    }

    case "minesweeper": {
      return res.json({
        ok: true,
        output: [
          "💣 Minesweeper Retro Launched!",
          "----------------------------------------",
          "Goal: Reveal all safe tiles without detonating a mine.",
          "Controls: Left-click/Tap to reveal, Right-click/Flag button to flag, Smiley to reset.",
          "Modes: Beginner (9x9, 10 mines), Intermediate (16x16, 40 mines), Expert (16x30, 99 mines).",
          "Leaderboard: Your fastest defusal time can be recorded on the global leaderboard!"
        ].join("\n")
      });
    }

    case "benchmark": {
      const ip = normalizeClientIp(req.ip || req.socket.remoteAddress || "127.0.0.1");
      const rl = checkRateLimitKey(`ip:bench:/api/system/benchmark:${ip}`, 60000, 6);
      if (!rl.allowed) {
        res.setHeader("Retry-After", rl.retryAfterSeconds);
        return res.status(429).json({ ok: false, error: "Benchmark rate limit reached. Please wait a minute.", retryAfterSeconds: rl.retryAfterSeconds });
      }
      const b = runCachedBenchmark();
      return res.json({
        ok: true,
        output: [
          "⚡ Portfolio OS Kernel Performance Benchmark:",
          "--------------------------------------------------",
          `• Primes Computed:     ${b.metrics.primesCalculated} (Range: 2 - 25,000)`,
          `• Execution Time:      ${b.durationMs} ms${b.cached ? " (cached)" : ""}`,
          `• Computation Rate:    ${b.metrics.opsPerSec.toLocaleString()} Ops/sec`,
          `• Memory Allocated:    ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)} MB`,
          `• Host Architecture:   ${b.system.arch} / ${b.system.platform} (${b.system.cpus} Cores)`,
          `• Benchmark Score:     ${b.metrics.rating}`
        ].join("\n")
      });
    }

    case "leaderboard":
    case "scores": {
      const grouped = Object.create(null);
      arcadeLeaderboard.forEach((entry) => {
        const key = String(entry.gameName || entry.game || "Arcade");
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(entry);
      });
      const lines = ["🏆 Portfolio OS Global Arcade Leaderboard:", "=================================================="];
      for (const [game, entries] of Object.entries(grouped)) {
        lines.push(`\n🎮 ${game}:`);
        lines.push("RANK  PLAYER              SCORE    BADGE / DETAILS");
        lines.push("-".repeat(50));
        entries.slice(0, 3).forEach((e, idx) => {
          const rank = String(`#${idx + 1}`).padEnd(5);
          const player = String(e.player).padEnd(19);
          const score = String(e.score).padEnd(8);
          lines.push(`${rank} ${player} ${score} ${e.badge || e.details}`);
        });
      }
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "files":
    case "ls": {
      const userFiles = getFilesForSession(sid);
      const lines = [
        `📁 Virtual Cloud Drive Files (${userFiles.length} items):`,
        "--------------------------------------------------",
        "PERMS   SIZE      UPDATED      NAME",
        "-".repeat(50)
      ];
      userFiles.forEach((f) => {
        const perm = f.readOnly ? "r-- " : "rw- ";
        const sz = String(`${f.size || 0}B`).padEnd(9);
        const date = new Date(f.updatedAt).toLocaleDateString().padEnd(12);
        lines.push(`${perm}    ${sz} ${date} ${f.name} (${f.path})`);
      });
      return res.json({ ok: true, output: lines.join("\n") });
    }

    case "motd": {
      return res.json({
        ok: true,
        output: [
          "╔══════════════════════════════════════════════════════════════╗",
          "║        Welcome to Portfolio OS — Developer Edition           ║",
          "╚══════════════════════════════════════════════════════════════╝",
          `• System Status:       Online & Healthy (${io.engine.clientsCount} connected clients)`,
          `• Active Applications: 17 Built-in Desktop Modules`,
          `• Latest Update:       Arcade Leaderboard & Cloud Virtual Drive`,
          `• Developer Tip:       Press ⌘K or Ctrl+K anywhere to open Spotlight Search!`
        ].join("\n")
      });
    }

    case "calc": {
      const expr = args.join(" ").trim();
      if (!expr) return res.json({ ok: false, error: "Usage: calc <expression> (e.g. calc (14 * 5) + 2^3)" });
      try {
        const evaluated = evaluateMathExpression(expr);
        return res.json({ ok: true, output: `${expr} = ${evaluated}` });
      } catch (err) {
        return res.status(400).json({ ok: false, error: err?.message || "Invalid math expression." });
      }
    }

    case "uptime": {
      const uptime = Math.floor(process.uptime());
      const hours = Math.floor(uptime / 3600);
      const mins = Math.floor((uptime % 3600) / 60);
      const secs = uptime % 60;
      return res.json({
        ok: true,
        output: `up ${hours}h ${mins}m ${secs}s, load average: ${os.loadavg().map((l) => l.toFixed(2)).join(", ")}`
      });
    }

    default:
      return res.status(400).json({
        ok: false,
        error: `Unknown server command: '${lower}'. Try 'sysinfo', 'ping', 'weather', 'analytics', 'benchmark', 'leaderboard', 'files', 'minesweeper', 'motd', 'calc', 'uptime', 'top', 'kill <pid>', 'search <query>', 'netstat', 'clearlogs', 'logs', 'ps', 'storage', 'notes', 'quote', 'joke', or 'curl'.`
      });
  }
});

app.get(["/api", "/api/spec"], (req, res) => {
  res.json({
    ok: true,
    service: "Portfolio OS Hypermedia API Gateway",
    version: "3.2.0-lts",
    environment: process.env.NODE_ENV || "development",
    timestamp: Date.now(),
    docs: "/docs",
    openapi: "/api/openapi.json",
    documentation: "https://github.com/portfolio-os",
    endpoints: [
      { path: "/api/health", method: "GET", description: "Health check, uptime and real-time socket client tally" },
      { path: "/api/system/info", method: "GET", description: "Hardware telemetry, host architecture, memory & CPU statistics" },
      { path: "/api/system/diagnostics", method: "GET", description: "Kernel 3.2.0-LTS diagnostics, compositor FPS, and live telemetry" },
      { path: "/api/browser/search", method: "GET", description: "Predictive search index query with category filtering" },
      { path: "/api/browser/themes", method: "GET", description: "Available multi-tone browser background themes and configuration" },
      { path: "/api/system/metrics", method: "GET", description: "Historical telemetry series for live performance graphing" },
      { path: "/api/system/network", method: "GET", description: "Network interfaces, simulated throughput, active connections" },
      { path: "/api/system/benchmark", method: "POST", description: "Run server-side compute, prime calculation & JSON serialization benchmark" },
      { path: "/api/system/processes", method: "GET", description: "Active virtual processes with live CPU/RAM telemetry" },
      { path: "/api/system/process/:pid/restart", method: "POST", description: "Restart a running virtual system process" },
      { path: "/api/system/process/:pid/kill", method: "POST", description: "Terminate a virtual system process" },
      { path: "/api/system/logs", method: "GET", description: "Kernel and service logs with module/level filtering" },
      { path: "/api/system/storage", method: "GET", description: "Virtual partition storage allocations and usage" },
      { path: "/api/games/leaderboard", method: "GET, POST", description: "Global arcade high scores for Block Blast, 2048, Snake, Minesweeper" },
      { path: "/api/files", method: "GET, POST, DELETE", description: "Cloud virtual file system CRUD and storage management" },
      { path: "/api/files/stats", method: "GET", description: "Cloud storage telemetry and file distribution metrics" },
      { path: "/api/projects", method: "GET", description: "Showcase portfolio projects with tech stacks and live URLs" },
      { path: "/api/projects/likes", method: "GET", description: "Project star counts across all portfolio projects" },
      { path: "/api/projects/:id/like", method: "POST", description: "Star a project with real-time broadcast" },
      { path: "/api/projects/:id/feedback", method: "GET, POST", description: "User reviews and ratings for portfolio projects" },
      { path: "/api/updates", method: "GET, POST", description: "Changelog and feature updates feed with reactions" },
      { path: "/api/notes", method: "GET, POST", description: "Markdown notes repository with real-time cloud sync" },
      { path: "/api/notes/sync", method: "POST", description: "Two-way client-server markdown notes synchronizer" },
      { path: "/api/guestbook", method: "GET, POST, DELETE", description: "Visitor ledger signatures, avatars, reactions" },
      { path: "/api/snippets", method: "GET, POST, DELETE", description: "Code playground snippets and templates" },
      { path: "/api/snippets/run", method: "POST", description: "AST parsing, complexity verification and execution validator" },
      { path: "/api/music/search", method: "GET", description: "Search songs via iTunes Music Store API with 30s audio previews" },
      { path: "/api/music/youtube-search", method: "GET", description: "Full music video search powered by YouTube API proxy" },
      { path: "/api/chat/users", method: "GET", description: "Current online visitors in the chatroom" },
      { path: "/api/chat/export", method: "GET", description: "Export complete chatroom transcript JSON" },
      { path: "/api/calc/constants", method: "GET", description: "Mathematical, physical, and chemical constants" },
      { path: "/api/calc/convert", method: "GET", description: "Unit conversions (length, weight, temperature, digital storage)" },
      { path: "/api/weather", method: "GET", description: "Real-time weather proxy with hourly and daily forecast" },
      { path: "/api/terminal/exec", method: "POST", description: "UNIX shell command execution hub" },
      { path: "/api/contact", method: "POST", description: "Contact inquiry submission gateway with email validation" }
    ]
  });
});

const MATH_PARSER_CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
};

const MATH_PARSER_FUNCTIONS = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  ceil: Math.ceil,
  floor: Math.floor,
  round: Math.round,
  log: Math.log,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
};

export function evaluateMathExpression(rawExpr) {
  if (typeof rawExpr !== "string") throw new Error("Expression must be a string.");
  const src = rawExpr.trim();
  if (!src || src.length > 120) {
    throw new Error("Expression must be between 1 and 120 characters.");
  }

  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < src.length && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      let numStr = "";
      let dotCount = 0;
      while (i < src.length && ((src[i] >= "0" && src[i] <= "9") || src[i] === ".")) {
        if (src[i] === ".") {
          dotCount++;
          if (dotCount > 1) throw new Error("Invalid numeric literal.");
        }
        numStr += src[i++];
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error("Invalid numeric literal.");
      tokens.push({ type: "number", value });
      continue;
    }
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) {
      let ident = "";
      while (i < src.length && ((src[i] >= "a" && src[i] <= "z") || (src[i] >= "A" && src[i] <= "Z"))) {
        ident += src[i++];
      }
      const lower = ident.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(MATH_PARSER_FUNCTIONS, lower)) {
        tokens.push({ type: "func", value: lower });
      } else if (Object.prototype.hasOwnProperty.call(MATH_PARSER_CONSTANTS, lower)) {
        tokens.push({ type: "number", value: MATH_PARSER_CONSTANTS[lower] });
      } else {
        throw new Error(`Unsupported identifier: ${ident}`);
      }
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }

  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/" || peek().value === "%")) {
      const op = consume().value;
      const right = parseUnary();
      if ((op === "/" || op === "%") && right === 0) {
        throw new Error("Division by zero.");
      }
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek()?.type === "op" && peek().value === "^") {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression.");
    if (tok.type === "number") {
      consume();
      return tok.value;
    }
    if (tok.type === "func") {
      const fnName = consume().value;
      if (peek()?.type !== "lparen") {
        throw new Error(`Expected '(' after function ${fnName}.`);
      }
      consume();
      depth++;
      if (depth > 32) throw new Error("Expression nesting too deep.");
      const arg = parseExpr();
      depth--;
      if (peek()?.type !== "rparen") {
        throw new Error("Missing closing parenthesis.");
      }
      consume();
      return MATH_PARSER_FUNCTIONS[fnName](arg);
    }
    if (tok.type === "lparen") {
      consume();
      depth++;
      if (depth > 32) throw new Error("Expression nesting too deep.");
      const val = parseExpr();
      depth--;
      if (peek()?.type !== "rparen") {
        throw new Error("Missing closing parenthesis.");
      }
      consume();
      return val;
    }
    throw new Error("Invalid math expression.");
  }

  const result = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(result)) {
    throw new Error("Invalid math expression.");
  }
  return Math.round(result * 1e12) / 1e12;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function fetchWithRetry(url, options = {}, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetch(url, options);
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

const MUSIC_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_ITUNES_CACHE = 200;
const MAX_YOUTUBE_CACHE = 150;
const itunesCache = new Map();
const youtubeCache = new Map();
const MAX_YOUTUBE_DAILY_CALLS = 90;
let ytDailyDay = new Date().toISOString().slice(0, 10);
let ytDailyCalls = 0;

function getLruCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > MUSIC_CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.data;
}

function setLruCache(cache, maxSize, key, data) {
  if (cache.has(key)) cache.delete(key);
  else if (cache.size >= maxSize) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { ts: Date.now(), data });
}

app.get("/api/music/search", async (req, res) => {
  const q = stripControlChars(String(req.query.q || "")).trim().slice(0, 80);
  if (!q) return res.json({ results: [] });

  const cacheKey = q.toLowerCase();
  const cached = getLruCache(itunesCache, cacheKey);
  if (cached) {
    return res.json({ results: cached, cached: true });
  }

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const r = await fetchWithRetry(url, {
      signal: controller.signal,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" }
    });
    clearTimeout(timeoutId);
    if (!r.ok) throw new Error(`iTunes API responded ${r.status}`);
    const data = await r.json();
    const results = (data.results || [])
      .filter((t) => t.previewUrl)
      .map((t) => ({
        id: String(t.trackId),
        title: t.trackName,
        artist: t.artistName,
        album: t.collectionName,
        cover: t.artworkUrl100?.replace("100x100", "300x300"),
        previewUrl: t.previewUrl,
        durationMs: t.trackTimeMillis,
        genre: t.primaryGenreName,
        storeUrl: t.trackViewUrl
      }));
    setLruCache(itunesCache, MAX_ITUNES_CACHE, cacheKey, results);
    res.json({ results });
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err.name === "AbortError";
    const cause = err.cause ? ` — cause: ${err.cause.code || err.cause.message || err.cause}` : "";
    console.error(`Music search failed: ${isTimeout ? "request timed out" : err.message}${cause}`);
    res.status(502).json({
      results: [],
      error: isTimeout
        ? "Search timed out — the network this server is running on may be slow or blocking outbound requests."
        : "Couldn't reach itunes.apple.com from this server."
    });
  }
});

app.get("/api/music/youtube-search", youtubeLimiter, async (req, res) => {
  const q = stripControlChars(String(req.query.q || "")).trim().slice(0, 80);
  if (!q) return res.json({ results: [], configured: !!process.env.YOUTUBE_API_KEY });

  if (!process.env.YOUTUBE_API_KEY) {
    return res.json({ results: [], configured: false });
  }

  const cacheKey = q.toLowerCase();
  const cached = getLruCache(youtubeCache, cacheKey);
  if (cached) {
    return res.json({ results: cached, configured: true, cached: true });
  }

  const today = new Date().toISOString().slice(0, 10);
  if (today !== ytDailyDay) {
    ytDailyDay = today;
    ytDailyCalls = 0;
  }
  if (ytDailyCalls >= MAX_YOUTUBE_DAILY_CALLS) {
    return res.json({ results: [], configured: true, quotaExceeded: true });
  }
  ytDailyCalls++;

  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=8&q=${encodeURIComponent(q)}&key=${process.env.YOUTUBE_API_KEY}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const r = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    const data = await r.json();
    if (!r.ok) throw new Error(data.error?.message || `YouTube API responded ${r.status}`);
    const results = (data.items || [])
      .filter((v) => v.id?.videoId)
      .map((v) => ({
        id: v.id.videoId,
        title: v.snippet.title,
        channel: v.snippet.channelTitle,
        thumbnail: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url
      }));
    setLruCache(youtubeCache, MAX_YOUTUBE_CACHE, cacheKey, results);
    res.json({ results, configured: true });
  } catch (err) {
    clearTimeout(timeoutId);
    const cause = err.cause ? ` — cause: ${err.cause.code || err.cause.message || err.cause}` : "";
    console.error(`YouTube search failed: ${err.message}${cause}`);
    res.status(502).json({ results: [], configured: true, error: "YouTube search request failed." });
  }
});

const ADJECTIVES = ["Swift", "Quiet", "Amber", "Cosmic", "Lucky", "Nimble", "Gentle", "Bright", "Wandering", "Velvet"];
const ANIMALS = ["Falcon", "Otter", "Lynx", "Comet", "Heron", "Fox", "Whale", "Sparrow", "Marlin", "Wren"];
const nano = customAlphabet("0123456789", 3);
const randomName = () =>
  `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]}${ANIMALS[Math.floor(Math.random() * ANIMALS.length)]}${nano()}`;

const MAX_HISTORY = 100;
let chatHistory = [];
let pinnedChatMessages = [];
const connectedUsers = new Map();
const socketFloodTracker = new Map();
const knownSessions = new Map();
const SESSION_TTL = 60 * 60 * 1000;

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [id, session] of knownSessions.entries()) {
    if (now - session.lastActive > SESSION_TTL) {
      knownSessions.delete(id);
    }
  }
}

function getRealOnlineCount() {
  const uniqueSessions = new Set();
  for (const u of connectedUsers.values()) {
    if (u.sessionId) uniqueSessions.add(u.sessionId);
  }
  const socketCount = io?.engine?.clientsCount || io?.sockets?.sockets?.size || connectedUsers.size;
  return Math.max(uniqueSessions.size, socketCount, 1);
}

function getUserList() {
  const seen = new Set();
  const list = [];
  for (const u of connectedUsers.values()) {
    const key = u.sessionId || u.name;
    if (!seen.has(key)) {
      seen.add(key);
      list.push({ name: u.name, sessionId: u.sessionId, lastActive: u.lastActive || Date.now() });
    }
  }
  return list;
}

function toPublicChatMessage(msg) {
  if (!msg) return msg;
  return {
    id: msg.id,
    tempId: msg.tempId,
    sessionId: msg.sessionId || "",
    name: msg.name,
    text: msg.text,
    ts: msg.ts,
    reactions: msg.reactions || {},
    userReactions: msg.userReactions || {},
    replyTo: msg.replyTo,
    isPinned: Boolean(msg.isPinned),
    removed: Boolean(msg.removed)
  };
}

function broadcastPresence() {
  const online = getRealOnlineCount();
  const users = getUserList();
  io.emit("chat:presence", { online, users });
  io.emit("chat:users_updated", users);
}

const EMOJI_MAP = {
  heart: "heart",
  "❤️": "heart",
  thumbsup: "thumbsup",
  "👍": "thumbsup",
  smile: "smile",
  "😂": "smile",
  "😆": "smile",
  flame: "flame",
  "🔥": "flame",
  rocket: "rocket",
  "🚀": "rocket",
  zap: "zap",
  "⚡": "zap",
  party: "zap",
  "🎉": "zap"
};

app.get("/api/chat/users", (req, res) => {
  res.json(getUserList());
});

app.get("/api/chat/pinned", (req, res) => {
  res.json(pinnedChatMessages.map(toPublicChatMessage));
});

app.post("/api/chat/:id/pin", requireAdmin, (req, res) => {
  const { id } = req.params;
  const msg = chatHistory.find((m) => m.id === id);
  if (!msg) return res.status(404).json({ error: "Message not found" });

  const isPinned = pinnedChatMessages.some((m) => m.id === id);
  if (isPinned) {
    pinnedChatMessages = pinnedChatMessages.filter((m) => m.id !== id);
    msg.isPinned = false;
  } else {
    msg.isPinned = true;
    pinnedChatMessages.unshift(msg);
    if (pinnedChatMessages.length > 5) pinnedChatMessages.pop();
  }

  const publicPinned = pinnedChatMessages.map(toPublicChatMessage);
  io.emit("chat:pinned", { id, isPinned: !isPinned, pinnedList: publicPinned });
  if (isDbConnected) {
    ChatModel.updateOne({ id }, { isPinned: !isPinned }).catch((err) => console.error("[DB] Failed to update chat pin:", err.message));
  }
  res.json({ id, isPinned: !isPinned, pinned: publicPinned });
});

function isRemovedChatText(text) {
  if (!text || typeof text !== "string") return false;
  const lower = text.trim().toLowerCase();
  return (
    lower === "you unsent a message" ||
    lower === "message removed" ||
    lower === "removed message" ||
    lower === "original message removed" ||
    lower.includes("removed a message")
  );
}

function markChatMessageRemoved(id) {
  const target = chatHistory.find((m) => m.id === id);
  if (!target) return null;

  target.removed = true;
  target.text = "Message removed";
  target.reactions = {};
  target.userReactions = {};
  target.isPinned = false;
  pinnedChatMessages = pinnedChatMessages.filter((m) => m.id !== id);

  for (const m of chatHistory) {
    if (m.replyTo && m.replyTo.id === id) {
      m.replyTo = {
        ...m.replyTo,
        text: "Removed message",
        removed: true
      };
    }
  }

  io.emit("chat:message_removed", { id, removed: true, name: target.name, sessionId: target.sessionId });
  io.emit("chat:message_deleted", { id, removed: true, name: target.name, sessionId: target.sessionId });

  if (isDbConnected) {
    ChatModel.updateOne(
      { id },
      { removed: true, text: "Message removed", reactions: {}, userReactions: {}, isPinned: false }
    ).catch((err) => console.error("[DB] Failed to update chat message removal:", err.message));

    ChatModel.updateMany(
      { "replyTo.id": id },
      { $set: { "replyTo.text": "Removed message", "replyTo.removed": true } }
    ).catch((err) => console.error("[DB] Failed to scrub replies to removed message:", err.message));
  }

  return target;
}

app.delete("/api/chat/:id", strictSubmissionLimiter, (req, res) => {
  const { id } = req.params;
  const target = chatHistory.find((m) => m.id === id);
  if (!target) {
    return res.status(404).json({ ok: false, error: "Message not found" });
  }
  const verified = getVerifiedSessionFromReq(req);
  const admin = isAdminRequest(req);
  if (!verified && !admin) {
    return res.status(401).json({ ok: false, error: "Valid session token required." });
  }
  const isOwner = Boolean(verified && target.sessionId && target.sessionId === verified.sessionId);
  if (!isOwner && !admin) {
    return res.status(403).json({ ok: false, error: "You can only remove your own messages." });
  }
  markChatMessageRemoved(id);
  return res.json({ ok: true, id, removed: true });
});

app.get("/api/chat/export", requireAdmin, (req, res) => {
  res.setHeader("Content-Disposition", 'attachment; filename="chat-transcript.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    totalMessages: chatHistory.length,
    messages: chatHistory.map(toPublicChatMessage)
  });
});

const MAX_SOCKETS_PER_IP = 10;
const socketsPerIp = new Map();
const socketEventCooldowns = new Map();

function allowSocketEvent(socketId, eventName, cooldownMs = 900) {
  const key = `${socketId}:${eventName}`;
  const now = Date.now();
  const last = socketEventCooldowns.get(key) || 0;
  if (now - last < cooldownMs) return false;
  socketEventCooldowns.set(key, now);
  return true;
}

io.use((socket, next) => {
  const rawIp =
    socket.handshake?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
    socket.handshake?.address ||
    "127.0.0.1";
  const normIp = normalizeClientIp(rawIp);
  const currentCount = socketsPerIp.get(normIp) || 0;
  if (currentCount >= MAX_SOCKETS_PER_IP) {
    return next(new Error("Too many concurrent connections from this IP."));
  }
  socketsPerIp.set(normIp, currentCount + 1);
  socket.data.clientIp = normIp;

  const authToken = typeof socket.handshake?.auth?.token === "string" ? socket.handshake.auth.token : "";
  const verified = verifySessionToken(authToken);
  if (verified) {
    socket.data.sessionId = verified.sessionId;
    socket.data.sessionToken = verified.token;
    socket.data.sessionIssued = false;
  } else {
    const fresh = issueSessionToken();
    socket.data.sessionId = fresh.sessionId;
    socket.data.sessionToken = fresh.token;
    socket.data.sessionIssued = true;
  }
  next();
});

io.on("connection", (socket) => {
  pruneExpiredSessions();

  const sessionId = socket.data.sessionId;
  const sessionToken = socket.data.sessionToken;
  socket.join(`s:${sessionId}`);
  const auth = socket.handshake?.auth || {};
  const rawIncomingName = sanitizePlain(auth.name || "", 20);
  const incomingName = rawIncomingName && !isReservedDisplayName(rawIncomingName) ? rawIncomingName : "";

  let guestName = incomingName;
  if (!guestName && knownSessions.has(sessionId)) {
    guestName = knownSessions.get(sessionId).name;
  }
  if (!guestName) {
    guestName = randomName();
  }

  socket.data.name = guestName;
  socket.data.id = socket.id;
  socket.data.joinedAt = Date.now();

  knownSessions.set(sessionId, { name: guestName, lastActive: Date.now() });
  connectedUsers.set(socket.id, {
    id: socket.id,
    sessionId,
    name: guestName,
    joinedAt: socket.data.joinedAt,
    lastActive: Date.now()
  });

  totalVisitorSessions++;

  socket.emit("chat:init", {
    sessionId,
    token: sessionToken,
    name: guestName,
    history: chatHistory.map(toPublicChatMessage),
    pinned: pinnedChatMessages.map(toPublicChatMessage),
    online: getRealOnlineCount(),
    users: getUserList()
  });

  broadcastPresence();
  addActivity("visitor", `Visitor ${guestName} joined the desktop session`);

  socket.on("chat:join", (payload) => {
    pruneExpiredSessions();

    const sId = socket.data.sessionId;
    const rawName = (typeof payload === "object" && payload?.name)
      ? sanitizePlain(payload.name, 20)
      : "";
    const cName = rawName && !isReservedDisplayName(rawName) ? rawName : "";

    let resolvedName = cName || socket.data.name;
    if (!resolvedName && knownSessions.has(sId)) {
      resolvedName = knownSessions.get(sId).name;
    }
    if (!resolvedName) resolvedName = randomName();

    socket.data.name = resolvedName;

    knownSessions.set(sId, { name: resolvedName, lastActive: Date.now() });
    connectedUsers.set(socket.id, {
      id: socket.id,
      sessionId: sId,
      name: resolvedName,
      joinedAt: socket.data.joinedAt || Date.now(),
      lastActive: Date.now()
    });

    socket.emit("chat:init", {
      sessionId: sId,
      token: socket.data.sessionToken,
      name: resolvedName,
      history: chatHistory.map(toPublicChatMessage),
      pinned: pinnedChatMessages.map(toPublicChatMessage),
      online: getRealOnlineCount(),
      users: getUserList()
    });

    broadcastPresence();
  });

  socket.on("chat:rename", (newName, ack) => {
    if (!allowSocketEvent(socket.id, "rename", 900)) {
      if (typeof ack === "function") ack({ ok: false, error: "Please wait a moment before renaming again." });
      return;
    }
    if (typeof newName !== "string") {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid display name." });
      return;
    }
    const clean = sanitizePlain(newName, 20);
    if (!clean) {
      if (typeof ack === "function") ack({ ok: false, error: "Display name cannot be empty." });
      return;
    }
    if (isReservedDisplayName(clean)) {
      const msg = "That display name is reserved. Please choose another name.";
      socket.emit("chat:rename_rejected", { error: msg, name: socket.data.name });
      if (typeof ack === "function") ack({ ok: false, error: msg });
      return;
    }
    socket.data.name = clean;
    const sId = socket.data.sessionId;
    knownSessions.set(sId, { name: clean, lastActive: Date.now() });

    const user = connectedUsers.get(socket.id);
    if (user) {
      user.name = clean;
      user.lastActive = Date.now();
    }
    broadcastPresence();
    if (typeof ack === "function") ack({ ok: true, name: clean });
  });

  socket.on("chat:message", (data, ack) => {
    const now = Date.now();
    let timestamps = socketFloodTracker.get(socket.id) || [];
    timestamps = timestamps.filter((t) => now - t < 3000);

    if (timestamps.length >= 5) {
      const floodError = "Flood protection active. Please wait a few seconds before sending another message.";
      socket.emit("chat:rate_limited", { message: floodError, cooldownMs: 3000 });
      if (typeof ack === "function") ack({ ok: false, error: floodError });
      return;
    }
    timestamps.push(now);
    socketFloodTracker.set(socket.id, timestamps);

    const isObj = typeof data === "object" && data !== null;
    const rawText = isObj ? data.text : data;
    const replyTo = isObj ? data.replyTo : null;

    const clean = sanitizePlain(rawText, 500);
    if (!clean) {
      if (typeof ack === "function") ack({ ok: false, error: "Message cannot be empty." });
      return;
    }

    const sId = socket.data.sessionId;
    const tempId = (isObj && typeof data.tempId === "string") ? data.tempId.slice(0, 64) : undefined;
    const authorName = socket.data.name || knownSessions.get(sId)?.name || "Guest";

    if (knownSessions.has(sId)) {
      knownSessions.get(sId).lastActive = Date.now();
    }
    const user = connectedUsers.get(socket.id);
    if (user) {
      user.lastActive = Date.now();
    }

    const repliedTarget =
      replyTo && typeof replyTo === "object" && replyTo.id
        ? chatHistory.find((m) => m.id === replyTo.id)
        : null;
    const isRepliedRemoved = Boolean(
      replyTo &&
      (replyTo.removed ||
        isRemovedChatText(replyTo.text) ||
        (repliedTarget && (repliedTarget.removed || isRemovedChatText(repliedTarget.text))))
    );

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tempId,
      sessionId: sId,
      name: authorName,
      text: clean,
      ts: Date.now(),
      reactions: {},
      userReactions: {},
      replyTo:
        replyTo && typeof replyTo === "object"
          ? {
              id: replyTo.id,
              name: sanitizePlain(replyTo.name, 30),
              text: isRepliedRemoved ? "Removed message" : sanitizePlain(replyTo.text, 100),
              removed: isRepliedRemoved
            }
          : undefined
    };

    chatHistory.push(msg);
    if (chatHistory.length > MAX_HISTORY) chatHistory = chatHistory.slice(-MAX_HISTORY);

    const publicMsg = toPublicChatMessage(msg);
    io.emit("chat:message", publicMsg);
    addActivity("chat", `${authorName} sent a message in Chat`);
    if (isDbConnected) {
      ChatModel.create({
        ...msg,
        reactions: new Map(Object.entries(msg.reactions || {})),
        userReactions: new Map(Object.entries(msg.userReactions || {}))
      }).catch((err) => console.error("[DB] Failed to save chat message:", err.message));
    }
    if (typeof ack === "function") ack({ ok: true, message: publicMsg });
  });

  socket.on("chat:react", (data) => {
    if (!allowSocketEvent(socket.id, "react", 900)) return;
    if (!data || typeof data !== "object" || typeof data.id !== "string" || data.id.length > 64) return;
    const rawEmoji = String(data.emoji || data.key || "").trim();
    const canonicalKey = EMOJI_MAP[rawEmoji];
    if (!canonicalKey) return;

    const actorSessionId = socket.data.sessionId;
    const msg = chatHistory.find((m) => m.id === data.id);
    if (msg && !msg.removed) {
      if (!msg.reactions) msg.reactions = {};
      if (!msg.userReactions) msg.userReactions = {};

      const current = msg.userReactions[actorSessionId];
      const isRemove = data.action === "remove" || (current === canonicalKey && data.action !== "add");

      if (isRemove) {
        if (!current) return;
        const removeKey = current;
        delete msg.userReactions[actorSessionId];
        if (msg.reactions[removeKey]) {
          msg.reactions[removeKey] = Math.max(0, msg.reactions[removeKey] - 1);
          if (msg.reactions[removeKey] === 0) delete msg.reactions[removeKey];
        }
        io.emit("chat:reacted", {
          id: data.id,
          emoji: removeKey,
          reactions: msg.reactions,
          sessionId: actorSessionId,
          userReactions: msg.userReactions,
          removed: true
        });
        if (isDbConnected) {
          ChatModel.updateOne(
            { id: data.id },
            {
              reactions: new Map(Object.entries(msg.reactions || {})),
              userReactions: new Map(Object.entries(msg.userReactions || {}))
            }
          ).catch((err) => console.error("[DB] Failed to update reaction:", err.message));
        }
        return;
      }

      if (current && current !== canonicalKey) {
        return;
      }

      msg.userReactions[actorSessionId] = canonicalKey;
      msg.reactions[canonicalKey] = (msg.reactions[canonicalKey] || 0) + 1;
      io.emit("chat:reacted", {
        id: data.id,
        emoji: canonicalKey,
        reactions: msg.reactions,
        sessionId: actorSessionId,
        userReactions: msg.userReactions,
        removed: false
      });
      if (isDbConnected) {
        ChatModel.updateOne(
          { id: data.id },
          {
            reactions: new Map(Object.entries(msg.reactions || {})),
            userReactions: new Map(Object.entries(msg.userReactions || {}))
          }
        ).catch((err) => console.error("[DB] Failed to update reaction:", err.message));
      }
    }
  });

  socket.on("chat:delete", (payload, ack) => {
    const id = payload && typeof payload === "object" && typeof payload.id === "string" ? payload.id.slice(0, 64) : "";
    if (!id) return;
    const target = chatHistory.find((m) => m.id === id);
    if (!target) {
      if (typeof ack === "function") ack({ ok: false, error: "Message not found" });
      return;
    }
    const callerSessionId = socket.data.sessionId;
    if (!target.sessionId || target.sessionId !== callerSessionId) {
      if (typeof ack === "function") ack({ ok: false, error: "You can only remove your own messages." });
      return;
    }
    markChatMessageRemoved(id);
    if (typeof ack === "function") ack({ ok: true, id });
  });

  socket.on("chat:typing", () => {
    if (!allowSocketEvent(socket.id, "typing", 900)) return;
    socket.broadcast.emit("chat:typing", { name: socket.data.name });
  });

  socket.on("disconnect", () => {
    const ip = socket.data.clientIp;
    if (ip) {
      const nextCount = (socketsPerIp.get(ip) || 1) - 1;
      if (nextCount <= 0) socketsPerIp.delete(ip);
      else socketsPerIp.set(ip, nextCount);
    }
    for (const key of socketEventCooldowns.keys()) {
      if (key.startsWith(`${socket.id}:`)) socketEventCooldowns.delete(key);
    }
    connectedUsers.delete(socket.id);
    socketFloodTracker.delete(socket.id);
    broadcastPresence();
  });
});

app.use("/api", (req, res) => {
  res.status(404).json({
    ok: false,
    error: `API route not found: ${req.method} ${req.originalUrl}`
  });
});

app.use((err, req, res, next) => {
  console.error("[Portfolio OS Server Error]:", err);
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ ok: false, error: "Malformed JSON payload in request body." });
  }
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  res.status(status).json({
    ok: false,
    error: status >= 500 ? "An unexpected internal server error occurred." : (err.message || "Request error.")
  });
});

async function mergeAndPersistCollection(dbDocs, memDocs, Model, transformForDb = (d) => d) {
  const merged = new Map();
  const dbIds = new Set();

  for (const doc of dbDocs) {
    if (!doc || !doc.id) continue;
    merged.set(doc.id, doc);
    dbIds.add(doc.id);
  }

  const memOnly = [];
  for (const doc of memDocs) {
    if (!doc || !doc.id) continue;
    if (!merged.has(doc.id)) {
      merged.set(doc.id, doc);
      memOnly.push(doc);
    }
  }

  if (memOnly.length > 0 && isDbConnected) {
    await Promise.all(
      memOnly.map((doc) =>
        Model.updateOne(
          { id: doc.id },
          { $setOnInsert: transformForDb(doc) },
          { upsert: true }
        ).catch((err) => console.error(`[DB] Failed to backfill ${Model.modelName} (${doc.id}):`, err.message))
      )
    );
  }

  return Array.from(merged.values());
}

async function hydrateFromDatabase() {
  try {
    const dbChats = await ChatModel.find().sort({ ts: 1 }).limit(MAX_HISTORY).lean();
    const normalizedDbChats = dbChats.map((doc) => {
      const isRemoved = Boolean(doc.removed || isRemovedChatText(doc.text));
      return {
        ...doc,
        sessionId: doc.sessionId || doc.senderId || "",
        removed: isRemoved,
        text: isRemoved ? "Message removed" : doc.text,
        reactions: isRemoved
          ? {}
          : doc.reactions
            ? (doc.reactions instanceof Map ? Object.fromEntries(doc.reactions) : doc.reactions)
            : {},
        userReactions: isRemoved
          ? {}
          : doc.userReactions
            ? (doc.userReactions instanceof Map ? Object.fromEntries(doc.userReactions) : doc.userReactions)
            : {}
      };
    });

    const mergedChats = await mergeAndPersistCollection(
      normalizedDbChats,
      chatHistory,
      ChatModel,
      (m) => ({
        ...m,
        reactions: new Map(Object.entries(m.reactions || {})),
        userReactions: new Map(Object.entries(m.userReactions || {}))
      })
    );
    mergedChats.sort((a, b) => (a.ts || 0) - (b.ts || 0));

    if (mergedChats.length > 0) {
      const removedIds = new Set(mergedChats.filter((m) => m.removed && m.id).map((m) => m.id));
      const repliesToScrubInDb = [];

      chatHistory = mergedChats.slice(-MAX_HISTORY).map((m) => {
        if (!m.replyTo) return m;
        const replyRemoved = Boolean(
          m.replyTo.removed ||
          (m.replyTo.id && removedIds.has(m.replyTo.id)) ||
          isRemovedChatText(m.replyTo.text)
        );
        if (!replyRemoved) return m;
        if (!m.replyTo.removed || m.replyTo.text !== "Removed message") {
          repliesToScrubInDb.push(m.id);
        }
        return {
          ...m,
          replyTo: {
            ...m.replyTo,
            text: "Removed message",
            removed: true
          }
        };
      });

      if (repliesToScrubInDb.length > 0) {
        ChatModel.updateMany(
          { id: { $in: repliesToScrubInDb } },
          { $set: { "replyTo.text": "Removed message", "replyTo.removed": true } }
        ).catch((err) => console.error("[DB] Failed to scrub legacy removed replies:", err.message));
      }

      pinnedChatMessages = chatHistory.filter((m) => m.isPinned && !m.removed);
      io.emit("chat:init", {
        history: chatHistory.map(toPublicChatMessage),
        pinned: pinnedChatMessages.map(toPublicChatMessage),
        online: getRealOnlineCount(),
        users: getUserList()
      });
      console.log(`[MongoDB] Merged & synced ${chatHistory.length} chat messages.`);
    }

    const dbScores = await GameScoreModel.find().sort({ ts: -1 }).limit(200).lean();
    const mergedScores = await mergeAndPersistCollection(dbScores, arcadeLeaderboard, GameScoreModel);
    if (mergedScores.length > 0) {
      mergedScores.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      arcadeLeaderboard = mergedScores.slice(0, 200);
      for (const s of arcadeLeaderboard) {
        if (s.player && s.sessionId) {
          const lower = String(s.player).toLowerCase();
          if (!claimedLeaderboardPlayers.has(lower)) {
            claimedLeaderboardPlayers.set(lower, s.sessionId);
          }
        }
      }
      console.log(`[MongoDB] Merged ${arcadeLeaderboard.length} arcade leaderboard scores.`);
    }

    const dbGuestbook = await GuestbookModel.find().sort({ ts: -1 }).limit(100).lean();
    const decodedDbGuestbook = [];
    for (const g of dbGuestbook) {
      const decName = decodeLegacyHtmlEntities(g.name || "");
      const decMsg = decodeLegacyHtmlEntities(g.message || "");
      const decLoc = g.location ? decodeLegacyHtmlEntities(g.location) : g.location;
      if (decName !== g.name || decMsg !== g.message || decLoc !== g.location) {
        GuestbookModel.updateOne(
          { id: g.id },
          { $set: { name: decName, message: decMsg, ...(decLoc !== undefined ? { location: decLoc } : {}) } }
        ).catch((err) => console.error("[DB] Failed to decode legacy guestbook entities:", err.message));
      }
      decodedDbGuestbook.push({ ...g, name: decName, message: decMsg, ...(decLoc !== undefined ? { location: decLoc } : {}) });
    }
    const mergedGuestbook = await mergeAndPersistCollection(decodedDbGuestbook, guestbookEntries, GuestbookModel);
    if (mergedGuestbook.length > 0) {
      mergedGuestbook.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      guestbookEntries = mergedGuestbook.slice(0, 100);
      console.log(`[MongoDB] Merged ${guestbookEntries.length} guestbook entries.`);
    }

    const dbInquiries = await ContactInquiryModel.find().sort({ ts: -1 }).limit(50).lean();
    const mergedInquiries = await mergeAndPersistCollection(dbInquiries, contactInquiries, ContactInquiryModel);
    if (mergedInquiries.length > 0) {
      mergedInquiries.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      contactInquiries = mergedInquiries.slice(0, 50);
      console.log(`[MongoDB] Merged ${contactInquiries.length} contact inquiries.`);
    }

    const mergeSessionScopedCollection = async (Model, sessionMap, maxPerSession, stripKeys = ["_id", "__v", "sessionId"]) => {
      const dbDocs = await Model.find().lean();
      const dbKeys = new Set();
      const bySession = new Map();

      for (const doc of dbDocs) {
        if (!doc?.sessionId || !doc?.id) continue;
        const compositeKey = `${doc.sessionId}::${doc.id}`;
        dbKeys.add(compositeKey);
        const clean = { ...doc };
        for (const k of stripKeys) delete clean[k];
        if (!bySession.has(doc.sessionId)) bySession.set(doc.sessionId, new Map());
        bySession.get(doc.sessionId).set(doc.id, clean);
      }

      const memOnlyDocs = [];
      for (const [sid, items] of sessionMap.entries()) {
        if (!bySession.has(sid)) bySession.set(sid, new Map());
        const targetMap = bySession.get(sid);
        for (const item of items || []) {
          if (!item?.id) continue;
          const compositeKey = `${sid}::${item.id}`;
          if (!dbKeys.has(compositeKey)) {
            targetMap.set(item.id, item);
            memOnlyDocs.push({ ...item, sessionId: sid });
          }
        }
      }

      if (memOnlyDocs.length > 0) {
        await Promise.all(
          memOnlyDocs.map((doc) =>
            Model.updateOne(
              { sessionId: doc.sessionId, id: doc.id },
              { $setOnInsert: doc },
              { upsert: true }
            ).catch((err) => console.error(`[DB] Failed to backfill ${Model.modelName} (${doc.id}):`, err.message))
          )
        );
      }

      for (const [sid, itemMap] of bySession.entries()) {
        enforceBoundedSessionMap(sessionMap, sid, Array.from(itemMap.values()).slice(0, maxPerSession));
      }
      return dbDocs.length;
    };

    const noteCount = await mergeSessionScopedCollection(NoteModel, sessionNotes, MAX_NOTES_PER_SESSION, ["_id", "__v", "sessionId", "createdAt"]);
    if (noteCount > 0) console.log(`[MongoDB] Merged ${noteCount} persisted notes.`);

    const fileCount = await mergeSessionScopedCollection(CloudFileModel, sessionFiles, MAX_FILES_PER_SESSION, ["_id", "__v", "sessionId", "createdAt"]);
    if (fileCount > 0) console.log(`[MongoDB] Merged ${fileCount} persisted cloud files.`);

    const snippetCount = await mergeSessionScopedCollection(SnippetModel, sessionSnippets, 50, ["_id", "__v", "sessionId"]);
    if (snippetCount > 0) console.log(`[MongoDB] Merged ${snippetCount} persisted snippets.`);

    const dbLikes = await ProjectLikeModel.find().lean();
    const dbLikeKeys = new Set();
    for (const row of dbLikes) {
      if (!row?.projectId || !row?.sessionId) continue;
      dbLikeKeys.add(`${row.projectId}::${row.sessionId}`);
      let voters = projectLikeVoters.get(row.projectId);
      if (!voters) {
        voters = new Set();
        projectLikeVoters.set(row.projectId, voters);
      }
      voters.add(row.sessionId);
    }
    const memOnlyLikes = [];
    for (const [projectId, voters] of projectLikeVoters.entries()) {
      for (const sid of voters) {
        if (!dbLikeKeys.has(`${projectId}::${sid}`)) {
          memOnlyLikes.push({ projectId, sessionId: sid, ts: Date.now() });
        }
      }
      projectLikes.set(projectId, voters.size);
    }
    if (memOnlyLikes.length > 0) {
      await Promise.all(
        memOnlyLikes.map((doc) =>
          ProjectLikeModel.updateOne(
            { projectId: doc.projectId, sessionId: doc.sessionId },
            { $setOnInsert: doc },
            { upsert: true }
          ).catch((err) => console.error("[DB] Failed to backfill project like:", err.message))
        )
      );
    }
    if (dbLikes.length > 0) console.log(`[MongoDB] Merged ${dbLikes.length} project likes.`);

    const dbFeedback = await ProjectFeedbackModel.find().sort({ ts: -1 }).limit(500).lean();
    const mergedFeedback = await mergeAndPersistCollection(dbFeedback, projectFeedbackList, ProjectFeedbackModel);
    if (mergedFeedback.length > 0) {
      mergedFeedback.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      projectFeedbackList = mergedFeedback.slice(0, 500);
      console.log(`[MongoDB] Merged ${projectFeedbackList.length} project feedback entries.`);
    }

    const dbReactions = await UpdateReactionModel.find().lean();
    const dbReactionKeys = new Set();
    for (const row of dbReactions) {
      if (!row?.updateId || !row?.sessionId || !["heart", "fire", "rocket", "party"].includes(row.type)) continue;
      dbReactionKeys.add(`${row.updateId}::${row.sessionId}`);
      let voters = updateReactionVoters.get(row.updateId);
      if (!voters) {
        voters = new Map();
        updateReactionVoters.set(row.updateId, voters);
      }
      voters.set(row.sessionId, row.type);
    }
    const memOnlyReactions = [];
    for (const [updateId, voters] of updateReactionVoters.entries()) {
      const counts = { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 };
      for (const [sid, type] of voters.entries()) {
        if (counts[type] !== undefined) {
          counts[type] += 1;
          counts.total += 1;
        }
        if (!dbReactionKeys.has(`${updateId}::${sid}`)) {
          memOnlyReactions.push({ updateId, sessionId: sid, type, ts: Date.now() });
        }
      }
      updateReactions.set(updateId, counts);
    }
    if (memOnlyReactions.length > 0) {
      await Promise.all(
        memOnlyReactions.map((doc) =>
          UpdateReactionModel.updateOne(
            { updateId: doc.updateId, sessionId: doc.sessionId },
            { $setOnInsert: doc },
            { upsert: true }
          ).catch((err) => console.error("[DB] Failed to backfill update reaction:", err.message))
        )
      );
    }
    if (dbReactions.length > 0) console.log(`[MongoDB] Merged ${dbReactions.length} update reactions.`);

    const dbPins = await UpdatePinModel.find().lean();
    const dbPinKeys = new Set();
    for (const row of dbPins) {
      if (!row?.updateId) continue;
      dbPinKeys.add(row.updateId);
      persistedUpdatePins.set(row.updateId, Boolean(row.pinned));
    }
    const memOnlyPins = [];
    for (const [updateId, pinned] of persistedUpdatePins.entries()) {
      if (!dbPinKeys.has(updateId)) {
        memOnlyPins.push({ updateId, pinned: Boolean(pinned), ts: Date.now() });
      }
    }
    if (memOnlyPins.length > 0) {
      await Promise.all(
        memOnlyPins.map((doc) =>
          UpdatePinModel.updateOne(
            { updateId: doc.updateId },
            { $setOnInsert: doc },
            { upsert: true }
          ).catch((err) => console.error("[DB] Failed to backfill update pin:", err.message))
        )
      );
    }
    for (const item of liveUpdates) {
      if (persistedUpdatePins.has(item.id)) {
        item.pinned = Boolean(persistedUpdatePins.get(item.id));
      }
    }
    if (dbPins.length > 0) console.log(`[MongoDB] Merged ${dbPins.length} persisted update pins.`);
  } catch (err) {
    console.error("[MongoDB] Error hydrating cache from database:", err.message);
  }
}

onDatabaseConnected(() => {
  hydrateFromDatabase();
});

server.keepAliveTimeout = 120000;
server.headersTimeout = 125000;

let isShuttingDown = false;
async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);
  const forceExitTimer = setTimeout(() => {
    console.error("[Server] Forced exit after shutdown timeout.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await new Promise((resolve) => io.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
    await disconnectDB();
    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (err) {
    console.error("[Server] Error during shutdown:", err);
    process.exit(1);
  }
}

process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  console.error("[Server] Unhandled Promise Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[Server] Uncaught Exception:", err);
});

async function startServer() {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`Portfolio OS API + chat running on :${PORT}`);
    console.log(`Scalar API Reference available at /docs and /api/docs (OpenAPI JSON: /api/openapi.json)`);
  });
}

startServer();
