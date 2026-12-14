export function getAssetUrl(path: string): string {
  if (!path) return "";
  if (/^(https?:|\/\/|data:|blob:)/.test(path)) {
    return path;
  }
  const cleanPath = path.replace(/^\/+/, "");
  const base = import.meta.env.BASE_URL || "./";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}${cleanPath}`;
}
