import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ChatModel,
  ContactInquiryModel,
  NoteModel,
  CloudFileModel,
  SnippetModel,
  ProjectLikeModel,
  ProjectFeedbackModel,
  UpdateReactionModel,
  UpdatePinModel,
} from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, "..");
const TEST_PORT = 4399;
const BASE = `http://127.0.0.1:${TEST_PORT}`;
const ADMIN_KEY = "phase4_admin_key_1234567890_abcdef123456";

let serverProc;

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Server did not start in time");
}

async function mintSession() {
  const res = await fetch(`${BASE}/api/session`, { method: "POST" });
  assert.equal(res.status, 201);
  return res.json();
}

test.before(async () => {
  serverProc = spawn(process.execPath, ["index.js"], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NODE_ENV: "test",
      MONGODB_URI: "",
      SESSION_SECRET: "phase4_session_secret_1234567890_abcdef",
      ADMIN_API_KEY: ADMIN_KEY,
    },
    stdio: "pipe",
  });
  await waitForServer();
});

test.after(() => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
});

test("Phase 4: Mongoose schemas define new models, unique indexes, and 30d/180d TTL indexes", () => {
  const findIndex = (schema, predicate) => schema.indexes().find(([fields, opts]) => predicate(fields, opts || {}));

  const chatTtl = findIndex(ChatModel.schema, (f, o) => f.createdAt === 1 && o.expireAfterSeconds === 30 * 24 * 60 * 60);
  assert.ok(chatTtl, "ChatMessageSchema must have a 30-day TTL index on createdAt");

  const inquiryTtl = findIndex(
    ContactInquiryModel.schema,
    (f, o) => f.createdAt === 1 && o.expireAfterSeconds === 180 * 24 * 60 * 60
  );
  assert.ok(inquiryTtl, "ContactInquirySchema must have a 180-day TTL index on createdAt");

  assert.ok(NoteModel.schema.path("sessionId"), "NoteSchema must have sessionId");
  assert.ok(
    findIndex(NoteModel.schema, (f, o) => f.sessionId === 1 && f.id === 1 && o.unique === true),
    "NoteSchema must have unique { sessionId, id } index"
  );

  assert.ok(CloudFileModel.schema.path("sessionId"), "CloudFileSchema must have sessionId");
  assert.ok(
    findIndex(CloudFileModel.schema, (f, o) => f.sessionId === 1 && f.id === 1 && o.unique === true),
    "CloudFileSchema must have unique { sessionId, id } index"
  );

  assert.ok(SnippetModel.schema.path("sessionId"), "SnippetSchema must have sessionId");
  assert.ok(
    findIndex(SnippetModel.schema, (f, o) => f.sessionId === 1 && f.id === 1 && o.unique === true),
    "SnippetSchema must have unique { sessionId, id } index"
  );

  assert.ok(
    findIndex(ProjectLikeModel.schema, (f, o) => f.projectId === 1 && f.sessionId === 1 && o.unique === true),
    "ProjectLikeSchema must have unique { projectId, sessionId } index"
  );

  assert.ok(ProjectFeedbackModel.schema.path("projectId"), "ProjectFeedbackSchema must have projectId");
  assert.ok(ProjectFeedbackModel.schema.path("id"), "ProjectFeedbackSchema must have id");

  assert.ok(
    findIndex(UpdateReactionModel.schema, (f, o) => f.updateId === 1 && f.sessionId === 1 && o.unique === true),
    "UpdateReactionSchema must have unique { updateId, sessionId } index"
  );

  assert.ok(UpdatePinModel.schema.path("updateId"), "UpdatePinSchema must have updateId");
  assert.ok(UpdatePinModel.schema.path("pinned"), "UpdatePinSchema must have pinned");
});

test("Phase 4: memory fallback sets X-Persistence: memory and reports persistence: memory-fallback in /api/health", async () => {
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get("x-persistence"), "memory");
  const health = await healthRes.json();
  assert.equal(health.persistence, "memory-fallback");
  assert.equal(health.database.connected, false);

  const projRes = await fetch(`${BASE}/api/projects`);
  assert.equal(projRes.status, 200);
  assert.equal(projRes.headers.get("x-persistence"), "memory");
});

test("Phase 4: leaderboard sorting is consistent (minesweeper ascending, others descending, case-insensitive)", async () => {
  const minesLower = await fetch(`${BASE}/api/games/leaderboard?game=minesweeper&limit=20`).then((r) => r.json());
  const minesUpper = await fetch(`${BASE}/api/games/leaderboard?game=Minesweeper&limit=20`).then((r) => r.json());
  assert.equal(minesLower.ok, true);
  assert.equal(minesUpper.ok, true);
  assert.deepEqual(
    minesLower.leaderboard.map((e) => e.id),
    minesUpper.leaderboard.map((e) => e.id)
  );
  for (let i = 1; i < minesLower.leaderboard.length; i++) {
    assert.ok(
      minesLower.leaderboard[i - 1].score <= minesLower.leaderboard[i].score,
      "Minesweeper leaderboard must be sorted ascending (fastest first)"
    );
  }

  const snake = await fetch(`${BASE}/api/games/leaderboard?game=snake&limit=20`).then((r) => r.json());
  assert.equal(snake.ok, true);
  for (let i = 1; i < snake.leaderboard.length; i++) {
    assert.ok(
      snake.leaderboard[i - 1].score >= snake.leaderboard[i].score,
      "Snake leaderboard must be sorted descending"
    );
  }

  const all = await fetch(`${BASE}/api/games/leaderboard?game=all&limit=50`).then((r) => r.json());
  assert.equal(all.ok, true);
  const allMines = all.leaderboard.filter((e) => e.game === "minesweeper");
  for (let i = 1; i < allMines.length; i++) {
    assert.ok(allMines[i - 1].score <= allMines[i].score, "Minesweeper entries in game=all must be sorted ascending");
  }
  const allOthers = all.leaderboard.filter((e) => e.game !== "minesweeper");
  for (let i = 1; i < allOthers.length; i++) {
    assert.ok(allOthers[i - 1].score >= allOthers[i].score, "Non-minesweeper entries in game=all must be sorted descending");
  }
});

test("Phase 4: write-through endpoints work cleanly in memory-fallback mode", async () => {
  const s = await mintSession();
  const auth = { "Content-Type": "application/json", Authorization: `Session ${s.token}` };

  const noteRes = await fetch(`${BASE}/api/notes`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ id: "p4-note-1", title: "Phase 4", content: "Write-through check" }),
  });
  assert.equal(noteRes.status, 200);
  assert.equal(noteRes.headers.get("x-persistence"), "memory");

  const fileRes = await fetch(`${BASE}/api/files`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ id: "p4-file-1", name: "p4.txt", content: "hello", type: "text" }),
  });
  assert.equal(fileRes.status, 201);

  const snipRes = await fetch(`${BASE}/api/snippets`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ title: "P4 Snippet", language: "javascript", code: "console.log(4);" }),
  });
  assert.equal(snipRes.status, 201);

  const projects = await fetch(`${BASE}/api/projects`).then((r) => r.json());
  const pid = projects[0].id;
  const likeRes = await fetch(`${BASE}/api/projects/${pid}/like`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({}),
  });
  assert.equal(likeRes.status, 200);

  const fbRes = await fetch(`${BASE}/api/projects/${pid}/feedback`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ author: "Reviewer", rating: 5, comment: "Great persistence work!" }),
  });
  assert.equal(fbRes.status, 201);

  const updatesData = await fetch(`${BASE}/api/updates?limit=5`).then((r) => r.json());
  const updatesList = Array.isArray(updatesData) ? updatesData : updatesData.updates || [];
  assert.ok(updatesList.length > 0, "Expected at least one update");
  const uid = updatesList[0].id;
  const reactRes = await fetch(`${BASE}/api/updates/${uid}/react`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ type: "rocket" }),
  });
  assert.equal(reactRes.status, 200);
  const pinRes = await fetch(`${BASE}/api/updates/${uid}/pin`, {
    method: "POST",
    headers: { "x-admin-key": ADMIN_KEY },
  });
  assert.equal(pinRes.status, 200);
});
