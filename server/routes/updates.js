import { Router } from "express";
import { isDbConnected, UpdateReactionModel, UpdatePinModel, CustomUpdateModel } from "../db.js";
import { isSafeResourceId, sanitizePlain } from "../lib/sanitize.js";
import { validate, schemas } from "../lib/validate.js";

export function buildGithubHeaders() {
  const headers = {
    "User-Agent": "PortfolioOS-Server",
    Accept: "application/vnd.github.v3+json",
  };
  const token = (process.env.GITHUB_TOKEN || "").trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function isAutomatedBotPr(pr) {
  if (!pr || typeof pr !== "object") return false;
  const login = String(pr.user?.login || pr.author || "").trim().toLowerCase();
  const userType = String(pr.user?.type || "").trim().toLowerCase();
  const branch = String(pr.head?.ref || pr.branch || "").trim().toLowerCase();
  if (userType === "bot") return true;
  if (login === "dependabot[bot]" || login === "dependabot" || login === "renovate[bot]" || login === "renovate" || login.endsWith("[bot]")) {
    return true;
  }
  if (branch.startsWith("dependabot/") || branch.startsWith("renovate/")) {
    return true;
  }
  return false;
}

export function normalizeGithubPrItem(pr, existingPinned = false) {
  const prNumber = pr.number;
  const id = `pr-${prNumber}`;
  const title = pr.title || `Pull Request #${prNumber}`;
  const rawBody = (pr.body || "").trim();
  const branch = pr.head?.ref || "main";
  const author = pr.user?.login || "Ememman";
  const authorAvatar = pr.user?.avatar_url || `https://github.com/${encodeURIComponent(author)}.png?size=96`;
  const status = pr.merged_at ? "merged" : pr.state === "closed" ? "closed" : "open";
  const date = pr.created_at ? pr.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const url = pr.html_url || `https://github.com/Ememman/OS/pull/${prNumber}`;
  const body = rawBody || `Pull Request #${prNumber} on Ememman/OS: ${title}. Branch: ${branch}`;

  const rawLabels = Array.isArray(pr.labels)
    ? pr.labels.map((l) => (l?.name || "").trim()).filter(Boolean)
    : [];
  const labelsLower = rawLabels.map((l) => l.toLowerCase());
  const titleLower = title.toLowerCase().trim();
  const branchLower = branch.toLowerCase().trim();

  const checkedTypes = [];
  const checkedRegex = /^[-*+]\s+\[[xX]\]\s+(.+)$/gm;
  let match;
  while ((match = checkedRegex.exec(rawBody)) !== null) {
    checkedTypes.push(match[1].trim().toLowerCase());
  }
  const checkedStr = checkedTypes.join(" ");

  const hasLabel = (re) => labelsLower.some((l) => re.test(l));
  const isBugLabel = hasLabel(/\bbug\b|defect|regression/);
  const isFixLabel = hasLabel(/\bfix\b|hotfix|patch/);
  const isFeatLabel = hasLabel(/enhancement|feature|\bfeat\b/);
  const isDocsLabel = hasLabel(/documentation|\bdocs?\b|chore/);

  const isFixPrefix = /^(fix|hotfix|patch|revert)(\(|:|\/|\b)/i.test(titleLower) || /^(fix|hotfix)\//i.test(branchLower);
  const isFeatPrefix = /^(feat|feature)(\(|:|\/|\b)/i.test(titleLower) || /^feat\//i.test(branchLower);
  const isDocsPrefix = /^(docs?|chore)(\(|:|\/|\b)/i.test(titleLower) || /^(docs?|chore)\//i.test(branchLower);

  let category = "feature";
  if (isBugLabel) {
    category = "bug";
  } else if (isFixLabel || isFixPrefix) {
    category = "fix";
  } else if (isFeatLabel || isFeatPrefix) {
    category = "feature";
  } else if (isDocsLabel || isDocsPrefix) {
    category = "docs";
  } else if (/\bbug\b/.test(checkedStr)) {
    category = "bug";
  } else if (/\bnew feature\b|\bui\/ux\b/.test(checkedStr)) {
    category = "feature";
  } else if (/\bdocumentation\b|\brefactoring\b/.test(checkedStr)) {
    category = "docs";
  } else if (/\b(bug|crash|broken|overlap)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "bug";
  } else if (/\b(fix|patch|resolve|remove)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "fix";
  } else if (/\b(docs?|readme|contributing|code of conduct|license)\b/i.test(`${titleLower} ${branchLower}`)) {
    category = "docs";
  }

  let priority = "medium";
  if (
    hasLabel(/critical|\bp0\b|urgent|security/) ||
    (category !== "docs" && /\b(critical|emergency|hotfix|vulnerability|fatal)\b/i.test(`${titleLower} ${branchLower}`))
  ) {
    priority = "critical";
  } else if (
    hasLabel(/\bhigh\b|\bp1\b/) ||
    category === "bug" ||
    (category !== "docs" && /\b(breaking|crash|urgent)\b/i.test(`${titleLower} ${branchLower}`))
  ) {
    priority = "high";
  } else if (hasLabel(/\blow\b|\bp3\b|minor/) || category === "docs") {
    priority = "low";
  }

  return {
    id,
    prNumber,
    title,
    body,
    date,
    category,
    priority,
    status,
    author,
    authorAvatar,
    branch,
    labels: rawLabels,
    url,
    pinned: existingPinned,
  };
}

export function createUpdatesRouter({ io, store, sessionMgr, adminAuth, limiters, securityLog = null }) {
  const router = Router();
  const { state, addActivity } = store;
  const { getVerifiedSessionFromReq } = sessionMgr;
  const { requireAdmin } = adminAuth;
  const { strictSubmissionLimiter } = limiters;

  let lastGithubSync = 0;
  let lastGithubAttemptAt = 0;
  let githubFailureCount = 0;
  let githubBackoffUntil = 0;
  let githubRateLimitResetAt = 0;
  let githubDataStale = false;
  let fullGithubBackfillDone = false;
  let githubSyncInFlight = null;
  const repoStats = { total: 280, merged: 280, open: 0, closed: 280 };

  let lastManualUpdatesSyncAt = 0;
  const MANUAL_UPDATES_SYNC_COOLDOWN_MS = 10 * 60 * 1000;

  async function syncGithubUpdates(forceFull = false) {
    if (githubSyncInFlight) return githubSyncInFlight;
    const now = Date.now();
    if (!forceFull && fullGithubBackfillDone && now - lastGithubSync < 60000) return;
    if (!forceFull && (now < githubBackoffUntil || now < githubRateLimitResetAt)) {
      githubDataStale = true;
      return;
    }
    if (forceFull && now < githubRateLimitResetAt) {
      githubDataStale = true;
      return;
    }

    lastGithubAttemptAt = now;

    githubSyncInFlight = (async () => {
      try {
        const headers = buildGithubHeaders();
        const maxPages = !fullGithubBackfillDone || forceFull ? 10 : 1;
        const fetchedPulls = [];
        let reachedEnd = false;
        let encounteredFailure = false;

        for (let page = 1; page <= maxPages; page++) {
          const res = await fetch(
            `https://api.github.com/repos/Ememman/OS/pulls?state=all&per_page=100&page=${page}`,
            { headers, signal: AbortSignal.timeout(8000) }
          );
          const remaining = res.headers.get("x-ratelimit-remaining");
          const resetHeader = Number(res.headers.get("x-ratelimit-reset") || 0);
          if (remaining === "0" && resetHeader > 0) {
            githubRateLimitResetAt = Math.min(resetHeader * 1000, Date.now() + 10 * 60 * 1000);
          }
          if (!res.ok) {
            encounteredFailure = true;
            break;
          }
          const pagePulls = await res.json();
          if (!Array.isArray(pagePulls) || pagePulls.length === 0) {
            reachedEnd = true;
            break;
          }
          fetchedPulls.push(...pagePulls);
          if (pagePulls.length < 100) {
            reachedEnd = true;
            break;
          }
          if (remaining === "0") {
            encounteredFailure = true;
            break;
          }
        }

        if (encounteredFailure && fetchedPulls.length === 0) {
          githubFailureCount++;
          const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
          githubBackoffUntil = Date.now() + backoffMs;
          githubDataStale = true;
          return;
        }

        if (fetchedPulls.length === 0) {
          lastGithubSync = Date.now();
          githubFailureCount = 0;
          githubBackoffUntil = 0;
          githubDataStale = false;
          return;
        }

        for (const pr of fetchedPulls) {
          if (isAutomatedBotPr(pr)) continue;
          const id = `pr-${pr.number}`;
          const existingIdx = state.liveUpdates.findIndex((u) => u.id === id);
          const existingPinned = state.persistedUpdatePins.has(id)
            ? Boolean(state.persistedUpdatePins.get(id))
            : existingIdx !== -1
              ? Boolean(state.liveUpdates[existingIdx].pinned)
              : false;
          const prItem = normalizeGithubPrItem(pr, existingPinned);

          if (existingIdx !== -1) {
            state.liveUpdates[existingIdx] = prItem;
          } else {
            state.liveUpdates.push(prItem);
          }
          if (!state.updateReactions.has(id)) {
            state.updateReactions.set(id, { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 });
          }
        }

        if (reachedEnd) {
          fullGithubBackfillDone = true;
        }

        lastGithubSync = Date.now();
        if (encounteredFailure) {
          githubFailureCount++;
          const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
          githubBackoffUntil = Date.now() + backoffMs;
          githubDataStale = true;
        } else {
          githubFailureCount = 0;
          githubBackoffUntil = 0;
          githubDataStale = false;
        }

        const prItems = state.liveUpdates.filter((u) => typeof u.prNumber === "number");
        const maxNumber = prItems.reduce((m, u) => Math.max(m, u.prNumber || 0), repoStats.total);
        const openCount = prItems.filter((u) => u.status === "open").length;
        const mergedCount = prItems.filter((u) => u.status === "merged").length;

        repoStats.total = Math.max(maxNumber, prItems.length);
        repoStats.open = openCount;
        repoStats.closed = Math.max(0, repoStats.total - openCount);
        repoStats.merged = Math.max(mergedCount, repoStats.closed);
      } catch {
        githubFailureCount++;
        const backoffMs = Math.min(10 * 60 * 1000, 15000 * Math.pow(2, githubFailureCount - 1));
        githubBackoffUntil = Date.now() + backoffMs;
        githubDataStale = true;
      } finally {
        githubSyncInFlight = null;
      }
    })();

    return githubSyncInFlight;
  }

  router.get("/api/updates/stats", (req, res) => {
    res.json({ ...repoStats, lastAttemptAt: lastGithubAttemptAt, stale: githubDataStale });
  });

  router.get("/api/updates", validate({ query: schemas.updatesQuery }), async (req, res) => {
    await syncGithubUpdates().catch(() => {});
    res.setHeader("X-Total-Count", String(repoStats.total));
    res.setHeader("X-Merged-Count", String(repoStats.merged));
    res.setHeader("X-Open-Count", String(repoStats.open));
    if (githubDataStale) {
      res.setHeader("X-Stale", "true");
    }
    const { tag, category, priority, status, q, sort } = req.query;
    let list = [...state.liveUpdates];

    const catFilter = category || tag;
    if (catFilter && catFilter !== "all") {
      list = list.filter((u) => (u.category || u.tag || "").toLowerCase() === String(catFilter).toLowerCase());
    }
    if (priority && priority !== "all") {
      list = list.filter((u) => (u.priority || "").toLowerCase() === String(priority).toLowerCase());
    }
    if (status && status !== "all") {
      list = list.filter((u) => (u.status || "").toLowerCase() === String(status).toLowerCase());
    }
    if (q) {
      const query = String(q).toLowerCase();
      list = list.filter(
        (u) =>
          (u.title || "").toLowerCase().includes(query) ||
          (u.body || "").toLowerCase().includes(query) ||
          (u.branch && u.branch.toLowerCase().includes(query)) ||
          (u.prNumber && String(u.prNumber).includes(query))
      );
    }
    if (sort === "popular") {
      list.sort((a, b) => (state.updateReactions.get(b.id)?.total || 0) - (state.updateReactions.get(a.id)?.total || 0));
    } else if (sort === "oldest") {
      list.sort((a, b) => (a.prNumber || 0) - (b.prNumber || 0));
    } else if (sort === "number") {
      list.sort((a, b) => (b.prNumber || 0) - (a.prNumber || 0));
    } else {
      list.sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return (b.prNumber || 0) - (a.prNumber || 0);
      });
    }
    res.json(list);
  });

  router.post("/api/updates/sync", requireAdmin, async (req, res) => {
    const now = Date.now();
    const elapsed = now - lastManualUpdatesSyncAt;
    if (lastManualUpdatesSyncAt > 0 && elapsed < MANUAL_UPDATES_SYNC_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((MANUAL_UPDATES_SYNC_COOLDOWN_MS - elapsed) / 1000);
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: "Manual GitHub sync is on cooldown. Please try again later.",
        retryAfterSeconds,
      });
    }
    lastManualUpdatesSyncAt = now;
    lastGithubSync = 0;
    githubBackoffUntil = 0;
    await syncGithubUpdates(true).catch(() => {});
    if (githubDataStale) {
      res.setHeader("X-Stale", "true");
    }
    res.json({ ok: true, count: state.liveUpdates.length, stale: githubDataStale, updates: state.liveUpdates });
  });

  router.post(
    "/api/updates",
    requireAdmin,
    strictSubmissionLimiter,
    validate({ body: schemas.createUpdateBody }),
    (req, res) => {
      const { title, tag, category, body, date, pinned } = req.body || {};
      const cleanTitle = sanitizePlain(title, 120);
      const cleanBody = sanitizePlain(body, 3500);
      const cleanTag = String(tag || category || "feature").trim().toLowerCase();

      const errors = [];
      if (!cleanTitle || cleanTitle.length < 3) errors.push("Title must be at least 3 characters.");
      if (!cleanBody || cleanBody.length < 5) errors.push("Body must be at least 5 characters.");
      if (errors.length > 0) {
        return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
      }

      const validTags = ["feature", "fix", "launch", "announcement", "performance"];
      const finalTag = validTags.includes(cleanTag) ? cleanTag : "feature";

      const newUpdate = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: date || new Date().toISOString().slice(0, 10),
        tag: finalTag,
        category: finalTag,
        title: cleanTitle,
        body: cleanBody,
        pinned: Boolean(pinned),
        ts: Date.now(),
      };

      state.liveUpdates.unshift(newUpdate);
      state.updateReactions.set(newUpdate.id, { heart: 1, fire: 0, rocket: 0, party: 0, total: 1 });
      if (isDbConnected) {
        CustomUpdateModel.create(newUpdate).catch((err) =>
          console.error("[DB] Failed to save custom update:", err.message)
        );
      }
      securityLog?.recordFromReq(req, {
        event: "admin_action",
        severity: "info",
        detail: `Admin published custom update ${newUpdate.id}.`,
      });

      io.emit("update:new", newUpdate);
      addActivity("update", `New update published: "${newUpdate.title}"`);
      res.status(201).json({ ...newUpdate, persisted: isDbConnected });
    }
  );

  router.post(
    "/api/updates/:id/react",
    strictSubmissionLimiter,
    validate({ body: schemas.updateReactBody }),
    (req, res) => {
      const { id } = req.params;
      if (!isSafeResourceId(id)) {
        return res.status(404).json({ ok: false, error: "Update not found" });
      }
      const u = state.liveUpdates.find((item) => item.id === id);
      if (!u) {
        return res.status(404).json({ ok: false, error: "Update not found" });
      }
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }

      const { type = "heart", action } = req.body || {};
      const validTypes = ["heart", "fire", "rocket", "party"];
      const reactionType = validTypes.includes(type) ? type : "heart";

      let record = state.updateReactions.get(id);
      if (!record) {
        record = { heart: 0, fire: 0, rocket: 0, party: 0, total: 0 };
        state.updateReactions.set(id, record);
      }

      let voters = state.updateReactionVoters.get(id);
      if (!voters) {
        voters = new Map();
        state.updateReactionVoters.set(id, voters);
      }

      const prevType = voters.get(verified.sessionId);
      let removedReaction = false;
      if (prevType === reactionType && (action === "remove" || action === "toggle")) {
        voters.delete(verified.sessionId);
        record[prevType] = Math.max(0, (record[prevType] || 0) - 1);
        record.total = Math.max(0, (record.total || 0) - 1);
        removedReaction = true;
      } else if (prevType === reactionType) {
        return res.json({ id, count: record.total, reactions: record, userReaction: prevType });
      } else {
        if (prevType) {
          record[prevType] = Math.max(0, (record[prevType] || 0) - 1);
          record.total = Math.max(0, (record.total || 0) - 1);
        }
        voters.set(verified.sessionId, reactionType);
        record[reactionType] = (record[reactionType] || 0) + 1;
        record.total = (record.total || 0) + 1;
      }

      if (isDbConnected) {
        if (removedReaction) {
          UpdateReactionModel.deleteOne({ updateId: id, sessionId: verified.sessionId }).catch((err) =>
            console.error("[DB] Failed to delete update reaction:", err.message)
          );
        } else {
          UpdateReactionModel.updateOne(
            { updateId: id, sessionId: verified.sessionId },
            { $set: { updateId: id, sessionId: verified.sessionId, type: reactionType, ts: Date.now() } },
            { upsert: true }
          ).catch((err) => console.error("[DB] Failed to save update reaction:", err.message));
        }
      }

      const count = record.total;
      io.emit("update:reacted", {
        id,
        type: reactionType,
        count,
        reactions: record,
      });

      addActivity("update", `Update "${u.title}" received a ${reactionType} reaction`);
      res.json({ id, count, reactions: record, userReaction: voters.get(verified.sessionId) || null });
    }
  );

  router.get("/api/updates/reactions", (req, res) => {
    const counts = Object.create(null);
    const detailed = Object.create(null);
    for (const [key, val] of state.updateReactions.entries()) {
      counts[key] = val.total;
      detailed[key] = val;
    }
    res.json({ counts, detailed });
  });

  router.post("/api/updates/:id/pin", requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isSafeResourceId(id)) return res.status(404).json({ error: "Update not found" });
    const updateItem = state.liveUpdates.find((u) => u.id === id);
    if (!updateItem) return res.status(404).json({ error: "Update not found" });

    updateItem.pinned = !updateItem.pinned;
    state.persistedUpdatePins.set(id, updateItem.pinned);
    if (isDbConnected) {
      UpdatePinModel.updateOne(
        { updateId: id },
        { $set: { updateId: id, pinned: updateItem.pinned, ts: Date.now() } },
        { upsert: true }
      ).catch((err) => console.error("[DB] Failed to save update pin:", err.message));
    }
    io.emit("update:pinned", { id, pinned: updateItem.pinned });
    res.json({ id, pinned: updateItem.pinned });
  });

  router.delete("/api/updates/:id", requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isSafeResourceId(id)) return res.status(404).json({ error: "Update not found" });
    const index = state.liveUpdates.findIndex((u) => u.id === id);
    if (index !== -1) {
      const deleted = state.liveUpdates.splice(index, 1)[0];
      state.updateReactions.delete(id);
      state.updateReactionVoters.delete(id);
      state.persistedUpdatePins.delete(id);
      if (isDbConnected) {
        UpdateReactionModel.deleteMany({ updateId: id }).catch((err) =>
          console.error("[DB] Failed to delete update reactions:", err.message)
        );
        UpdatePinModel.deleteOne({ updateId: id }).catch((err) =>
          console.error("[DB] Failed to delete update pin:", err.message)
        );
        if (id.startsWith("u-")) {
          CustomUpdateModel.deleteOne({ id }).catch((err) =>
            console.error("[DB] Failed to delete custom update:", err.message)
          );
        }
      }
      securityLog?.recordFromReq(req, {
        event: "admin_action",
        severity: "info",
        detail: `Admin deleted update ${id}.`,
      });
      io.emit("update:deleted", { id });
      addActivity("update", `Update entry "${deleted.title}" was removed`);
      return res.json({ ok: true, id });
    }
    res.status(404).json({ error: "Update not found" });
  });

  return { router, syncGithubUpdates };
}
