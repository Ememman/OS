import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOS } from "../store/useOS";
import { fallbackProjects } from "../data/projects";
import { fileTree } from "../data/files";
import { API_URL } from "../lib/config";
import { sessionFetch } from "../lib/session";
import { triggerGuidedTour } from "./GuidedTour";
import {
  GIconSearch,
  GIconTerminal,
  GIconLibrary,
  GIconMusic,
  GIconUpdates,
  GIconChats,
  GIconGallery,
  GIconGames,
  GIconFiles,
  GIconSettings,
  GIconResume,
  GIconNotes,
  GIconCalculator,
  GIconActivity,
  GIconBookOpen,
  GIconCode,
  GIconLayoutCells,
  GIconSliders,
  GIconVolume,
  GIconTrash,
  GIconClose,
  GIconChevronUp,
  GIconChevronDown,
  GIconSafari,
  GIconChrome,
  GIconMail,
  GIconSparkles,
} from "./icons/GravityIcons";

const APP_META = [
  { id: "browser", title: "Safari / Google Chrome", desc: "Web browser, search James Mendoza info & system architecture", icon: GIconSafari, color: "#0091ff", category: "Applications" },
  { id: "terminal", title: "Terminal", desc: "Interactive command-line shell & system tools", icon: GIconTerminal, color: "#22c55e", category: "Applications" },
  { id: "notes", title: "Notes", desc: "Markdown scratchpad & document editor", icon: GIconNotes, color: "#f59e0b", category: "Applications" },
  { id: "calculator", title: "Calculator", desc: "Standard & arithmetic math calculator", icon: GIconCalculator, color: "#06b6d4", category: "Applications" },
  { id: "activity", title: "Activity Monitor", desc: "Real-time CPU/RAM metrics, process manager & ping test", icon: GIconActivity, color: "#10b981", category: "Applications" },
  { id: "guestbook", title: "Guestbook", desc: "Real-time social visitor ledger & greetings", icon: GIconBookOpen, color: "#8b5cf6", category: "Applications" },
  { id: "codeplay", title: "CodePlay Sandbox", desc: "Interactive developer code runner & algorithm testbench", icon: GIconCode, color: "#38bdf8", category: "Applications" },
  { id: "library", title: "Library", desc: "Case studies & portfolio projects", icon: GIconLibrary, color: "#5BB8B0", category: "Applications" },
  { id: "music", title: "Music", desc: "Lo-Fi, ambient beats & song search", icon: GIconMusic, color: "#D9678C", category: "Applications" },
  { id: "chats", title: "Chats", desc: "Comic-book styled live guest room", icon: GIconChats, color: "#8E7BE0", category: "Applications" },
  { id: "updates", title: "Updates", desc: "Live activity feed & announcements", icon: GIconUpdates, color: "#5FBF7C", category: "Applications" },
  { id: "games", title: "Games", desc: "Blast It! & 2048 puzzle games", icon: GIconGames, color: "#D98A4E", category: "Applications" },
  { id: "files", title: "Files", desc: "Virtual filesystem explorer & documents", icon: GIconFiles, color: "#E0B84E", category: "Applications" },
  { id: "gallery", title: "Gallery", desc: "Curated photography & work showcase", icon: GIconGallery, color: "#B8C25A", category: "Applications" },
  { id: "settings", title: "Settings", desc: "Theme, dock, wallpapers & preferences", icon: GIconSettings, color: "#8892A6", category: "Applications" },
  { id: "resume", title: "Resume", desc: "Full work experience & PDF download", icon: GIconResume, color: "#4B5A73", category: "Applications" },
  { id: "contact", title: "Contact / Hire Me", desc: "Live availability badge & direct inquiry inbox", icon: GIconMail, color: "#10b981", category: "Applications" },
];

export default function SpotlightSearch() {
  const {
    spotlightOpen,
    closeSpotlight,
    openApp,
    osMode,
    setOsMode,
    toggleMotion,
    toggleChatSound,
    toggleMissionControl,
    windows,
    closeWindow,
  } = useOS();

  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [aiMode, setAiMode] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    mode: string;
    answer: string;
    budgetExceeded?: boolean;
    matches?: { type: string; id: string; title: string; summary: string }[];
  } | null>(null);
  const [aiError, setAiError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (spotlightOpen) {
      setQuery("");
      setSelectedIdx(0);
      setAiMode(false);
      setAiResult(null);
      setAiError("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [spotlightOpen]);

  const askPortfolioAi = async (questionText?: string) => {
    const q = (questionText ?? query).trim().slice(0, 300);
    if (!q) return;
    setAiMode(true);
    setAiLoading(true);
    setAiError("");
    try {
      const res = await sessionFetch(`${API_URL}/api/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data?.error || "Assistant request failed.");
        return;
      }
      setAiResult({
        mode: data.mode || "fallback-search",
        answer: data.answer || "",
        budgetExceeded: Boolean(data.budgetExceeded),
        matches: Array.isArray(data.matches) ? data.matches : [],
      });
    } catch {
      setAiError("Unable to reach Portfolio AI Assistant right now.");
    } finally {
      setAiLoading(false);
    }
  };

  const ACTIONS = useMemo(
    () => [
      {
        id: "act-switch-win",
        title: "Switch to Windows 11 Fluent",
        desc: "Change desktop interface to Windows taskbar and start menu",
        icon: GIconSliders,
        color: "#0284c7",
        category: "Preferences",
        action: () => setOsMode("win"),
      },
      {
        id: "act-switch-mac",
        title: "Switch to macOS Sonoma Glass",
        desc: "Change desktop interface to top menu bar and floating dock",
        icon: GIconSliders,
        color: "#f43f5e",
        category: "Preferences",
        action: () => setOsMode("mac"),
      },
      {
        id: "act-toggle-motion",
        title: "Toggle Reduced Motion",
        desc: "Enable or disable smooth window animations & spring physics",
        icon: GIconSliders,
        color: "#a855f7",
        category: "System",
        action: toggleMotion,
      },
      {
        id: "act-toggle-sound",
        title: "Toggle System & Chat Sounds",
        desc: "Mute or unmute procedural Web Audio sound effects",
        icon: GIconVolume,
        color: "#eab308",
        category: "System",
        action: toggleChatSound,
      },      {
        id: "act-guided-tour",
        title: "Start 30-Second Guided Tour",
        desc: "Replay the interactive Resume → Library → Updates → Contact walkthrough",
        icon: GIconLayoutCells,
        color: "#10b981",
        category: "System",
        action: () => triggerGuidedTour(),
      },
      {
        id: "act-mission-control",
        title: "Mission Control / Task View",
        desc: "Show visual overview grid of all active windows (F3)",
        icon: GIconLayoutCells,
        color: "#38bdf8",
        category: "Window Management",
        action: toggleMissionControl,
      },

      {
        id: "act-close-all",
        title: "Close All Windows",
        desc: `Dismiss all ${windows.length} currently open application windows`,
        icon: GIconTrash,
        color: "#ef4444",
        category: "Window Management",
        action: () => windows.forEach((w) => closeWindow(w.id)),
      },
    ],
    [setOsMode, toggleMotion, toggleChatSound, windows, closeWindow, toggleMissionControl]
  );

  const appList = useMemo(() => {
    return APP_META.map((app) => {
      if (app.id === "browser") {
        return {
          ...app,
          title: osMode === "win" ? "Google Chrome" : "Safari",
          desc:
            osMode === "win"
              ? "Web browser, Google search & James Mendoza knowledge"
              : "Web browser, Apple Safari search & system info",
          icon: osMode === "win" ? GIconChrome : GIconSafari,
          color: osMode === "win" ? "#4285F4" : "#0091ff",
        };
      }
      return app;
    });
  }, [osMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...appList, ...ACTIONS];
    }

    const apps = appList.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.desc.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
    );

    const actions = ACTIONS.filter(
      (a) =>
        a.title.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q)
    );

    const projects = fallbackProjects
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .map((p) => ({
        id: `proj-${p.id}`,
        title: p.title,
        desc: `${p.category} (${p.year}) - ${p.summary}`,
        icon: GIconLibrary,
        color: "#5BB8B0",
        category: "Projects",
        action: () => openApp("library"),
      }));

    const files = fileTree.children
      .filter((f) => f.name.toLowerCase().includes(q))
      .map((f) => ({
        id: `file-${f.name}`,
        title: f.name,
        desc: f.type === "folder" ? "Directory folder" : "Text document / script",
        icon: GIconFiles,
        color: "#E0B84E",
        category: "Files",
        action: () => openApp("files"),
      }));

    return [...apps, ...actions, ...projects, ...files];
  }, [query, ACTIONS, openApp, appList]);

  useEffect(() => {
    setSelectedIdx((prev) => Math.min(prev, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  useEffect(() => {
    const el = listRef.current?.children[selectedIdx] as HTMLElement;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  const executeItem = (item: any) => {
    closeSpotlight();
    if (item.action) {
      item.action();
    } else if (item.id) {
      openApp(item.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (aiMode) {
      if (e.key === "Enter") {
        e.preventDefault();
        askPortfolioAi();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSpotlight();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev - 1 + filtered.length) % Math.max(1, filtered.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[selectedIdx]) {
        executeItem(filtered[selectedIdx]);
      } else if (query.trim()) {
        askPortfolioAi();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSpotlight();
    }
  };

  return (
    <AnimatePresence>
      {spotlightOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[1500] bg-black/65 backdrop-blur-md flex items-start justify-center pt-8 sm:pt-[18vh] px-3 sm:px-4"
          onClick={closeSpotlight}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -16 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className="w-full max-w-xl glass rounded-2xl border border-white/15 focus-within:border-[#0091ff] focus-within:ring-2 focus-within:ring-[#0091ff]/40 focus-within:shadow-[0_0_24px_rgba(0,145,255,0.3)] shadow-2xl overflow-hidden flex flex-col origin-top transition-all duration-150"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-white/5 focus-within:bg-white/[0.08] transition-all">
          {aiMode ? (
            <GIconSparkles size={18} className="text-amber-400 shrink-0" />
          ) : (
            <GIconSearch size={18} className="text-white/40 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            maxLength={300}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              aiMode
                ? "Ask AI about James's projects, stack, or experience (max 300 chars)..."
                : "Search applications, files, projects, settings (⌘K)..."
            }
            className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/40 outline-none font-sans"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!aiMode) {
                  setAiMode(true);
                  if (query.trim()) askPortfolioAi(query);
                } else {
                  setAiMode(false);
                }
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                aiMode
                  ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                  : "bg-white/5 text-white/70 border-white/10 hover:bg-white/10 hover:text-white"
              }`}
              title="Toggle Ask AI Portfolio Assistant"
            >
              <GIconSparkles size={12} />
              <span>Ask AI</span>
            </button>
            <button
              onClick={closeSpotlight}
              className="p-1 hover:bg-white/10 rounded-lg text-white/50 hover:text-white transition"
            >
              <GIconClose size={14} />
            </button>
          </div>
        </div>

        {aiMode ? (
          <div className="p-4 space-y-3 max-h-96 overflow-y-auto thin-scroll">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-white/55">
                Portfolio-scoped AI Assistant · Max 300 chars · {query.length}/300
              </span>
              <button
                type="button"
                disabled={aiLoading || !query.trim()}
                onClick={() => askPortfolioAi()}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs transition cursor-pointer"
              >
                {aiLoading ? "Thinking..." : "Ask"}
              </button>
            </div>

            {!aiResult && !aiLoading && !aiError && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  "What projects has James built?",
                  "What is James's tech stack?",
                  "Tell me about Dowinn Group & Straive",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQuery(sample);
                      askPortfolioAi(sample);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/80 cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            )}

            {aiError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-white/45">
                    <span>
                      {aiResult.mode === "ai"
                        ? "AI Portfolio Assistant"
                        : aiResult.budgetExceeded
                          ? "Daily AI budget reached — showing portfolio search"
                          : "Instant Portfolio Search"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-white/90 whitespace-pre-wrap leading-relaxed">
                    {aiResult.answer}
                  </p>
                </div>

                {aiResult.matches && aiResult.matches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                      Related Portfolio Items
                    </div>
                    {aiResult.matches.map((m) => (
                      <button
                        key={`${m.type}-${m.id}`}
                        type="button"
                        onClick={() => {
                          closeSpotlight();
                          openApp(m.type === "project" ? "library" : "resume");
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">{m.title}</div>
                        <div className="text-[11px] text-white/60 line-clamp-2">{m.summary}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
        <div ref={listRef} className="max-h-90 overflow-y-auto thin-scroll p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-white/40 text-xs">
              No results found for "{query}"
            </div>
          ) : (
            filtered.map((item: any, idx) => {
              const isSelected = idx === selectedIdx;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => executeItem(item)}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-all border ${
                    isSelected
                      ? "bg-white/12 border-white/15 text-white shadow-sm"
                      : "bg-transparent border-transparent hover:bg-white/6 text-white/85"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-white/10"
                      style={{
                        background: `${item.color}25`,
                      }}
                    >
                      <Icon size={16} color={item.color} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold truncate leading-tight text-white">
                        {item.title}
                      </div>
                      <div className="text-[11px] truncate leading-tight mt-0.5 text-white/65">
                        {item.desc}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 font-medium ${
                      isSelected
                        ? "bg-white/15 text-white/90 border border-white/15"
                        : "bg-white/5 text-white/45 border border-white/5"
                    }`}
                  >
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
        )}

        <div className="px-4 py-2 border-t border-white/8 bg-black/20 flex items-center justify-between text-[11px] text-white/35">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-0.5">
              <GIconChevronUp size={11} />
              <GIconChevronDown size={11} />
              <span className="ml-0.5">Navigate</span>
            </span>
            <span>Enter to open</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Spotlight & Gravity UI</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )}
</AnimatePresence>
);
}
