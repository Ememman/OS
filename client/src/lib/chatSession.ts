const SESSION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export interface ChatSession {
  name: string;
  lastActive: number;
}

export function getChatSession(): ChatSession {
  if (typeof window === "undefined") {
    return { name: "", lastActive: Date.now() };
  }

  const now = Date.now();
  try {
    const storedActive = localStorage.getItem("os_chat_last_active");
    const storedName = localStorage.getItem("os_chat_name") || "";
    const lastActive = storedActive ? Number(storedActive) : 0;
    const isExpired = !lastActive || now - lastActive > SESSION_EXPIRY_MS;

    if (isExpired) {
      localStorage.removeItem("os_chat_name");
      localStorage.removeItem("os_chat_client_id");
      localStorage.setItem("os_chat_last_active", String(now));
      return { name: "", lastActive: now };
    }

    localStorage.setItem("os_chat_last_active", String(now));
    return { name: storedName, lastActive: now };
  } catch {
    return { name: "", lastActive: now };
  }
}

export function touchChatActivity(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("os_chat_last_active", String(Date.now()));
    } catch {}
  }
}

export function saveChatName(name: string): void {
  if (typeof window !== "undefined") {
    const clean = String(name || "").trim().slice(0, 20);
    try {
      if (clean) {
        localStorage.setItem("os_chat_name", clean);
      }
    } catch {}
    touchChatActivity();
  }
}

const ADJECTIVES = ["Swift", "Quiet", "Amber", "Cosmic", "Lucky", "Nimble", "Gentle", "Bright", "Wandering", "Velvet"];
const ANIMALS = ["Falcon", "Otter", "Lynx", "Comet", "Heron", "Fox", "Whale", "Sparrow", "Marlin", "Wren"];

export function generateRandomGuestName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${adj}${animal}${num}`;
}

export function getEffectiveChatName(): string {
  if (typeof window === "undefined") return "Player";
  const session = getChatSession();
  if (session.name && session.name.trim()) return session.name.trim();
  try {
    const cached = localStorage.getItem("os_chat_name");
    if (cached && cached.trim()) return cached.trim();
  } catch {}
  const generated = generateRandomGuestName();
  saveChatName(generated);
  return generated;
}

export function getLastReadChatTs(): number {
  if (typeof window === "undefined") return 0;
  try {
    const stored = localStorage.getItem("os_chat_last_read_ts");
    return stored ? Number(stored) : 0;
  } catch {
    return 0;
  }
}

export function setLastReadChatTs(ts: number): void {
  if (typeof window !== "undefined" && ts > 0) {
    const current = getLastReadChatTs();
    if (ts > current) {
      try {
        localStorage.setItem("os_chat_last_read_ts", String(ts));
      } catch {}
    }
  }
}
