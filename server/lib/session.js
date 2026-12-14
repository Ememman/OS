import crypto from "node:crypto";
import { customAlphabet } from "nanoid";

const sessionIdNano = customAlphabet("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", 12);
const SESSION_ID_RE = /^[A-Za-z0-9_-]{8,32}$/;

export const RESERVED_DISPLAY_NAMES = new Set([
  "admin",
  "administrator",
  "system",
  "owner",
  "moderator",
  "mod",
  "staff",
  "root",
  "support",
  "james",
  "emman",
  "ememman",
  "jamesmendoza",
  "jamesemmanuelmendoza",
  "portfolioos",
  "portfoliobot",
  "you",
]);

export function isReservedDisplayName(name) {
  if (typeof name !== "string") return false;
  const compact = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compact) return false;
  if (RESERVED_DISPLAY_NAMES.has(compact)) return true;
  if (/^(admin|system|owner|moderator)\d*$/i.test(compact)) return true;
  return false;
}

export function createSessionManager({ secret }) {
  const signingSecret = secret || crypto.randomBytes(32).toString("hex");

  function signPayload(payloadB64) {
    return crypto.createHmac("sha256", signingSecret).update(payloadB64).digest("base64url");
  }

  function issueSessionToken() {
    const sessionId = sessionIdNano();
    const payload = Buffer.from(
      JSON.stringify({ sid: sessionId, iat: Math.floor(Date.now() / 1000) }),
      "utf8"
    ).toString("base64url");
    const sig = signPayload(payload);
    return { sessionId, token: `${payload}.${sig}` };
  }

  function verifySessionToken(rawToken) {
    if (typeof rawToken !== "string") return null;
    const trimmed = rawToken.trim();
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
    const payloadB64 = trimmed.slice(0, dotIdx);
    const providedSig = trimmed.slice(dotIdx + 1);
    if (!payloadB64 || !providedSig) return null;

    const expectedSig = signPayload(payloadB64);
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length) return null;
    try {
      if (!crypto.timingSafeEqual(a, b)) return null;
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!parsed || typeof parsed.sid !== "string" || !SESSION_ID_RE.test(parsed.sid)) return null;
      return { sessionId: parsed.sid, iat: Number(parsed.iat) || 0 };
    } catch {
      return null;
    }
  }

  function getVerifiedSessionFromReq(req) {
    const authHeader = String(req?.headers?.authorization || "").trim();
    if (!/^Session\s+/i.test(authHeader)) return null;
    const token = authHeader.replace(/^Session\s+/i, "").trim();
    return verifySessionToken(token);
  }

  function issueGameRunId(game, sessionId) {
    const payload = Buffer.from(
      JSON.stringify({
        jti: crypto.randomUUID(),
        game,
        sid: sessionId,
        startTs: Date.now(),
      }),
      "utf8"
    ).toString("base64url");
    const sig = signPayload(payload);
    return `${payload}.${sig}`;
  }

  function verifyGameRunId(rawRunId) {
    if (typeof rawRunId !== "string") return null;
    const trimmed = rawRunId.trim();
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
    const payloadB64 = trimmed.slice(0, dotIdx);
    const providedSig = trimmed.slice(dotIdx + 1);
    const expectedSig = signPayload(payloadB64);
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length) return null;
    try {
      if (!crypto.timingSafeEqual(a, b)) return null;
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (
        !parsed ||
        typeof parsed.jti !== "string" ||
        typeof parsed.game !== "string" ||
        typeof parsed.sid !== "string" ||
        !Number.isFinite(parsed.startTs)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  return {
    signPayload,
    issueSessionToken,
    verifySessionToken,
    getVerifiedSessionFromReq,
    issueGameRunId,
    verifyGameRunId,
    isReservedDisplayName,
  };
}
