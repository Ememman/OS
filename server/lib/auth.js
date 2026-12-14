import crypto from "node:crypto";

export function createAdminAuth({ getAdminKey = () => (process.env.ADMIN_API_KEY || "").trim() } = {}) {
  function isAdminRequest(req) {
    const configuredKey = String(getAdminKey() || "").trim();
    if (!configuredKey) return false;
    const authHeader = String(req?.headers?.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const provided = String(req?.headers?.["x-admin-key"] || bearer || "").trim();
    if (!provided || provided.length !== configuredKey.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(configuredKey, "utf8"));
    } catch {
      return false;
    }
  }

  function checkAdminAccess(req, res) {
    const configuredKey = String(getAdminKey() || "").trim();
    if (!configuredKey) {
      res.status(503).json({ ok: false, error: "Admin API is not configured on this server." });
      return false;
    }
    if (!isAdminRequest(req)) {
      res.status(401).json({ ok: false, error: "Unauthorized" });
      return false;
    }
    return true;
  }

  function requireAdmin(req, res, next) {
    if (!checkAdminAccess(req, res)) return;
    next();
  }

  return { isAdminRequest, checkAdminAccess, requireAdmin };
}
