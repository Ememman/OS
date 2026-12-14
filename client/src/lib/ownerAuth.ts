import { API_URL } from "./config";

let memoryOwnerToken: string | null = null;
let memoryOwnerExpiresAt = 0;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {}
  }
}

export function getOwnerToken(): string | null {
  if (!memoryOwnerToken) return null;
  if (memoryOwnerExpiresAt > 0 && Date.now() >= memoryOwnerExpiresAt) {
    memoryOwnerToken = null;
    memoryOwnerExpiresAt = 0;
    notifyListeners();
    return null;
  }
  return memoryOwnerToken;
}

export function getOwnerTokenExpiry(): number {
  return getOwnerToken() ? memoryOwnerExpiresAt : 0;
}

export function isOwnerAuthenticated(): boolean {
  return Boolean(getOwnerToken());
}

export function setOwnerToken(token: string, expiresAt: number): void {
  memoryOwnerToken = token;
  memoryOwnerExpiresAt = expiresAt;
  notifyListeners();
}

export function clearOwnerToken(): void {
  memoryOwnerToken = null;
  memoryOwnerExpiresAt = 0;
  notifyListeners();
}

export function subscribeOwnerAuth(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export async function loginAsOwner(apiKey: string): Promise<{ ok: boolean; error?: string; expiresAt?: number }> {
  const res = await fetch(`${API_URL}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    return { ok: false, error: data?.error || `Login failed (${res.status})` };
  }
  setOwnerToken(String(data.token), Number(data.expiresAt) || Date.now() + 12 * 60 * 60 * 1000);
  return { ok: true, expiresAt: Number(data.expiresAt) };
}

export async function ownerFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getOwnerToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set("Authorization", `Owner ${token}`);
  }
  return fetch(input, { ...init, headers });
}
