import { useEffect, useState, useCallback } from "react";
import { API_URL } from "../../lib/config";
import {
  clearOwnerToken,
  getOwnerTokenExpiry,
  isOwnerAuthenticated,
  loginAsOwner,
  ownerFetch,
  subscribeOwnerAuth,
} from "../../lib/ownerAuth";
import { reconnectSocketWithOwnerAuth } from "../../lib/socket";
import { useOS } from "../../store/useOS";
import { GIconCheck, GIconPin, GIconTrash, GIconRotateRight } from "../icons/GravityIcons";

interface OwnerOverview {
  inquiries: any[];
  chatMessages: any[];
  guestbook: any[];
  updates: any[];
}

export default function OwnerConsoleSection() {
  const { notify } = useOS();
  const [authed, setAuthed] = useState(isOwnerAuthenticated());
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState<"inquiries" | "chat" | "guestbook" | "updates">("inquiries");
  const [overview, setOverview] = useState<OwnerOverview>({
    inquiries: [],
    chatMessages: [],
    guestbook: [],
    updates: [],
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return subscribeOwnerAuth(() => setAuthed(isOwnerAuthenticated()));
  }, []);

  const loadOverview = useCallback(async () => {
    if (!isOwnerAuthenticated()) return;
    setLoading(true);
    try {
      const res = await ownerFetch(`${API_URL}/api/admin/overview`);
      if (res.status === 401) {
        clearOwnerToken();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setOverview({
          inquiries: Array.isArray(data.inquiries) ? data.inquiries : [],
          chatMessages: Array.isArray(data.chatMessages) ? data.chatMessages : [],
          guestbook: Array.isArray(data.guestbook) ? data.guestbook : [],
          updates: Array.isArray(data.updates) ? data.updates : [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) loadOverview();
  }, [authed, loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoggingIn(true);
    try {
      const res = await loginAsOwner(apiKeyInput.trim());
      if (!res.ok) {
        setAuthError(res.error || "Invalid admin key.");
        return;
      }
      setApiKeyInput("");
      reconnectSocketWithOwnerAuth();
      notify("Owner Mode Active", "Signed 12-hour owner token active in memory only.", "success", 3000);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    clearOwnerToken();
    reconnectSocketWithOwnerAuth();
    notify("Signed Out", "Owner token cleared from memory.", "info", 2200);
  };

  const updateInquiryStatus = async (id: string, status: "new" | "read" | "replied") => {
    const res = await ownerFetch(`${API_URL}/api/contact/inquiries/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setOverview((prev) => ({
        ...prev,
        inquiries: prev.inquiries.map((i) => (i.id === id ? { ...i, status } : i)),
      }));
    }
  };

  const deleteChat = async (id: string) => {
    const res = await ownerFetch(`${API_URL}/api/chat/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) loadOverview();
  };

  const pinChat = async (id: string) => {
    const res = await ownerFetch(`${API_URL}/api/chat/${encodeURIComponent(id)}/pin`, { method: "POST" });
    if (res.ok) loadOverview();
  };

  const deleteGuestbook = async (id: string) => {
    const res = await ownerFetch(`${API_URL}/api/guestbook/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) loadOverview();
  };

  const pinUpdate = async (id: string) => {
    const res = await ownerFetch(`${API_URL}/api/updates/${encodeURIComponent(id)}/pin`, { method: "POST" });
    if (res.ok) loadOverview();
  };

  const deleteUpdate = async (id: string) => {
    const res = await ownerFetch(`${API_URL}/api/updates/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) loadOverview();
  };

  if (!authed) {
    return (
      <form
        onSubmit={handleLogin}
        className="p-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.04] space-y-3"
      >
        <div>
          <h3 className="text-sm font-semibold text-amber-200">Owner Console Sign-In</h3>
          <p className="text-[11px] text-white/55 mt-0.5">
            Exchanges <code className="font-mono text-amber-300">ADMIN_API_KEY</code> for a 12-hour signed owner token stored in memory only (never localStorage). Verified owner sockets also receive a server-side Owner badge in Chats.
          </p>
        </div>

        <input
          type="password"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          placeholder="Enter ADMIN_API_KEY..."
          className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none focus:border-amber-400/60"
        />

        {authError && <p className="text-xs text-rose-300">{authError}</p>}

        <button
          type="submit"
          disabled={loggingIn || !apiKeyInput.trim()}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
        >
          {loggingIn ? "Verifying..." : "Authenticate Owner Session"}
        </button>
      </form>
    );
  }

  const expiryStr = getOwnerTokenExpiry()
    ? new Date(getOwnerTokenExpiry()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "12h";

  return (
    <div className="space-y-3 p-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
            <GIconCheck size={10} /> OWNER VERIFIED
          </span>
          <span className="text-[10px] text-white/45 font-mono">In-memory token expires ~{expiryStr}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={loadOverview}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/75 cursor-pointer"
            title="Refresh Moderation Queue"
          >
            <GIconRotateRight size={12} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-[11px] font-medium cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["inquiries", `Inquiries (${overview.inquiries.length})`],
            ["chat", `Chat (${overview.chatMessages.length})`],
            ["guestbook", `Guestbook (${overview.guestbook.length})`],
            ["updates", `Updates (${overview.updates.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition ${
              tab === id ? "bg-accent text-white" : "bg-white/5 text-white/65 hover:bg-white/10"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="max-h-72 overflow-y-auto thin-scroll space-y-2 pr-1">
        {tab === "inquiries" &&
          (overview.inquiries.length === 0 ? (
            <p className="text-xs text-white/45 py-4 text-center">No inquiries yet.</p>
          ) : (
            overview.inquiries.map((inq) => (
              <div key={inq.id} className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-semibold text-white">
                    {inq.name} <span className="text-white/45 font-normal">&lt;{inq.email}&gt;</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["new", "read", "replied"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateInquiryStatus(inq.id, st)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer border ${
                          (inq.status || "new") === st
                            ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                            : "bg-white/5 text-white/45 border-white/10 hover:text-white"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] font-medium text-sky-300">{inq.subject}</div>
                <p className="text-[11px] text-white/75 whitespace-pre-wrap">{inq.message}</p>
              </div>
            ))
          ))}

        {tab === "chat" &&
          overview.chatMessages.map((m) => (
            <div key={m.id} className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white/90">
                  {m.name} <span className="text-[10px] text-white/40 font-mono">#{m.channel || "general"}</span>
                </div>
                <div className="text-[11px] text-white/65 truncate">{m.text}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => pinChat(m.id)}
                  className={`p-1.5 rounded-lg cursor-pointer ${m.isPinned ? "bg-amber-500/25 text-amber-300" : "bg-white/5 text-white/50 hover:text-white"}`}
                  title="Toggle Pin"
                >
                  <GIconPin size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteChat(m.id)}
                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                  title="Remove Message"
                >
                  <GIconTrash size={12} />
                </button>
              </div>
            </div>
          ))}

        {tab === "guestbook" &&
          overview.guestbook.map((g) => (
            <div key={g.id} className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white/90">{g.name}</div>
                <div className="text-[11px] text-white/65 truncate">{g.message}</div>
              </div>
              <button
                type="button"
                onClick={() => deleteGuestbook(g.id)}
                className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 shrink-0 cursor-pointer"
                title="Delete Signature"
              >
                <GIconTrash size={12} />
              </button>
            </div>
          ))}

        {tab === "updates" &&
          overview.updates.map((u) => (
            <div key={u.id} className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white/90 truncate">{u.title}</div>
                <div className="text-[10px] text-white/45 font-mono">{u.category || u.tag} · {u.date}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => pinUpdate(u.id)}
                  className={`p-1.5 rounded-lg cursor-pointer ${u.pinned ? "bg-amber-500/25 text-amber-300" : "bg-white/5 text-white/50 hover:text-white"}`}
                  title="Toggle Pin"
                >
                  <GIconPin size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteUpdate(u.id)}
                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                  title="Delete Update"
                >
                  <GIconTrash size={12} />
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
