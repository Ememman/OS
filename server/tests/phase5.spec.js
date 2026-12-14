import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { io as createSocketClient } from "socket.io-client";
import { createApp } from "../app.js";
import {
  sanitizeText,
  sanitizePlain,
  sanitizeSafeUrl,
  sanitizeSafeAvatar,
  isValidEmail,
} from "../lib/sanitize.js";
import { evaluateMathExpression } from "../lib/mathParser.js";

const ADMIN_KEY = "vitest_admin_key_1234567890_abcdef123456";
const SESSION_SECRET = "vitest_session_secret_1234567890_abcdef";

describe("Phase 5: Pure sanitizers & calc parser (no server boot)", () => {
  it("strips control characters, validates URLs, allowlists avatars, and validates emails", () => {
    expect(sanitizeText("Hello\x00World\x1F ")).toBe("HelloWorld");
    expect(sanitizePlain("  I'm raw text  ")).toBe("I'm raw text");
    expect(sanitizeSafeUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeSafeUrl("example.com/path")).toBe("https://example.com/path");
    expect(sanitizeSafeAvatar("https://evil.example.com/tracker.png")).toBe("lorelei:guest");
    expect(sanitizeSafeAvatar("https://avatars.githubusercontent.com/u/1?v=4")).toBe(
      "https://avatars.githubusercontent.com/u/1?v=4"
    );
    expect(isValidEmail("dev@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
  });

  it("evaluates safe math expressions and rejects identifiers like constructor", () => {
    expect(evaluateMathExpression("2^3+1")).toBe(9);
    expect(evaluateMathExpression("(14*5)+2^3")).toBe(78);
    expect(evaluateMathExpression("sqrt(81) + abs(-4)")).toBe(13);
    expect(() => evaluateMathExpression("constructor")).toThrow();
    expect(() => evaluateMathExpression("process.exit(1)")).toThrow();
  });
});

describe("Phase 5: Supertest + Socket.IO integration suite", () => {
  let instance;
  let baseUrl;
  let ghCallCount = 0;
  let ghShouldFail = false;

  beforeAll(async () => {
    instance = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      strictRateLimitMax: 25,
      githubStatsFetcher: async () => {
        ghCallCount++;
        if (ghShouldFail) throw new Error("Simulated GitHub failure");
        return {
          ok: true,
          available: true,
          username: "Ememman",
          profileUrl: "https://github.com/Ememman",
          publicRepos: 12,
          totalStars: 34,
          followers: 15,
          topLanguages: [{ name: "TypeScript", percentage: 70, color: "#3178c6" }],
          recentCommits: [{ repo: "Ememman/OS", sha: "abc1234", message: "test commit", time: "2026-12-14T00:00:00Z" }],
        };
      },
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

  it("blocks prototype pollution on update reactions and project likes", async () => {
    const s = await mintSession();
    await request(instance.app)
      .post("/api/updates/__proto__/react")
      .set("Authorization", `Session ${s.token}`)
      .send({ type: "heart" })
      .expect(404);

    await request(instance.app)
      .post("/api/projects/constructor/like")
      .set("Authorization", `Session ${s.token}`)
      .send({})
      .expect(404);

    expect(({}).heart).toBeUndefined();
    expect(({}).total).toBeUndefined();
  });

  it("admin-gating matrix: every protected route returns 401 anonymously", async () => {
    const updatesRes = await request(instance.app).get("/api/updates").expect(200);
    const uid = updatesRes.body[0].id;

    const checks = [
      request(instance.app).post("/api/updates").send({ title: "Anon update", body: "Not allowed here" }),
      request(instance.app).delete(`/api/updates/${uid}`),
      request(instance.app).post(`/api/updates/${uid}/pin`),
      request(instance.app).post("/api/updates/sync"),
      request(instance.app).post("/api/chat/msg-1/pin"),
      request(instance.app).get("/api/chat/export"),
      request(instance.app).post("/api/system/logs/clear"),
      request(instance.app).get("/api/contact/inquiries"),
      request(instance.app).post("/api/terminal/exec").send({ command: "clearlogs" }),
      request(instance.app).post("/api/terminal/exec").send({ command: "kill 1006" }),
    ];

    const responses = await Promise.all(checks);
    for (const r of responses) {
      expect(r.status).toBe(401);
    }

    await request(instance.app)
      .get("/api/contact/inquiries")
      .set("x-admin-key", ADMIN_KEY)
      .expect(200);
  });

  it("isolates notes per session so visitor A notes never appear for visitor B", async () => {
    const sA = await mintSession();
    const sB = await mintSession();

    await request(instance.app)
      .post("/api/notes")
      .set("Authorization", `Session ${sA.token}`)
      .send({ id: "vitest-note-a", title: "Secret A", content: "Only A sees this" })
      .expect(200);

    const aNotes = await request(instance.app)
      .get("/api/notes")
      .set("Authorization", `Session ${sA.token}`)
      .expect(200);
    const bNotes = await request(instance.app)
      .get("/api/notes")
      .set("Authorization", `Session ${sB.token}`)
      .expect(200);

    expect(aNotes.body.some((n) => n.id === "vitest-note-a")).toBe(true);
    expect(bNotes.body.some((n) => n.id === "vitest-note-a")).toBe(false);
  });

  it("enforces session ownership in live Socket.IO chat and supports diagnostics:ping ack", async () => {
    const sA = await mintSession();
    const sB = await mintSession();

    const sockA = createSocketClient(baseUrl, { auth: { token: sA.token, name: "Alice" }, transports: ["websocket"] });
    const sockB = createSocketClient(baseUrl, { auth: { token: sB.token, name: "Bob" }, transports: ["websocket"] });

    try {
      await Promise.all([
        new Promise((res) => sockA.once("chat:init", res)),
        new Promise((res) => sockB.once("chat:init", res)),
      ]);

      const pingAck = await new Promise((res) => sockA.emit("diagnostics:ping", res));
      expect(pingAck.ok).toBe(true);
      expect(typeof pingAck.serverTs).toBe("number");

      const sendAck = await new Promise((res) =>
        sockA.emit("chat:message", { text: "Hello from Alice" }, res)
      );
      expect(sendAck.ok).toBe(true);
      const msgId = sendAck.message.id;

      const delByB = await new Promise((res) => sockB.emit("chat:delete", { id: msgId }, res));
      expect(delByB.ok).toBe(false);

      const delByA = await new Promise((res) => sockA.emit("chat:delete", { id: msgId }, res));
      expect(delByA.ok).toBe(true);
    } finally {
      sockA.disconnect();
      sockB.disconnect();
    }
  });

  it("enforces Zod validation with consistent 400 errors", async () => {
    const badContact = await request(instance.app)
      .post("/api/contact")
      .send({ name: "A", email: "bad-email", message: "hi" })
      .expect(400);
    expect(badContact.body.ok).toBe(false);
    expect(badContact.body.error).toBe("Validation Error");
    expect(Array.isArray(badContact.body.details)).toBe(true);

    const calcGood = await request(instance.app)
      .post("/api/terminal/exec")
      .send({ command: "calc 2^3+1" })
      .expect(200);
    expect(calcGood.body.output).toBe("2^3+1 = 9");

    await request(instance.app)
      .post("/api/terminal/exec")
      .send({ command: "calc constructor" })
      .expect(400);
  });

  it("enforces leaderboard anti-cheat (runId, rate check, single-use, name binding)", async () => {
    const sA = await mintSession();
    const sB = await mintSession();

    const startRes = await request(instance.app)
      .post("/api/games/run-start")
      .set("Authorization", `Session ${sA.token}`)
      .send({ game: "snake" })
      .expect(201);

    await new Promise((r) => setTimeout(r, 1100));

    await request(instance.app)
      .post("/api/games/leaderboard")
      .set("Authorization", `Session ${sA.token}`)
      .send({ game: "snake", player: "VitestAce", score: 50, runId: startRes.body.runId })
      .expect(201);

    await request(instance.app)
      .post("/api/games/leaderboard")
      .set("Authorization", `Session ${sA.token}`)
      .send({ game: "snake", player: "VitestAce", score: 55, runId: startRes.body.runId })
      .expect(409);

    const startB = await request(instance.app)
      .post("/api/games/run-start")
      .set("Authorization", `Session ${sB.token}`)
      .send({ game: "snake" })
      .expect(201);

    await new Promise((r) => setTimeout(r, 1100));

    await request(instance.app)
      .post("/api/games/leaderboard")
      .set("Authorization", `Session ${sB.token}`)
      .send({ game: "snake", player: "VitestAce", score: 40, runId: startB.body.runId })
      .expect(409);
  });

  it("enforces rate limiting with 429 and Retry-After header", async () => {
    const limitedApp = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      generalRateLimitMax: 3,
    });
    await request(limitedApp.app).get("/api/health").expect(200);
    await request(limitedApp.app).get("/api/health").expect(200);
    await request(limitedApp.app).get("/api/health").expect(200);
    const blocked = await request(limitedApp.app).get("/api/health").expect(429);
    expect(blocked.headers["retry-after"]).toBeTruthy();
    limitedApp.stopBackgroundTasks();
  });

  it("telemetry honesty: real cached /api/github/stats, explicit simulated flag in diagnostics, virtual processes", async () => {
    const gh1 = await request(instance.app).get("/api/github/stats").expect(200);
    expect(gh1.body.username).toBe("Ememman");
    expect(gh1.body.available).toBe(true);
    expect(gh1.body.cached).toBe(false);
    expect(ghCallCount).toBe(1);

    const gh2 = await request(instance.app).get("/api/github/stats").expect(200);
    expect(gh2.body.cached).toBe(true);
    expect(ghCallCount).toBe(1);

    const failingApp = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      githubStatsFetcher: async () => {
        throw new Error("Offline");
      },
    });
    const ghFail = await request(failingApp.app).get("/api/github/stats").expect(503);
    expect(ghFail.body.available).toBe(false);
    expect(ghFail.body.username).toBe("Ememman");
    failingApp.stopBackgroundTasks();

    const diagSim = await request(instance.app).get("/api/system/diagnostics").expect(200);
    expect(diagSim.body.simulated).toBe(true);
    expect(diagSim.body.compositorFps).toBeNull();

    const diagMeasured = await request(instance.app)
      .get("/api/system/diagnostics?fps=60&pingMs=14")
      .expect(200);
    expect(diagMeasured.body.simulated).toBe(false);
    expect(diagMeasured.body.compositorFps).toBe(60);
    expect(diagMeasured.body.roundtripPingMs).toBe(14);

    const procs = await request(instance.app).get("/api/system/processes").expect(200);
    expect(Array.isArray(procs.body)).toBe(true);
    expect(procs.body.every((p) => p.virtual === true)).toBe(true);
  });
});
