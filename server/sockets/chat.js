import { customAlphabet } from "nanoid";
import { isDbConnected, ChatModel } from "../db.js";
import { sanitizePlain } from "../lib/sanitize.js";
import { normalizeClientIp } from "../lib/limits.js";
import { MAX_HISTORY, ALLOWED_CHAT_CHANNELS, isRemovedChatText, toPublicChatMessage } from "../lib/state.js";

const ADJECTIVES = ["Swift", "Quiet", "Amber", "Cosmic", "Lucky", "Nimble", "Gentle", "Bright", "Wandering", "Velvet"];
const ANIMALS = ["Falcon", "Otter", "Lynx", "Comet", "Heron", "Fox", "Whale", "Sparrow", "Marlin", "Wren"];
const nano = customAlphabet("0123456789", 3);
const randomName = () =>
  `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]}${ANIMALS[Math.floor(Math.random() * ANIMALS.length)]}${nano()}`;
const ADMIN_DEFAULT_NAME = "ADMIN_001";
const RANDOM_GUEST_RE = new RegExp(`^(${ADJECTIVES.join("|")})(${ANIMALS.join("|")})\\d{3}$`);

const SESSION_TTL = 60 * 60 * 1000;
const MAX_SOCKETS_PER_IP = 10;

const EMOJI_MAP = {
  heart: "heart",
  "❤️": "heart",
  thumbsup: "thumbsup",
  "👍": "thumbsup",
  smile: "smile",
  "😂": "smile",
  "😆": "smile",
  flame: "flame",
  "🔥": "flame",
  rocket: "rocket",
  "🚀": "rocket",
  zap: "zap",
  "⚡": "zap",
  party: "zap",
  "🎉": "zap",
};

export function registerChatSocket({ io, store, sessionMgr, adminAuth, securityLog = null }) {
  const {
    state,
    addActivity,
    getRealOnlineCount,
    getUserList,
    broadcastPresence,
    markChatMessageRemoved,
  } = store;
  const { issueSessionToken, verifySessionToken, isReservedDisplayName } = sessionMgr;
  const { verifyOwnerToken } = adminAuth;

  const socketFloodTracker = new Map();
  const socketsPerIp = new Map();
  const socketEventCooldowns = new Map();

  function pruneExpiredSessions() {
    const now = Date.now();
    for (const [id, session] of state.knownSessions.entries()) {
      if (now - session.lastActive > SESSION_TTL) {
        state.knownSessions.delete(id);
      }
    }
  }

  function allowSocketEvent(socketId, eventName, cooldownMs = 900) {
    const key = `${socketId}:${eventName}`;
    const now = Date.now();
    const last = socketEventCooldowns.get(key) || 0;
    if (now - last < cooldownMs) return false;
    socketEventCooldowns.set(key, now);
    return true;
  }

  io.use((socket, next) => {
    const rawIp =
      socket.handshake?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
      socket.handshake?.address ||
      "127.0.0.1";
    const normIp = normalizeClientIp(rawIp);
    const currentCount = socketsPerIp.get(normIp) || 0;
    if (currentCount >= MAX_SOCKETS_PER_IP) {
      securityLog?.record({
        event: "rate_limit_exceeded",
        severity: "warn",
        ip: normIp,
        path: "/socket.io",
        detail: "Rejected Socket.IO connection exceeding concurrent per-IP limit.",
      });
      return next(new Error("Too many concurrent connections from this IP."));
    }
    socketsPerIp.set(normIp, currentCount + 1);
    socket.data.clientIp = normIp;

    const authToken = typeof socket.handshake?.auth?.token === "string" ? socket.handshake.auth.token : "";
    const verified = verifySessionToken(authToken);
    if (verified) {
      socket.data.sessionId = verified.sessionId;
      socket.data.sessionToken = authToken.trim();
      socket.data.sessionIssued = false;
    } else {
      const fresh = issueSessionToken();
      socket.data.sessionId = fresh.sessionId;
      socket.data.sessionToken = fresh.token;
      socket.data.sessionIssued = true;
    }

    const ownerToken = typeof socket.handshake?.auth?.ownerToken === "string" ? socket.handshake.auth.ownerToken : "";
    const validOwner = Boolean(ownerToken && verifyOwnerToken(ownerToken));
    if (ownerToken && !validOwner) {
      securityLog?.record({
        event: "socket_auth_error",
        severity: "warn",
        ip: normIp,
        path: "/socket.io",
        detail: "Rejected invalid or expired ownerToken on Socket.IO handshake.",
      });
    }
    socket.data.isOwner = validOwner;
    next();
  });

  io.on("connection", (socket) => {
    pruneExpiredSessions();

    const sessionId = socket.data.sessionId;
    const sessionToken = socket.data.sessionToken;
    const isOwner = Boolean(socket.data.isOwner);
    socket.join(`s:${sessionId}`);
    const auth = socket.handshake?.auth || {};
    const rawIncomingName = sanitizePlain(auth.name || "", 20);
    const incomingName =
      rawIncomingName && (isOwner || !isReservedDisplayName(rawIncomingName)) ? rawIncomingName : "";

    let guestName = incomingName;
    if (isOwner) {
      guestName = !incomingName || RANDOM_GUEST_RE.test(incomingName) ? ADMIN_DEFAULT_NAME : incomingName;
    }
    if (!guestName && state.knownSessions.has(sessionId)) {
      const known = state.knownSessions.get(sessionId).name;
      if (known && (isOwner || !isReservedDisplayName(known))) {
        guestName = known;
      }
    }
    if (!guestName) {
      guestName = randomName();
    }

    socket.data.name = guestName;
    socket.data.id = socket.id;
    socket.data.joinedAt = Date.now();

    state.knownSessions.set(sessionId, { name: guestName, lastActive: Date.now() });
    state.connectedUsers.set(socket.id, {
      id: socket.id,
      sessionId,
      name: guestName,
      isOwner,
      joinedAt: socket.data.joinedAt,
      lastActive: Date.now(),
    });

    state.totalVisitorSessions++;

    socket.emit("chat:init", {
      sessionId,
      token: sessionToken,
      name: guestName,
      isOwner,
      channels: Array.from(ALLOWED_CHAT_CHANNELS),
      history: state.chatHistory.map(toPublicChatMessage),
      pinned: state.pinnedChatMessages.map(toPublicChatMessage),
      online: getRealOnlineCount(),
      users: getUserList(),
    });

    broadcastPresence();
    addActivity("visitor", `Visitor ${guestName} joined the desktop session`);

    socket.on("diagnostics:ping", (ack) => {
      if (typeof ack === "function") ack({ ok: true, serverTs: Date.now() });
    });

    socket.on("chat:join", (payload) => {
      if (!allowSocketEvent(socket.id, "join", 800)) return;
      pruneExpiredSessions();

      const sId = socket.data.sessionId;
      const ownerFlag = Boolean(socket.data.isOwner);
      const rawName = typeof payload === "object" && payload?.name ? sanitizePlain(payload.name, 20) : "";
      const cName = rawName && (ownerFlag || !isReservedDisplayName(rawName)) ? rawName : "";

      let resolvedName = cName || socket.data.name;
      if (ownerFlag && (!resolvedName || RANDOM_GUEST_RE.test(resolvedName))) {
        resolvedName = ADMIN_DEFAULT_NAME;
      }
      if (!resolvedName && state.knownSessions.has(sId)) {
        const known = state.knownSessions.get(sId).name;
        if (known && (ownerFlag || !isReservedDisplayName(known))) {
          resolvedName = known;
        }
      }
      if (!resolvedName) resolvedName = randomName();

      socket.data.name = resolvedName;

      state.knownSessions.set(sId, { name: resolvedName, lastActive: Date.now() });
      state.connectedUsers.set(socket.id, {
        id: socket.id,
        sessionId: sId,
        name: resolvedName,
        isOwner: ownerFlag,
        joinedAt: socket.data.joinedAt || Date.now(),
        lastActive: Date.now(),
      });

      socket.emit("chat:init", {
        sessionId: sId,
        token: socket.data.sessionToken,
        name: resolvedName,
        isOwner: ownerFlag,
        channels: Array.from(ALLOWED_CHAT_CHANNELS),
        history: state.chatHistory.map(toPublicChatMessage),
        pinned: state.pinnedChatMessages.map(toPublicChatMessage),
        online: getRealOnlineCount(),
        users: getUserList(),
      });

      broadcastPresence();
    });

    socket.on("chat:rename", (newName, ack) => {
      if (!allowSocketEvent(socket.id, "rename", 900)) {
        if (typeof ack === "function") ack({ ok: false, error: "Please wait a moment before renaming again." });
        return;
      }
      if (typeof newName !== "string") {
        if (typeof ack === "function") ack({ ok: false, error: "Invalid display name." });
        return;
      }
      const clean = sanitizePlain(newName, 20);
      if (!clean) {
        if (typeof ack === "function") ack({ ok: false, error: "Display name cannot be empty." });
        return;
      }
      if (!socket.data.isOwner && isReservedDisplayName(clean)) {
        const msg = "That display name is reserved. Please choose another name.";
        socket.emit("chat:rename_rejected", { error: msg, name: socket.data.name });
        if (typeof ack === "function") ack({ ok: false, error: msg });
        return;
      }
      socket.data.name = clean;
      const sId = socket.data.sessionId;
      state.knownSessions.set(sId, { name: clean, lastActive: Date.now() });

      const user = state.connectedUsers.get(socket.id);
      if (user) {
        user.name = clean;
        user.lastActive = Date.now();
      }
      broadcastPresence();
      if (typeof ack === "function") ack({ ok: true, name: clean });
    });

    socket.on("chat:message", (data, ack) => {
      const now = Date.now();
      let timestamps = socketFloodTracker.get(socket.id) || [];
      timestamps = timestamps.filter((t) => now - t < 3000);

      if (timestamps.length >= 5) {
        const floodError = "Flood protection active. Please wait a few seconds before sending another message.";
        socket.emit("chat:rate_limited", { message: floodError, cooldownMs: 3000 });
        if (typeof ack === "function") ack({ ok: false, error: floodError });
        return;
      }
      timestamps.push(now);
      socketFloodTracker.set(socket.id, timestamps);

      const isObj = typeof data === "object" && data !== null;
      const rawText = isObj ? data.text : data;
      const replyTo = isObj ? data.replyTo : null;
      const rawChannel = isObj && typeof data.channel === "string" ? data.channel.trim().toLowerCase() : "general";
      const channel = ALLOWED_CHAT_CHANNELS.has(rawChannel) ? rawChannel : "general";

      const clean = sanitizePlain(rawText, 500);
      if (!clean) {
        if (typeof ack === "function") ack({ ok: false, error: "Message cannot be empty." });
        return;
      }

      const sId = socket.data.sessionId;
      const tempId = isObj && typeof data.tempId === "string" ? data.tempId.slice(0, 64) : undefined;
      const authorName = socket.data.name || state.knownSessions.get(sId)?.name || "Guest";

      if (state.knownSessions.has(sId)) {
        state.knownSessions.get(sId).lastActive = Date.now();
      }
      const user = state.connectedUsers.get(socket.id);
      if (user) {
        user.lastActive = Date.now();
      }

      const safeReplyId =
        replyTo && typeof replyTo === "object" && typeof replyTo.id === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(replyTo.id)
          ? replyTo.id
          : "";
      const repliedTarget = safeReplyId ? state.chatHistory.find((m) => m.id === safeReplyId) : null;
      const isRepliedRemoved = Boolean(
        replyTo &&
          (replyTo.removed ||
            isRemovedChatText(replyTo.text) ||
            (repliedTarget && (repliedTarget.removed || isRemovedChatText(repliedTarget.text))))
      );

      const msg = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tempId,
        sessionId: sId,
        name: authorName,
        text: clean,
        ts: Date.now(),
        channel,
        isOwner: Boolean(socket.data.isOwner),
        reactions: {},
        userReactions: {},
        replyTo:
          replyTo && typeof replyTo === "object" && safeReplyId
            ? {
                id: safeReplyId,
                name: sanitizePlain(replyTo.name, 30),
                text: isRepliedRemoved ? "Removed message" : sanitizePlain(replyTo.text, 100),
                removed: isRepliedRemoved,
              }
            : undefined,
      };

      state.chatHistory.push(msg);
      if (state.chatHistory.length > MAX_HISTORY) state.chatHistory = state.chatHistory.slice(-MAX_HISTORY);

      const publicMsg = toPublicChatMessage(msg);
      io.emit("chat:message", publicMsg);
      addActivity("chat", `${authorName} sent a message in Chat`);
      if (isDbConnected) {
        ChatModel.create({
          ...msg,
          reactions: new Map(Object.entries(msg.reactions || {})),
          userReactions: new Map(Object.entries(msg.userReactions || {})),
        }).catch((err) => console.error("[DB] Failed to save chat message:", err.message));
      }
      if (typeof ack === "function") ack({ ok: true, message: publicMsg });
    });

    socket.on("chat:react", (data) => {
      if (!allowSocketEvent(socket.id, "react", 900)) return;
      if (!data || typeof data !== "object" || typeof data.id !== "string" || data.id.length > 64) return;
      const rawEmoji = String(data.emoji || data.key || "").trim();
      const canonicalKey = EMOJI_MAP[rawEmoji];
      if (!canonicalKey) return;

      const actorSessionId = socket.data.sessionId;
      const msg = state.chatHistory.find((m) => m.id === data.id);
      if (msg && !msg.removed) {
        if (!msg.reactions) msg.reactions = {};
        if (!msg.userReactions) msg.userReactions = {};

        const current = msg.userReactions[actorSessionId];
        const isRemove = data.action === "remove" || (current === canonicalKey && data.action !== "add");

        if (isRemove) {
          if (!current) return;
          const removeKey = current;
          delete msg.userReactions[actorSessionId];
          if (msg.reactions[removeKey]) {
            msg.reactions[removeKey] = Math.max(0, msg.reactions[removeKey] - 1);
            if (msg.reactions[removeKey] === 0) delete msg.reactions[removeKey];
          }
          io.emit("chat:reacted", {
            id: data.id,
            emoji: removeKey,
            reactions: msg.reactions,
            sessionId: actorSessionId,
            userReactions: msg.userReactions,
            removed: true,
          });
          if (isDbConnected) {
            ChatModel.updateOne(
              { id: data.id },
              {
                reactions: new Map(Object.entries(msg.reactions || {})),
                userReactions: new Map(Object.entries(msg.userReactions || {})),
              }
            ).catch((err) => console.error("[DB] Failed to update reaction:", err.message));
          }
          return;
        }

        if (current && current !== canonicalKey) {
          return;
        }

        msg.userReactions[actorSessionId] = canonicalKey;
        msg.reactions[canonicalKey] = (msg.reactions[canonicalKey] || 0) + 1;
        io.emit("chat:reacted", {
          id: data.id,
          emoji: canonicalKey,
          reactions: msg.reactions,
          sessionId: actorSessionId,
          userReactions: msg.userReactions,
          removed: false,
        });
        if (isDbConnected) {
          ChatModel.updateOne(
            { id: data.id },
            {
              reactions: new Map(Object.entries(msg.reactions || {})),
              userReactions: new Map(Object.entries(msg.userReactions || {})),
            }
          ).catch((err) => console.error("[DB] Failed to update reaction:", err.message));
        }
      }
    });

    socket.on("chat:delete", (payload, ack) => {
      const id = payload && typeof payload === "object" && typeof payload.id === "string" ? payload.id.slice(0, 64) : "";
      if (!id) return;
      const target = state.chatHistory.find((m) => m.id === id);
      if (!target) {
        if (typeof ack === "function") ack({ ok: false, error: "Message not found" });
        return;
      }
      const callerSessionId = socket.data.sessionId;
      if (!socket.data.isOwner && (!target.sessionId || target.sessionId !== callerSessionId)) {
        securityLog?.record({
          event: "socket_unauthorized_delete",
          severity: "warn",
          ip: socket.data.clientIp,
          path: "/socket.io:chat:delete",
          detail: "Blocked attempt to delete another session's chat message.",
        });
        if (typeof ack === "function") ack({ ok: false, error: "You can only remove your own messages." });
        return;
      }
      markChatMessageRemoved(id);
      if (typeof ack === "function") ack({ ok: true, id });
    });

    socket.on("chat:typing", () => {
      if (!allowSocketEvent(socket.id, "typing", 900)) return;
      socket.broadcast.emit("chat:typing", { name: socket.data.name });
    });

    socket.on("disconnect", () => {
      const ip = socket.data.clientIp;
      if (ip) {
        const nextCount = (socketsPerIp.get(ip) || 1) - 1;
        if (nextCount <= 0) socketsPerIp.delete(ip);
        else socketsPerIp.set(ip, nextCount);
      }
      for (const key of socketEventCooldowns.keys()) {
        if (key.startsWith(`${socket.id}:`)) socketEventCooldowns.delete(key);
      }
      state.connectedUsers.delete(socket.id);
      socketFloodTracker.delete(socket.id);
      broadcastPresence();
    });
  });
}
