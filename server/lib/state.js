import os from "node:os";
import { projects } from "../data/projects.js";
import { updates } from "../data/updates.js";
import { initialGuestbook } from "../data/guestbook.js";
import { snippets } from "../data/snippets.js";
import { initialFeedback } from "../data/feedback.js";
import { initialLeaderboard } from "../data/leaderboard.js";
import { initialCloudFiles } from "../data/files.js";
import {
  isDbConnected,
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
  UpdatePinModel,
  CustomUpdateModel,
  DailyAnalyticsModel,
} from "../db.js";
import { decodeLegacyHtmlEntities } from "./sanitize.js";
import {
  enforceBoundedSessionMap,
  MAX_NOTES_PER_SESSION,
  MAX_FILES_PER_SESSION,
} from "./limits.js";

export const SEED_NOTES = [
  {
    id: "welcome-note",
    title: "Welcome to Portfolio OS Notes",
    updatedAt: "Cloud Synced",
    pinned: true,
    tag: "guide",
    color: "amber",
    readOnly: true,
    content: `# Welcome to Portfolio OS Notes\n\nThis is your persistent notepad, rich markdown editor, and task scratchpad with real-time cloud sync.\n\n### Key Capabilities\n- [x] **Full Formatting Tools**: Bold, italic, underline, strikethrough, headings & code\n- [x] **Cloud Sync & Backup**: Seamlessly sync across tabs and devices\n- [x] **Document Analytics**: Word count, character count, and reading time\n- [x] **Smart Tagging**: Organize thoughts with #tags\n- [x] **Auto-saved**: Everything you write persists locally and in the cloud`,
  },
  {
    id: "tech-stack",
    title: "Portfolio OS Technical Stack",
    updatedAt: "Cloud Synced",
    pinned: false,
    tag: "architecture",
    color: "sky",
    readOnly: true,
    content: `## Portfolio OS Technical Stack\n\n- **Frontend Core**: React 19 + Vite 8.1 + TypeScript\n- **Styling**: Tailwind CSS v4 + Frosted Glassmorphism\n- **Icons**: Gravity UI Icons (@gravity-ui/icons)\n- **Real-Time Backend**: Express 5 & Socket.IO realtime parity\n- **Storage**: Real-time cloud sync engine + localStorage persistence`,
  },
];

export const KNOWN_VIRTUAL_PIDS = new Set([1000, 1001, 1002, 1003, 1004, 1005, 1006]);
export const PROCESS_OVERRIDE_TTL_MS = 5 * 60 * 1000;
export const MAX_HISTORY = 100;
export const SYSTEM_LOGS_MAX = 100;

export function sortLeaderboardEntries(entries, gameFilter = "all") {
  const normGame =
    gameFilter && String(gameFilter).toLowerCase() !== "all"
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

export function isRemovedChatText(text) {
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

export const ALLOWED_CHAT_CHANNELS = new Set(["general", "projects", "feedback"]);

export function toPublicChatMessage(msg) {
  if (!msg) return msg;
  const channel = ALLOWED_CHAT_CHANNELS.has(msg.channel) ? msg.channel : "general";
  return {
    id: msg.id,
    tempId: msg.tempId,
    sessionId: msg.sessionId || "",
    name: msg.name,
    text: msg.text,
    ts: msg.ts,
    channel,
    isOwner: Boolean(msg.isOwner),
    reactions: msg.reactions || {},
    userReactions: msg.userReactions || {},
    replyTo: msg.replyTo,
    isPinned: Boolean(msg.isPinned),
    removed: Boolean(msg.removed),
  };
}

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

export function createServerState({ io, port }) {
  const state = {
    projects,
    seedSnippets: snippets,
    initialCloudFiles,
    activityFeed: [
      { id: "act-1", type: "system", text: "Portfolio OS Kernel initialized and online", ts: Date.now() - 3600000 * 2 },
      { id: "act-2", type: "guestbook", text: "Alex River signed the guestbook", ts: Date.now() - 3600000 },
      { id: "act-3", type: "project", text: "SandreaLee Salon Customer App starred by a visitor", ts: Date.now() - 1800000 },
    ],
    systemLogs: [
      { id: "log-1", ts: Date.now() - 120000, level: "info", module: "Kernel", message: "Portfolio OS core kernel v2.4 initialized with frosted glass compositor." },
      { id: "log-2", ts: Date.now() - 95000, level: "info", module: "SocketDaemon", message: `Real-time WebSocket presence bridge listening on port ${port}.` },
      { id: "log-3", ts: Date.now() - 60000, level: "debug", module: "AudioEngine", message: "WebAudio proxy and dynamic visualizer frequency analyser ready." },
      { id: "log-4", ts: Date.now() - 25000, level: "info", module: "ProcessMgr", message: "Virtual process scheduler initialized (7 active virtual tasks)." },
    ],
    liveUpdates: updates.map((u) => ({ ...u })),
    updateReactions: new Map(),
    updateReactionVoters: new Map(),
    persistedUpdatePins: new Map(),
    projectLikes: new Map(),
    projectLikeVoters: new Map(),
    projectFeedbackList: initialFeedback.map((f) => ({ ...f })),
    contactInquiries: [],
    sessionNotes: new Map(),
    sessionSnippets: new Map(),
    sessionFiles: new Map(),
    arcadeLeaderboard: initialLeaderboard.map((e) => ({ ...e })),
    usedRunIds: new Set(),
    claimedLeaderboardPlayers: new Map(),
    guestbookEntries: initialGuestbook.map((g) => ({ ...g })),
    guestbookReactionVoters: new Map(),
    chatHistory: [],
    pinnedChatMessages: [],
    connectedUsers: new Map(),
    knownSessions: new Map(),
    processOverridesBySession: new Map(),
    totalVisitorSessions: 1,
    network: {
      lastSample: Date.now(),
      cumulativeRxBytes: 0,
      cumulativeTxBytes: 0,
      lastSampleRxBytes: 0,
      lastSampleTxBytes: 0,
      currentRxKbps: 0,
      currentTxKbps: 0,
    },
    metrics: {
      lastCpuSnapshot: getCpuSnapshot(),
      currentRealCpuPercent: 0,
      history: [],
      maxHistory: 20,
    },
    benchmarkCache: {
      result: null,
      ts: 0,
      ttlMs: 5000,
    },
    analytics: {
      daily: new Map(),
      latencySamples: [],
      maxLatencySamples: 500,
      maxDaysRetained: 30,
    },
  };

  state.liveUpdates.forEach((u) => {
    state.updateReactions.set(u.id, { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 });
  });

  function logSystem(level, module, message) {
    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      level,
      module,
      message,
    };
    state.systemLogs.unshift(entry);
    if (state.systemLogs.length > SYSTEM_LOGS_MAX) state.systemLogs.pop();
    io.emit("system:log", entry);
  }

  function addActivity(type, text) {
    const item = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      text,
      ts: Date.now(),
    };
    state.activityFeed.unshift(item);
    if (state.activityFeed.length > 50) state.activityFeed = state.activityFeed.slice(0, 50);
    io.emit("activity:entry", item);
    logSystem("info", type.toUpperCase(), text);
  }

  function sampleRealMetrics() {
    const currentSnapshot = getCpuSnapshot();
    const idleDiff = currentSnapshot.idle - state.metrics.lastCpuSnapshot.idle;
    const totalDiff = currentSnapshot.total - state.metrics.lastCpuSnapshot.total;
    state.metrics.lastCpuSnapshot = currentSnapshot;

    if (totalDiff > 0) {
      state.metrics.currentRealCpuPercent = Math.min(
        100,
        Math.max(0, Math.round((1 - idleDiff / totalDiff) * 100))
      );
    }

    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const systemPercent = Math.round(((totalMem - freeMem) / totalMem) * 100);

    const sample = {
      time: Date.now(),
      cpuPercent: state.metrics.currentRealCpuPercent,
      memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      systemPercent,
    };

    state.metrics.history.push(sample);
    if (state.metrics.history.length > state.metrics.maxHistory) {
      state.metrics.history.shift();
    }
  }
  sampleRealMetrics();

  function getSessionProcessOverrides(sessionId) {
    if (!sessionId) return null;
    const map = state.processOverridesBySession.get(sessionId);
    if (!map) return null;
    const now = Date.now();
    for (const [pid, entry] of map.entries()) {
      if (entry.expiresAt && entry.expiresAt <= now) {
        map.delete(pid);
      }
    }
    if (map.size === 0) {
      state.processOverridesBySession.delete(sessionId);
      return null;
    }
    return map;
  }

  function setSessionProcessOverride(sessionId, pid, patch, ttlMs = PROCESS_OVERRIDE_TTL_MS) {
    if (!sessionId || !KNOWN_VIRTUAL_PIDS.has(pid)) return;
    let map = state.processOverridesBySession.get(sessionId);
    if (!map) {
      if (state.processOverridesBySession.size >= 1000) {
        const oldestKey = state.processOverridesBySession.keys().next().value;
        if (oldestKey) state.processOverridesBySession.delete(oldestKey);
      }
      map = new Map();
      state.processOverridesBySession.set(sessionId, map);
    }
    map.set(pid, { ...patch, expiresAt: Date.now() + ttlMs });
  }

  function getProcessList(sessionId = "") {
    const mem = process.memoryUsage();
    const rssMb = Math.round((mem.rss / 1024 / 1024) * 10) / 10;
    const heapUsedMb = Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10;
    const heapFreeMb = Math.max(0.5, Math.round(((mem.heapTotal - mem.heapUsed) / 1024 / 1024) * 10) / 10);
    const coreCount = os.cpus().length;
    const cpuPct = state.metrics.currentRealCpuPercent;

    const baseProcesses = [
      {
        pid: 1000,
        name: "portfolio-runtime",
        user: "runtime",
        cpu: cpuPct,
        memoryMb: rssMb,
        threads: coreCount,
        status: "running",
        virtual: true,
        description: "Virtual Node.js Runtime & Application Server",
      },
      {
        pid: 1001,
        name: "socket.io-engine",
        user: "system",
        cpu: Math.min(cpuPct, 0.4),
        memoryMb: Math.max(1, Math.round(heapUsedMb * 0.3 * 10) / 10),
        threads: 2,
        status: "running",
        virtual: true,
        description: `Active WebSocket Engine (${io.engine.clientsCount || 1} clients connected)`,
      },
      {
        pid: 1002,
        name: "express-dispatcher",
        user: "system",
        cpu: Math.min(cpuPct, 0.6),
        memoryMb: Math.max(1, Math.round(heapUsedMb * 0.4 * 10) / 10),
        threads: 2,
        status: "running",
        virtual: true,
        description: "HTTP REST API Dispatcher & Static File Server",
      },
      {
        pid: 1003,
        name: "event-loop-scheduler",
        user: "system",
        cpu: Math.min(cpuPct, 0.2),
        memoryMb: Math.max(1, Math.round(heapUsedMb * 0.2 * 10) / 10),
        threads: 1,
        status: "running",
        virtual: true,
        description: "libuv Event Loop & Microtask Scheduler",
      },
      {
        pid: 1004,
        name: "v8-gc-manager",
        user: "system",
        cpu: 0.1,
        memoryMb: heapFreeMb,
        threads: 4,
        status: "running",
        virtual: true,
        description: "V8 Heap Manager & Memory Compactor",
      },
      {
        pid: 1005,
        name: "browser-renderer-engine",
        user: "system",
        cpu: 0.2,
        memoryMb: Math.max(8, Math.round(heapUsedMb * 0.25 * 10) / 10),
        threads: 4,
        status: "running",
        virtual: true,
        description: "Unified Blink/WebKit Virtual Browser Engine & Predictive Search Indexer",
      },
      {
        pid: 1006,
        name: "compositor-surface-worker",
        user: "system",
        cpu: 0.1,
        memoryMb: Math.max(6, Math.round(heapUsedMb * 0.15 * 10) / 10),
        threads: 2,
        status: "running",
        virtual: true,
        description: "Window Compositor, Snap Assist & Glassmorphic Surface Shaper",
      },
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

  function runCachedBenchmark() {
    const now = Date.now();
    if (state.benchmarkCache.result && now - state.benchmarkCache.ts < state.benchmarkCache.ttlMs) {
      return { ...state.benchmarkCache.result, cached: true };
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
      val: idx * 1.618,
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
        rating,
      },
      system: {
        arch: os.arch(),
        platform: os.platform(),
        cpus: os.cpus().length,
        model: os.cpus()[0]?.model || "Multi-core Host",
        nodeVersion: process.version,
      },
    };

    state.benchmarkCache.result = result;
    state.benchmarkCache.ts = now;
    logSystem("info", "Benchmark", `Benchmark completed in ${result.durationMs}ms (${rating})`);
    return result;
  }

  function getNotesForSession(sessionId) {
    const owned = sessionId ? state.sessionNotes.get(sessionId) : null;
    if (!owned || owned.length === 0) {
      return SEED_NOTES.map((n) => ({ ...n }));
    }
    const merged = new Map();
    for (const seed of SEED_NOTES) merged.set(seed.id, { ...seed });
    for (const note of owned) merged.set(note.id, note);
    return Array.from(merged.values());
  }

  function getSnippetsForSession(sessionId) {
    const owned = sessionId ? state.sessionSnippets.get(sessionId) || [] : [];
    return [...state.seedSnippets, ...owned];
  }

  function getFilesForSession(sessionId) {
    const owned = sessionId ? state.sessionFiles.get(sessionId) || [] : [];
    return [...owned, ...state.initialCloudFiles];
  }

  function getRealOnlineCount() {
    const uniqueSessions = new Set();
    for (const u of state.connectedUsers.values()) {
      if (u.sessionId) uniqueSessions.add(u.sessionId);
    }
    const socketCount = io?.engine?.clientsCount || io?.sockets?.sockets?.size || state.connectedUsers.size;
    return Math.max(uniqueSessions.size, socketCount, 1);
  }

  function getUserList() {
    const seen = new Set();
    const list = [];
    for (const u of state.connectedUsers.values()) {
      const key = u.sessionId || u.name;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          name: u.name,
          sessionId: u.sessionId,
          isOwner: Boolean(u.isOwner),
          lastActive: u.lastActive || Date.now(),
        });
      }
    }
    return list;
  }

  function getOrCreateDailyBucket(dateKey = new Date().toISOString().slice(0, 10)) {
    let bucket = state.analytics.daily.get(dateKey);
    if (!bucket) {
      if (state.analytics.daily.size >= state.analytics.maxDaysRetained) {
        const oldest = state.analytics.daily.keys().next().value;
        if (oldest) state.analytics.daily.delete(oldest);
      }
      bucket = {
        date: dateKey,
        sessions: new Set(),
        projectViews: new Map(),
        totalRequests: 0,
        latencyP50Ms: 0,
        latencyP95Ms: 0,
      };
      state.analytics.daily.set(dateKey, bucket);
    }
    return bucket;
  }

  function computePercentiles() {
    const samples = state.analytics.latencySamples;
    if (!samples.length) return { p50Ms: 0, p95Ms: 0, sampleCount: 0 };
    const sorted = [...samples].sort((a, b) => a - b);
    const pick = (p) => {
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
      return Math.round(sorted[idx] * 10) / 10;
    };
    return { p50Ms: pick(50), p95Ms: pick(95), sampleCount: sorted.length };
  }

  function persistDailyBucket(bucket) {
    if (!isDbConnected || !bucket) return;
    const sessionArr = Array.from(bucket.sessions).slice(0, 5000);
    DailyAnalyticsModel.updateOne(
      { date: bucket.date },
      {
        $set: {
          date: bucket.date,
          uniqueSessions: sessionArr,
          uniqueSessionCount: sessionArr.length,
          totalRequests: bucket.totalRequests,
          projectViews: bucket.projectViews,
          latencyP50Ms: bucket.latencyP50Ms,
          latencyP95Ms: bucket.latencyP95Ms,
        },
      },
      { upsert: true }
    ).catch((err) => console.error("[DB] Failed to persist daily analytics:", err.message));
  }

  function recordApiTelemetry({ sessionId, latencyMs } = {}) {
    const today = new Date().toISOString().slice(0, 10);
    const bucket = getOrCreateDailyBucket(today);
    bucket.totalRequests += 1;
    let sessionAdded = false;
    if (sessionId && typeof sessionId === "string") {
      if (!bucket.sessions.has(sessionId) && bucket.sessions.size < 5000) {
        bucket.sessions.add(sessionId);
        sessionAdded = true;
      }
    }
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      state.analytics.latencySamples.push(latencyMs);
      if (state.analytics.latencySamples.length > state.analytics.maxLatencySamples) {
        state.analytics.latencySamples.shift();
      }
      const pct = computePercentiles();
      bucket.latencyP50Ms = pct.p50Ms;
      bucket.latencyP95Ms = pct.p95Ms;
    }
    if (sessionAdded || bucket.totalRequests % 25 === 0) {
      persistDailyBucket(bucket);
    }
  }

  function recordProjectView(projectId, sessionId = "") {
    if (!projectId) return;
    const today = new Date().toISOString().slice(0, 10);
    const bucket = getOrCreateDailyBucket(today);
    if (sessionId) bucket.sessions.add(sessionId);
    bucket.projectViews.set(projectId, (bucket.projectViews.get(projectId) || 0) + 1);
    persistDailyBucket(bucket);
  }

  function getVisitorAnalyticsSummary() {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayBucket = getOrCreateDailyBucket(todayKey);
    const latency = computePercentiles();

    const projectTotals = new Map();
    for (const bucket of state.analytics.daily.values()) {
      for (const [pid, count] of bucket.projectViews.entries()) {
        projectTotals.set(pid, (projectTotals.get(pid) || 0) + (Number(count) || 0));
      }
    }

    const topProjects = state.projects
      .map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        views: projectTotals.get(p.id) || 0,
        likes: state.projectLikes.get(p.id) || 0,
      }))
      .sort((a, b) => (b.views + b.likes * 3) - (a.views + a.likes * 3))
      .slice(0, 8);

    const dailyHistory = Array.from(state.analytics.daily.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((b) => ({
        date: b.date,
        uniqueSessions: b.sessions.size,
        totalRequests: b.totalRequests,
        latencyP50Ms: b.latencyP50Ms,
        latencyP95Ms: b.latencyP95Ms,
      }));

    return {
      ok: true,
      persisted: isDbConnected,
      today: {
        date: todayBucket.date,
        uniqueSessions: todayBucket.sessions.size,
        totalRequests: todayBucket.totalRequests,
      },
      latency,
      topProjects,
      dailyHistory,
      timestamp: Date.now(),
    };
  }

  function broadcastPresence() {
    const online = getRealOnlineCount();
    const users = getUserList();
    io.emit("chat:presence", { online, users });
    io.emit("chat:users_updated", users);
  }

  function markChatMessageRemoved(id) {
    const target = state.chatHistory.find((m) => m.id === id);
    if (!target) return null;

    target.removed = true;
    target.text = "Message removed";
    target.reactions = {};
    target.userReactions = {};
    target.isPinned = false;
    state.pinnedChatMessages = state.pinnedChatMessages.filter((m) => m.id !== id);

    for (const m of state.chatHistory) {
      if (m.replyTo && m.replyTo.id === id) {
        m.replyTo = {
          ...m.replyTo,
          text: "Removed message",
          removed: true,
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

  async function mergeAndPersistCollection(dbDocs, memDocs, Model, transformForDb = (d) => d) {
    const merged = new Map();
    const dbIds = new Set();

    for (const doc of dbDocs) {
      if (!doc || !doc.id) continue;
      merged.set(doc.id, doc);
      dbIds.add(doc.id);
    }

    const memOnlyDocs = [];
    for (const doc of memDocs) {
      if (!doc || !doc.id) continue;
      if (!dbIds.has(doc.id)) {
        merged.set(doc.id, doc);
        memOnlyDocs.push(doc);
      }
    }

    if (memOnlyDocs.length > 0 && isDbConnected) {
      await Promise.all(
        memOnlyDocs.map((doc) =>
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
              : {},
        };
      });

      const mergedChats = await mergeAndPersistCollection(
        normalizedDbChats,
        state.chatHistory,
        ChatModel,
        (m) => ({
          ...m,
          reactions: new Map(Object.entries(m.reactions || {})),
          userReactions: new Map(Object.entries(m.userReactions || {})),
        })
      );
      mergedChats.sort((a, b) => (a.ts || 0) - (b.ts || 0));

      if (mergedChats.length > 0) {
        const removedIds = new Set(mergedChats.filter((m) => m.removed && m.id).map((m) => m.id));
        const repliesToScrubInDb = [];

        state.chatHistory = mergedChats.slice(-MAX_HISTORY).map((m) => {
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
              removed: true,
            },
          };
        });

        if (repliesToScrubInDb.length > 0) {
          ChatModel.updateMany(
            { id: { $in: repliesToScrubInDb } },
            { $set: { "replyTo.text": "Removed message", "replyTo.removed": true } }
          ).catch((err) => console.error("[DB] Failed to scrub legacy removed replies:", err.message));
        }

        state.pinnedChatMessages = state.chatHistory.filter((m) => m.isPinned && !m.removed);
        io.emit("chat:init", {
          history: state.chatHistory.map(toPublicChatMessage),
          pinned: state.pinnedChatMessages.map(toPublicChatMessage),
          online: getRealOnlineCount(),
          users: getUserList(),
        });
      }

      const dbScores = await GameScoreModel.find().sort({ ts: -1 }).limit(200).lean();
      const mergedScores = await mergeAndPersistCollection(dbScores, state.arcadeLeaderboard, GameScoreModel);
      if (mergedScores.length > 0) {
        mergedScores.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        state.arcadeLeaderboard = mergedScores.slice(0, 200);
        for (const s of state.arcadeLeaderboard) {
          if (s.player && s.sessionId) {
            const lower = String(s.player).toLowerCase();
            if (!state.claimedLeaderboardPlayers.has(lower)) {
              state.claimedLeaderboardPlayers.set(lower, s.sessionId);
            }
          }
        }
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
      const mergedGuestbook = await mergeAndPersistCollection(decodedDbGuestbook, state.guestbookEntries, GuestbookModel);
      if (mergedGuestbook.length > 0) {
        mergedGuestbook.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        state.guestbookEntries = mergedGuestbook.slice(0, 100);
      }

      const dbInquiries = await ContactInquiryModel.find().sort({ ts: -1 }).limit(50).lean();
      const mergedInquiries = await mergeAndPersistCollection(dbInquiries, state.contactInquiries, ContactInquiryModel);
      if (mergedInquiries.length > 0) {
        mergedInquiries.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        state.contactInquiries = mergedInquiries.slice(0, 50);
      }

      const mergeSessionScopedCollection = async (Model, sessionMap, maxPerSession, stripKeys = ["_id", "__v", "sessionId"]) => {
        const dbDocs = await Model.find().lean();
        const dbKeys = new Set();
        const bySession = new Map();

        for (const doc of dbDocs) {
          if (!doc?.sessionId || !doc?.id) continue;
          dbKeys.add(`${doc.sessionId}::${doc.id}`);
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
            if (!dbKeys.has(`${sid}::${item.id}`)) {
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
      };

      await mergeSessionScopedCollection(NoteModel, state.sessionNotes, MAX_NOTES_PER_SESSION, ["_id", "__v", "sessionId", "createdAt"]);
      await mergeSessionScopedCollection(CloudFileModel, state.sessionFiles, MAX_FILES_PER_SESSION, ["_id", "__v", "sessionId", "createdAt"]);
      await mergeSessionScopedCollection(SnippetModel, state.sessionSnippets, 50, ["_id", "__v", "sessionId"]);

      const dbLikes = await ProjectLikeModel.find().lean();
      const dbLikeKeys = new Set();
      for (const row of dbLikes) {
        if (!row?.projectId || !row?.sessionId) continue;
        dbLikeKeys.add(`${row.projectId}::${row.sessionId}`);
        let voters = state.projectLikeVoters.get(row.projectId);
        if (!voters) {
          voters = new Set();
          state.projectLikeVoters.set(row.projectId, voters);
        }
        voters.add(row.sessionId);
      }
      const memOnlyLikes = [];
      for (const [projectId, voters] of state.projectLikeVoters.entries()) {
        for (const sid of voters) {
          if (!dbLikeKeys.has(`${projectId}::${sid}`)) {
            memOnlyLikes.push({ projectId, sessionId: sid, ts: Date.now() });
          }
        }
        state.projectLikes.set(projectId, voters.size);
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

      const dbFeedback = await ProjectFeedbackModel.find().sort({ ts: -1 }).limit(500).lean();
      const mergedFeedback = await mergeAndPersistCollection(dbFeedback, state.projectFeedbackList, ProjectFeedbackModel);
      if (mergedFeedback.length > 0) {
        mergedFeedback.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        state.projectFeedbackList = mergedFeedback.slice(0, 500);
      }

      const dbReactions = await UpdateReactionModel.find().lean();
      const dbReactionKeys = new Set();
      for (const row of dbReactions) {
        if (!row?.updateId || !row?.sessionId || !["heart", "fire", "rocket", "party"].includes(row.type)) continue;
        dbReactionKeys.add(`${row.updateId}::${row.sessionId}`);
        let voters = state.updateReactionVoters.get(row.updateId);
        if (!voters) {
          voters = new Map();
          state.updateReactionVoters.set(row.updateId, voters);
        }
        voters.set(row.sessionId, row.type);
      }
      const memOnlyReactions = [];
      for (const [updateId, voters] of state.updateReactionVoters.entries()) {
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
        state.updateReactions.set(updateId, counts);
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

      const dbCustomUpdates = await CustomUpdateModel.find().sort({ ts: -1 }).limit(100).lean();
      const memCustomUpdates = state.liveUpdates.filter((u) => typeof u.id === "string" && u.id.startsWith("u-"));
      const mergedCustomUpdates = await mergeAndPersistCollection(dbCustomUpdates, memCustomUpdates, CustomUpdateModel);
      for (const cu of mergedCustomUpdates) {
        if (!state.liveUpdates.some((existing) => existing.id === cu.id)) {
          state.liveUpdates.unshift(cu);
        }
      }

      const dbPins = await UpdatePinModel.find().lean();
      const dbPinKeys = new Set();
      for (const row of dbPins) {
        if (!row?.updateId) continue;
        dbPinKeys.add(row.updateId);
        state.persistedUpdatePins.set(row.updateId, Boolean(row.pinned));
      }
      const memOnlyPins = [];
      for (const [updateId, pinned] of state.persistedUpdatePins.entries()) {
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
      for (const item of state.liveUpdates) {
        if (state.persistedUpdatePins.has(item.id)) {
          item.pinned = Boolean(state.persistedUpdatePins.get(item.id));
        }
      }

      const dbDailyAnalytics = await DailyAnalyticsModel.find().sort({ date: -1 }).limit(30).lean();
      for (const row of dbDailyAnalytics) {
        if (!row?.date) continue;
        const bucket = getOrCreateDailyBucket(row.date);
        for (const sid of row.uniqueSessions || []) {
          if (typeof sid === "string" && sid) bucket.sessions.add(sid);
        }
        bucket.totalRequests = Math.max(bucket.totalRequests, Number(row.totalRequests) || 0);
        const pvEntries =
          row.projectViews instanceof Map
            ? Array.from(row.projectViews.entries())
            : Object.entries(row.projectViews || {});
        for (const [pid, count] of pvEntries) {
          bucket.projectViews.set(pid, Math.max(bucket.projectViews.get(pid) || 0, Number(count) || 0));
        }
        if (bucket.latencyP50Ms === 0 && Number.isFinite(row.latencyP50Ms)) bucket.latencyP50Ms = row.latencyP50Ms;
        if (bucket.latencyP95Ms === 0 && Number.isFinite(row.latencyP95Ms)) bucket.latencyP95Ms = row.latencyP95Ms;
      }
    } catch (err) {
      console.error("[MongoDB] Error hydrating cache from database:", err.message);
    }
  }

  return {
    state,
    logSystem,
    addActivity,
    sampleRealMetrics,
    getSessionProcessOverrides,
    setSessionProcessOverride,
    getProcessList,
    runCachedBenchmark,
    getNotesForSession,
    getSnippetsForSession,
    getFilesForSession,
    getRealOnlineCount,
    getUserList,
    broadcastPresence,
    markChatMessageRemoved,
    recordApiTelemetry,
    recordProjectView,
    getVisitorAnalyticsSummary,
    hydrateFromDatabase,
  };
}
