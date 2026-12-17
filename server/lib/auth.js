import crypto from "node:crypto";

const OWNER_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

export function createAdminAuth({
  getAdminKey = () => (process.env.ADMIN_API_KEY || "").trim(),
  signingSecret = (process.env.SESSION_SECRET || "").trim() || crypto.randomBytes(32).toString("hex"),
  securityLog = null,
} = {}) {
  function signOwnerPayload(payloadB64) {
    return crypto
      .createHmac("sha256", `${signingSecret}:owner`)
      .update(payloadB64)
      .digest("base64url");
  }

  function verifyRawAdminKey(provided) {
    const configuredKey = String(getAdminKey() || "").trim();
    if (!configuredKey || typeof provided !== "string") return false;
    const trimmed = provided.trim();
    if (!trimmed || trimmed.length !== configuredKey.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(trimmed, "utf8"), Buffer.from(configuredKey, "utf8"));
    } catch {
      return false;
    }
  }

  function issueOwnerToken() {
    const now = Date.now();
    const exp = now + OWNER_TOKEN_TTL_MS;
    const payload = Buffer.from(
      JSON.stringify({ role: "owner", iat: now, exp }),
      "utf8"
    ).toString("base64url");
    const sig = signOwnerPayload(payload);
    return {
      token: `${payload}.${sig}`,
      expiresAt: exp,
      expiresInSeconds: Math.floor(OWNER_TOKEN_TTL_MS / 1000),
    };
  }

  function verifyOwnerToken(rawToken) {
    if (typeof rawToken !== "string") return null;
    const trimmed = rawToken.trim();
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
    const payloadB64 = trimmed.slice(0, dotIdx);
    const providedSig = trimmed.slice(dotIdx + 1);
    if (!payloadB64 || !providedSig) return null;

    const expectedSig = signOwnerPayload(payloadB64);
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length) return null;
    try {
      if (!crypto.timingSafeEqual(a, b)) return null;
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!parsed || parsed.role !== "owner" || !Number.isFinite(parsed.exp)) return null;
      if (Date.now() > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function extractOwnerTokenFromReq(req) {
    const ownerHeader = String(req?.headers?.["x-owner-token"] || "").trim();
    if (ownerHeader) return ownerHeader;
    const authHeader = String(req?.headers?.authorization || "").trim();
    if (/^Owner\s+/i.test(authHeader)) {
      return authHeader.replace(/^Owner\s+/i, "").trim();
    }
    return "";
  }

  function isAdminRequest(req) {
    const ownerTok = extractOwnerTokenFromReq(req);
    if (ownerTok && verifyOwnerToken(ownerTok)) return true;

    const authHeader = String(req?.headers?.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const provided = String(req?.headers?.["x-admin-key"] || bearer || "").trim();
    return verifyRawAdminKey(provided);
  }

  function checkAdminAccess(req, res) {
    const configuredKey = String(getAdminKey() || "").trim();
    const ownerTok = extractOwnerTokenFromReq(req);
    if (ownerTok && verifyOwnerToken(ownerTok)) return true;

    if (!configuredKey) {
      res.status(503).json({ ok: false, error: "Admin API is not configured on this server." });
      return false;
    }
    if (!isAdminRequest(req)) {
      securityLog?.recordFromReq(req, {
        event: "admin_unauthorized",
        severity: "warn",
        detail: "Rejected unauthorized request to admin-protected endpoint.",
      });
      res.status(401).json({ ok: false, error: "Unauthorized" });
      return false;
    }
    return true;
  }

  function requireAdmin(req, res, next) {
    if (!checkAdminAccess(req, res)) return;
    next();
  }

  function isConfigured() {
    return Boolean(String(getAdminKey() || "").trim());
  }

  return {
    isConfigured,
    verifyRawAdminKey,
    issueOwnerToken,
    verifyOwnerToken,
    isAdminRequest,
    checkAdminAccess,
    requireAdmin,
  };
}
