import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { io as createSocketClient } from "socket.io-client";
import { createApp } from "../app.js";
import { DailyAnalyticsModel, ContactInquiryModel, ChatModel } from "../db.js";

const ADMIN_KEY = "phase6_admin_key_1234567890_abcdef123456";
const SESSION_SECRET = "phase6_session_secret_1234567890_abcdef";

describe("Phase 6: Features (Contact, Owner Console, AI Assistant, Channels, Visitor Analytics)", () => {
  let instance;
  let baseUrl;
  let aiCallCount = 0;

  beforeAll(async () => {
    process.env.AI_DAILY_BUDGET = "2";
    instance = createApp({
      port: 0,
      adminApiKey: ADMIN_KEY,
      sessionSecret: SESSION_SECRET,
      assistantProvider: async ({ question, maxTokens, systemPrompt }) => {
        aiCallCount++;
        expect(maxTokens).toBe(400);
        expect(systemPrompt).toContain("James Emmanuel Mendoza");
        return { answer: `AI answer about: ${question}`, provider: "mock" };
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
    delete process.env.AI_DAILY_BUDGET;
    instance.stopBackgroundTasks();
    await new Promise((resolve) => instance.io.close(() => resolve()));
    await new Promise((resolve) => instance.server.close(() => resolve()));
  });

  async function mintSession() {
    const res = await request(instance.app).post("/api/session").expect(201);
    return res.body;
  }

  it("exposes Phase 6 Mongoose schema fields (DailyAnalyticsModel, inquiry status, chat channel & isOwner)", () => {
    expect(DailyAnalyticsModel.schema.path("date")).toBeTruthy();
    expect(DailyAnalyticsModel.schema.path("uniqueSessions")).toBeTruthy();
    expect(DailyAnalyticsModel.schema.path("latencyP95Ms")).toBeTruthy();
    expect(ContactInquiryModel.schema.path("status")).toBeTruthy();
    expect(ChatModel.schema.path("channel")).toBeTruthy();
    expect(ChatModel.schema.path("isOwner")).toBeTruthy();
  });

  it("supports GET /api/availability, contact honeypot drop, and admin inquiry status updates", async () => {
    const avail = await request(instance.app).get("/api/availability").expect(200);
    expect(avail.body.ok).toBe(true);
    expect(typeof avail.body.available).toBe("boolean");

    const loginFail = await request(instance.app)
      .post("/api/admin/login")
      .send({ apiKey: "wrong-key" })
      .expect(401);
    expect(loginFail.body.ok).toBe(false);

    const loginOk = await request(instance.app)
      .post("/api/admin/login")
      .send({ apiKey: ADMIN_KEY })
      .expect(200);
    expect(loginOk.body.ok).toBe(true);
    expect(loginOk.body.token).toBeTruthy();
    expect(loginOk.body.expiresInSeconds).toBe(43200);
    const ownerToken = loginOk.body.token;

    await request(instance.app)
      .post("/api/contact")
      .send({
        name: "Spam Bot",
        email: "bot@spam.example",
        message: "Buy links now please!",
        website: "https://spam.example",
      })
      .expect(201);

    const afterBot = await request(instance.app)
      .get("/api/contact/inquiries")
      .set("Authorization", `Owner ${ownerToken}`)
      .expect(200);
    expect(afterBot.body.inquiries.some((i) => i.email === "bot@spam.example")).toBe(false);

    const realPost = await request(instance.app)
      .post("/api/contact")
      .send({
        name: "Recruiter Jane",
        email: "jane@techcorp.example",
        subject: "Full-Time Role",
        message: "We loved Portfolio OS and would love to chat.",
      })
      .expect(201);
    expect(realPost.body.id).toBeTruthy();

    await request(instance.app)
      .patch(`/api/contact/inquiries/${realPost.body.id}/status`)
      .send({ status: "replied" })
      .expect(401);

    const patchOk = await request(instance.app)
      .patch(`/api/contact/inquiries/${realPost.body.id}/status`)
      .set("Authorization", `Owner ${ownerToken}`)
      .send({ status: "replied" })
      .expect(200);
    expect(patchOk.body.inquiry.status).toBe("replied");

    const overview = await request(instance.app)
      .get("/api/admin/overview")
      .set("Authorization", `Owner ${ownerToken}`)
      .expect(200);
    expect(overview.body.ok).toBe(true);
    expect(overview.body.inquiries.some((i) => i.id === realPost.body.id && i.status === "replied")).toBe(true);
  });

  it("assigns server-side owner badge and supports #general, #projects, #feedback chat channels", async () => {
    const loginOk = await request(instance.app)
      .post("/api/admin/login")
      .send({ apiKey: ADMIN_KEY })
      .expect(200);
    const ownerToken = loginOk.body.token;
    const visitorSess = await mintSession();

    const ownerSock = createSocketClient(baseUrl, {
      auth: { ownerToken, name: "James" },
      transports: ["websocket"],
    });
    const visitorSock = createSocketClient(baseUrl, {
      auth: { token: visitorSess.token, name: "GuestDev", isOwner: true },
      transports: ["websocket"],
    });

    try {
      const [ownerInit, visitorInit] = await Promise.all([
        new Promise((res) => ownerSock.once("chat:init", res)),
        new Promise((res) => visitorSock.once("chat:init", res)),
      ]);

      expect(ownerInit.isOwner).toBe(true);
      expect(visitorInit.isOwner).toBe(false);
      expect(ownerInit.channels).toEqual(["general", "projects", "feedback"]);

      const ownerMsgAck = await new Promise((res) =>
        ownerSock.emit("chat:message", { text: "Welcome to #projects!", channel: "projects" }, res)
      );
      expect(ownerMsgAck.ok).toBe(true);
      expect(ownerMsgAck.message.isOwner).toBe(true);
      expect(ownerMsgAck.message.channel).toBe("projects");

      const visitorMsgAck = await new Promise((res) =>
        visitorSock.emit("chat:message", { text: "Great feedback here", channel: "invalid-chan" }, res)
      );
      expect(visitorMsgAck.ok).toBe(true);
      expect(visitorMsgAck.message.isOwner).toBe(false);
      expect(visitorMsgAck.message.channel).toBe("general");
    } finally {
      ownerSock.disconnect();
      visitorSock.disconnect();
    }
  });

  it("AI Portfolio Assistant enforces <= 300 chars, daily budget fallback, and hourly session rate limit", async () => {
    const s = await mintSession();

    await request(instance.app)
      .post("/api/assistant")
      .set("Authorization", `Session ${s.token}`)
      .send({ message: "a".repeat(301) })
      .expect(400);

    const r1 = await request(instance.app)
      .post("/api/assistant")
      .set("Authorization", `Session ${s.token}`)
      .send({ message: "What projects did James build?" })
      .expect(200);
    expect(r1.body.mode).toBe("ai");

    const r2 = await request(instance.app)
      .post("/api/assistant")
      .set("Authorization", `Session ${s.token}`)
      .send({ message: "Tell me about DevTrack" })
      .expect(200);
    expect(r2.body.mode).toBe("ai");
    expect(aiCallCount).toBe(2);

    // 3rd call hits daily budget (2) and cleanly falls back to normal search
    const r3 = await request(instance.app)
      .post("/api/assistant")
      .set("Authorization", `Session ${s.token}`)
      .send({ message: "Tell me about Reneverse" })
      .expect(200);
    expect(r3.body.mode).toBe("fallback-search");
    expect(r3.body.budgetExceeded).toBe(true);
    expect(aiCallCount).toBe(2);

    // Remaining calls up to 10/hour/session pass, 11th returns 429
    for (let i = 4; i <= 10; i++) {
      await request(instance.app)
        .post("/api/assistant")
        .set("Authorization", `Session ${s.token}`)
        .send({ message: `Query ${i}` })
        .expect(200);
    }
    const r11 = await request(instance.app)
      .post("/api/assistant")
      .set("Authorization", `Session ${s.token}`)
      .send({ message: "Over hourly session limit" })
      .expect(429);
    expect(r11.headers["retry-after"]).toBeTruthy();
  });

  it("records visitor analytics (sessionId-only unique sessions, project views, API p50/p95 latency)", async () => {
    const s = await mintSession();
    const projectsRes = await request(instance.app).get("/api/projects").expect(200);
    const pid = projectsRes.body[0].id;

    await request(instance.app)
      .post(`/api/projects/${pid}/view`)
      .set("Authorization", `Session ${s.token}`)
      .expect(200);

    const analytics = await request(instance.app)
      .get("/api/analytics/visitors")
      .set("Authorization", `Session ${s.token}`)
      .expect(200);

    expect(analytics.body.ok).toBe(true);
    expect(analytics.body.today.uniqueSessions).toBeGreaterThanOrEqual(1);
    expect(analytics.body.latency.sampleCount).toBeGreaterThanOrEqual(1);
    expect(typeof analytics.body.latency.p50Ms).toBe("number");
    expect(typeof analytics.body.latency.p95Ms).toBe("number");
    expect(analytics.body.topProjects.some((p) => p.id === pid && p.views >= 1)).toBe(true);
  });
});
