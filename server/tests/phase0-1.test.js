import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, "..");
const TEST_PORT = 4391;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const WS_URL = `ws://127.0.0.1:${TEST_PORT}/socket.io/?EIO=4&transport=websocket`;
const TEST_SESSION_SECRET = "test-session-secret-0123456789abcdef0123456789";
const TEST_ADMIN_KEY = "test-admin-key-0123456789abcdef0123456789";

let serverProc = null;

async function waitForServerReady(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error("Test server did not become ready in time");
}

function createTestSocket(auth = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const events = [];
    const waiters = [];
    const ackCallbacks = new Map();
    let nextAckId = 1;
    let connected = false;

    const timer = setTimeout(() => {
      if (!connected) reject(new Error("Socket.IO handshake timed out"));
    }, 6000);

    const dispatch = (name, payload) => {
      events.push({ name, payload });
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.name === name && (!w.predicate || w.predicate(payload))) {
          clearTimeout(w.timeout);
          waiters.splice(i, 1);
          w.resolve(payload);
        }
      }
    };

    const client = {
      ws,
      events,
      emit(event, payload, withAck = false) {
        if (!withAck) {
          ws.send(`42${JSON.stringify([event, payload])}`);
          return Promise.resolve(null);
        }
        const id = nextAckId++;
        return new Promise((res, rej) => {
          const t = setTimeout(() => {
            ackCallbacks.delete(id);
            rej(new Error(`Ack timed out for ${event}`));
          }, 4000);
          ackCallbacks.set(id, (arg) => {
            clearTimeout(t);
            res(arg);
          });
          ws.send(`42${id}${JSON.stringify([event, payload])}`);
        });
      },
      waitFor(name, predicate = null, timeoutMs = 4000) {
        const idx = events.findIndex((e) => e.name === name && (!predicate || predicate(e.payload)));
        if (idx !== -1) {
          const hit = events.splice(idx, 1)[0];
          return Promise.resolve(hit.payload);
        }
        return new Promise((res, rej) => {
          const timeout = setTimeout(() => {
            rej(new Error(`Timed out waiting for socket event: ${name}`));
          }, timeoutMs);
          waiters.push({ name, predicate, resolve: res, timeout });
        });
      },
      close() {
        ws.close();
      },
    };

    ws.addEventListener("message", (evt) => {
      const data = String(evt.data || "");
      if (data.startsWith("0")) {
        ws.send(`40${JSON.stringify(auth)}`);
      } else if (data === "2") {
        ws.send("3");
      } else if (data.startsWith("40")) {
        if (!connected) {
          connected = true;
          clearTimeout(timer);
          resolve(client);
        }
      } else if (data.startsWith("42")) {
        try {
          const [name, payload] = JSON.parse(data.slice(2));
          dispatch(name, payload);
        } catch {}
      } else if (data.startsWith("43")) {
        const match = /^43(\d+)(\[[\s\S]*\])$/.exec(data);
        if (match) {
          const ackId = Number(match[1]);
          const cb = ackCallbacks.get(ackId);
          if (cb) {
            ackCallbacks.delete(ackId);
            const arr = JSON.parse(match[2]);
            cb(arr[0]);
          }
        }
      }
    });

    ws.addEventListener("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

before(async () => {
  serverProc = spawn(process.execPath, ["index.js"], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NODE_ENV: "test",
      SKIP_STARTUP_SYNC: "true",
      MONGODB_URI: "",
      SESSION_SECRET: TEST_SESSION_SECRET,
      ADMIN_API_KEY: TEST_ADMIN_KEY,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForServerReady(BASE_URL);
});

after(() => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill("SIGTERM");
  }
});

test("Phase 1: __proto__ update reaction returns 404 and does not pollute Object.prototype", async () => {
  const res = await fetch(`${BASE_URL}/api/updates/__proto__/react`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "heart" }),
  });
  assert.equal(res.status, 404);

  const rxRes = await fetch(`${BASE_URL}/api/updates/reactions`);
  assert.equal(rxRes.status, 200);
  const rxData = await rxRes.json();
  assert.equal(rxData.counts.__proto__?.heart, undefined);
  assert.equal(({}).heart, undefined);
  assert.equal(({}).total, undefined);
});

test("Phase 1: constructor project like returns 404 and does not poison stats/analytics", async () => {
  const res = await fetch(`${BASE_URL}/api/projects/constructor/like`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "like" }),
  });
  assert.equal(res.status, 404);

  const statsRes = await fetch(`${BASE_URL}/api/projects/stats`);
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(typeof stats.totalLikes, "number");
  assert.equal(Number.isFinite(stats.totalLikes), true);

  const analyticsRes = await fetch(`${BASE_URL}/api/analytics`);
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.equal(typeof analytics.totalProjectStars, "number");
  assert.equal(Number.isFinite(analytics.totalProjectStars), true);
});

test("Phase 1: POST /api/session issues signed token and reuses valid token", async () => {
  const res1 = await fetch(`${BASE_URL}/api/session`, { method: "POST" });
  assert.equal(res1.status, 201);
  const s1 = await res1.json();
  assert.equal(s1.ok, true);
  assert.match(s1.sessionId, /^[A-Za-z0-9]{12}$/);
  assert.equal(s1.token.split(".").length, 2);

  const res2 = await fetch(`${BASE_URL}/api/session`, {
    method: "POST",
    headers: { Authorization: `Session ${s1.token}` },
  });
  assert.equal(res2.status, 200);
  const s2 = await res2.json();
  assert.equal(s2.sessionId, s1.sessionId);
  assert.equal(s2.token, s1.token);

  const resTampered = await fetch(`${BASE_URL}/api/session`, {
    method: "POST",
    headers: { Authorization: `Session ${s1.token}tampered` },
  });
  assert.equal(resTampered.status, 201);
  const s3 = await resTampered.json();
  assert.notEqual(s3.sessionId, s1.sessionId);
});

test("Phase 1: visitor A and B isolation, no clientId leak, reserved names blocked", async () => {
  const sessA = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const sessB = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();

  const sockA = await createTestSocket({ token: sessA.token, name: "VisitorAlpha" });
  const initA = await sockA.waitFor("chat:init");
  assert.equal(initA.sessionId, sessA.sessionId);

  const sockB = await createTestSocket({ token: sessB.token, name: "VisitorBeta" });
  const initB = await sockB.waitFor("chat:init");
  assert.equal(initB.sessionId, sessB.sessionId);

  const usersRes = await fetch(`${BASE_URL}/api/chat/users`);
  assert.equal(usersRes.status, 200);
  const users = await usersRes.json();
  assert.ok(Array.isArray(users) && users.length >= 2);
  for (const u of users) {
    assert.equal("clientId" in u, false, "clientId must never be exposed in /api/chat/users");
    assert.equal(typeof u.sessionId, "string");
  }

  const sendAck = await sockA.emit(
    "chat:message",
    { text: "Hello from A", senderId: sessB.sessionId, senderName: "Admin" },
    true
  );
  assert.equal(sendAck.ok, true);
  assert.equal(sendAck.message.sessionId, sessA.sessionId);
  assert.equal("senderId" in sendAck.message, false);
  assert.equal(sendAck.message.name, "VisitorAlpha");
  const msgId = sendAck.message.id;

  const delAckFromB = await sockB.emit("chat:delete", { id: msgId, senderId: sessA.sessionId }, true);
  assert.equal(delAckFromB.ok, false);

  const unauthDelRes = await fetch(`${BASE_URL}/api/chat/${msgId}`, {
    method: "DELETE",
    headers: { "x-client-id": sessA.sessionId },
  });
  assert.equal(unauthDelRes.status, 401);

  const wrongOwnerDelRes = await fetch(`${BASE_URL}/api/chat/${msgId}`, {
    method: "DELETE",
    headers: { Authorization: `Session ${sessB.token}` },
  });
  assert.equal(wrongOwnerDelRes.status, 403);

  const reactedPromise = sockA.waitFor("chat:reacted", (p) => p.id === msgId);
  await sockB.emit("chat:react", { id: msgId, key: "heart", senderId: sessA.sessionId, action: "add" });
  const reacted = await reactedPromise;
  assert.equal(reacted.sessionId, sessB.sessionId);
  assert.equal(reacted.userReactions[sessB.sessionId], "heart");
  assert.equal(reacted.userReactions[sessA.sessionId], undefined);

  const renameAck = await sockB.emit("chat:rename", "Ememman", true);
  assert.equal(renameAck.ok, false);

  const exportRes = await fetch(`${BASE_URL}/api/chat/export`, {
    headers: { "x-admin-key": TEST_ADMIN_KEY },
  });
  assert.equal(exportRes.status, 200);
  const exported = await exportRes.json();
  for (const m of exported.messages) {
    assert.equal("clientId" in m, false);
    assert.equal("senderId" in m, false);
  }

  const ownerDelRes = await fetch(`${BASE_URL}/api/chat/${msgId}`, {
    method: "DELETE",
    headers: { Authorization: `Session ${sessA.token}` },
  });
  assert.equal(ownerDelRes.status, 200);

  sockA.close();
  sockB.close();
});

test("Phase 0: /api/search does not crash, terminal ps/top/kill/motd/guestbook/updates work, minesweeper rejects 0", async () => {
  const searchRes = await fetch(`${BASE_URL}/api/search?q=react`);
  assert.equal(searchRes.status, 200);
  const searchJson = await searchRes.json();
  assert.equal(searchJson.ok, true);

  for (const command of ["ps", "top", "motd", "guestbook", "updates"]) {
    const res = await fetch(`${BASE_URL}/api/terminal/exec`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
    });
    assert.equal(res.status, 200, `terminal command '${command}' failed`);
    const body = await res.json();
    assert.equal(body.ok, true);
    if (command === "motd") {
      assert.match(body.output, /18 Built-in Desktop Modules/);
    }
    if (command === "updates") {
      assert.doesNotMatch(body.output, /☕/);
    }
  }

  const sess = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const procs = await (
    await fetch(`${BASE_URL}/api/system/processes`, {
      headers: { Authorization: `Session ${sess.token}` },
    })
  ).json();
  assert.ok(Array.isArray(procs) && procs.length > 0);
  const killPid = procs[procs.length - 1].pid;
  const killRes = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sess.token}`,
      "x-admin-key": TEST_ADMIN_KEY,
    },
    body: JSON.stringify({ command: `kill ${killPid}` }),
  });
  assert.equal(killRes.status, 200);
  const afterProcs = await (
    await fetch(`${BASE_URL}/api/system/processes`, {
      headers: { Authorization: `Session ${sess.token}` },
    })
  ).json();
  assert.equal(afterProcs.find((p) => p.pid === killPid)?.status, "stopped");

  const mineRes = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sess.token}`,
    },
    body: JSON.stringify({ game: "minesweeper", player: "ZeroCheater", score: 0 }),
  });
  assert.equal(mineRes.status, 400);
});

test("Phase 1: production startup refuses missing or short SESSION_SECRET / ADMIN_API_KEY", async () => {
  const exitCode = await new Promise((resolve) => {
    const child = spawn(process.execPath, ["index.js"], {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        PORT: "4392",
        NODE_ENV: "production",
        SESSION_SECRET: "too-short",
        ADMIN_API_KEY: "too-short",
        MONGODB_URI: "",
      },
      stdio: "ignore",
    });
    child.on("exit", (code) => resolve(code));
  });
  assert.notEqual(exitCode, 0);
});
