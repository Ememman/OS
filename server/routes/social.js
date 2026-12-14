import { Router } from "express";
import { isDbConnected, GameScoreModel, GuestbookModel, ChatModel } from "../db.js";
import {
  sanitizeText,
  sanitizePlain,
  sanitizeSafeUrl,
  sanitizeSafeAvatar,
  stripControlChars,
} from "../lib/sanitize.js";
import { getLruCache, setLruCache, fetchWithRetry } from "../lib/limits.js";
import { sortLeaderboardEntries, toPublicChatMessage } from "../lib/state.js";
import { validate, schemas } from "../lib/validate.js";

const GAME_ANTI_CHEAT = {
  blockblast: { name: "Block Blast", minElapsedSec: 1, maxRatePerSec: 1200, minScore: 0, maxScore: 1000000 },
  "2048": { name: "2048 Puzzle", minElapsedSec: 1, maxRatePerSec: 1500, minScore: 0, maxScore: 1000000 },
  snake: { name: "Snake Retro", minElapsedSec: 1, maxRatePerSec: 60, minScore: 0, maxScore: 1000000 },
  minesweeper: { name: "Minesweeper Retro", minElapsedSec: 1, maxRatePerSec: null, minScore: 1, maxScore: 9999 },
};

const MAX_USED_RUN_IDS = 10000;
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const MUSIC_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_ITUNES_CACHE = 150;
const MAX_YOUTUBE_CACHE = 150;
const MAX_YOUTUBE_DAILY_CALLS = 90;

export function createSocialRouter({ io, store, sessionMgr, adminAuth, limiters }) {
  const router = Router();
  const { state, addActivity, getUserList, markChatMessageRemoved } = store;
  const { getVerifiedSessionFromReq, issueGameRunId, verifyGameRunId } = sessionMgr;
  const { isAdminRequest, requireAdmin } = adminAuth;
  const { strictSubmissionLimiter, leaderboardLimiter, youtubeLimiter } = limiters;

  const itunesCache = new Map();
  const youtubeCache = new Map();
  let ytDailyDay = new Date().toISOString().slice(0, 10);
  let ytDailyCalls = 0;

  router.get("/api/games/leaderboard", validate({ query: schemas.leaderboardQuery }), async (req, res) => {
    const { game, limit = 20 } = req.query;
    const normGame = game && String(game).toLowerCase() !== "all" ? String(game).toLowerCase() : "all";
    const max = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    if (isDbConnected) {
      try {
        const filter = normGame !== "all" ? { game: normGame } : {};
        const dbScores = await GameScoreModel.find(filter).lean();
        const sorted = sortLeaderboardEntries(dbScores || [], normGame);
        return res.json({
          ok: true,
          total: sorted.length,
          game: game || "all",
          leaderboard: sorted.slice(0, max),
        });
      } catch (err) {
        console.error("[Leaderboard DB Query Error]:", err.message);
      }
    }

    let list = [...state.arcadeLeaderboard];
    if (normGame !== "all") {
      list = list.filter((e) => (e.game || "").toLowerCase() === normGame);
    }
    const sorted = sortLeaderboardEntries(list, normGame);
    res.json({
      ok: true,
      total: sorted.length,
      game: game || "all",
      leaderboard: sorted.slice(0, max),
    });
  });

  router.post(
    "/api/games/run-start",
    strictSubmissionLimiter,
    validate({ body: schemas.gameRunStartBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const cleanGame = String(req.body?.game || "").trim().toLowerCase();
      if (!GAME_ANTI_CHEAT[cleanGame]) {
        return res.status(400).json({ ok: false, error: "Invalid game. Supported: blockblast, 2048, snake, minesweeper" });
      }
      const runId = issueGameRunId(cleanGame, verified.sessionId);
      res.status(201).json({ ok: true, runId, game: cleanGame, startedAt: Date.now() });
    }
  );

  router.post(
    "/api/games/leaderboard",
    leaderboardLimiter,
    validate({ body: schemas.leaderboardPostBody }),
    (req, res) => {
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }

      const { game, player, score, details, time, runId } = req.body || {};
      const cleanPlayer = sanitizePlain(player, 25) || "Anonymous Pilot";
      const cleanGame = String(game || "").trim().toLowerCase();
      const numScore = Number(score);
      const cleanDetails = sanitizePlain(details || "", 60);
      const cleanTime = sanitizePlain(time || "", 30) || new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

      const cfg = GAME_ANTI_CHEAT[cleanGame];
      if (!cfg) {
        return res.status(400).json({ ok: false, error: "Invalid game. Supported: blockblast, 2048, snake, minesweeper" });
      }

      if (isNaN(numScore) || !Number.isFinite(numScore) || numScore < cfg.minScore || numScore > cfg.maxScore) {
        return res.status(400).json({
          ok: false,
          error:
            cleanGame === "minesweeper"
              ? "Minesweeper completion time must be between 1 and 9999 seconds."
              : "Invalid score value.",
        });
      }

      const run = verifyGameRunId(runId);
      if (!run || run.game !== cleanGame || run.sid !== verified.sessionId) {
        return res.status(400).json({ ok: false, error: "Valid game runId from /api/games/run-start is required." });
      }
      if (state.usedRunIds.has(run.jti)) {
        return res.status(409).json({ ok: false, error: "This game run has already been submitted." });
      }

      const elapsedSec = (Date.now() - run.startTs) / 1000;
      if (elapsedSec < cfg.minElapsedSec) {
        return res.status(400).json({ ok: false, error: "Run duration too short to be valid." });
      }
      if (cleanGame === "minesweeper") {
        if (elapsedSec + 1 < numScore) {
          return res.status(400).json({ ok: false, error: "Reported completion time does not match run duration." });
        }
      } else if (cfg.maxRatePerSec !== null && numScore > Math.ceil(cfg.maxRatePerSec * Math.max(1, elapsedSec))) {
        return res.status(400).json({ ok: false, error: "Score exceeds plausible rate for run duration." });
      }

      const lowerPlayer = cleanPlayer.toLowerCase();
      const claimedBy = state.claimedLeaderboardPlayers.get(lowerPlayer);
      if (claimedBy && claimedBy !== verified.sessionId) {
        return res.status(409).json({ ok: false, error: "That player name is already claimed by another session." });
      }
      if (!claimedBy) {
        state.claimedLeaderboardPlayers.set(lowerPlayer, verified.sessionId);
      }

      if (state.usedRunIds.size >= MAX_USED_RUN_IDS) {
        const oldest = state.usedRunIds.values().next().value;
        if (oldest) state.usedRunIds.delete(oldest);
      }
      state.usedRunIds.add(run.jti);

      let badge = "🎮 Player";
      if (cleanGame === "minesweeper") {
        if (numScore < 30) badge = "⚡ Lightning Fast";
        else if (numScore < 60) badge = "🏆 Master Defuser";
        else badge = "🥈 Veteran";
      } else if (cleanGame === "blockblast") {
        if (numScore >= 5000) badge = "🏆 Legend";
        else if (numScore >= 3000) badge = "🥈 Master";
        else badge = "🥉 Pro";
      } else if (cleanGame === "2048") {
        if (numScore >= 15000) badge = "🏆 2048 Champion";
        else if (numScore >= 8000) badge = "🥈 Strategist";
        else badge = "🥉 Competitor";
      } else if (cleanGame === "snake") {
        if (numScore >= 300) badge = "🏆 Anaconda";
        else if (numScore >= 150) badge = "🥈 Viper";
        else badge = "🥉 Cobra";
      }

      const existingIdx = state.arcadeLeaderboard.findIndex(
        (e) => e.game === cleanGame && (e.player || "").toLowerCase() === lowerPlayer
      );

      if (existingIdx !== -1) {
        const existing = state.arcadeLeaderboard[existingIdx];
        const isMines = cleanGame === "minesweeper";
        const isBetter = isMines ? numScore < existing.score : numScore >= existing.score;

        if (isBetter) {
          existing.score = numScore;
          existing.sessionId = verified.sessionId;
          if (cleanDetails) existing.details = cleanDetails;
          existing.ts = Date.now();
          existing.time = cleanTime;
          existing.badge = badge;
          io.emit("game:score_submitted", existing);
          if (isDbConnected) {
            GameScoreModel.updateOne(
              { id: existing.id },
              { score: numScore, sessionId: verified.sessionId, details: cleanDetails, ts: existing.ts, time: cleanTime, badge }
            ).catch((err) => console.error("[DB] Failed to update game score:", err.message));
          }
          return res.status(200).json({ ok: true, entry: existing, updated: true });
        }
        return res.status(200).json({ ok: true, entry: existing, updated: false });
      }

      const newEntry = {
        id: `lb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId: verified.sessionId,
        game: cleanGame,
        gameName: cfg.name,
        player: cleanPlayer,
        score: numScore,
        details: cleanDetails,
        time: cleanTime,
        ts: Date.now(),
        badge,
      };

      state.arcadeLeaderboard.unshift(newEntry);
      if (state.arcadeLeaderboard.length > 200) state.arcadeLeaderboard = state.arcadeLeaderboard.slice(0, 200);

      io.emit("game:score_submitted", newEntry);
      addActivity("game", `${cleanPlayer} scored ${numScore} in ${cfg.name}!`);
      if (isDbConnected) {
        GameScoreModel.create(newEntry).catch((err) =>
          console.error("[DB] Failed to save game score:", err.message)
        );
      }
      res.status(201).json({ ok: true, entry: newEntry });
    }
  );

  router.get("/api/guestbook", validate({ query: schemas.guestbookQuery }), (req, res) => {
    const { search, role, sort } = req.query;
    let list = [...state.guestbookEntries];

    if (search) {
      const q = String(search).toLowerCase().trim();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.message.toLowerCase().includes(q) ||
          (e.location && e.location.toLowerCase().includes(q))
      );
    }

    if (role && role !== "all") {
      list = list.filter((e) => (e.role || "Visitor").toLowerCase() === String(role).toLowerCase());
    }

    if (sort === "popular") {
      list.sort((a, b) => (b.reactions || 0) - (a.reactions || 0));
    } else if (sort === "oldest") {
      list.sort((a, b) => a.ts - b.ts);
    } else {
      list.sort((a, b) => b.ts - a.ts);
    }

    res.json(list);
  });

  router.get("/api/guestbook/stats", (req, res) => {
    const totalSignatures = state.guestbookEntries.length;
    const totalReactions = state.guestbookEntries.reduce((sum, e) => sum + (e.reactions || 0), 0);
    const rolesCount = Object.create(null);
    for (const e of state.guestbookEntries) {
      const r = e.role || "Visitor";
      rolesCount[r] = (rolesCount[r] || 0) + 1;
    }
    res.json({
      ok: true,
      totalSignatures,
      totalReactions,
      rolesCount,
      latestSignedAt: state.guestbookEntries[0]?.ts || null,
    });
  });

  router.post(
    "/api/guestbook",
    strictSubmissionLimiter,
    validate({ body: schemas.createGuestbookBody }),
    (req, res) => {
      const { name, role, avatar, message, link, location } = req.body || {};
      const errors = [];

      const cleanName = sanitizeText(name, 40);
      const cleanRole = sanitizePlain(role || "Visitor", 30);
      const cleanAvatar = sanitizeSafeAvatar(avatar);
      const cleanMsg = sanitizeText(message, 500);
      const cleanLink = sanitizeSafeUrl(link || "", 200);
      const cleanLocation = sanitizeText(location || "", 80);

      if (!cleanName || cleanName.length < 2) errors.push("Name must be between 2 and 40 characters.");
      if (!cleanMsg || cleanMsg.length < 3) errors.push("Message must be between 3 and 500 characters.");

      if (errors.length > 0) {
        return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
      }

      const verified = getVerifiedSessionFromReq(req);
      const newEntry = {
        id: `gb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId: verified?.sessionId || "",
        name: cleanName,
        role: cleanRole,
        avatar: cleanAvatar,
        message: cleanMsg,
        link: cleanLink || undefined,
        location: cleanLocation || undefined,
        ts: Date.now(),
        reactions: 0,
      };

      state.guestbookEntries.unshift(newEntry);
      if (state.guestbookEntries.length > 100) {
        state.guestbookEntries = state.guestbookEntries.slice(0, 100);
      }

      io.emit("guestbook:entry", newEntry);
      addActivity("guestbook", `${cleanName} (${cleanRole}) left a message in Guestbook`);
      if (isDbConnected) {
        GuestbookModel.create(newEntry).catch((err) =>
          console.error("[DB] Failed to save guestbook entry:", err.message)
        );
      }
      res.status(201).json(newEntry);
    }
  );

  router.post(
    "/api/guestbook/:id/react",
    strictSubmissionLimiter,
    validate({ body: schemas.guestbookReactBody }),
    (req, res) => {
      const { id } = req.params;
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }
      const { action } = req.body || {};
      const entry = state.guestbookEntries.find((e) => e.id === id);
      if (!entry) return res.status(404).json({ error: "Entry not found" });

      let voters = state.guestbookReactionVoters.get(id);
      if (!voters) {
        voters = new Set();
        state.guestbookReactionVoters.set(id, voters);
      }

      const hadReacted = voters.has(verified.sessionId);
      if (action === "unlike" || action === "remove") {
        if (!hadReacted) {
          return res.json({ id, reactions: entry.reactions || 0, reacted: false });
        }
        voters.delete(verified.sessionId);
        entry.reactions = Math.max(0, (entry.reactions || 0) - 1);
      } else {
        if (hadReacted) {
          return res.json({ id, reactions: entry.reactions || 0, reacted: true });
        }
        voters.add(verified.sessionId);
        entry.reactions = (entry.reactions || 0) + 1;
      }

      io.emit("guestbook:reacted", { id, reactions: entry.reactions });
      if (isDbConnected) {
        GuestbookModel.updateOne({ id }, { reactions: entry.reactions }).catch((err) =>
          console.error("[DB] Failed to save guestbook reaction:", err.message)
        );
      }
      res.json({ id, reactions: entry.reactions, reacted: voters.has(verified.sessionId) });
    }
  );

  router.delete("/api/guestbook/:id", (req, res) => {
    const { id } = req.params;
    const verified = getVerifiedSessionFromReq(req);
    const admin = isAdminRequest(req);
    if (!verified && !admin) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }
    const entry = state.guestbookEntries.find((e) => e.id === id);
    if (!entry) {
      return res.status(404).json({ ok: false, error: "Entry not found" });
    }
    const isAuthor = Boolean(verified && entry.sessionId && entry.sessionId === verified.sessionId);
    if (!isAuthor && !admin) {
      return res.status(403).json({ ok: false, error: "You can only delete your own guestbook entry." });
    }
    state.guestbookEntries = state.guestbookEntries.filter((e) => e.id !== id);
    io.emit("guestbook:deleted", { id });
    addActivity("guestbook", "A signature was removed from Guestbook");
    if (isDbConnected) {
      GuestbookModel.deleteOne({ id }).catch((err) =>
        console.error("[DB] Failed to delete guestbook entry:", err.message)
      );
    }
    res.json({ success: true, id });
  });

  router.get("/api/music/search", validate({ query: schemas.musicSearchQuery }), async (req, res) => {
    const q = stripControlChars(String(req.query.q || "")).trim().slice(0, 80);
    if (!q) return res.json({ results: [] });

    const cacheKey = q.toLowerCase();
    const cached = getLruCache(itunesCache, cacheKey, MUSIC_CACHE_TTL_MS);
    if (cached) {
      return res.json({ results: cached, cached: true });
    }

    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const r = await fetchWithRetry(url, {
        signal: controller.signal,
        headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
      });
      clearTimeout(timeoutId);
      if (!r.ok) throw new Error(`iTunes API responded ${r.status}`);
      const data = await r.json();
      const results = (data.results || [])
        .filter((t) => t.previewUrl)
        .map((t) => ({
          id: String(t.trackId),
          title: t.trackName,
          artist: t.artistName,
          album: t.collectionName,
          cover: t.artworkUrl100?.replace("100x100", "300x300"),
          previewUrl: t.previewUrl,
          durationMs: t.trackTimeMillis,
          genre: t.primaryGenreName,
          storeUrl: t.trackViewUrl,
        }));
      setLruCache(itunesCache, MAX_ITUNES_CACHE, cacheKey, results);
      res.json({ results });
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err.name === "AbortError";
      const cause = err.cause ? ` — cause: ${err.cause.code || err.cause.message || err.cause}` : "";
      console.error(`Music search failed: ${isTimeout ? "request timed out" : err.message}${cause}`);
      res.status(502).json({
        results: [],
        error: isTimeout
          ? "Search timed out — the network this server is running on may be slow or blocking outbound requests."
          : "Couldn't reach itunes.apple.com from this server.",
      });
    }
  });

  router.get(
    "/api/music/youtube-search",
    youtubeLimiter,
    validate({ query: schemas.musicSearchQuery }),
    async (req, res) => {
      const q = stripControlChars(String(req.query.q || "")).trim().slice(0, 80);
      if (!q) return res.json({ results: [], configured: !!process.env.YOUTUBE_API_KEY });

      if (!process.env.YOUTUBE_API_KEY) {
        return res.json({ results: [], configured: false });
      }

      const cacheKey = q.toLowerCase();
      const cached = getLruCache(youtubeCache, cacheKey, MUSIC_CACHE_TTL_MS);
      if (cached) {
        return res.json({ results: cached, configured: true, cached: true });
      }

      const today = new Date().toISOString().slice(0, 10);
      if (today !== ytDailyDay) {
        ytDailyDay = today;
        ytDailyCalls = 0;
      }
      if (ytDailyCalls >= MAX_YOUTUBE_DAILY_CALLS) {
        return res.json({ results: [], configured: true, quotaExceeded: true });
      }
      ytDailyCalls++;

      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=8&q=${encodeURIComponent(q)}&key=${process.env.YOUTUBE_API_KEY}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const r = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error?.message || `YouTube API responded ${r.status}`);
        const results = (data.items || [])
          .filter((v) => v.id?.videoId)
          .map((v) => ({
            id: v.id.videoId,
            title: v.snippet.title,
            channel: v.snippet.channelTitle,
            thumbnail: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url,
          }));
        setLruCache(youtubeCache, MAX_YOUTUBE_CACHE, cacheKey, results);
        res.json({ results, configured: true });
      } catch (err) {
        clearTimeout(timeoutId);
        const cause = err.cause ? ` — cause: ${err.cause.code || err.cause.message || err.cause}` : "";
        console.error(`YouTube search failed: ${err.message}${cause}`);
        res.status(502).json({ results: [], configured: true, error: "YouTube search request failed." });
      }
    }
  );

  router.get("/api/chat/users", (req, res) => {
    res.json(getUserList());
  });

  router.get("/api/chat/pinned", (req, res) => {
    res.json(state.pinnedChatMessages.map(toPublicChatMessage));
  });

  router.post("/api/chat/:id/pin", requireAdmin, (req, res) => {
    const { id } = req.params;
    const msg = state.chatHistory.find((m) => m.id === id);
    if (!msg) return res.status(404).json({ error: "Message not found" });

    const isPinned = state.pinnedChatMessages.some((m) => m.id === id);
    if (isPinned) {
      state.pinnedChatMessages = state.pinnedChatMessages.filter((m) => m.id !== id);
      msg.isPinned = false;
    } else {
      msg.isPinned = true;
      state.pinnedChatMessages.unshift(msg);
      if (state.pinnedChatMessages.length > 5) state.pinnedChatMessages.pop();
    }

    const publicPinned = state.pinnedChatMessages.map(toPublicChatMessage);
    io.emit("chat:pinned", { id, isPinned: !isPinned, pinnedList: publicPinned });
    if (isDbConnected) {
      ChatModel.updateOne({ id }, { isPinned: !isPinned }).catch((err) =>
        console.error("[DB] Failed to update chat pin:", err.message)
      );
    }
    res.json({ id, isPinned: !isPinned, pinned: publicPinned });
  });

  router.delete("/api/chat/:id", strictSubmissionLimiter, (req, res) => {
    const { id } = req.params;
    const target = state.chatHistory.find((m) => m.id === id);
    if (!target) {
      return res.status(404).json({ ok: false, error: "Message not found" });
    }
    const verified = getVerifiedSessionFromReq(req);
    const admin = isAdminRequest(req);
    if (!verified && !admin) {
      return res.status(401).json({ ok: false, error: "Valid session token required." });
    }
    const isOwner = Boolean(verified && target.sessionId && target.sessionId === verified.sessionId);
    if (!isOwner && !admin) {
      return res.status(403).json({ ok: false, error: "You can only remove your own messages." });
    }
    markChatMessageRemoved(id);
    return res.json({ ok: true, id, removed: true });
  });

  router.get("/api/chat/export", requireAdmin, (req, res) => {
    res.setHeader("Content-Disposition", 'attachment; filename="chat-transcript.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      totalMessages: state.chatHistory.length,
      messages: state.chatHistory.map(toPublicChatMessage),
    });
  });

  return router;
}
