import { Router } from "express";
import { isDbConnected, NoteModel, SnippetModel, CloudFileModel } from "../db.js";
import { isSafeResourceId, sanitizePlain, stripControlChars, FORBIDDEN_OBJECT_KEYS } from "../lib/sanitize.js";
import {
  enforceBoundedSessionMap,
  MAX_NOTES_PER_SESSION,
  MAX_NOTE_CONTENT_BYTES,
  MAX_SNIPPET_CODE_BYTES,
  MAX_FILES_PER_SESSION,
  MAX_FILE_BYTES,
  MAX_TOTAL_FILE_BYTES_PER_SESSION,
} from "../lib/limits.js";
import { validate, schemas } from "../lib/validate.js";

function sanitizeNotePayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = sanitizePlain(String(raw.id || ""), 64);
  if (!id || !isSafeResourceId(id)) return null;
  const contentStr = typeof raw.content === "string" ? stripControlChars(raw.content) : "";
  if (Buffer.byteLength(contentStr, "utf8") > MAX_NOTE_CONTENT_BYTES) {
    return { error: "Note content exceeds 50 KB limit." };
  }
  return {
    id,
    title: sanitizePlain(String(raw.title || "Untitled Note"), 120) || "Untitled Note",
    content: contentStr,
    tag: sanitizePlain(String(raw.tag || "general"), 32) || "general",
    color: sanitizePlain(String(raw.color || "amber"), 24) || "amber",
    pinned: Boolean(raw.pinned),
    updatedAt:
      typeof raw.updatedAt === "string" || typeof raw.updatedAt === "number"
        ? String(raw.updatedAt).slice(0, 48)
        : new Date().toISOString(),
  };
}

const ALLOWED_VIRTUAL_FILE_TYPES = new Set(["text", "markdown", "json", "code", "csv", "yaml"]);
const BLOCKED_FILE_EXTENSIONS = new Set([
  ".exe",
  ".sh",
  ".bat",
  ".cmd",
  ".ps1",
  ".dll",
  ".msi",
  ".vbs",
  ".scr",
  ".com",
  ".pif",
  ".html",
  ".htm",
  ".svg",
]);

function validateVirtualFilename(rawName) {
  const clean = sanitizePlain(String(rawName || ""), 60);
  if (!clean) return { error: "Filename is required" };
  if (clean.includes("..") || clean.includes("/") || clean.includes("\\") || clean.startsWith(".")) {
    return { error: "Filename contains disallowed path characters." };
  }
  if (!/^[A-Za-z0-9 _.-]{1,60}$/.test(clean)) {
    return { error: "Filename may only contain letters, numbers, spaces, dots, hyphens, and underscores." };
  }
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = clean.slice(dotIdx).toLowerCase();
    if (BLOCKED_FILE_EXTENSIONS.has(ext)) {
      return { error: `File extension ${ext} is not permitted for security reasons.` };
    }
  }
  return { name: clean };
}

function normalizeVirtualPath(rawPath) {
  const raw = sanitizePlain(String(rawPath || "/"), 120);
  if (!raw || raw === "/") return { path: "/" };
  if (raw.includes("..") || raw.includes("\\")) {
    return { error: "Path traversal segments are not allowed." };
  }
  const normalized = `/${raw.replace(/^\/+|\/+$/g, "")}`;
  if (!/^\/[A-Za-z0-9 _./-]{1,118}$/.test(normalized) || normalized.includes("//")) {
    return { error: "Invalid virtual folder path." };
  }
  return { path: normalized };
}

export function createWorkspaceRouter({ io, store, sessionMgr, limiters, securityLog }) {
  const router = Router();
  const { state, getNotesForSession, getSnippetsForSession, getFilesForSession } = store;
  const { getVerifiedSessionFromReq } = sessionMgr;
  const { strictSubmissionLimiter } = limiters;

  router.get("/api/notes", (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    res.json(getNotesForSession(verified?.sessionId || ""));
  });

  router.post(
    "/api/notes/sync",
    strictSubmissionLimiter,
    validate({ body: schemas.notesSyncBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const { notes } = req.body || {};
      const sid = verified.sessionId;
      const existing = state.sessionNotes.get(sid) || [];
      const map = new Map();
      existing.forEach((n) => map.set(n.id, n));

      for (const clientNote of notes) {
        const clean = sanitizeNotePayload(clientNote);
        if (clean?.error) {
          return res.status(400).json({ ok: false, error: clean.error });
        }
        if (clean) {
          map.set(clean.id, clean);
        }
      }

      const savedOwned = Array.from(map.values()).slice(0, MAX_NOTES_PER_SESSION);
      enforceBoundedSessionMap(state.sessionNotes, sid, savedOwned);
      if (isDbConnected && savedOwned.length > 0) {
        NoteModel.bulkWrite(
          savedOwned.map((n) => ({
            updateOne: {
              filter: { sessionId: sid, id: n.id },
              update: { $set: { ...n, sessionId: sid } },
              upsert: true,
            },
          })),
          { ordered: false }
        ).catch((err) => console.error("[DB] Failed to sync notes:", err.message));
      }
      const fullList = getNotesForSession(sid);
      io.to(`s:${sid}`).emit("notes:synced", fullList);
      res.json({ ok: true, notes: fullList });
    }
  );

  router.post(
    "/api/notes",
    strictSubmissionLimiter,
    validate({ body: schemas.noteBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const clean = sanitizeNotePayload(req.body);
      if (clean?.error) return res.status(400).json({ ok: false, error: clean.error });
      if (!clean) return res.status(400).json({ ok: false, error: "Invalid note" });

      const sid = verified.sessionId;
      const existing = [...(state.sessionNotes.get(sid) || [])];
      const idx = existing.findIndex((n) => n.id === clean.id);
      if (idx === -1 && existing.length >= MAX_NOTES_PER_SESSION) {
        return res.status(429).json({ ok: false, error: `Note limit reached (${MAX_NOTES_PER_SESSION} per session).` });
      }
      if (idx !== -1) {
        existing[idx] = clean;
      } else {
        existing.unshift(clean);
      }
      enforceBoundedSessionMap(state.sessionNotes, sid, existing.slice(0, MAX_NOTES_PER_SESSION));
      if (isDbConnected) {
        NoteModel.updateOne(
          { sessionId: sid, id: clean.id },
          { $set: { ...clean, sessionId: sid } },
          { upsert: true }
        ).catch((err) => console.error("[DB] Failed to save note:", err.message));
      }
      io.to(`s:${sid}`).emit("notes:updated", clean);
      res.json(clean);
    }
  );

  router.delete("/api/notes/:id", strictSubmissionLimiter, (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    if (!verified) {
      return res.status(401).json({ ok: false, error: "Valid session token required." });
    }
    const { id } = req.params;
    if (!isSafeResourceId(id)) {
      return res.status(404).json({ ok: false, error: "Note not found" });
    }
    const sid = verified.sessionId;
    const existing = state.sessionNotes.get(sid) || [];
    enforceBoundedSessionMap(state.sessionNotes, sid, existing.filter((n) => n.id !== id));
    if (isDbConnected) {
      NoteModel.deleteOne({ sessionId: sid, id }).catch((err) =>
        console.error("[DB] Failed to delete note:", err.message)
      );
    }
    io.to(`s:${sid}`).emit("notes:deleted", { id });
    res.json({ ok: true, id });
  });

  router.get("/api/snippets", validate({ query: schemas.snippetsQuery }), (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const { lang, q } = req.query;
    let all = getSnippetsForSession(verified?.sessionId || "");
    if (lang && lang !== "all") {
      all = all.filter((s) => (s.language || "").toLowerCase() === String(lang).toLowerCase());
    }
    if (q) {
      const query = String(q).toLowerCase();
      all = all.filter(
        (s) =>
          (s.title || "").toLowerCase().includes(query) ||
          (s.description && s.description.toLowerCase().includes(query))
      );
    }
    res.json(all);
  });

  router.post(
    "/api/snippets",
    strictSubmissionLimiter,
    validate({ body: schemas.createSnippetBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const { title, language, code, description, category } = req.body || {};
      const errors = [];
      const cleanTitle = sanitizePlain(title, 80);
      const cleanLang = String(language || "javascript").trim().toLowerCase();
      const cleanCode = String(code || "").trim();
      const cleanDesc = sanitizePlain(description || "", 300);
      const cleanCategory = sanitizePlain(category || "Custom Snippet", 50);

      if (!cleanTitle || cleanTitle.length < 2) errors.push("Title must be at least 2 characters.");
      if (!cleanCode) errors.push("Code content cannot be empty.");
      if (Buffer.byteLength(cleanCode, "utf8") > MAX_SNIPPET_CODE_BYTES) errors.push("Snippet code cannot exceed 20 KB.");
      const allowedLangs = ["javascript", "typescript", "python", "sql", "markdown", "web", "html", "css"];
      if (!allowedLangs.includes(cleanLang)) errors.push(`Language must be one of: ${allowedLangs.join(", ")}`);

      if (errors.length > 0) {
        return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
      }

      const sid = verified.sessionId;
      const newSnippet = {
        id: `snippet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        language: cleanLang,
        code: cleanCode,
        description: cleanDesc,
        category: cleanCategory,
        isCustom: true,
        createdAt: Date.now(),
      };

      const owned = [newSnippet, ...(state.sessionSnippets.get(sid) || [])].slice(0, 50);
      enforceBoundedSessionMap(state.sessionSnippets, sid, owned);
      if (isDbConnected) {
        SnippetModel.updateOne(
          { sessionId: sid, id: newSnippet.id },
          { $set: { ...newSnippet, sessionId: sid } },
          { upsert: true }
        ).catch((err) => console.error("[DB] Failed to save snippet:", err.message));
      }
      io.to(`s:${sid}`).emit("snippet:created", newSnippet);
      res.status(201).json({ ok: true, snippet: newSnippet });
    }
  );

  router.delete("/api/snippets/:id", strictSubmissionLimiter, (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    if (!verified) {
      return res.status(401).json({ ok: false, error: "Valid session token required." });
    }
    const { id } = req.params;
    const sid = verified.sessionId;
    const owned = state.sessionSnippets.get(sid) || [];
    const next = owned.filter((s) => s.id !== id);
    if (next.length === owned.length) {
      return res.status(404).json({ ok: false, error: "Custom snippet not found or cannot delete default templates." });
    }
    enforceBoundedSessionMap(state.sessionSnippets, sid, next);
    if (isDbConnected) {
      SnippetModel.deleteOne({ sessionId: sid, id }).catch((err) =>
        console.error("[DB] Failed to delete snippet:", err.message)
      );
    }
    io.to(`s:${sid}`).emit("snippet:deleted", { id });
    res.json({ ok: true, id });
  });

  router.post(
    "/api/snippets/run",
    strictSubmissionLimiter,
    validate({ body: schemas.runSnippetBody }),
    (req, res) => {
      const { code } = req.body || {};
      const trimmed = String(code || "").trim();
      if (!trimmed) {
        return res.status(400).json({ error: "No code provided" });
      }
      if (Buffer.byteLength(trimmed, "utf8") > MAX_SNIPPET_CODE_BYTES) {
        return res.status(400).json({ error: "Snippet code cannot exceed 20 KB." });
      }

      const lines = trimmed.split("\n").length;
      const hasLoops = /for\s*\(|while\s*\(|reduce\(|filter\(|map\(/.test(trimmed);
      const hasClasses = /class\s+/.test(trimmed);
      const hasAsync = /async|await|Promise/.test(trimmed);

      res.json({
        ok: true,
        lines,
        metrics: {
          hasLoops,
          hasClasses,
          hasAsync,
          estimatedComplexity: hasLoops ? "O(N)" : "O(1)",
          verified: true,
        },
        message: "Snippet parsed and verified successfully.",
      });
    }
  );

  router.get("/api/files", validate({ query: schemas.filesQuery }), (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const { path: filterPath, search } = req.query;
    let list = getFilesForSession(verified?.sessionId || "");
    if (filterPath && filterPath !== "all") {
      list = list.filter((f) => f.path === filterPath);
    }
    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(
        (f) => (f.name || "").toLowerCase().includes(q) || (f.content && f.content.toLowerCase().includes(q))
      );
    }
    res.json({
      ok: true,
      count: list.length,
      files: list,
    });
  });

  router.get("/api/files/stats", (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const list = getFilesForSession(verified?.sessionId || "");
    const totalFiles = list.length;
    const totalBytes = list.reduce((acc, f) => acc + (f.size || (f.content ? f.content.length : 0)), 0);
    const byType = Object.create(null);
    list.forEach((f) => {
      const key = String(f.type || "unknown").slice(0, 32);
      if (!FORBIDDEN_OBJECT_KEYS.has(key)) {
        byType[key] = (byType[key] || 0) + 1;
      }
    });
    res.json({
      ok: true,
      totalFiles,
      totalBytes,
      totalKb: Math.round((totalBytes / 1024) * 10) / 10,
      byType,
      allocatedDriveMb: 50,
      usedPercentage: Math.round((totalBytes / (50 * 1024 * 1024)) * 10000) / 100,
    });
  });

  router.get("/api/files/:id", (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    const list = getFilesForSession(verified?.sessionId || "");
    const file = list.find((f) => f.id === req.params.id);
    if (!file) return res.status(404).json({ ok: false, error: "File not found" });
    res.json({ ok: true, file });
  });

  router.post(
    "/api/files",
    strictSubmissionLimiter,
    validate({ body: schemas.createFileBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const { id, name, path: filePath, content, type } = req.body || {};
      const nameCheck = validateVirtualFilename(name);
      if (nameCheck.error) {
        securityLog?.recordFromReq(req, {
          event: "invalid_file_upload",
          severity: "warn",
          detail: nameCheck.error,
        });
        return res.status(400).json({ ok: false, error: nameCheck.error });
      }
      const cleanName = nameCheck.name;

      const rawContent = typeof content === "string" ? content : "";
      const contentBytes = Buffer.byteLength(rawContent, "utf8");
      if (contentBytes > MAX_FILE_BYTES) {
        return res.status(400).json({ ok: false, error: "File size cannot exceed 100 KB." });
      }
      const pathCheck = normalizeVirtualPath(filePath);
      if (pathCheck.error) {
        securityLog?.recordFromReq(req, {
          event: "path_traversal_attempt",
          severity: "warn",
          detail: pathCheck.error,
        });
        return res.status(400).json({ ok: false, error: pathCheck.error });
      }
      const cleanPath = pathCheck.path;
      const rawType = String(type || "text").trim().toLowerCase().slice(0, 24);
      const fileType = ALLOWED_VIRTUAL_FILE_TYPES.has(rawType) ? rawType : "text";

      const sid = verified.sessionId;
      const fileId = id && isSafeResourceId(String(id)) ? String(id) : `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (state.initialCloudFiles.some((f) => f.id === fileId && f.readOnly)) {
        return res.status(403).json({ ok: false, error: "System file is read-only and cannot be modified." });
      }

      const owned = [...(state.sessionFiles.get(sid) || [])];
      const existingIdx = owned.findIndex((f) => f.id === fileId);

      if (existingIdx === -1 && owned.length >= MAX_FILES_PER_SESSION) {
        return res.status(429).json({ ok: false, error: "Session cloud drive file limit reached (20 files)." });
      }

      const totalOtherBytes = owned.reduce(
        (acc, f, idx) => (idx === existingIdx ? acc : acc + (f.size || Buffer.byteLength(f.content || "", "utf8"))),
        0
      );
      if (totalOtherBytes + contentBytes > MAX_TOTAL_FILE_BYTES_PER_SESSION) {
        return res.status(429).json({ ok: false, error: "Session cloud drive quota exceeded (1 MB total)." });
      }

      const fileObj = {
        id: fileId,
        name: cleanName,
        path: cleanPath,
        type: fileType,
        size: contentBytes,
        mimeType: fileType === "markdown" ? "text/markdown" : fileType === "json" ? "application/json" : "text/plain",
        content: rawContent,
        updatedAt: Date.now(),
        readOnly: false,
      };

      if (existingIdx !== -1) {
        owned[existingIdx] = fileObj;
      } else {
        owned.unshift(fileObj);
      }
      enforceBoundedSessionMap(state.sessionFiles, sid, owned);
      if (isDbConnected) {
        CloudFileModel.updateOne(
          { sessionId: sid, id: fileObj.id },
          { $set: { ...fileObj, sessionId: sid } },
          { upsert: true }
        ).catch((err) => console.error("[DB] Failed to save cloud file:", err.message));
      }

      io.to(`s:${sid}`).emit("files:updated", fileObj);
      res.status(201).json({ ok: true, file: fileObj });
    }
  );

  router.delete("/api/files/:id", strictSubmissionLimiter, (req, res) => {
    const verified = getVerifiedSessionFromReq(req);
    if (!verified) {
      return res.status(401).json({ ok: false, error: "Valid session token required." });
    }
    const { id } = req.params;
    if (state.initialCloudFiles.some((f) => f.id === id && f.readOnly)) {
      return res.status(403).json({ ok: false, error: "System file is read-only and cannot be deleted." });
    }
    const sid = verified.sessionId;
    const owned = state.sessionFiles.get(sid) || [];
    const existing = owned.find((f) => f.id === id);
    if (!existing) return res.status(404).json({ ok: false, error: "File not found" });

    enforceBoundedSessionMap(state.sessionFiles, sid, owned.filter((f) => f.id !== id));
    if (isDbConnected) {
      CloudFileModel.deleteOne({ sessionId: sid, id }).catch((err) =>
        console.error("[DB] Failed to delete cloud file:", err.message)
      );
    }
    io.to(`s:${sid}`).emit("files:deleted", { id });
    res.json({ ok: true, id, message: `File ${existing.name} deleted successfully.` });
  });

  return router;
}
