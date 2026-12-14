import { io, Socket } from "socket.io-client";
import { API_URL } from "./config";
import { getChatSession, getLastReadChatTs, setLastReadChatTs } from "./chatSession";
import { getStoredSession, saveStoredSession } from "./session";
import { getOwnerToken } from "./ownerAuth";
import { useOS } from "../store/useOS";

let socketInstance: Socket | null = null;
let cachedChatInit: any = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(API_URL, {
      autoConnect: true,
      transports: ["polling", "websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      auth: (cb) => {
        const chatProfile = getChatSession();
        const stored = getStoredSession();
        const ownerToken = getOwnerToken();
        cb({
          token: stored?.token || undefined,
          ownerToken: ownerToken || undefined,
          name: chatProfile.name || undefined,
        });
      },
    });

    socketInstance.on("chat:init", (data) => {
      if (data?.sessionId && data?.token) {
        saveStoredSession({ sessionId: String(data.sessionId), token: String(data.token) });
      }
      cachedChatInit = data;

      const history = data?.history;
      if (Array.isArray(history) && history.length > 0) {
        const state = useOS.getState();
        const chatWin = state.windows.find((w: any) => w.app === "chats");
        const isChatVisible = chatWin && !chatWin.minimized;
        const curSessionId = data?.sessionId || getStoredSession()?.sessionId || "";
        const lastReadTs = getLastReadChatTs();

        if (lastReadTs > 0) {
          const unreadCount = history.filter((m: any) => {
            const isFromMe = Boolean(curSessionId && m?.sessionId && m.sessionId === curSessionId);
            return !isFromMe && m.ts > lastReadTs;
          }).length;

          if (!isChatVisible || (typeof document !== "undefined" && document.hidden)) {
            state.setUnreadChatCount(unreadCount);
          } else {
            state.setUnreadChatCount(0);
          }
        } else {
          const latestTs = history[history.length - 1]?.ts || Date.now();
          setLastReadChatTs(latestTs);
        }
      }
    });

    socketInstance.on("chat:presence", (data) => {
      if (cachedChatInit) {
        if (typeof data?.online === "number") cachedChatInit.online = data.online;
        if (data?.users) cachedChatInit.users = data.users;
      }
    });

    socketInstance.on("chat:message", (msg) => {
      if (cachedChatInit?.history && Array.isArray(cachedChatInit.history)) {
        if (!cachedChatInit.history.some((m: any) => m.id === msg.id)) {
          cachedChatInit.history.push(msg);
        }
      }

      const state = useOS.getState();
      const chatWin = state.windows.find((w: any) => w.app === "chats");
      const isChatVisible = chatWin && !chatWin.minimized;
      const curSessionId = getStoredSession()?.sessionId || "";
      const isFromMe = Boolean(curSessionId && msg?.sessionId && msg.sessionId === curSessionId);

      if (!isFromMe && (!isChatVisible || (typeof document !== "undefined" && document.hidden))) {
        state.incrementUnreadChat();
      } else if (isChatVisible && typeof document !== "undefined" && !document.hidden) {
        setLastReadChatTs(msg.ts || Date.now());
      }
    });

    socketInstance.on("update:new", (newUpdate: any) => {
      const state = useOS.getState();
      const updateWin = state.windows.find((w: any) => w.app === "updates");
      const isVisible = updateWin && !updateWin.minimized;
      if (!isVisible || (typeof document !== "undefined" && document.hidden)) {
        state.incrementAppBadge("updates");
        state.notify(
          "System Update",
          newUpdate?.title ? String(newUpdate.title) : "A new system update was published.",
          "update"
        );
      }
    });

    socketInstance.on("guestbook:entry", (entry: any) => {
      const state = useOS.getState();
      const gbWin = state.windows.find((w: any) => w.app === "guestbook");
      const isVisible = gbWin && !gbWin.minimized;
      if (!isVisible || (typeof document !== "undefined" && document.hidden)) {
        state.incrementAppBadge("guestbook");
        state.notify(
          "Guestbook",
          `${entry?.name || "A visitor"} signed the guestbook`,
          "info"
        );
      }
    });
  }
  return socketInstance;
}

export function getCachedChatInit(): any {
  return cachedChatInit;
}

export function reconnectSocketWithOwnerAuth(): void {
  if (!socketInstance) return;
  socketInstance.disconnect();
  socketInstance.connect();
}

export const socket: Socket = getSocket();
