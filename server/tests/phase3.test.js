import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, "..");
const TEST_PORT = 4397;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_SESSION_SECRET = "phase3-session-secret-0123456789abcdef0123456789";
const TEST_ADMIN_KEY = "phase3-admin-key-0123456789abcdef0123456789";
const TEST_PUBLIC_API_URL = "https://api.portfolio-os.example";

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
  throw new Error("Phase 3 test server did not become ready in time");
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
      PUBLIC_API_URL: TEST_PUBLIC_API_URL,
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

test("Phase 3: recursive-descent calc parser evaluates safe math and rejects identifiers", async () => {
  const ok1 = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "calc (14*5)+2^3" }),
  });
  assert.equal(ok1.status, 200);
  const b1 = await ok1.json();
  assert.equal(b1.output, "(14*5)+2^3 = 78");

  const ok2 = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "calc sqrt(16) + abs(-5) + floor(pi)" }),
  });
  assert.equal(ok2.status, 200);
  const b2 = await ok2.json();
  assert.equal(b2.output, "sqrt(16) + abs(-5) + floor(pi) = 12");

  const badIdent = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "calc constructor" }),
  });
  assert.equal(badIdent.status, 400);

  const divZero = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "calc 10 / 0" }),
  });
  assert.equal(divZero.status, 400);

  const tooLong = await fetch(`${BASE_URL}/api/terminal/exec`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: `calc ${"1+".repeat(70)}1` }),
  });
  assert.equal(tooLong.status, 400);
});

test("Phase 3: per-session deduplication for project likes, update reactions, and guestbook reactions", async () => {
  const sessA = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const sessB = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();

  const like1 = await (
    await fetch(`${BASE_URL}/api/projects/os-portfolio/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({ action: "like" }),
    })
  ).json();
  const like2 = await (
    await fetch(`${BASE_URL}/api/projects/os-portfolio/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({ action: "like" }),
    })
  ).json();
  assert.equal(like1.count, 1);
  assert.equal(like2.count, 1);

  const unlikeByB = await (
    await fetch(`${BASE_URL}/api/projects/os-portfolio/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessB.token}` },
      body: JSON.stringify({ action: "unlike" }),
    })
  ).json();
  assert.equal(unlikeByB.count, 1);

  const updatesList = await (await fetch(`${BASE_URL}/api/updates`)).json();
  const updateId = updatesList[0].id;
  const rx1 = await (
    await fetch(`${BASE_URL}/api/updates/${updateId}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({ type: "heart" }),
    })
  ).json();
  const rx2 = await (
    await fetch(`${BASE_URL}/api/updates/${updateId}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({ type: "fire" }),
    })
  ).json();
  assert.equal(rx1.count, 1);
  assert.equal(rx2.count, 1);
  assert.equal(rx2.reactions.heart, 0);
  assert.equal(rx2.reactions.fire, 1);

  const gbEntry = await (
    await fetch(`${BASE_URL}/api/guestbook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({
        name: "O'Brien",
        message: "I'm loving this OS!",
        avatar: "https://evil.tracker.example/pixel.png",
      }),
    })
  ).json();
  assert.equal(gbEntry.name, "O'Brien");
  assert.equal(gbEntry.message, "I'm loving this OS!");
  assert.equal(gbEntry.avatar, "lorelei:guest");

  const gbLikeA = await (
    await fetch(`${BASE_URL}/api/guestbook/${gbEntry.id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
      body: JSON.stringify({ action: "like" }),
    })
  ).json();
  const gbUnlikeB = await (
    await fetch(`${BASE_URL}/api/guestbook/${gbEntry.id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessB.token}` },
      body: JSON.stringify({ action: "unlike" }),
    })
  ).json();
  assert.equal(gbLikeA.reactions, 1);
  assert.equal(gbUnlikeB.reactions, 1);
});

test("Phase 3: size caps (snippets, notes, files, avatars)", async () => {
  const sess = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const auth = { "Content-Type": "application/json", Authorization: `Session ${sess.token}` };

  const bigSnip = await fetch(`${BASE_URL}/api/snippets`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ title: "TooBig", language: "javascript", code: "a".repeat(25000) }),
  });
  assert.equal(bigSnip.status, 400);

  const bigNote = await fetch(`${BASE_URL}/api/notes`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ id: "big-note-1", title: "Big", content: "x".repeat(60000) }),
  });
  assert.equal(bigNote.status, 400);

  const bigFile = await fetch(`${BASE_URL}/api/files`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ name: "big.txt", content: "y".repeat(120000) }),
  });
  assert.equal(bigFile.status, 400);

  const bigAvatarRes = await fetch(`${BASE_URL}/api/guestbook`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      name: "AvatarTester",
      message: "Checking 30KB avatar cap",
      avatar: `data:image/png;base64,${"A".repeat(40000)}`,
    }),
  });
  assert.equal(bigAvatarRes.status, 201);
  const bigAvatarEntry = await bigAvatarRes.json();
  assert.equal(bigAvatarEntry.avatar, "lorelei:guest");
});

test("Phase 3: leaderboard anti-cheat (runId, rate check, single-use, player name binding)", async () => {
  const sessA = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();
  const sessB = await (await fetch(`${BASE_URL}/api/session`, { method: "POST" })).json();

  const noRun = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
    body: JSON.stringify({ game: "snake", player: "SpeedRunner", score: 10 }),
  });
  assert.equal(noRun.status, 400);

  const startRes = await fetch(`${BASE_URL}/api/games/run-start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
    body: JSON.stringify({ game: "snake" }),
  });
  assert.equal(startRes.status, 201);
  const { runId } = await startRes.json();

  await new Promise((r) => setTimeout(r, 1100));

  const cheatRes = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
    body: JSON.stringify({ game: "snake", runId, player: "SpeedRunner", score: 50000 }),
  });
  assert.equal(cheatRes.status, 400);

  const legitRes = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
    body: JSON.stringify({ game: "snake", runId, player: "SpeedRunner", score: 20 }),
  });
  assert.equal(legitRes.status, 201);

  const replayRes = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessA.token}` },
    body: JSON.stringify({ game: "snake", runId, player: "SpeedRunner", score: 20 }),
  });
  assert.equal(replayRes.status, 409);

  const startB = await (
    await fetch(`${BASE_URL}/api/games/run-start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Session ${sessB.token}` },
      body: JSON.stringify({ game: "snake" }),
    })
  ).json();
  await new Promise((r) => setTimeout(r, 1100));

  const squatRes = await fetch(`${BASE_URL}/api/games/leaderboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Session ${sessB.token}` },
    body: JSON.stringify({ game: "snake", runId: startB.runId, player: "SpeedRunner", score: 10 }),
  });
  assert.equal(squatRes.status, 409);
});

test("Phase 3: benchmark cache + 6/min rate limit, Helmet CSP, and PUBLIC_API_URL in OpenAPI", async () => {
  const b1 = await (await fetch(`${BASE_URL}/api/system/benchmark`, { method: "POST" })).json();
  const b2 = await (await fetch(`${BASE_URL}/api/system/benchmark`, { method: "POST" })).json();
  assert.equal(b1.cached, false);
  assert.equal(b2.cached, true);

  for (let i = 0; i < 4; i++) {
    await fetch(`${BASE_URL}/api/system/benchmark`, { method: "POST" });
  }
  const b7 = await fetch(`${BASE_URL}/api/system/benchmark`, { method: "POST" });
  assert.equal(b7.status, 429);

  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const csp = healthRes.headers.get("content-security-policy") || "";
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);

  const docsRes = await fetch(`${BASE_URL}/docs`);
  assert.equal(docsRes.status, 200);
  assert.equal(docsRes.headers.get("content-security-policy"), null);

  const openapiRes = await fetch(`${BASE_URL}/api/openapi.json`, {
    headers: { Host: "evil-spoofed-host.example" },
  });
  const spec = await openapiRes.json();
  assert.equal(spec.servers[0].url, TEST_PUBLIC_API_URL);
});
