import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, "..");
const TEST_PORT = 4395;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_SESSION_SECRET = "phase2-session-secret-0123456789abcdef0123456789";
const TEST_ADMIN_KEY = "phase2-admin-key-0123456789abcdef0123456789";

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
  throw new Error("Phase 2 test server did not become ready in time");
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

test("Phase 2: admin-gated routes return 401 anonymously and succeed with admin key", async () => {
  const anonChecks = [
    ["POST", "/api/updates", { title: "Hack", body: "Unauthorized update" }],
    ["DELETE", "/api/updates/nonexistent"],
    ["POST", "/api/updates/nonexistent/pin"],
    ["POST", "/api/updates/sync"],
    ["POST", "/api/chat/nonexistent/pin"],
    ["GET", "/api/chat/export"],
    ["POST", "/api/system/logs/clear"],
    ["GET", "/api/contact/inquiries"],
    ["POST", "/api/terminal/exec", { command: "clearlogs" }],
    ["POST", "/api/terminal/exec", { command: "kill 1006" }],
  ];

  for (const [method, endpoint, body] of anonChecks) {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 for anonymous ${method} ${endpoint}, got ${res.status}`);
  }

  const adminClear = await fetch(`${BASE_URL}/api/system/logs/clear`, {
    method: "POST",
    headers: { "x-admin-key": TEST_ADMIN_KEY },
  });
  assert.equal(adminClear.status, 200);

  const sync1 = await fetch(`${BASE_URL}/api/updates/sync`, {
    method: "POST",
    headers: { "x-admin-key": TEST_ADMIN_KEY },
  });
  assert.equal(sync1.status, 200);

  const sync2 = await fetch(`${BASE_URL}/api/updates/sync`, {
    method: "POST",
    headers: { "x-admin-key": TEST_ADMIN_KEY },
  });
  assert.equal(sync2.status, 429);
});

test("Phase 2: guestbook delete requires entry author session or admin", async () => {
  const anonDel = await fetch(`${BASE_URL}/api/guestbook/x`, { method: "DELETE" });
  assert.equal(anonDel.status, 401);

  const sessA = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const sessB = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();

  const createRes = await fetch(`${BASE_URL}/api/guestbook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sessA.token}`,
    },
    body: JSON.stringify({ name: "Alice", message: "Hello portfolio!" }),
  });
  assert.equal(createRes.status, 201);
  const entry = await createRes.json();
  assert.equal(entry.sessionId, sessA.sessionId);

  const delByB = await fetch(`${BASE_URL}/api/guestbook/${entry.id}`, {
    method: "DELETE",
    headers: { Authorization: `Session ${sessB.token}` },
  });
  assert.equal(delByB.status, 403);

  const delByA = await fetch(`${BASE_URL}/api/guestbook/${entry.id}`, {
    method: "DELETE",
    headers: { Authorization: `Session ${sessA.token}` },
  });
  assert.equal(delByA.status, 200);
});

test("Phase 2: notes, files, snippets, and process overrides are isolated per session and whitelist note fields", async () => {
  const sessA = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const sessB = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();

  const noteSyncA = await fetch(`${BASE_URL}/api/notes/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sessA.token}`,
    },
    body: JSON.stringify({
      notes: [
        {
          id: "note-secret-a",
          title: "Secret Note A",
          content: "Private text for A",
          tag: "private",
          color: "amber",
          pinned: true,
          updatedAt: "now",
          injectedField: "should-be-stripped",
        },
      ],
    }),
  });
  assert.equal(noteSyncA.status, 200);
  const syncedA = await noteSyncA.json();
  const savedA = syncedA.notes.find((n) => n.id === "note-secret-a");
  assert.ok(savedA);
  assert.equal("injectedField" in savedA, false);

  const notesForB = await (
    await fetch(`${BASE_URL}/api/notes`, {
      headers: { Authorization: `Session ${sessB.token}` },
    })
  ).json();
  assert.equal(notesForB.some((n) => n.id === "note-secret-a"), false);

  const fileA = await fetch(`${BASE_URL}/api/files`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sessA.token}`,
    },
    body: JSON.stringify({ name: "secret-a.txt", content: "only for A" }),
  });
  assert.equal(fileA.status, 201);
  const filesForB = await (
    await fetch(`${BASE_URL}/api/files`, {
      headers: { Authorization: `Session ${sessB.token}` },
    })
  ).json();
  assert.equal(filesForB.files.some((f) => f.name === "secret-a.txt"), false);

  const snipA = await fetch(`${BASE_URL}/api/snippets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Session ${sessA.token}`,
    },
    body: JSON.stringify({ title: "Secret Snip", language: "javascript", code: "console.log(1)" }),
  });
  assert.equal(snipA.status, 201);
  const snipsForB = await (
    await fetch(`${BASE_URL}/api/snippets`, {
      headers: { Authorization: `Session ${sessB.token}` },
    })
  ).json();
  assert.equal(snipsForB.some((s) => s.title === "Secret Snip"), false);

  const killA = await fetch(`${BASE_URL}/api/system/process/1006/kill`, {
    method: "POST",
    headers: { Authorization: `Session ${sessA.token}` },
  });
  assert.equal(killA.status, 200);

  const procsA = await (
    await fetch(`${BASE_URL}/api/system/processes`, {
      headers: { Authorization: `Session ${sessA.token}` },
    })
  ).json();
  const procsB = await (
    await fetch(`${BASE_URL}/api/system/processes`, {
      headers: { Authorization: `Session ${sessB.token}` },
    })
  ).json();
  assert.equal(procsA.find((p) => p.pid === 1006)?.status, "stopped");
  assert.equal(procsB.find((p) => p.pid === 1006)?.status, "running");
});

test("Phase 2: contact privacy, info disclosure redactions, and strict Vercel CORS", async () => {
  const contactRes = await fetch(`${BASE_URL}/api/contact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Confidential Recruiter",
      email: "recruiter@example.com",
      subject: "Secret Offer Details",
      message: "Let us talk about a senior role.",
    }),
  });
  assert.equal(contactRes.status, 201);

  const feed = await (await fetch(`${BASE_URL}/api/activity/feed`)).json();
  const feedStr = JSON.stringify(feed);
  assert.equal(feedStr.includes("Confidential Recruiter"), false);
  assert.equal(feedStr.includes("Secret Offer Details"), false);
  assert.equal(feedStr.includes("New inquiry received"), true);

  const logs = await (await fetch(`${BASE_URL}/api/system/logs`)).json();
  const logsStr = JSON.stringify(logs);
  assert.equal(logsStr.includes("Confidential Recruiter"), false);
  assert.equal(logsStr.includes("Secret Offer Details"), false);

  const net = await (await fetch(`${BASE_URL}/api/system/network`)).json();
  for (const iface of net.interfaces) {
    assert.equal("mac" in iface, false);
    assert.equal("address" in iface, false);
    assert.equal("netmask" in iface, false);
  }

  const netstat = await (
    await fetch(`${BASE_URL}/api/terminal/exec`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "netstat" }),
    })
  ).json();
  assert.doesNotMatch(netstat.output, /MAC:/i);

  const storage = await (await fetch(`${BASE_URL}/api/system/storage`)).json();
  assert.equal(storage.mountPoint, "/");
  assert.doesNotMatch(storage.storageType, /[A-Z]:\\/);

  const procs = await (await fetch(`${BASE_URL}/api/system/processes`)).json();
  assert.equal(procs[0].pid, 1000);
  assert.equal(procs[0].user, "runtime");

  const rogueCors = await fetch(`${BASE_URL}/api/health`, {
    headers: { Origin: "https://evil-portfolio-phish.vercel.app" },
  });
  assert.equal(rogueCors.headers.get("access-control-allow-origin"), null);
});
