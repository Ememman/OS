import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { io as createSocketClient } from "socket.io-client";
import { createApp } from "../app.js";
import { createSecurityLogger } from "../lib/securityLog.js";
import { CustomUpdateModel } from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const ADMIN_KEY = "hardening_admin_key_1234567890_abcdef123";
const SESSION_SECRET = "hardening_session_secret_1234567890_abcd";

describe("Security Hardening: Static client headers & security logger unit checks", () => {
  it("enforces Content-Security-Policy and browser security headers in _headers and vercel.json", () => {
    const cfHeaders = fs.readFileSync(path.join(REPO_ROOT, "client", "public", "_headers"), "utf8");
    expect(cfHeaders).not.toContain("Content-Security-Policy-Report-Only");
    expect(cfHeaders).toMatch(/^\s*Content-Security-Policy:\s*default-src 'self'/m);
    expect(cfHeaders).toMatch(/Strict-Transport-Security:/);
    expect(cfHeaders).toMatch(/X-Content-Type-Options:\s*nosniff/);
    expect(cfHeaders).toMatch(/X-Frame-Options:\s*(SAMEORIGIN|DENY)/);
    expect(cfHeaders).toMatch(/Referrer-Policy:/);
    expect(cfHeaders).toMatch(/Permissions-Policy:/);

    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "client", "vercel.json"), "utf8")
    );
    const rootRule = (vercelConfig.headers || []).find((h) => h.source === "/(.*)");
    expect(rootRule).toBeTruthy();
    const headerKeys = new Set((rootRule.headers || []).map((h) => h.key));
    expect(headerKeys.has("Content-Security-Policy")).toBe(true);
    expect(headerKeys.has("Content-Security-Policy-Report-Only")).toBe(false);
    expect(headerKeys.has("Strict-Transport-Security")).toBe(true);
    expect(headerKeys.has("X-Content-Type-Options")).toBe(true);
    expect(headerKeys.has("X-Frame-Options")).toBe(true);
    expect(headerKeys.has("Referrer-Policy")).toBe(true);
    expect(headerKeys.has("Permissions-Policy")).toBe(true);
  });

  it("redacts sensitive keys in security audit logs", () => {
    const logger = createSecurityLogger({ maxEntries: 10 });
    const entry = logger.record({
      event: "auth_failed",
      severity: "warn",
      detail: "Bad credentials",
      meta: {
        token: "secret-token-value",
        apiKey: "super-secret-api-key",
        password: "my-password",
        authorization: "Bearer xyz",
        safeField: "ok",
      },
    });
    expect(entry.meta.token).toBe("[REDACTED]");
    expect(entry.meta.apiKey).toBe("[REDACTED]");
    expect(entry.meta.password).toBe("[REDACTED]");
    expect(entry.meta.authorization).toBe("[REDACTED]");
    expect(entry.meta.safeField).toBe("ok");
  });

  it("defines CustomUpdateModel with unique id index for admin update persistence", () => {
    const idPath = CustomUpdateModel.schema.path("id");
    expect(idPath).toBeTruthy();
    expect(idPath.options.unique).toBe(true);
    expect(CustomUpdateModel.schema.path("title")).toBeTruthy();
    expect(CustomUpdateModel.schema.path("category")).toBeTruthy();
  });
});

describe("Security Hardening: API, Terminal, Files, Telemetry, Readiness & Socket.IO", () => {
  let instance;
  let baseUrl;

  beforeAll(async () => {
    instance = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      adminLoginRateLimitMax: 3,
      sessionMintRateLimitMax: 12,
      strictRateLimitMax: 60,
    });
    await new Promise((resolve) => {
      instance.server.listen(0, "127.0.0.1", () => {
        const addr = instance.server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    instance.stopBackgroundTasks();
    await new Promise((resolve) => instance.io.close(() => resolve()));
    await new Promise((resolve) => instance.server.close(() => resolve()));
  });

  async function mintSession() {
    const res = await request(instance.app).post("/api/session").expect(201);
    return res.body;
  }

  it("generates and safely echoes X-Request-Id correlation headers", async () => {
    const generated = await request(instance.app).get("/api/health").expect(200);
    expect(generated.headers["x-request-id"]).toMatch(/^[A-Za-z0-9_.-]{8,64}$/);

    const echoed = await request(instance.app)
      .get("/api/health")
      .set("X-Request-Id", "req-audit-trace-001")
      .expect(200);
    expect(echoed.headers["x-request-id"]).toBe("req-audit-trace-001");

    const invalid = await request(instance.app)
      .get("/api/health")
      .set("X-Request-Id", "bad id with spaces && <script>")
      .expect(200);
    expect(invalid.headers["x-request-id"]).not.toContain("<script>");
    expect(invalid.headers["x-request-id"]).toMatch(/^[A-Za-z0-9_.-]{8,64}$/);
  });

  it("rejects cloud file path traversal, directory separators, and executable/script extensions", async () => {
    const session = await mintSession();
    const badPayloads = [
      { name: "../etc/passwd", path: "/Documents", content: "x" },
      { name: "sub/nested.txt", path: "/Documents", content: "x" },
      { name: "win\\file.txt", path: "/Documents", content: "x" },
      { name: ".env", path: "/Documents", content: "x" },
      { name: "malware.exe", path: "/Documents", content: "x" },
      { name: "dropper.sh", path: "/Documents", content: "x" },
      { name: "xss.html", path: "/Documents", content: "<script>alert(1)</script>" },
      { name: "vector.svg", path: "/Documents", content: "<svg onload=alert(1)>" },
      { name: "valid.txt", path: "/Documents/../../etc", content: "x" },
      { name: "valid.txt", path: "\\Windows\\System32", content: "x" },
    ];

    for (const payload of badPayloads) {
      const res = await request(instance.app)
        .post("/api/files")
        .set("Authorization", `Session ${session.token}`)
        .send(payload);
      expect(res.status, `Expected 400 for ${JSON.stringify(payload)}`).toBe(400);
    }

    const okRes = await request(instance.app)
      .post("/api/files")
      .set("Authorization", `Session ${session.token}`)
      .send({ name: "notes.md", path: "/Documents", content: "# Hello", type: "markdown" })
      .expect(201);
    expect(okRes.body.ok).toBe(true);
    expect(okRes.body.file.name).toBe("notes.md");
    expect(okRes.body.file.path).toBe("/Documents");
  });

  it("blocks terminal shell metacharacter injection while preserving safe commands", async () => {
    const injectionCmds = [
      "ls; cat /etc/passwd",
      "whoami && id",
      "ps || uname -a",
      "ping 127.0.0.1 | sh",
      "cat `whoami`",
      "ls $(id)",
    ];

    for (const command of injectionCmds) {
      const res = await request(instance.app)
        .post("/api/terminal/exec")
        .send({ command });
      expect(res.status, `Expected 400 for '${command}'`).toBe(400);
      expect(res.body.ok).toBe(false);
    }

    const calcRes = await request(instance.app)
      .post("/api/terminal/exec")
      .send({ command: "calc (14*5)+2^3" })
      .expect(200);
    expect(calcRes.body.ok).toBe(true);
    expect(calcRes.body.output).toContain("78");

    const anonClear = await request(instance.app)
      .post("/api/terminal/exec")
      .send({ command: "clearlogs" })
      .expect(401);
    expect(anonClear.body.ok).toBe(false);
  });

  it("returns virtual Cloud Drive telemetry from /api/system/storage and anonymized interfaces from /api/system/network", async () => {
    const storageRes = await request(instance.app).get("/api/system/storage").expect(200);
    expect(storageRes.body.virtual).toBe(true);
    expect(storageRes.body.storageType).toBe("Virtual Cloud Drive");
    expect(storageRes.body.totalGb).toBeUndefined();
    expect(typeof storageRes.body.totalKb).toBe("number");

    const netRes = await request(instance.app).get("/api/system/network").expect(200);
    expect(netRes.body.ok).toBe(true);
    for (const iface of netRes.body.interfaces || []) {
      expect(iface.name).toMatch(/^(lo|net)\d+$/);
      expect(iface.mac).toBeUndefined();
      expect(iface.address).toBeUndefined();
    }
  });

  it("enforces /api/ready readiness probe and fail-closed contact writes when REQUIRE_DB_FOR_CRITICAL_WRITES=true", async () => {
    const readyDev = await request(instance.app).get("/api/ready").expect(200);
    expect(readyDev.body.ready).toBe(true);

    const prevEnv = process.env.NODE_ENV;
    const prevUri = process.env.MONGODB_URI;
    const prevRequire = process.env.REQUIRE_DB_FOR_CRITICAL_WRITES;
    try {
      process.env.NODE_ENV = "production";
      process.env.MONGODB_URI = "mongodb+srv://placeholder.invalid/portfolio";
      const readyProdDown = await request(instance.app).get("/api/ready").expect(503);
      expect(readyProdDown.body.ready).toBe(false);
      expect(readyProdDown.body.databaseConnected).toBe(false);

      process.env.REQUIRE_DB_FOR_CRITICAL_WRITES = "true";
      const failClosed = await request(instance.app)
        .post("/api/contact")
        .send({
          name: "Alex Security",
          email: "alex@example.com",
          subject: "Audit test",
          message: "Testing fail-closed persistence guard when MongoDB is unavailable.",
        })
        .expect(503);
      expect(failClosed.body.ok).toBe(false);

      process.env.REQUIRE_DB_FOR_CRITICAL_WRITES = "false";
      const fallbackOk = await request(instance.app)
        .post("/api/contact")
        .send({
          name: "Alex Fallback",
          email: "alex2@example.com",
          subject: "Fallback test",
          message: "Testing explicit persisted:false signaling in memory fallback mode.",
        })
        .expect(201);
      expect(fallbackOk.body.ok).toBe(true);
      expect(fallbackOk.body.persisted).toBe(false);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevUri;
      if (prevRequire === undefined) delete process.env.REQUIRE_DB_FOR_CRITICAL_WRITES;
      else process.env.REQUIRE_DB_FOR_CRITICAL_WRITES = prevRequire;
    }
  });

  it("marks admin update creation with persistence status and gates /api/admin/security-logs", async () => {
    await request(instance.app).get("/api/admin/security-logs").expect(401);

    const created = await request(instance.app)
      .post("/api/updates")
      .set("x-admin-key", ADMIN_KEY)
      .send({
        title: "Security Hardening Audit Release",
        body: "Verified CSP enforcement and security audit log persistence.",
        category: "feature",
      })
      .expect(201);
    expect(created.body.id).toMatch(/^u-/);
    expect(typeof created.body.persisted).toBe("boolean");

    const logsRes = await request(instance.app)
      .get("/api/admin/security-logs?limit=50")
      .set("x-admin-key", ADMIN_KEY)
      .expect(200);
    expect(logsRes.body.ok).toBe(true);
    const events = logsRes.body.events.map((l) => l.event);
    expect(events).toContain("admin_unauthorized");
    expect(events).toContain("injection_attempt");
    expect(events).toContain("invalid_file_upload");
    expect(events).toContain("admin_action");
  });

  it("rejects forged Socket.IO ownerToken and blocks cross-session message deletion", async () => {
    const sessA = await mintSession();
    const sessB = await mintSession();

    const sockA = createSocketClient(baseUrl, {
      auth: { token: sessA.token, ownerToken: "forged.invalid.owner.token" },
      transports: ["websocket"],
    });
    const initA = await new Promise((resolve) => sockA.once("chat:init", resolve));
    expect(initA.isOwner).toBe(false);

    const sockB = createSocketClient(baseUrl, {
      auth: { token: sessB.token },
      transports: ["websocket"],
    });
    await new Promise((resolve) => sockB.once("chat:init", resolve));

    const msgPromise = new Promise((resolve) => sockA.once("chat:message", resolve));
    sockA.emit("chat:message", {
      text: "Message owned by A",
      replyTo: { id: "../../bad/id", senderName: "A", text: "ignored" },
    });
    const sent = await msgPromise;
    expect(sent.replyTo).toBeUndefined();

    let deletedFired = false;
    sockA.once("chat:deleted", () => {
      deletedFired = true;
    });
    sockB.emit("chat:delete", { id: sent.id });
    await new Promise((r) => setTimeout(r, 150));
    expect(deletedFired).toBe(false);

    sockA.close();
    sockB.close();

    const logsRes = await request(instance.app)
      .get("/api/admin/security-logs?limit=50")
      .set("x-admin-key", ADMIN_KEY)
      .expect(200);
    const events = logsRes.body.events.map((l) => l.event);
    expect(events).toContain("socket_auth_error");
    expect(events).toContain("socket_unauthorized_delete");
  });

  it("rate-limits brute-force attempts on POST /api/admin/login by IP even across rotated sessions", async () => {
    for (let i = 0; i < 3; i++) {
      await request(instance.app)
        .post("/api/admin/login")
        .send({ apiKey: `wrong-key-attempt-${i}` })
        .expect(401);
    }

    const locked = await request(instance.app)
      .post("/api/admin/login")
      .send({ apiKey: ADMIN_KEY })
      .expect(429);
    expect(locked.body.ok).toBe(false);
    expect(Number(locked.headers["retry-after"])).toBeGreaterThan(0);
  });
});

describe("Security Hardening: Production CORS & Session Mint Rate Limit", () => {
  it("disables localhost CORS in production and removes obsolete x-client-id header", async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let prodInstance;
    try {
      prodInstance = createApp({
        port: 0,
        adminApiKey: ADMIN_KEY,
        sessionSecret: SESSION_SECRET,
      });

      const localCors = await request(prodInstance.app)
        .get("/api/health")
        .set("Origin", "http://localhost:5173")
        .expect(200);
      expect(localCors.headers["access-control-allow-origin"]).toBeUndefined();

      const allowedCors = await request(prodInstance.app)
        .options("/api/health")
        .set("Origin", "https://emman-os-portfolio.com")
        .set("Access-Control-Request-Method", "GET")
        .expect(204);
      expect(allowedCors.headers["access-control-allow-origin"]).toBe("https://emman-os-portfolio.com");
      const allowHeaders = String(allowedCors.headers["access-control-allow-headers"] || "").toLowerCase();
      expect(allowHeaders).not.toContain("x-client-id");
      const exposeHeaders = String(allowedCors.headers["access-control-expose-headers"] || "").toLowerCase();
      expect(exposeHeaders).toContain("x-request-id");
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prodInstance) {
        prodInstance.stopBackgroundTasks();
      }
    }
  });

  it("rate-limits fresh POST /api/session minting by IP while allowing valid session token reuse", async () => {
    const inst = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      sessionMintRateLimitMax: 2,
    });
    try {
      const s1 = await request(inst.app).post("/api/session").expect(201);
      await request(inst.app).post("/api/session").expect(201);
      await request(inst.app).post("/api/session").expect(429);

      const reused = await request(inst.app)
        .post("/api/session")
        .set("Authorization", `Session ${s1.body.token}`)
        .expect(200);
      expect(reused.body.sessionId).toBe(s1.body.sessionId);
    } finally {
      inst.stopBackgroundTasks();
    }
  });
});
