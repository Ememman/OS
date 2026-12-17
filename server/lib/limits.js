export const MAX_RATE_LIMIT_BUCKETS = 5000;
export const MAX_SESSION_STORES = 500;
export const MAX_NOTES_PER_SESSION = 100;
export const MAX_NOTE_CONTENT_BYTES = 50 * 1024;
export const MAX_SNIPPET_CODE_BYTES = 20 * 1024;
export const MAX_FILES_PER_SESSION = 20;
export const MAX_FILE_BYTES = 100 * 1024;
export const MAX_TOTAL_FILE_BYTES_PER_SESSION = 1024 * 1024;

export function normalizeClientIp(rawIp) {
  let ip = String(rawIp || "127.0.0.1").trim();
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (!ip.includes(":")) {
    return ip;
  }
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);
  const [leftRaw, rightRaw] = ip.split("::");
  const left = leftRaw ? leftRaw.split(":").filter(Boolean) : [];
  const right = rightRaw ? rightRaw.split(":").filter(Boolean) : [];
  const missing = Math.max(0, 8 - (left.length + right.length));
  const full = [...left, ...Array(missing).fill("0"), ...right]
    .slice(0, 8)
    .map((h) => h.padStart(4, "0").toLowerCase());
  return `${full.slice(0, 4).join(":")}::/64`;
}

export function enforceBoundedSessionMap(map, key, value, maxSize = MAX_SESSION_STORES) {
  if (!map.has(key) && map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, value);
}

export function getLruCache(cache, key, ttlMs) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.data;
}

export function setLruCache(cache, maxSize, key, data) {
  if (cache.has(key)) cache.delete(key);
  else if (cache.size >= maxSize) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { ts: Date.now(), data });
}

export async function fetchWithRetry(url, options = {}, retries = 1) {
  for (let i = 0; i <= retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      if (response.ok || i === retries) return response;
      if (response.status >= 400 && response.status < 500) return response;
    } catch (err) {
      clearTimeout(timeoutId);
      if (i === retries) throw err;
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
}

export function createRateLimitManager({ getVerifiedSessionFromReq, securityLog = null }) {
  const rateLimitBuckets = new Map();

  function checkRateLimitKey(key, windowMs, max) {
    const now = Date.now();
    let record = rateLimitBuckets.get(key);
    if (!record || now - record.resetTime > windowMs) {
      if (rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS) {
        const oldestKey = rateLimitBuckets.keys().next().value;
        if (oldestKey) rateLimitBuckets.delete(oldestKey);
      }
      record = { count: 1, resetTime: now };
      rateLimitBuckets.set(key, record);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    record.count++;
    if (record.count > max) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((record.resetTime + windowMs - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  function createRateLimiter(
    options = { windowMs: 60000, max: 120, message: "Too many requests. Please slow down." }
  ) {
    const bucketScope = options.scope || "default";
    return (req, res, next) => {
      const ip = normalizeClientIp(req.ip || req.socket?.remoteAddress || "127.0.0.1");
      const routeKey = `${bucketScope}:${req.baseUrl || req.path}`;
      const ipResult = checkRateLimitKey(`ip:${routeKey}:${ip}`, options.windowMs, options.max);
      if (!ipResult.allowed) {
        securityLog?.recordFromReq(req, {
          event: "rate_limit_exceeded",
          severity: bucketScope === "admin-login" ? "high" : "warn",
          detail: `IP rate limit triggered for scope ${bucketScope}`,
          meta: { scope: bucketScope, retryAfterSeconds: ipResult.retryAfterSeconds },
        });
        res.setHeader("Retry-After", ipResult.retryAfterSeconds);
        return res.status(429).json({
          ok: false,
          error: options.message,
          retryAfterSeconds: ipResult.retryAfterSeconds,
        });
      }
      if (!options.ipOnly) {
        const verified = getVerifiedSessionFromReq(req);
        if (verified?.sessionId) {
          const sessResult = checkRateLimitKey(`sid:${routeKey}:${verified.sessionId}`, options.windowMs, options.max);
          if (!sessResult.allowed) {
            securityLog?.recordFromReq(req, {
              event: "rate_limit_exceeded",
              severity: "warn",
              detail: `Session rate limit triggered for scope ${bucketScope}`,
              meta: { scope: bucketScope, retryAfterSeconds: sessResult.retryAfterSeconds },
            });
            res.setHeader("Retry-After", sessResult.retryAfterSeconds);
            return res.status(429).json({
              ok: false,
              error: options.message,
              retryAfterSeconds: sessResult.retryAfterSeconds,
            });
          }
        }
      }
      next();
    };
  }

  function pruneBuckets() {
    const now = Date.now();
    for (const [key, record] of rateLimitBuckets.entries()) {
      if (now - record.resetTime > 120000) rateLimitBuckets.delete(key);
    }
  }

  return {
    rateLimitBuckets,
    checkRateLimitKey,
    createRateLimiter,
    pruneBuckets,
  };
}
