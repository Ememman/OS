export const SAFE_ID_RE = /^[\w-]{1,64}$/;
export const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const ALLOWED_AVATAR_HOSTS = new Set([
  "avatars.githubusercontent.com",
  "github.com",
  "api.dicebear.com",
]);

export const MAX_BASE64_AVATAR_BYTES = 30720;

export function isSafeResourceId(id) {
  return typeof id === "string" && SAFE_ID_RE.test(id) && !FORBIDDEN_OBJECT_KEYS.has(id);
}

export function stripControlChars(str) {
  if (typeof str !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

export function decodeLegacyHtmlEntities(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&#0*39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function sanitizeText(str, maxLen = 1000) {
  if (typeof str !== "string") return "";
  return stripControlChars(str).trim().slice(0, maxLen);
}

export function sanitizePlain(str, maxLen = 1000) {
  if (typeof str !== "string") return "";
  return stripControlChars(str).trim().slice(0, maxLen);
}

export function sanitizeSafeUrl(raw, maxLen = 200) {
  if (typeof raw !== "string") return "";
  const trimmed = stripControlChars(raw).trim().slice(0, maxLen);
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString().slice(0, maxLen);
  } catch {
    return "";
  }
}

export function sanitizeSafeAvatar(raw) {
  const str = typeof raw === "string" ? stripControlChars(raw).trim() : "";
  if (!str) return "lorelei:guest";
  if (/^[a-z0-9_-]{2,32}:[a-z0-9 _.-]{1,64}$/i.test(str)) {
    return str;
  }
  if (/^https:\/\//i.test(str)) {
    const safe = sanitizeSafeUrl(str, 500);
    if (!safe) return "lorelei:guest";
    try {
      const parsed = new URL(safe);
      if (parsed.protocol === "https:" && ALLOWED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())) {
        return safe;
      }
    } catch {}
    return "lorelei:guest";
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str) && str.length <= MAX_BASE64_AVATAR_BYTES) {
    return str;
  }
  return "lorelei:guest";
}

export function isValidEmail(email) {
  if (!email || typeof email !== "string") return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(email.trim());
}
