import os from "node:os";
import { Router } from "express";
import { Scalar } from "@scalar/express-api-reference";
import { buildOpenApiSpec } from "../data/openapi.js";
import { isDbConnected } from "../db.js";
import { KNOWN_VIRTUAL_PIDS } from "../lib/state.js";
import { MAX_TOTAL_FILE_BYTES_PER_SESSION } from "../lib/limits.js";
import { validate, schemas } from "../lib/validate.js";
import { buildGithubHeaders } from "./updates.js";

const MATH_CONSTANTS = [
  { symbol: "π", name: "Pi", value: 3.141592653589793, category: "Math", desc: "Ratio of circle circumference to diameter" },
  { symbol: "e", name: "Euler's Number", value: 2.718281828459045, category: "Math", desc: "Base of natural logarithm" },
  { symbol: "φ", name: "Golden Ratio", value: 1.618033988749895, category: "Math", desc: "Divine proportion in geometry & art" },
  { symbol: "c", name: "Speed of Light", value: 299792458, unit: "m/s", category: "Physics", desc: "Universal speed of light in vacuum" },
  { symbol: "h", name: "Planck Constant", value: "6.62607015e-34", unit: "J·s", category: "Physics", desc: "Scale of quantum mechanical actions" },
  { symbol: "G", name: "Gravitational Constant", value: "6.67430e-11", unit: "N·m²/kg²", category: "Physics", desc: "Newtonian gravitational constant" },
  { symbol: "kB", name: "Boltzmann Constant", value: "1.380649e-23", unit: "J/K", category: "Physics", desc: "Relates thermal energy to temperature" },
  { symbol: "NA", name: "Avogadro Number", value: "6.02214076e23", unit: "mol⁻¹", category: "Chemistry", desc: "Number of particles per mole" },
];

const LANGUAGE_COLORS = {
  TypeScript: "#3178c6",
  JavaScript: "#f7df1e",
  PHP: "#777bb4",
  Python: "#3776ab",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Java: "#b07219",
  "C#": "#178600",
  Go: "#00ADD8",
  Rust: "#dea584",
  Shell: "#89e051",
};

const GITHUB_STATS_TTL_MS = 60 * 60 * 1000;

export function createSystemRouter({ io, store, sessionMgr, adminAuth, limiters, port, securityLog, githubStatsFetcher }) {
  const router = Router();
  const {
    state,
    sampleRealMetrics,
    getProcessList,
    setSessionProcessOverride,
    runCachedBenchmark,
    getNotesForSession,
    getSnippetsForSession,
    getFilesForSession,
    getVisitorAnalyticsSummary,
  } = store;
  const { issueSessionToken, getVerifiedSessionFromReq } = sessionMgr;
  const { requireAdmin } = adminAuth;
  const { benchmarkLimiter, sessionMintLimiter } = limiters;

  const weatherCache = new Map();
  const MAX_WEATHER_CACHE = 200;

  let githubStatsCache = null;
  let githubStatsFetchedAt = 0;

  async function fetchLiveGithubStats() {
    if (typeof githubStatsFetcher === "function") {
      return githubStatsFetcher();
    }
    const username = (process.env.GITHUB_USERNAME || "Ememman").trim();
    const repoSlug = (process.env.GITHUB_REPO || "Ememman/OS").trim();
    const headers = buildGithubHeaders();

    const [userRes, reposRes, commitsRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://api.github.com/repos/${repoSlug}/commits?per_page=5`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    if (!userRes.ok || !reposRes.ok) {
      throw new Error(`GitHub API responded ${userRes.status}/${reposRes.status}`);
    }

    const user = await userRes.json();
    const repos = await reposRes.json();
    const repoList = Array.isArray(repos) ? repos : [];

    const totalStars = repoList.reduce((sum, r) => sum + (Number(r?.stargazers_count) || 0), 0);
    const langCounts = new Map();
    for (const r of repoList) {
      if (r?.language) {
        langCounts.set(r.language, (langCounts.get(r.language) || 0) + 1);
      }
    }
    const totalLangRepos = Array.from(langCounts.values()).reduce((a, b) => a + b, 0) || 1;
    const topLanguages = Array.from(langCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({
        name,
        percentage: Math.round((count / totalLangRepos) * 100),
        color: LANGUAGE_COLORS[name] || "#94a3b8",
      }));

    let recentCommits = [];
    if (commitsRes && commitsRes.ok) {
      const commitsJson = await commitsRes.json().catch(() => []);
      if (Array.isArray(commitsJson)) {
        recentCommits = commitsJson.slice(0, 5).map((c) => ({
          repo: repoSlug,
          sha: String(c?.sha || "").slice(0, 7),
          message: String(c?.commit?.message || "").split("\n")[0].slice(0, 140),
          time: c?.commit?.author?.date || null,
          url: c?.html_url || null,
        }));
      }
    }

    return {
      ok: true,
      available: true,
      username: user.login || username,
      profileUrl: user.html_url || `https://github.com/${username}`,
      avatarUrl: user.avatar_url || null,
      publicRepos: Number(user.public_repos) || repoList.length,
      totalStars,
      followers: Number(user.followers) || 0,
      following: Number(user.following) || 0,
      topLanguages,
      recentCommits,
    };
  }

  router.get("/", (req, res) => {
    res.json({
      ok: true,
      service: "Portfolio OS Backend API & Real-time Server",
      status: "online",
      docs: "/docs",
      openapi: "/api/openapi.json",
      apiGateway: "/api",
      healthCheck: "/api/health",
      timestamp: Date.now(),
    });
  });

  router.get("/api/openapi.json", (req, res) => {
    const publicBase = (process.env.PUBLIC_API_URL || "").trim().replace(/\/$/, "");
    const serverUrl = publicBase || `http://localhost:${port}`;
    res.setHeader("Cache-Control", "no-store");
    res.json(buildOpenApiSpec(serverUrl));
  });

  router.use(
    ["/docs", "/api/docs"],
    Scalar({
      url: "/api/openapi.json",
      theme: "kepler",
      darkMode: true,
      pageTitle: "Portfolio OS — Live API Reference",
      metaData: {
        title: "Portfolio OS — Live API Reference",
        description: "Interactive OpenAPI 3.1 documentation for Portfolio OS REST API & WebSockets",
      },
      layout: "modern",
      defaultHttpClient: {
        targetKey: "js",
        clientKey: "fetch",
      },
    })
  );

  router.post("/api/session", (req, res, next) => {
    const existing = getVerifiedSessionFromReq(req);
    if (existing) {
      const authHeader = String(req.headers.authorization || "").trim();
      const token = authHeader.replace(/^Session\s+/i, "").trim();
      return res.json({ ok: true, sessionId: existing.sessionId, token });
    }
    if (typeof sessionMintLimiter === "function") {
      return sessionMintLimiter(req, res, () => {
        const issued = issueSessionToken();
        return res.status(201).json({ ok: true, sessionId: issued.sessionId, token: issued.token });
      });
    }
    const issued = issueSessionToken();
    return res.status(201).json({ ok: true, sessionId: issued.sessionId, token: issued.token });
  });

  router.get("/api/activity/feed", (req, res) => res.json(state.activityFeed));

  router.get("/api/ready", (req, res) => {
    res.set("Cache-Control", "no-store");
    const dbConfigured = Boolean((process.env.MONGODB_URI || "").trim());
    const degradedInProd = process.env.NODE_ENV === "production" && dbConfigured && !isDbConnected;
    const statusCode = degradedInProd ? 503 : 200;
    res.status(statusCode).json({
      ok: !degradedInProd,
      ready: !degradedInProd,
      persistence: isDbConnected ? "mongodb" : "memory-fallback",
      databaseConfigured: dbConfigured,
      databaseConnected: isDbConnected,
      timestamp: Date.now(),
    });
  });

  router.get("/api/health", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      ok: true,
      service: "Portfolio OS API",
      timestamp: Date.now(),
      uptimeSeconds: Math.floor(process.uptime()),
      persistence: isDbConnected ? "mongodb" : "memory-fallback",
      database: {
        connected: isDbConnected,
        status: isDbConnected ? "connected" : (process.env.MONGODB_URI ? "disconnected" : "no_uri_configured"),
      },
      realtime: { connectedClients: io.engine.clientsCount },
    });
  });

  router.get("/api/system/info", (req, res) => {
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
        "theme-engine",
      ],
    });
  });

  router.get("/api/system/diagnostics", validate({ query: schemas.diagnosticsQuery }), (req, res) => {
    const mem = process.memoryUsage();
    const measuredFps = req.validated?.query?.fps ?? null;
    const measuredPingMs = req.validated?.query?.pingMs ?? null;
    const isMeasured = measuredFps !== null && measuredPingMs !== null;

    res.json({
      ok: true,
      service: "Portfolio OS Kernel Telemetry",
      kernelVersion: "3.2.0-lts",
      engine: "WebKit / Blink Hybrid Engine",
      simulated: !isMeasured,
      compositorFps: measuredFps,
      roundtripPingMs: measuredPingMs,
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
        "theme-engine",
      ],
      timestamp: Date.now(),
    });
  });

  router.get("/api/browser/search", validate({ query: schemas.browserSearchQuery }), (req, res) => {
    const query = (req.query.q || "").toString().trim().toLowerCase();
    const category = (req.query.category || "all").toString();

    const searchItems = [
      { id: "about", title: "James Emmanuel Mendoza — Biography & Background", url: "https://mendoza.dev/about", snippet: "Full-stack software developer based in Tondo, Manila. Crafts enterprise React 19 and Next.js applications.", category: "profile" },
      { id: "exp-dowinn", title: "Technical Support Engineer at Dowinn Group — Test Automation & Front-End Development", url: "https://mendoza.dev/experience", snippet: "Sept 2026 – Present. Technical support engineering, test automation (Playwright, Appium, Cypress), and front-end coding with Next.js, React, and TypeScript.", category: "experience" },
      { id: "exp-straive", title: "IT Support Specialist & Web Developer at Straive (OJT)", url: "https://mendoza.dev/experience", snippet: "Feb 2026 – Mar 2026. Built Straive IMS (Inventory Management System) in PHP MVC and MySQL.", category: "experience" },
      { id: "skills", title: "Technical Skills Matrix — Modern Full-Stack & Engineering Stack", url: "https://mendoza.dev/skills", snippet: "Comprehensive proficiencies: React 19, Next.js, TypeScript, PHP (Laravel, CodeIgniter), PostgreSQL, MySQL.", category: "skills" },
      { id: "academics", title: "Academic Honors & Degrees — Magna Cum Laude & Best in Research", url: "https://mendoza.dev/academics", snippet: "BS in Information Technology from National Teachers College (2022–2026). Graduated Magna Cum Laude.", category: "academics" },
      { id: "contact", title: "Contact James Emmanuel Mendoza — Email, Phone & Manila HQ", url: "https://mendoza.dev/contact", snippet: "Direct contact channels: mendozajamesemmanuel@gmail.com, 0992 543 3570, Tondo, Manila.", category: "profile" },
      { id: "diagnostics", title: "Portfolio OS Diagnostics & Telemetry — Live Kernel Telemetry", url: "os://diagnostics", snippet: "Real-time performance diagnostics measuring compositor framerates, memory allocation, and WebSocket ping.", category: "system" },
    ];

    let results = searchItems;
    if (category && category !== "all") {
      results = results.filter((item) => item.category === category);
    }
    if (query) {
      results = results.filter((item) => item.title.toLowerCase().includes(query) || item.snippet.toLowerCase().includes(query));
    }

    res.json({ ok: true, query, category, total: results.length, results });
  });

  router.get("/api/browser/themes", (req, res) => {
    res.json({
      ok: true,
      themes: [
        { id: "default", name: "Obsidian Slate", accent: "#38bdf8" },
        { id: "cosmos", name: "Deep Cosmos", accent: "#c084fc" },
        { id: "aurora", name: "Sunset Aurora", accent: "#f43f5e" },
        { id: "cyberpunk", name: "Emerald Matrix", accent: "#10b981" },
        { id: "amber", name: "Warm Twilight", accent: "#f59e0b" },
        { id: "glass", name: "Frosted Glass", accent: "#38bdf8" },
        { id: "minimal", name: "Pitch Black", accent: "#e2e8f0" },
      ],
      widgets: { shortcuts: true, privacyReport: true },
    });
  });

  router.get("/api/system/ping", (req, res) => {
    res.json({ pong: true, time: Date.now() });
  });

  router.post("/api/system/benchmark", benchmarkLimiter, (req, res) => {
    res.json(runCachedBenchmark());
  });

  router.get("/api/system/benchmark", (req, res) => {
    res.json({
      ok: true,
      description: "Portfolio OS Kernel Stress Benchmark API",
      method: "POST to trigger a live benchmark test",
      capabilities: ["cpu-primes", "json-throughput", "memory-delta", "event-loop-latency"],
    });
  });

  router.get("/api/system/metrics", (req, res) => {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedPercent = Math.round(((totalMem - freeMem) / totalMem) * 100);

    const now = Date.now();
    let history = [...state.metrics.history];
    if (history.length === 0) {
      sampleRealMetrics();
      history = [...state.metrics.history];
    }
    while (history.length < 15) {
      const offset = (15 - history.length) * 2000;
      history.unshift({
        time: now - offset,
        cpuPercent: state.metrics.currentRealCpuPercent,
        memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        systemPercent: usedPercent,
      });
    }

    res.json({
      timestamp: now,
      current: {
        cpuPercent: state.metrics.currentRealCpuPercent,
        memoryMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        systemPercent: usedPercent,
      },
      history: history.slice(-15),
    });
  });

  router.get("/api/system/network", (req, res) => {
    const interfaces = os.networkInterfaces();
    const ifaceList = [];

    let extIdx = 0;
    let loIdx = 0;
    for (const addrs of Object.values(interfaces)) {
      if (!addrs) continue;
      for (const addr of addrs) {
        const anonymizedName = addr.internal ? `lo${loIdx++}` : `net${extIdx++}`;
        ifaceList.push({
          name: anonymizedName,
          family: addr.family,
          internal: Boolean(addr.internal),
          type: addr.internal ? "loopback" : "external",
          status: "up",
        });
      }
    }

    const now = Date.now();
    const elapsedSec = Math.max(0.5, (now - state.network.lastSample) / 1000);
    const deltaRx = Math.max(0, state.network.cumulativeRxBytes - state.network.lastSampleRxBytes);
    const deltaTx = Math.max(0, state.network.cumulativeTxBytes - state.network.lastSampleTxBytes);
    state.network.currentRxKbps = Math.round((deltaRx / 1024 / elapsedSec) * 10) / 10;
    state.network.currentTxKbps = Math.round((deltaTx / 1024 / elapsedSec) * 10) / 10;
    state.network.lastSample = now;
    state.network.lastSampleRxBytes = state.network.cumulativeRxBytes;
    state.network.lastSampleTxBytes = state.network.cumulativeTxBytes;

    res.json({
      ok: true,
      timestamp: now,
      interfaces: ifaceList,
      primaryInterface: ifaceList.find((i) => !i.internal && i.family === "IPv4") || ifaceList[0] || null,
      traffic: {
        rxKbps: state.network.currentRxKbps,
        txKbps: state.network.currentTxKbps,
        totalRxMb: Math.round((state.network.cumulativeRxBytes / 1024 / 1024) * 100) / 100,
        totalTxMb: Math.round((state.network.cumulativeTxBytes / 1024 / 1024) * 100) / 100,
        activeConnections: io.engine.clientsCount || 1,
        protocol: "HTTP/1.1 + WebSocket (Engine.IO v4)",
        latencyMs: 1,
      },
    });
  });

  router.get("/api/system/logs", validate({ query: schemas.systemLogsQuery }), (req, res) => {
    const { level, module } = req.query;
    let logs = [...state.systemLogs];
    if (level && level !== "all") {
      logs = logs.filter((l) => (l.level || "").toLowerCase() === String(level).toLowerCase());
    }
    if (module && module !== "all") {
      logs = logs.filter((l) => (l.module || "").toLowerCase() === String(module).toLowerCase());
    }
    res.json(logs);
  });

  router.post("/api/system/logs/clear", requireAdmin, (req, res) => {
    state.systemLogs = [];
    const resetLog = {
      id: `log-${Date.now()}-reset`,
      ts: Date.now(),
      level: "info",
      module: "Kernel",
      message: "System event logs buffer cleared.",
    };
    state.systemLogs.push(resetLog);
    securityLog?.recordFromReq(req, {
      event: "admin_action",
      severity: "info",
      detail: "Admin cleared system event logs buffer.",
    });
    io.emit("system:logs_cleared");
    io.emit("system:log", resetLog);
    res.json({ ok: true, message: "System logs buffer cleared successfully." });
  });

  router.get("/api/system/processes", (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    res.json(getProcessList(verified?.sessionId || ""));
  });

  router.post("/api/system/process/:pid/restart", (req, res) => {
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

    const timer = setTimeout(() => {
      const map = state.processOverridesBySession.get(sid);
      if (map) {
        map.delete(pid);
        if (map.size === 0) state.processOverridesBySession.delete(sid);
      }
      io.to(`s:${sid}`).emit("system:process_updated", { pid, status: "running" });
    }, 1000);
    timer.unref?.();

    res.json({ ok: true, pid });
  });

  router.post("/api/system/process/:pid/kill", (req, res) => {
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

  router.get("/api/system/storage", (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const sid = verified?.sessionId || "";
    const files = getFilesForSession(sid);
    const usedBytes = files.reduce((acc, f) => acc + (Number(f.size) || Buffer.byteLength(f.content || "", "utf8")), 0);
    const quotaBytes = MAX_TOTAL_FILE_BYTES_PER_SESSION;
    const freeBytes = Math.max(0, quotaBytes - usedBytes);
    const usedKb = Math.round((usedBytes / 1024) * 10) / 10;
    const freeKb = Math.round((freeBytes / 1024) * 10) / 10;
    const totalKb = Math.round((quotaBytes / 1024) * 10) / 10;
    const percentUsed = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0;

    res.json({
      storageType: "Virtual Cloud Drive",
      virtual: true,
      mountPoint: "/",
      fileSystemType: "PortfolioFS (Scoped Session Quota)",
      totalKb,
      usedKb,
      freeKb,
      percentUsed,
      fileCount: files.length,
      partitions: [
        { name: "Used Cloud Space", sizeKb: usedKb, color: "#38bdf8", desc: "Session files & documents" },
        { name: "Available Quota", sizeKb: freeKb, color: "rgba(255, 255, 255, 0.2)", desc: "Remaining per-session allocation" },
      ],
    });
  });

  router.get("/api/calc/constants", (req, res) => {
    res.json(MATH_CONSTANTS);
  });

  router.get("/api/calc/convert", validate({ query: schemas.calcConvertQuery }), (req, res) => {
    const { type, from, to, value } = req.query;

    if (!type && !from && !to && (value === undefined || value === "")) {
      return res.json({
        ok: true,
        status: "ready",
        message: "Unit conversion engine active",
        sample: { type: "length", from: "km", to: "m", value: 1, result: 1000 },
        supportedTypes: ["length", "weight", "data", "temp"],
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
      result = (num * lengthToMeters[f]) / lengthToMeters[t];
    } else if (convType === "weight" && weightToKg[f] && weightToKg[t]) {
      result = (num * weightToKg[f]) / weightToKg[t];
    } else if (convType === "data" && dataToBytes[f] && dataToBytes[t]) {
      result = (num * dataToBytes[f]) / dataToBytes[t];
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

  router.get("/api/search", validate({ query: schemas.searchQuery }), (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const sid = verified?.sessionId || "";
    const q = String(req.query.q || "").trim().toLowerCase();
    if (!q) {
      return res.json({
        ok: true,
        query: "",
        total: 0,
        results: { projects: [], updates: [], guestbook: [], notes: [], snippets: [] },
      });
    }

    const matchedProjects = state.projects
      .filter(
        (p) =>
          (p.title || "").toLowerCase().includes(q) ||
          (p.summary || "").toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (Array.isArray(p.stack) && p.stack.some((s) => (s || "").toLowerCase().includes(q)))
      )
      .slice(0, 6);

    const matchedUpdates = state.liveUpdates
      .filter(
        (u) =>
          (u.title || "").toLowerCase().includes(q) ||
          (u.body || "").toLowerCase().includes(q) ||
          (u.category || u.tag || "").toLowerCase().includes(q) ||
          (u.branch || "").toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchedGuestbook = state.guestbookEntries
      .filter(
        (g) =>
          (g.name || "").toLowerCase().includes(q) ||
          (g.message || "").toLowerCase().includes(q) ||
          (g.role || "").toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchedNotes = getNotesForSession(sid)
      .filter(
        (n) =>
          (n.title || "").toLowerCase().includes(q) ||
          (n.content || "").toLowerCase().includes(q) ||
          (n.tag || "").toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchedSnippets = getSnippetsForSession(sid)
      .filter(
        (s) =>
          (s.title || "").toLowerCase().includes(q) ||
          (s.description || "").toLowerCase().includes(q) ||
          (s.language || "").toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchedFiles = getFilesForSession(sid)
      .filter((f) => (f.name || "").toLowerCase().includes(q) || (f.content || "").toLowerCase().includes(q))
      .slice(0, 6);

    const matchedLeaderboard = state.arcadeLeaderboard
      .filter(
        (l) =>
          (l.gameName || l.game || "").toLowerCase().includes(q) ||
          (l.player || "").toLowerCase().includes(q) ||
          (l.badge || "").toLowerCase().includes(q)
      )
      .slice(0, 6);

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
        leaderboard: matchedLeaderboard,
      },
    });
  });

  router.get("/api/github/stats", async (req, res) => {
    const now = Date.now();
    if (githubStatsCache && now - githubStatsFetchedAt < GITHUB_STATS_TTL_MS) {
      return res.json({ ...githubStatsCache, cached: true, fetchedAt: githubStatsFetchedAt });
    }

    try {
      const liveStats = await fetchLiveGithubStats();
      githubStatsCache = liveStats;
      githubStatsFetchedAt = Date.now();
      return res.json({ ...liveStats, cached: false, fetchedAt: githubStatsFetchedAt });
    } catch {
      if (githubStatsCache) {
        res.setHeader("X-Stale", "true");
        return res.json({ ...githubStatsCache, cached: true, stale: true, fetchedAt: githubStatsFetchedAt });
      }
      const username = (process.env.GITHUB_USERNAME || "Ememman").trim();
      return res.status(503).json({
        ok: false,
        available: false,
        username,
        profileUrl: `https://github.com/${username}`,
        error: "GitHub stats are temporarily unavailable.",
      });
    }
  });

  router.get("/api/weather", validate({ query: schemas.weatherQuery }), async (req, res) => {
    const rawLat = req.validated?.query?.lat;
    const rawLon = req.validated?.query?.lon;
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
    } catch {
      clearTimeout(timeoutId);
    }

    const now = new Date();
    const mockTimes = Array.from({ length: 24 }, (_, i) => new Date(now.getTime() + i * 3600000).toISOString());
    res.json({
      current: { temperature_2m: 31.5, apparent_temperature: 35.0, weather_code: 2, relative_humidity_2m: 65, wind_speed_10m: 10 },
      hourly: {
        time: mockTimes,
        temperature_2m: [31, 31, 30, 29, 28, 27, 27, 26, 26, 28, 30, 32, 33, 33, 32, 31, 30, 29, 28, 28, 27, 27, 26, 26],
        weather_code: [2, 2, 2, 1, 1, 0, 0, 1, 1, 2, 2, 2, 1, 1, 2, 2, 1, 1, 2, 1, 1, 0, 0, 1],
      },
      daily: { temperature_2m_max: [33], temperature_2m_min: [26] },
      fallback: true,
    });
  });

  router.get("/api/analytics", (req, res) => {
    const mem = process.memoryUsage();
    let totalProjectStars = 0;
    for (const v of state.projectLikes.values()) totalProjectStars += Number(v) || 0;
    res.json({
      ok: true,
      totalVisits: state.totalVisitorSessions,
      activeConnections: io.engine.clientsCount || 1,
      chatMessagesCount: state.chatHistory.length,
      guestbookEntriesCount: state.guestbookEntries.length,
      totalProjectStars,
      serverUptime: Math.floor(process.uptime()),
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      timestamp: Date.now(),
    });
  });

  router.get("/api/analytics/visitors", (req, res) => {
    res.json(getVisitorAnalyticsSummary());
  });

  router.get(["/api", "/api/spec"], (req, res) => {
    const publicBase = (process.env.PUBLIC_API_URL || "").trim().replace(/\/$/, "");
    const spec = buildOpenApiSpec(publicBase || `http://localhost:${port}`);
    const endpoints = [];
    for (const [routePath, methods] of Object.entries(spec.paths || {})) {
      const methodNames = Object.keys(methods)
        .map((m) => m.toUpperCase())
        .filter((m) => ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(m));
      if (methodNames.length === 0) continue;
      const firstOp = methods[methodNames[0].toLowerCase()];
      endpoints.push({
        path: routePath,
        method: methodNames.join(", "),
        description: firstOp?.summary || firstOp?.description || "Portfolio OS API Endpoint",
      });
    }

    res.json({
      ok: true,
      service: "Portfolio OS Hypermedia API Gateway",
      version: spec.info?.version || "3.2.0-lts",
      environment: process.env.NODE_ENV || "development",
      timestamp: Date.now(),
      docs: "/docs",
      openapi: "/api/openapi.json",
      documentation: "https://github.com/Ememman/OS",
      endpoints,
    });
  });

  return router;
}
