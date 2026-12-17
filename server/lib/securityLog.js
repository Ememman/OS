import { normalizeClientIp } from "./limits.js";

const MAX_SECURITY_EVENTS = 250;
const REDACTED_KEYS = new Set([
  "authorization",
  "apikey",
  "api_key",
  "token",
  "ownertoken",
  "password",
  "secret",
  "session_secret",
  "admin_api_key",
  "cookie",
]);

function sanitizeMeta(raw) {
  if (!raw || typeof raw !== "object") return undefined;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const lower = String(k).toLowerCase();
    if (REDACTED_KEYS.has(lower) || lower.includes("secret") || lower.includes("token") || lower.includes("password")) {
      out[k] = "[REDACTED]";
      continue;
    }
    if (typeof v === "string") {
      out[k] = v.slice(0, 160);
    } else if (typeof v === "number" || typeof v === "boolean") {
      out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function createSecurityLogger() {
  const events = [];

  function record({
    event,
    severity = "info",
    requestId = "",
    ip = "",
    method = "",
    path = "",
    detail = "",
    meta,
  }) {
    const entry = {
      ts: new Date().toISOString(),
      event: String(event || "security_event").slice(0, 64),
      severity: ["info", "warn", "high"].includes(severity) ? severity : "info",
      requestId: String(requestId || "").slice(0, 64) || undefined,
      ip: ip ? normalizeClientIp(ip) : undefined,
      method: method ? String(method).slice(0, 12) : undefined,
      path: path ? String(path).slice(0, 160) : undefined,
      detail: String(detail || "").slice(0, 240),
      meta: sanitizeMeta(meta),
    };

    events.unshift(entry);
    if (events.length > MAX_SECURITY_EVENTS) {
      events.length = MAX_SECURITY_EVENTS;
    }

    if (process.env.NODE_ENV !== "test" || process.env.SECURITY_LOG_STDOUT === "true") {
      const line = JSON.stringify({ scope: "security_audit", ...entry });
      if (entry.severity === "high") {
        console.error(line);
      } else if (entry.severity === "warn") {
        console.warn(line);
      } else {
        console.log(line);
      }
    }

    return entry;
  }

  function recordFromReq(req, fields) {
    return record({
      requestId: req?.requestId || "",
      ip: req?.ip || req?.socket?.remoteAddress || "",
      method: req?.method || "",
      path: req?.originalUrl ? String(req.originalUrl).split("?")[0] : req?.path || "",
      ...fields,
    });
  }

  function list(limit = 100) {
    const max = Math.max(1, Math.min(MAX_SECURITY_EVENTS, Number(limit) || 100));
    return events.slice(0, max);
  }

  return {
    record,
    recordFromReq,
    list,
  };
}
