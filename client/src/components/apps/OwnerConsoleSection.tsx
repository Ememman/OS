import { useEffect, useState, useCallback, useMemo } from "react";
import { API_URL } from "../../lib/config";
import {
  ADMIN_DISPLAY_NAME,
  clearOwnerToken,
  getOwnerTokenExpiry,
  getOwnerUsername,
  isOwnerAuthenticated,
  loginAsOwner,
  ownerFetch,
  subscribeOwnerAuth,
} from "../../lib/ownerAuth";
import { reconnectSocketWithOwnerAuth } from "../../lib/socket";
import { useOS } from "../../store/useOS";
import {
  GIconCheck,
  GIconPin,
  GIconTrash,
  GIconRotateRight,
  GIconSearch,
  GIconClose,
  GIconPlus,
  GIconExternalLink,
  GIconShield,
  GIconChevronLeft,
  GIconChevronRight,
  GIconTag,
} from "../icons/GravityIcons";
import CustomDropdown, { type DropdownOption } from "../ui/CustomDropdown";
import {
  ConfettiBurst,
  CraftCheckbox,
  ErrorShake,
  NumberPopIn,
  TextStateSwap,
} from "../ui/CraftMotion";

const UPDATE_CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: "feature", label: "Feature", icon: GIconTag },
  { value: "fix", label: "Fix", icon: GIconTag },
  { value: "bug", label: "Bug", icon: GIconTag },
  { value: "docs", label: "Docs", icon: GIconTag },
];

interface OwnerOverviewStats {
  totalInquiries: number;
  newInquiries: number;
  totalChat: number;
  totalGuestbook: number;
  totalUpdates: number;
  pinnedUpdates: number;
  onlineUsers: number;
}

interface OwnerOverview {
  inquiries: any[];
  chatMessages: any[];
  guestbook: any[];
  updates: any[];
  stats: OwnerOverviewStats;
}

const UPDATES_PER_PAGE = 15;

function formatShortDate(val: any): string {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export default function OwnerConsoleSection() {
  const { notify } = useOS();
  const [authed, setAuthed] = useState(isOwnerAuthenticated());
  const [adminUsername, setAdminUsername] = useState(() => getOwnerUsername());
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authShakeKey, setAuthShakeKey] = useState(0);
  const [publishConfettiKey, setPublishConfettiKey] = useState(0);
  const [tab, setTab] = useState<"inquiries" | "chat" | "guestbook" | "updates">("updates");
  const [searchQuery, setSearchQuery] = useState("");
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<"all" | "new" | "read" | "replied">("all");
  const [updateCategoryFilter, setUpdateCategoryFilter] = useState<"all" | "pinned" | "feature" | "fix" | "bug" | "docs">("all");
  const [updatesPage, setUpdatesPage] = useState(1);

  const [showNewUpdateForm, setShowNewUpdateForm] = useState(false);
  const [newUpdateTitle, setNewUpdateTitle] = useState("");
  const [newUpdateCategory, setNewUpdateCategory] = useState("feature");
  const [newUpdateBody, setNewUpdateBody] = useState("");
  const [newUpdatePinned, setNewUpdatePinned] = useState(false);
  const [creatingUpdate, setCreatingUpdate] = useState(false);
  const [syncingGithub, setSyncingGithub] = useState(false);

  const [overview, setOverview] = useState<OwnerOverview>({
    inquiries: [],
    chatMessages: [],
    guestbook: [],
    updates: [],
    stats: {
      totalInquiries: 0,
      newInquiries: 0,
      totalChat: 0,
      totalGuestbook: 0,
      totalUpdates: 0,
      pinnedUpdates: 0,
      onlineUsers: 1,
    },
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return subscribeOwnerAuth(() => {
      setAuthed(isOwnerAuthenticated());
      setAdminUsername(getOwnerUsername());
    });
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
        const inquiries = Array.isArray(data.inquiries) ? data.inquiries : [];
        const chatMessages = Array.isArray(data.chatMessages) ? data.chatMessages : [];
        const guestbook = Array.isArray(data.guestbook) ? data.guestbook : [];
        const updates = Array.isArray(data.updates) ? data.updates : [];
        setOverview({
          inquiries,
          chatMessages,
          guestbook,
          updates,
          stats: data.stats || {
            totalInquiries: inquiries.length,
            newInquiries: inquiries.filter((i: any) => (i.status || "new") === "new").length,
            totalChat: chatMessages.length,
            totalGuestbook: guestbook.length,
            totalUpdates: updates.length,
            pinnedUpdates: updates.filter((u: any) => Boolean(u.pinned)).length,
            onlineUsers: 1,
          },
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) loadOverview();
  }, [authed, loadOverview]);

  useEffect(() => {
    setUpdatesPage(1);
  }, [searchQuery, updateCategoryFilter, tab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoggingIn(true);
    try {
      const res = await loginAsOwner(apiKeyInput.trim());
      if (!res.ok) {
        setAuthError(res.error || "Invalid admin key.");
        setAuthShakeKey((k) => k + 1);
        return;
      }
      setApiKeyInput("");
      reconnectSocketWithOwnerAuth();
      notify(
        `Signed in as ${res.username || ADMIN_DISPLAY_NAME}`,
        "Admin permissions and chat nickname are now active in memory.",
        "success",
        3200
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    clearOwnerToken();
    reconnectSocketWithOwnerAuth();
    notify("Signed Out", "Admin token cleared and chat identity restored to guest.", "info", 2400);
  };

  const handleSyncGithub = async () => {
    setSyncingGithub(true);
    try {
      const res = await ownerFetch(`${API_URL}/api/updates/sync`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("GitHub Synced", data?.message || "Pulled latest GitHub PR updates.", "success", 2600);
        await loadOverview();
      } else {
        notify("Sync Notice", data?.error || "GitHub sync is on cooldown or unavailable.", "info", 2800);
      }
    } finally {
      setSyncingGithub(false);
    }
  };

  const handleCreateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newUpdateTitle.trim().length < 3 || newUpdateBody.trim().length < 5) {
      notify("Validation Error", "Title (3+ chars) and body (5+ chars) are required.", "info", 2400);
      return;
    }
    setCreatingUpdate(true);
    try {
      const res = await ownerFetch(`${API_URL}/api/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newUpdateTitle.trim(),
          category: newUpdateCategory,
          tag: newUpdateCategory,
          body: newUpdateBody.trim(),
          pinned: newUpdatePinned,
        }),
      });
      if (res.ok) {
        setNewUpdateTitle("");
        setNewUpdateBody("");
        setNewUpdatePinned(false);
        setShowNewUpdateForm(false);
        setPublishConfettiKey((k) => k + 1);
        notify("Update Published", "New update is live across the OS.", "success", 2500);
        await loadOverview();
      } else {
        const data = await res.json().catch(() => ({}));
        notify("Publish Failed", data?.error || "Could not create update.", "info", 2600);
      }
    } finally {
      setCreatingUpdate(false);
    }
  };

  const updateInquiryStatus = async (id: string, status: "new" | "read" | "replied") => {
    const res = await ownerFetch(`${API_URL}/api/contact/inquiries/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setOverview((prev) => {
        const nextInquiries = prev.inquiries.map((i) => (i.id === id ? { ...i, status } : i));
        return {
          ...prev,
          inquiries: nextInquiries,
          stats: {
            ...prev.stats,
            newInquiries: nextInquiries.filter((i) => (i.status || "new") === "new").length,
          },
        };
      });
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

  const q = searchQuery.trim().toLowerCase();

  const filteredInquiries = useMemo(() => {
    return overview.inquiries.filter((inq) => {
      const st = inq.status || "new";
      if (inquiryStatusFilter !== "all" && st !== inquiryStatusFilter) return false;
      if (!q) return true;
      return `${inq.name || ""} ${inq.email || ""} ${inq.subject || ""} ${inq.message || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [overview.inquiries, inquiryStatusFilter, q]);

  const filteredChat = useMemo(() => {
    if (!q) return overview.chatMessages;
    return overview.chatMessages.filter((m) =>
      `${m.name || ""} ${m.channel || ""} ${m.text || ""}`.toLowerCase().includes(q)
    );
  }, [overview.chatMessages, q]);

  const filteredGuestbook = useMemo(() => {
    if (!q) return overview.guestbook;
    return overview.guestbook.filter((g) =>
      `${g.name || ""} ${g.role || ""} ${g.message || ""}`.toLowerCase().includes(q)
    );
  }, [overview.guestbook, q]);

  const filteredUpdates = useMemo(() => {
    return overview.updates.filter((u) => {
      const cat = String(u.category || u.tag || "feature").toLowerCase();
      if (updateCategoryFilter === "pinned" && !u.pinned) return false;
      if (updateCategoryFilter !== "all" && updateCategoryFilter !== "pinned" && cat !== updateCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return `${u.title || ""} ${u.prNumber ? `#${u.prNumber}` : ""} ${cat} ${u.branch || ""} ${u.date || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [overview.updates, updateCategoryFilter, q]);

  const totalUpdatePages = Math.max(1, Math.ceil(filteredUpdates.length / UPDATES_PER_PAGE));
  const safeUpdatesPage = Math.min(updatesPage, totalUpdatePages);
  const pagedUpdates = useMemo(() => {
    const start = (safeUpdatesPage - 1) * UPDATES_PER_PAGE;
    return filteredUpdates.slice(start, start + UPDATES_PER_PAGE);
  }, [filteredUpdates, safeUpdatesPage]);

  if (!authed) {
    return (
      <form
        onSubmit={handleLogin}
        className="p-4 sm:p-5 rounded-2xl border border-amber-400/25 bg-amber-500/[0.04] space-y-3.5"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
            <GIconShield size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-amber-200">Owner / Admin Console Sign-In</h3>
            <p className="text-[11px] text-white/55 mt-0.5 leading-relaxed">
              Exchanges <code className="font-mono text-amber-300">ADMIN_API_KEY</code> for a 12-hour signed token in memory only (persists when minimizing Settings, clears on page reload). Signing in sets your identity to{" "}
              <code className="font-mono text-amber-200">{ADMIN_DISPLAY_NAME}</code> with full moderation permissions.
            </p>
          </div>
        </div>

        <input
          type="password"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          placeholder="Enter ADMIN_API_KEY..."
          className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none focus:border-amber-400/60"
        />

        {authError && (
          <ErrorShake shakeKey={authShakeKey}>
            <p className="text-xs text-rose-300">{authError}</p>
          </ErrorShake>
        )}

        <button
          type="submit"
          disabled={loggingIn || !apiKeyInput.trim()}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
        >
          <TextStateSwap text={loggingIn ? "Verifying..." : "Authenticate as ADMIN_001"} />
        </button>
      </form>
    );
  }

  const expiryStr = getOwnerTokenExpiry()
    ? new Date(getOwnerTokenExpiry()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "12h";

  return (
    <div className="relative space-y-3.5 p-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.03]">
      <ConfettiBurst triggerKey={publishConfettiKey} count={20} spread={90} />
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-200 border border-amber-400/35">
            <GIconShield size={10} /> {adminUsername}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
            <GIconCheck size={10} /> ADMIN VERIFIED
          </span>
          <span className="text-[10px] text-white/45 font-mono">Expires ~{expiryStr}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSyncGithub}
            disabled={syncingGithub}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white/85 text-[11px] font-medium cursor-pointer transition"
            title="Sync latest Pull Requests from GitHub"
          >
            <GIconRotateRight size={11} className={syncingGithub ? "animate-spin" : ""} />
            <span>{syncingGithub ? "Syncing..." : "Sync PRs"}</span>
          </button>
          <button
            type="button"
            onClick={loadOverview}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/75 cursor-pointer transition"
            title="Refresh Admin Console"
          >
            <GIconRotateRight size={12} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-[11px] font-medium cursor-pointer transition"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setTab("updates")}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            tab === "updates" ? "bg-accent/15 border-accent/45" : "bg-black/25 border-white/10 hover:bg-white/5"
          }`}
        >
          <div className="text-[10px] font-mono uppercase text-white/45">All Updates</div>
          <div className="text-base font-bold text-white flex items-baseline gap-1.5 mt-0.5">
            <NumberPopIn value={overview.stats.totalUpdates} />
            <span className="text-[10px] font-mono text-amber-300 font-normal">
              {overview.stats.pinnedUpdates} pinned
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab("inquiries")}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            tab === "inquiries" ? "bg-accent/15 border-accent/45" : "bg-black/25 border-white/10 hover:bg-white/5"
          }`}
        >
          <div className="text-[10px] font-mono uppercase text-white/45">Inquiries</div>
          <div className="text-base font-bold text-white flex items-baseline gap-1.5 mt-0.5">
            <NumberPopIn value={overview.stats.totalInquiries} />
            {overview.stats.newInquiries > 0 && (
              <span className="text-[10px] font-mono text-emerald-300 font-normal">
                {overview.stats.newInquiries} new
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab("chat")}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            tab === "chat" ? "bg-accent/15 border-accent/45" : "bg-black/25 border-white/10 hover:bg-white/5"
          }`}
        >
          <div className="text-[10px] font-mono uppercase text-white/45">Chat History</div>
          <div className="text-base font-bold text-white flex items-baseline gap-1.5 mt-0.5">
            <NumberPopIn value={overview.stats.totalChat} />
            <span className="text-[10px] font-mono text-sky-300 font-normal">
              {overview.stats.onlineUsers} online
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab("guestbook")}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            tab === "guestbook" ? "bg-accent/15 border-accent/45" : "bg-black/25 border-white/10 hover:bg-white/5"
          }`}
        >
          <div className="text-[10px] font-mono uppercase text-white/45">Guestbook</div>
          <div className="text-base font-bold text-white mt-0.5">
            <NumberPopIn value={overview.stats.totalGuestbook} />
          </div>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["updates", `All Updates (${overview.updates.length})`],
              ["inquiries", `Inquiries (${overview.inquiries.length})`],
              ["chat", `Chat (${overview.chatMessages.length})`],
              ["guestbook", `Guestbook (${overview.guestbook.length})`],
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

        <div className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 h-8 min-w-[180px] flex-1 sm:flex-initial focus-within:border-accent">
          <GIconSearch size={12} className="text-white/40 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="bg-transparent text-[11px] text-white placeholder-white/35 outline-none w-full"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-white/40 hover:text-white cursor-pointer"
            >
              <GIconClose size={11} />
            </button>
          )}
        </div>
      </div>

      {tab === "updates" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(["all", "pinned", "feature", "fix", "bug", "docs"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setUpdateCategoryFilter(cat)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase cursor-pointer border transition ${
                    updateCategoryFilter === cat
                      ? "bg-accent/20 text-white border-accent/45"
                      : "bg-white/5 text-white/55 border-white/10 hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowNewUpdateForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/20 hover:bg-accent/30 border border-accent/40 text-white text-[11px] font-medium cursor-pointer transition"
            >
              <GIconPlus size={11} />
              <span>{showNewUpdateForm ? "Cancel" : "Post Update"}</span>
            </button>
          </div>

          {showNewUpdateForm && (
            <form
              onSubmit={handleCreateUpdate}
              className="p-3 rounded-xl bg-black/40 border border-accent/30 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={newUpdateTitle}
                  onChange={(e) => setNewUpdateTitle(e.target.value)}
                  placeholder="Update title..."
                  className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none focus:border-accent"
                />
                <CustomDropdown
                  value={newUpdateCategory}
                  onChange={setNewUpdateCategory}
                  options={UPDATE_CATEGORY_OPTIONS}
                  align="right"
                  size="sm"
                  className="h-8 w-full rounded-lg"
                />
              </div>
              <textarea
                required
                rows={2}
                minLength={5}
                maxLength={4000}
                value={newUpdateBody}
                onChange={(e) => setNewUpdateBody(e.target.value)}
                placeholder="Write release notes or announcement..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none focus:border-accent resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <CraftCheckbox
                  checked={newUpdatePinned}
                  onChange={setNewUpdatePinned}
                  label="Pin to top"
                  labelClassName="text-[11px] text-white/80 font-medium"
                />
                <button
                  type="submit"
                  disabled={creatingUpdate}
                  className="px-3 py-1 rounded-lg bg-accent hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <TextStateSwap text={creatingUpdate ? "Publishing..." : "Publish Update"} />
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === "inquiries" && (
        <div className="flex flex-wrap gap-1">
          {(["all", "new", "read", "replied"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setInquiryStatusFilter(st)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase cursor-pointer border transition ${
                inquiryStatusFilter === st
                  ? "bg-accent/20 text-white border-accent/45"
                  : "bg-white/5 text-white/55 border-white/10 hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-96 overflow-y-auto thin-scroll space-y-2 pr-1">
        {tab === "inquiries" &&
          (filteredInquiries.length === 0 ? (
            <p className="text-xs text-white/45 py-6 text-center">No matching inquiries.</p>
          ) : (
            filteredInquiries.map((inq) => (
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
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-sky-300 truncate">{inq.subject}</span>
                  {inq.ts && <span className="text-[10px] font-mono text-white/35 shrink-0">{formatShortDate(inq.ts)}</span>}
                </div>
                <p className="text-[11px] text-white/75 whitespace-pre-wrap break-words">{inq.message}</p>
              </div>
            ))
          ))}

        {tab === "chat" &&
          (filteredChat.length === 0 ? (
            <p className="text-xs text-white/45 py-6 text-center">No matching chat messages.</p>
          ) : (
            filteredChat.map((m) => (
              <div key={m.id} className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white/90 flex items-center gap-1.5 flex-wrap">
                    <span>{m.name}</span>
                    {m.isOwner && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[9px] font-mono uppercase">
                        Admin
                      </span>
                    )}
                    <span className="text-[10px] text-white/40 font-mono">#{m.channel || "general"}</span>
                    {m.ts && <span className="text-[10px] text-white/35 font-mono">{formatShortDate(m.ts)}</span>}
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
            ))
          ))}

        {tab === "guestbook" &&
          (filteredGuestbook.length === 0 ? (
            <p className="text-xs text-white/45 py-6 text-center">No matching guestbook signatures.</p>
          ) : (
            filteredGuestbook.map((g) => (
              <div key={g.id} className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white/90 flex items-center gap-1.5">
                    <span>{g.name}</span>
                    {g.role && <span className="text-[10px] text-white/40 font-normal">· {g.role}</span>}
                  </div>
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
            ))
          ))}

        {tab === "updates" &&
          (pagedUpdates.length === 0 ? (
            <p className="text-xs text-white/45 py-6 text-center">No matching updates found.</p>
          ) : (
            pagedUpdates.map((u) => (
              <div
                key={u.id}
                className={`p-2.5 rounded-xl bg-black/30 border flex items-center justify-between gap-2 ${
                  u.pinned ? "border-amber-400/35" : "border-white/10"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.2 rounded bg-white/10 text-white/75 text-[9px] font-mono shrink-0">
                      {u.prNumber ? `PR #${u.prNumber}` : "CUSTOM"}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-accent/15 text-accent text-[9px] font-mono uppercase shrink-0">
                      {u.category || u.tag || "update"}
                    </span>
                    {u.pinned && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono uppercase shrink-0">
                        PINNED
                      </span>
                    )}
                    <span className="text-[10px] text-white/40 font-mono">{u.date}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-white/95 truncate mt-1" title={u.title}>
                    {u.title}
                  </div>
                  {u.branch && <div className="text-[10px] text-white/40 font-mono truncate">{u.branch}</div>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {u.url && (
                    <a
                      href={u.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/55 hover:text-white transition"
                      title="Open PR on GitHub"
                    >
                      <GIconExternalLink size={12} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => pinUpdate(u.id)}
                    className={`p-1.5 rounded-lg cursor-pointer transition ${
                      u.pinned ? "bg-amber-500/25 text-amber-300" : "bg-white/5 text-white/50 hover:text-white"
                    }`}
                    title={u.pinned ? "Unpin Update" : "Pin Update"}
                  >
                    <GIconPin size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteUpdate(u.id)}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer transition"
                    title="Delete Update"
                  >
                    <GIconTrash size={12} />
                  </button>
                </div>
              </div>
            ))
          ))}
      </div>

      {tab === "updates" && filteredUpdates.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-white/60">
          <span className="font-mono text-[10px]">
            Showing {(safeUpdatesPage - 1) * UPDATES_PER_PAGE + 1}–
            {Math.min(safeUpdatesPage * UPDATES_PER_PAGE, filteredUpdates.length)} of {filteredUpdates.length} updates
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeUpdatesPage <= 1}
              onClick={() => setUpdatesPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 cursor-pointer text-white/80"
            >
              <GIconChevronLeft size={11} />
              <span>Prev</span>
            </button>
            <span className="font-mono text-[10px] px-1.5">
              {safeUpdatesPage} / {totalUpdatePages}
            </span>
            <button
              type="button"
              disabled={safeUpdatesPage >= totalUpdatePages}
              onClick={() => setUpdatesPage((p) => Math.min(totalUpdatePages, p + 1))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 cursor-pointer text-white/80"
            >
              <span>Next</span>
              <GIconChevronRight size={11} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
