import os from "node:os";
import { Router } from "express";
import { sanitizeText } from "../lib/sanitize.js";
import { normalizeClientIp } from "../lib/limits.js";
import { evaluateMathExpression } from "../lib/mathParser.js";
import { validate, schemas } from "../lib/validate.js";

const DEV_QUOTES = [
  "“Simplicity is prerequisite for reliability.” — Edsger W. Dijkstra",
  "“Make it work, make it right, make it fast.” — Kent Beck",
  "“First, solve the problem. Then, write the code.” — John Johnson",
  "“Any fool can write code that a computer can understand. Good programmers write code that humans can understand.” — Martin Fowler",
  "“Talk is cheap. Show me the code.” — Linus Torvalds",
];

const DEV_JOKES = [
  "There are 10 types of people in the world: those who understand binary, and those who don't.",
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
  "Why do Java programmers have to wear glasses? Because they don't C#.",
  "To understand recursion, you must first understand recursion.",
];

const SHELL_METACHAR_RE = /(?:&&|\|\||;|`|\$\(|\|)/;

export function createTerminalRouter({ io, store, sessionMgr, adminAuth, rateLimitMgr, port, securityLog }) {
  const router = Router();
  const {
    state,
    getProcessList,
    setSessionProcessOverride,
    runCachedBenchmark,
    getNotesForSession,
    getFilesForSession,
  } = store;
  const { getVerifiedSessionFromReq } = sessionMgr;
  const { checkAdminAccess } = adminAuth;
  const { checkRateLimitKey } = rateLimitMgr;

  router.post("/api/terminal/exec", validate({ body: schemas.terminalExecBody }), async (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const sid = verified?.sessionId || "";
    const { command } = req.body || {};
    const trimmed = String(command || "").trim();
    const [cmd, ...args] = trimmed.split(/\s+/);
    const lower = (cmd || "").toLowerCase();

    if (lower !== "calc" && lower !== "echo" && SHELL_METACHAR_RE.test(trimmed)) {
      securityLog?.recordFromReq(req, {
        event: "injection_attempt",
        severity: "warn",
        detail: `Rejected shell metacharacters in terminal command '${lower}'.`,
      });
      return res.status(400).json({
        ok: false,
        error: "Shell chaining and command substitution metacharacters are not permitted.",
      });
    }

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
            `System Cores: ${os.cpus().length} @ ${os.cpus()[0]?.speed || 0}MHz`,
          ].join("\n"),
        });
      }

      case "ping": {
        const rawHost = sanitizeText(args[0] || "", 64);
        const host = /^[A-Za-z0-9.:-]{1,64}$/.test(rawHost) ? rawHost : `localhost:${port}`;
        return res.json({
          ok: true,
          output: `PING ${host}: 64 bytes from server, seq=1 time=0.42ms, TTL=64 (status 200 OK)`,
        });
      }

      case "weather": {
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=14.5995&longitude=120.9842&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
          const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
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
              95: "Thunderstorm",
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
                `• Measured At:         ${new Date().toLocaleTimeString()}`,
              ].join("\n"),
            });
          }
        } catch {}
        return res.json({
          ok: true,
          output: [
            `🌤️ Real-Time Weather Report (Manila, Philippines):`,
            `--------------------------------------------------`,
            `• Temperature: 29°C · Real-time meteorological station standby.`,
          ].join("\n"),
        });
      }

      case "analytics": {
        const mem = process.memoryUsage();
        const uptime = Math.floor(process.uptime());
        const hours = Math.floor(uptime / 3600);
        const mins = Math.floor((uptime % 3600) / 60);
        let totalStars = 0;
        for (const v of state.projectLikes.values()) totalStars += Number(v) || 0;
        return res.json({
          ok: true,
          output: [
            `📊 Portfolio OS Platform Analytics:`,
            `-------------------------------------------`,
            `Live Online Clients:   ${io.engine.clientsCount}`,
            `Active Server Uptime:  ${hours}h ${mins}m`,
            `Server Memory RSS:     ${Math.round(mem.rss / 1024 / 1024)} MB`,
            `Chat Messages Sent:    ${state.chatHistory.length}`,
            `Guestbook Signatures:  ${state.guestbookEntries.length}`,
            `Total Project Stars:   ${totalStars}`,
            `System Status:         100% Operational (Express 5 Active)`,
          ].join("\n"),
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
          output: `⚡ Virtual Process Monitor (System Load: ${os.loadavg()[0].toFixed(2)}):\n${header}\n${"-".repeat(64)}\n${rows.join("\n")}`,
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
        securityLog?.recordFromReq(req, {
          event: "admin_action",
          severity: "info",
          detail: `Admin stopped virtual process ${targetProc.name} (PID: ${pidToKill}) via terminal.`,
        });
        return res.json({
          ok: true,
          output: `[SIGTERM] Process ${targetProc.name} (PID ${pidToKill}) terminated successfully.`,
        });
      }

      case "find":
      case "search": {
        const term = args.join(" ").toLowerCase().trim();
        if (!term) {
          return res.json({ ok: false, error: "Usage: find <keyword> (e.g. find react, find salon, find audio)" });
        }
        const pMatches = state.projects.filter((p) => (p.title || "").toLowerCase().includes(term) || (p.summary || "").toLowerCase().includes(term));
        const uMatches = state.liveUpdates.filter((u) => (u.title || "").toLowerCase().includes(term) || (u.body || "").toLowerCase().includes(term));
        const nMatches = getNotesForSession(sid).filter((n) => (n.title || "").toLowerCase().includes(term) || (n.content || "").toLowerCase().includes(term));

        const lines = [
          `🔍 Search results for '${term}':`,
          `----------------------------------------`,
          `Projects (${pMatches.length}): ${pMatches.map((p) => p.title).join(", ") || "None"}`,
          `Updates  (${uMatches.length}): ${uMatches.map((u) => u.title).join(", ") || "None"}`,
          `Notes    (${nMatches.length}): ${nMatches.map((n) => n.title).join(", ") || "None"}`,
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
            `• Cumulative Traffic:          Rx: ${(state.network.cumulativeRxBytes / 1024 / 1024).toFixed(2)} MB | Tx: ${(state.network.cumulativeTxBytes / 1024 / 1024).toFixed(2)} MB`,
          ].join("\n"),
        });
      }

      case "clearlogs": {
        if (!checkAdminAccess(req, res)) return;
        state.systemLogs = [];
        const resetLog = {
          id: `log-${Date.now()}-reset`,
          ts: Date.now(),
          level: "info",
          module: "Terminal",
          message: "System event logs buffer cleared.",
        };
        state.systemLogs.push(resetLog);
        securityLog?.recordFromReq(req, {
          event: "admin_action",
          severity: "info",
          detail: "Admin cleared system logs via terminal command.",
        });
        io.emit("system:logs_cleared");
        io.emit("system:log", resetLog);
        return res.json({ ok: true, output: "System logs buffer cleared." });
      }

      case "echo": {
        const echoMsg = sanitizeText(args.join(" "), 300);
        return res.json({ ok: true, output: echoMsg || "" });
      }

      case "quote": {
        return res.json({ ok: true, output: DEV_QUOTES[Math.floor(Math.random() * DEV_QUOTES.length)] });
      }

      case "joke": {
        return res.json({ ok: true, output: DEV_JOKES[Math.floor(Math.random() * DEV_JOKES.length)] });
      }

      case "curl": {
        const rawTarget = sanitizeText(args[0] || "/api/health", 120);
        const target = /^[A-Za-z0-9/_.:?=&-]{1,120}$/.test(rawTarget) ? rawTarget : "/api/health";
        if (target.includes("health")) {
          return res.json({
            ok: true,
            output: JSON.stringify(
              {
                ok: true,
                service: "Portfolio OS API",
                timestamp: Date.now(),
                uptimeSeconds: Math.floor(process.uptime()),
                realtime: { connectedClients: io.engine.clientsCount },
              },
              null,
              2
            ),
          });
        }
        if (target.includes("project")) {
          return res.json({
            ok: true,
            output: `HTTP/1.1 200 OK\nContent-Type: application/json\n[ ${state.projects.length} portfolio projects loaded ]`,
          });
        }
        return res.json({ ok: true, output: `HTTP/1.1 200 OK\nFetched resource from ${target}` });
      }

      case "logs": {
        const recent = state.systemLogs.slice(0, 8);
        const lines = recent.map(
          (l) => `[${new Date(l.ts).toLocaleTimeString()}] [${l.level.toUpperCase()}] [${l.module}] ${l.message}`
        );
        return res.json({
          ok: true,
          output: `📜 Recent System Logs:\n----------------------------------------\n${lines.join("\n")}`,
        });
      }

      case "processes":
      case "ps": {
        const procs = getProcessList(sid);
        const header = "PID    USER     STATUS      CPU%   MEM(MB)  NAME";
        const rows = procs.map((p) =>
          `${String(p.pid).padEnd(6)} ${String(p.user || "system").padEnd(8)} ${String(p.status || "running").padEnd(11)} ${String(p.cpu + "%").padEnd(6)} ${String(p.memoryMb).padEnd(8)} ${p.name}`
        );
        return res.json({ ok: true, output: `${header}\n${"-".repeat(54)}\n${rows.join("\n")}` });
      }

      case "projects": {
        const lines = [
          `🚀 Live Featured Projects (${state.projects.length} Total):`,
          `==================================================`,
        ];
        state.projects.forEach((p, idx) => {
          const stars = state.projectLikes.get(p.id) || 0;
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
          `📢 Live GitHub Pull Requests & System Changelog (${state.liveUpdates.length} Total):`,
          `=================================================================`,
        ];
        state.liveUpdates.slice(0, 8).forEach((u) => {
          const rx = state.updateReactions.get(u.id) || { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 };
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
          `📖 Live Visitor Guestbook Ledger (${state.guestbookEntries.length} Signatures):`,
          `=================================================================`,
        ];
        state.guestbookEntries.slice(0, 8).forEach((g, idx) => {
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
          output: `📝 Cloud Notes Repository (${userNotes.length} notes):\n${list.join("\n")}`,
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
            `• System Logs Buffer:  ${state.systemLogs.length} audit records`,
            `• Host Storage Free:   ${(os.freemem() / 1024 / 1024 / 1024).toFixed(2)} GB / ${(os.totalmem() / 1024 / 1024 / 1024).toFixed(2)} GB Host RAM`,
          ].join("\n"),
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
            "Leaderboard: Your fastest defusal time can be recorded on the global leaderboard!",
          ].join("\n"),
        });
      }

      case "benchmark": {
        const ip = normalizeClientIp(req.ip || req.socket?.remoteAddress || "127.0.0.1");
        const rl = checkRateLimitKey(`ip:bench:/api/system/benchmark:${ip}`, 60000, 6);
        if (!rl.allowed) {
          res.setHeader("Retry-After", rl.retryAfterSeconds);
          return res.status(429).json({
            ok: false,
            error: "Benchmark rate limit reached. Please wait a minute.",
            retryAfterSeconds: rl.retryAfterSeconds,
          });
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
            `• Benchmark Score:     ${b.metrics.rating}`,
          ].join("\n"),
        });
      }

      case "leaderboard":
      case "scores": {
        const grouped = Object.create(null);
        state.arcadeLeaderboard.forEach((entry) => {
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
          "-".repeat(50),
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
            `• Active Applications: 18 Built-in Desktop Modules`,
            `• Latest Update:       Arcade Leaderboard & Cloud Virtual Drive`,
            `• Developer Tip:       Press ⌘K or Ctrl+K anywhere to open Spotlight Search!`,
          ].join("\n"),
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
          output: `up ${hours}h ${mins}m ${secs}s, load average: ${os.loadavg().map((l) => l.toFixed(2)).join(", ")}`,
        });
      }

      default:
        return res.status(400).json({
          ok: false,
          error: `Unknown server command: '${lower}'. Try 'sysinfo', 'ping', 'weather', 'analytics', 'benchmark', 'leaderboard', 'files', 'minesweeper', 'motd', 'calc', 'uptime', 'top', 'kill <pid>', 'search <query>', 'netstat', 'clearlogs', 'logs', 'ps', 'storage', 'notes', 'quote', 'joke', or 'curl'.`,
        });
    }
  });

  return router;
}
