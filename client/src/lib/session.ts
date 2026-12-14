import { useEffect, useState } from "react";
import { API_URL } from "./config";

const SESSION_STORAGE_KEY = "os_session_v1";

export interface AnonymousSession {
  sessionId: string;
  token: string;
}

type SessionListener = (session: AnonymousSession | null) => void;

const listeners = new Set<SessionListener>();
let memorySession: AnonymousSession | null = null;
let inflightSessionPromise: Promise<AnonymousSession | null> | null = null;

function notifyListeners(session: AnonymousSession | null) {
  for (const fn of listeners) {
    try {
      fn(session);
    } catch {}
  }
}

export function getStoredSession(): AnonymousSession | null {
  if (memorySession?.sessionId && memorySession?.token) {
    return memorySession;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.sessionId === "string" &&
      typeof parsed.token === "string" &&
      parsed.sessionId.length >= 8 &&
      parsed.token.includes(".")
    ) {
      memorySession = { sessionId: parsed.sessionId, token: parsed.token };
      return memorySession;
    }
  } catch {}
  return null;
}

export function saveStoredSession(session: AnonymousSession): void {
  if (!session?.sessionId || !session?.token) return;
  const changed =
    !memorySession ||
    memorySession.sessionId !== session.sessionId ||
    memorySession.token !== session.token;
  memorySession = { sessionId: session.sessionId, token: session.token };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memorySession));
      localStorage.removeItem("os_chat_client_id");
    } catch {}
  }
  if (changed) {
    notifyListeners(memorySession);
  }
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSessionAuthHeaders(): Record<string, string> {
  const session = getStoredSession();
  if (!session?.token) return {};
  return { Authorization: `Session ${session.token}` };
}

export async function ensureSession(): Promise<AnonymousSession | null> {
  const existing = getStoredSession();
  if (existing) return existing;
  if (inflightSessionPromise) return inflightSessionPromise;

  inflightSessionPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/api/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSessionAuthHeaders(),
        },
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.sessionId && data?.token) {
        const issued = { sessionId: String(data.sessionId), token: String(data.token) };
        saveStoredSession(issued);
        return issued;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightSessionPromise = null;
    }
  })();

  return inflightSessionPromise;
}

export async function sessionFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const session = getStoredSession() || (await ensureSession());
  const headers = new Headers(init.headers || {});
  if (session?.token && !headers.has("Authorization")) {
    headers.set("Authorization", `Session ${session.token}`);
  }
  return fetch(input, { ...init, headers });
}

export async function startGameRun(
  game: "blockblast" | "2048" | "snake" | "minesweeper"
): Promise<string | null> {
  try {
    const res = await sessionFetch(`${API_URL}/api/games/run-start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.runId === "string" ? data.runId : null;
  } catch {
    return null;
  }
}

export function useSession() {
  const [session, setSession] = useState<AnonymousSession | null>(() => getStoredSession());

  useEffect(() => {
    const unsub = subscribeSession((next) => setSession(next));
    if (!getStoredSession()) {
      void ensureSession();
    }
    return unsub;
  }, []);

  return {
    session,
    sessionId: session?.sessionId || "",
    token: session?.token || "",
    authHeaders: session?.token ? { Authorization: `Session ${session.token}` } : {},
  };
}
