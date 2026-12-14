import { lazy, type ComponentType } from "react";

const RELOAD_GUARD_KEY = "os_chunk_reload_ts";
const PENDING_APP_KEY = "os_chunk_reopen_app";
const RELOAD_COOLDOWN_MS = 15000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /unable to preload css/i,
  /failed to load module script/i,
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
      ? `${error.name} ${error.message}`
      : String((error as { message?: unknown })?.message ?? error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function canAutoReloadForChunkError(): boolean {
  try {
    const raw = sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (!raw) return true;
    const lastTs = Number(raw);
    return !Number.isFinite(lastTs) || Date.now() - lastTs > RELOAD_COOLDOWN_MS;
  } catch {
    return true;
  }
}

export function consumePendingReopenApp(): string | null {
  try {
    const appId = sessionStorage.getItem(PENDING_APP_KEY);
    if (appId) {
      sessionStorage.removeItem(PENDING_APP_KEY);
      return appId;
    }
  } catch {}
  return null;
}

export async function reloadWebsite(appId?: string): Promise<void> {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    if (appId) {
      sessionStorage.setItem(PENDING_APP_KEY, appId);
    }
  } catch {}

  try {
    if (typeof caches !== "undefined" && typeof caches.keys === "function") {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {}

  try {
    await fetch(window.location.href, {
      cache: "reload",
      credentials: "same-origin",
    });
  } catch {}

  window.location.reload();
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  appId?: string
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error) && canAutoReloadForChunkError()) {
        await reloadWebsite(appId);
        return await new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
