import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  GIconPaperPlane,
  GIconPersons,
  GIconPencil,
  GIconCheck,
  GIconRotateRight,
  GIconSliders,
  GIconVolume,
  GIconVolumeMute,
  GIconSearch,
  GIconPin,
  GIconDownload,
  GIconClose,
  GIconHeart,
  GIconFlame,
  GIconThumbsUp,
  GIconRocket,
  GIconSmile,
  GIconThunderbolt,
  GIconRotateLeft,
  GIconTrash,
  GIconPalette,
} from "../icons/GravityIcons";
import {
  CHAT_THEME_PRESETS,
  DEFAULT_CUSTOM_CHAT_THEME,
  getChatThemeDefaultEmoji,
  loadCustomChatTheme,
  resolveChatThemeStyle,
  saveCustomChatTheme,
  type ChatPatternType,
  type CustomChatThemeConfig,
} from "../../lib/chatThemes";
import {
  PREMIUM_QUICK_EMOJIS,
  PremiumEmoji,
  isPremiumEmojiText,
} from "../ui/PremiumEmoji";
import { getSocket, getCachedChatInit } from "../../lib/socket";
import { getChatSession, touchChatActivity, saveChatName, getLastReadChatTs, setLastReadChatTs } from "../../lib/chatSession";
import { getStoredSession, saveStoredSession, sessionFetch, useSession } from "../../lib/session";
import {
  ADMIN_DISPLAY_NAME,
  getOwnerUsername,
  isOwnerAuthenticated,
  ownerFetch,
  subscribeOwnerAuth,
} from "../../lib/ownerAuth";
import { useOS } from "../../store/useOS";
import { useOutsideClick } from "../../lib/useOutsideClick";
import { useIsMobile } from "../../lib/useMediaQuery";
import { soundFx } from "../../lib/soundFx";
import { API_URL } from "../../lib/config";
import SafeChatMarkdown from "./SafeChatMarkdown";
import { AvatarGroupHover, IconSwap, NumberPopIn } from "../ui/CraftMotion";

const CHAT_CHANNELS = [
  { id: "general", label: "#general", desc: "Open lobby & introductions" },
  { id: "projects", label: "#projects", desc: "Discuss portfolio apps & architecture" },
  { id: "feedback", label: "#feedback", desc: "Feature ideas & bug reports" },
] as const;

type ChatChannelId = (typeof CHAT_CHANNELS)[number]["id"];

const BG_OPTIONS = CHAT_THEME_PRESETS;

function getThemeDefaultEmoji(themeId: string): string {
  return getChatThemeDefaultEmoji(themeId);
}

function isSingleQuickEmoji(text: string): boolean {
  return isPremiumEmojiText(text);
}

const CHAT_REACTIONS = [
  { id: "heart", label: "Love", Icon: GIconHeart, color: "text-rose-500", glow: "shadow-rose-500/50" },
  { id: "thumbsup", label: "Like", Icon: GIconThumbsUp, color: "text-sky-400", glow: "shadow-sky-400/50" },
  { id: "smile", label: "Haha", Icon: GIconSmile, color: "text-amber-400", glow: "shadow-amber-400/50" },
  { id: "flame", label: "Fire", Icon: GIconFlame, color: "text-orange-500", glow: "shadow-orange-500/50" },
  { id: "rocket", label: "Rocket", Icon: GIconRocket, color: "text-purple-400", glow: "shadow-purple-400/50" },
  { id: "zap", label: "Zap", Icon: GIconThunderbolt, color: "text-yellow-400", glow: "shadow-yellow-400/50" },
];

const QUICK_RESPONSES = [
  "Hello!",
  "Great work!",
  "Looking good!",
  "Let's connect",
  "Awesome",
  "Nice project!",
];

const KEY_TO_UNICODE: Record<string, string> = {
  heart: "❤️",
  thumbsup: "👍",
  smile: "😂",
  flame: "🔥",
  rocket: "🚀",
  zap: "🎉",
};

const UNICODE_TO_KEY: Record<string, string> = {
  "❤️": "heart",
  "👍": "thumbsup",
  "😂": "smile",
  "😆": "smile",
  "🔥": "flame",
  "🚀": "rocket",
  "🎉": "zap",
  "⚡": "zap",
  heart: "heart",
  thumbsup: "thumbsup",
  smile: "smile",
  flame: "flame",
  rocket: "rocket",
  zap: "zap",
};

function normalizeReactions(raw: Record<string, number> | undefined): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const normalized: Record<string, number> = {};
  for (const [k, count] of Object.entries(raw)) {
    const key = UNICODE_TO_KEY[k] || k;
    const num = Number(count || 0);
    if (num > 0) {
      normalized[key] = (normalized[key] || 0) + num;
    }
  }
  return normalized;
}

function ReactionIcon({ emo, size = 14 }: { emo: string; size?: number }) {
  return <PremiumEmoji emoji={emo} size={size} />;
}

const ACK_TIMEOUT_MS = 6000;

function playPing() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
  }
}

function nameColor(name: string) {
  const palette = ["#7F1D1D", "#14532D", "#1E3A8A", "#6B21A8", "#9A3412", "#0F766E"];
  let hash = 0;
  for (let i = 0; i < (name || "").length; i++) hash = (hash * 31 + name.charCodeAt(i)) % palette.length;
  return palette[Math.abs(hash) % palette.length];
}

function BgPicker({
  current,
  quickEmoji,
  customTheme,
  onPick,
  onUpdateCustom,
  onPickEmoji,
  onClose,
}: {
  current: string;
  quickEmoji: string;
  customTheme: CustomChatThemeConfig;
  onPick: (id: string) => void;
  onUpdateCustom: (next: CustomChatThemeConfig) => void;
  onPickEmoji: (emoji: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { systemSounds } = useOS();
  const [tab, setTab] = useState<"presets" | "custom">(current === "custom" ? "custom" : "presets");
  useOutsideClick(ref, onClose);

  const darkPresets = BG_OPTIONS.filter((o) => o.mode === "dark");
  const lightPresets = BG_OPTIONS.filter((o) => o.mode === "light");

  const updateCustomField = <K extends keyof CustomChatThemeConfig>(
    key: K,
    value: CustomChatThemeConfig[K]
  ) => {
    const next = { ...customTheme, [key]: value };
    onUpdateCustom(next);
    if (current !== "custom") onPick("custom");
  };

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.94, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: -6 }}
      transition={{ type: "spring", stiffness: 450, damping: 28 }}
      role="group"
      aria-label="Chat color theme and quick emoji"
      className="absolute top-full right-0 mt-2 w-80 sm:w-[340px] max-h-[78vh] overflow-y-auto thin-scroll z-[1300] bg-[#101524]/96 backdrop-blur-2xl rounded-2xl p-3 border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)] text-white select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <GIconPalette size={13} className="text-accent" />
          <span className="text-xs font-semibold text-white/95">Chat Themes &amp; Emoji</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition cursor-pointer"
          title="Close"
        >
          <GIconClose size={12} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/5 border border-white/10 mb-2.5">
        <button
          type="button"
          onClick={() => {
            if (systemSounds) soundFx.playClick();
            setTab("presets");
          }}
          className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
            tab === "presets"
              ? "bg-accent text-accent-contrast shadow-sm"
              : "text-white/65 hover:text-white hover:bg-white/5"
          }`}
        >
          Presets ({BG_OPTIONS.length})
        </button>
        <button
          type="button"
          onClick={() => {
            if (systemSounds) soundFx.playClick();
            setTab("custom");
            if (current !== "custom") onPick("custom");
          }}
          className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
            tab === "custom"
              ? "bg-accent text-accent-contrast shadow-sm"
              : "text-white/65 hover:text-white hover:bg-white/5"
          }`}
        >
          <GIconSliders size={11} />
          <span>Custom Theme</span>
        </button>
      </div>

      {tab === "presets" ? (
        <div className="space-y-2.5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-white/45 px-1 mb-1">
              Dark Themes
            </div>
            <div className="space-y-1">
              {darkPresets.map((o) => {
                const isSelected = current === o.id;
                return (
                  <motion.button
                    key={o.id}
                    type="button"
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (systemSounds) soundFx.playClick();
                      onPick(o.id);
                    }}
                    aria-pressed={isSelected}
                    className={`w-full flex items-center gap-2.5 p-1.5 rounded-xl transition-all cursor-pointer text-left ${
                      isSelected
                        ? "bg-white/12 border border-white/25 shadow-sm"
                        : "hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg border ${o.border} shadow-sm shrink-0 flex items-center justify-center relative overflow-hidden`}
                      style={{ background: o.swatch }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full ring-1 ring-white/40"
                        style={{ background: o.accentSwatch }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-white/95 flex items-center justify-between gap-1">
                        <span className="truncate">{o.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <PremiumEmoji emoji={o.defaultEmoji} size={15} />
                          {isSelected && <GIconCheck size={12} className="text-accent shrink-0" />}
                        </span>
                      </div>
                      <div className="text-[10px] text-white/50 truncate leading-tight mt-0.5">
                        {o.desc}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-white/45 px-1 mb-1">
              Light Themes
            </div>
            <div className="space-y-1">
              {lightPresets.map((o) => {
                const isSelected = current === o.id;
                return (
                  <motion.button
                    key={o.id}
                    type="button"
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (systemSounds) soundFx.playClick();
                      onPick(o.id);
                    }}
                    aria-pressed={isSelected}
                    className={`w-full flex items-center gap-2.5 p-1.5 rounded-xl transition-all cursor-pointer text-left ${
                      isSelected
                        ? "bg-white/12 border border-white/25 shadow-sm"
                        : "hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg border ${o.border} shadow-sm shrink-0 flex items-center justify-center relative overflow-hidden`}
                      style={{ background: o.swatch }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20"
                        style={{ background: o.accentSwatch }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-white/95 flex items-center justify-between gap-1">
                        <span className="truncate">{o.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <PremiumEmoji emoji={o.defaultEmoji} size={15} />
                          {isSelected && <GIconCheck size={12} className="text-accent shrink-0" />}
                        </span>
                      </div>
                      <div className="text-[10px] text-white/50 truncate leading-tight mt-0.5">
                        {o.desc}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-1">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[10px] text-white/65">
              <span>Background</span>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                <input
                  type="color"
                  value={customTheme.bg}
                  onChange={(e) => updateCustomField("bg", e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
                <span className="font-mono text-[10px] text-white/85 uppercase">{customTheme.bg}</span>
              </div>
            </label>

            <label className="flex flex-col gap-1 text-[10px] text-white/65">
              <span>Accent &amp; Bubbles</span>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                <input
                  type="color"
                  value={customTheme.accent}
                  onChange={(e) => updateCustomField("accent", e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
                <span className="font-mono text-[10px] text-white/85 uppercase">{customTheme.accent}</span>
              </div>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2">
            <label className="flex items-center gap-2 text-[11px] text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={customTheme.useGradient}
                onChange={(e) => updateCustomField("useGradient", e.target.checked)}
                className="accent-accent rounded cursor-pointer"
              />
              <span>Gradient blend</span>
            </label>
            {customTheme.useGradient && (
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={customTheme.bgEnd}
                  onChange={(e) => updateCustomField("bgEnd", e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
                <span className="font-mono text-[10px] text-white/75 uppercase">{customTheme.bgEnd}</span>
              </div>
            )}
          </div>

          <div>
            <div className="text-[10px] text-white/60 mb-1">Background Pattern</div>
            <div className="grid grid-cols-4 gap-1">
              {(["none", "dots", "grid", "lines"] as ChatPatternType[]).map((pat) => (
                <button
                  key={pat}
                  type="button"
                  onClick={() => updateCustomField("pattern", pat)}
                  className={`py-1 rounded-lg text-[10px] font-medium capitalize transition cursor-pointer ${
                    customTheme.pattern === pat
                      ? "bg-accent text-accent-contrast"
                      : "bg-white/5 text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {pat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-white/60 mb-1">Text Contrast Mode</div>
            <div className="grid grid-cols-3 gap-1">
              {(["auto", "light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateCustomField("surfaceMode", mode)}
                  className={`py-1 rounded-lg text-[10px] font-medium capitalize transition cursor-pointer ${
                    customTheme.surfaceMode === mode
                      ? "bg-accent text-accent-contrast"
                      : "bg-white/5 text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-white/60 mb-1">Custom Wallpaper URL (optional)</div>
            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={customTheme.bgImageUrl}
                onChange={(e) => updateCustomField("bgImageUrl", e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-white placeholder-white/35 outline-none focus:border-accent"
              />
              {customTheme.bgImageUrl && (
                <button
                  type="button"
                  onClick={() => updateCustomField("bgImageUrl", "")}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/60 hover:text-white cursor-pointer"
                  title="Clear image URL"
                >
                  <GIconClose size={11} />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onUpdateCustom(DEFAULT_CUSTOM_CHAT_THEME);
              onPick("custom");
            }}
            className="w-full py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70 hover:text-white transition cursor-pointer"
          >
            Reset Custom Theme
          </button>
        </div>
      )}

      <div className="mt-2.5 pt-2.5 border-t border-white/10">
        <div className="flex items-center justify-between mb-1.5 px-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
            Quick Emoji Button
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-white/50">
            Active: <PremiumEmoji emoji={quickEmoji} size={14} />
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {PREMIUM_QUICK_EMOJIS.map((item) => {
            const active = quickEmoji === item.unicode;
            return (
              <motion.button
                key={item.key}
                type="button"
                whileHover={{ scale: 1.14 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => {
                  if (systemSounds) soundFx.playPop();
                  onPickEmoji(item.unicode);
                }}
                aria-label={`Set quick emoji to ${item.label}`}
                title={item.label}
                aria-pressed={active}
                className={`h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  active
                    ? "bg-accent/25 border border-accent/60 ring-1 ring-accent/40 shadow-sm"
                    : "bg-white/5 hover:bg-white/12 border border-transparent"
                }`}
              >
                <PremiumEmoji emoji={item.unicode} size={18} />
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

function formatChatDateTime(ts: number | string | Date) {
  const d = new Date(ts);
  if (isNaN(d.getTime())) return { dateLabel: "", timeLabel: "", full: "" };
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  const isThisYear = d.getFullYear() === now.getFullYear();

  const dateLabel = isToday
    ? "Today"
    : isYesterday
    ? "Yesterday"
    : isThisYear
    ? d.toLocaleDateString([], { month: "short", day: "numeric" })
    : d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

  const timeLabel = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return { dateLabel, timeLabel, full: `${dateLabel} · ${timeLabel}` };
}

function isRemovedText(text?: string) {
  if (!text) return false;
  const lower = text.trim().toLowerCase();
  return (
    lower === "you unsent a message" ||
    lower === "message removed" ||
    lower === "removed message" ||
    lower === "original message removed" ||
    lower.includes("removed a message")
  );
}

function scrubChatMessages(rawList: any[]) {
  if (!Array.isArray(rawList)) return [];
  const normalized = rawList.map((h: any) => {
    const isRemoved = Boolean(h.removed || isRemovedText(h.text));
    return {
      ...h,
      removed: isRemoved,
      text: isRemoved ? "Message removed" : h.text,
      reactions: isRemoved ? {} : normalizeReactions(h.reactions),
    };
  });

  const removedIds = new Set<string>(
    normalized.filter((m) => m.removed && m.id).map((m) => m.id)
  );

  return normalized.map((m) => {
    if (!m.replyTo) return m;
    const replyRemoved = Boolean(
      m.replyTo.removed ||
      (m.replyTo.id && removedIds.has(m.replyTo.id)) ||
      isRemovedText(m.replyTo.text)
    );
    if (!replyRemoved) return m;
    return {
      ...m,
      replyTo: {
        ...m.replyTo,
        text: "Removed message",
        removed: true,
      },
    };
  });
}

export default function Chats() {
  const isMobile = useIsMobile();
  const chatSound = useOS((s) => s.chatSound);
  const toggleChatSound = useOS((s) => s.toggleChatSound);
  const reduceMotion = useOS((s) => s.reduceMotion);
  const chatBg = useOS((s) => s.chatBg);
  const setChatBg = useOS((s) => s.setChatBg);
  const notify = useOS((s) => s.notify);
  const clearUnreadChat = useOS((s) => s.clearUnreadChat);

  useEffect(() => {
    clearUnreadChat();
  }, [clearUnreadChat]);

  const formatUsername = (rawName?: string) => {
    if (!rawName) return "Guest";
    const clean = rawName.trim();
    const max = isMobile ? 10 : 20;
    if (clean.length > max) {
      return `${clean.slice(0, max)}...`;
    }
    return clean;
  };

  const chatProfile = useMemo(() => getChatSession(), []);
  const { sessionId } = useSession();

  const cached = getCachedChatInit();
  const [connected, setConnected] = useState(() => getSocket().connected);
  const [connecting, setConnecting] = useState(() => !getSocket().connected);
  const [isOwner, setIsOwner] = useState(() => isOwnerAuthenticated());
  const [name, setName] = useState(() =>
    isOwnerAuthenticated() ? getOwnerUsername() : chatProfile.name || cached?.name || ""
  );
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [messages, setMessages] = useState<any[]>(() => scrubChatMessages(cached?.history || []));
  const [pinnedList, setPinnedList] = useState<any[]>(() => cached?.pinned || []);
  const [activeUsers, setActiveUsers] = useState<any[]>(() => cached?.users || []);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [online, setOnline] = useState<number>(() =>
    typeof cached?.online === "number" ? Math.max(1, cached.online) : 1
  );
  const [text, setText] = useState("");
  const [typingName, setTypingName] = useState<string | null>(null);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [customTheme, setCustomTheme] = useState<CustomChatThemeConfig>(() => loadCustomChatTheme());
  const { style: themeStyle, isLight: isLightTheme } = useMemo(
    () => resolveChatThemeStyle(chatBg, customTheme),
    [chatBg, customTheme]
  );
  const handleUpdateCustomTheme = useCallback((next: CustomChatThemeConfig) => {
    setCustomTheme(next);
    saveCustomChatTheme(next);
  }, []);
  const [quickEmoji, setQuickEmoji] = useState<string>(() => {
    try {
      const saved = localStorage.getItem("os_chat_quick_emoji");
      if (saved && saved.trim()) return saved.trim();
    } catch {}
    return getThemeDefaultEmoji(chatBg);
  });
  const [textScale, setTextScale] = useState(() => Number(localStorage.getItem("os_chat_text_scale") || 1));

  const emojiPickerRef = useRef<HTMLDivElement>(null);
  useOutsideClick(emojiPickerRef, () => setEmojiPickerOpen(false));

  const handleThemePick = useCallback(
    (themeId: string) => {
      setChatBg(themeId as any);
      const nextEmoji = getThemeDefaultEmoji(themeId);
      setQuickEmoji(nextEmoji);
      try {
        localStorage.setItem("os_chat_quick_emoji", nextEmoji);
      } catch {}
    },
    [setChatBg]
  );

  const handleQuickEmojiPick = useCallback((emoji: string) => {
    setQuickEmoji(emoji);
    try {
      localStorage.setItem("os_chat_quick_emoji", emoji);
    } catch {}
  }, []);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChannel, setActiveChannel] = useState<ChatChannelId>("general");
  const [replyTarget, setReplyTarget] = useState<{ id: string; name: string; text: string } | null>(null);

  const [activeReactionMenu, setActiveReactionMenu] = useState<string | null>(null);
  const [reactionPlacement, setReactionPlacement] = useState<Record<string, "top" | "bottom">>({});
  const [bursts, setBursts] = useState<Array<{ id: string; messageId: string; emoji: string; xOffset: number }>>([]);
  const [userReactions, setUserReactions] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem("os_chat_user_reactions") || "{}");
    } catch {
      return {};
    }
  });

  const listRef = useRef<HTMLDivElement>(null);
  const typingTimeout = useRef<any>(null);
  const themeButtonRef = useRef<HTMLButtonElement>(null);
  const usersModalRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef(name);
  nameRef.current = name;
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const mySentIds = useRef<Set<string>>(new Set());
  const pendingTexts = useRef<Array<{ tempId: string; text: string; ts: number }>>([]);
  const longPressTimer = useRef<any>(null);
  const touchStartCoords = useRef<{ x: number; y: number } | null>(null);

  const removedMessageIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of messages) {
      if (m.removed || isRemovedText(m.text)) {
        if (m.id) ids.add(m.id);
        if (m.tempId) ids.add(m.tempId);
      }
    }
    return ids;
  }, [messages]);

  const messageById = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of messages) {
      if (m.id) map.set(m.id, m);
      if (m.tempId) map.set(m.tempId, m);
    }
    return map;
  }, [messages]);

  const displayedMessages = useMemo(() => {
    const seen = new Set<string>();
    const unique = messages.filter((m) => {
      const key = m.id || m.tempId;
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const inChannel = unique.filter((m) => (m.channel || "general") === activeChannel);
    if (!searchQuery.trim()) return inChannel;
    const q = searchQuery.toLowerCase();
    return inChannel.filter(
      (m) =>
        (!m.removed && m.text && m.text.toLowerCase().includes(q)) ||
        (m.name && m.name.toLowerCase().includes(q))
    );
  }, [messages, searchQuery, activeChannel]);

  const initialLastReadTsRef = useRef<number>(getLastReadChatTs());
  const [showNewDivider, setShowNewDivider] = useState(true);

  const firstUnreadIndex = useMemo(() => {
    const lastRead = initialLastReadTsRef.current;
    if (!lastRead || !showNewDivider) return -1;
    return displayedMessages.findIndex((m) => {
      const isSelf = Boolean(
        (sessionId && m.sessionId && m.sessionId === sessionId) ||
        mySentIds.current.has(m.id) ||
        (m.tempId && mySentIds.current.has(m.tempId))
      );
      return !isSelf && m.ts > lastRead;
    });
  }, [displayedMessages, showNewDivider, sessionId]);

  const markAsRead = useCallback(() => {
    setShowNewDivider(false);
    const latestTs = displayedMessages.length > 0 ? displayedMessages[displayedMessages.length - 1].ts : Date.now();
    setLastReadChatTs(latestTs);
    clearUnreadChat();
  }, [displayedMessages, clearUnreadChat]);

  useEffect(() => {
    if (firstUnreadIndex === -1) {
      if (displayedMessages.length > 0) {
        setLastReadChatTs(displayedMessages[displayedMessages.length - 1].ts);
      }
      return;
    }

    const timer = setTimeout(() => {
      markAsRead();
    }, 4000);

    return () => clearTimeout(timer);
  }, [firstUnreadIndex, markAsRead, displayedMessages]);

  useEffect(() => {
    return () => {
      if (displayedMessages.length > 0) {
        setLastReadChatTs(displayedMessages[displayedMessages.length - 1].ts);
      }
      clearUnreadChat();
    };
  }, [displayedMessages, clearUnreadChat]);

  const toggleReactionMenu = (id: string) => {
    setActiveReactionMenu((curr) => {
      if (curr === id) return null;
      const el = document.getElementById(`msg-${id}`);
      const container = listRef.current;
      if (el && container) {
        const elRect = el.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const isNearTop = (elRect.top - containerRect.top) < 90 || elRect.top < 115;
        setReactionPlacement((prev) => ({ ...prev, [id]: isNearTop ? "bottom" : "top" }));
      }
      return id;
    });
  };

  const startLongPress = (id: string, e: React.TouchEvent | React.PointerEvent) => {
    if ("button" in e && (e as React.PointerEvent).button !== 0) return;
    const clientX = "touches" in e ? (e as React.TouchEvent).touches[0].clientX : (e as React.PointerEvent).clientX;
    const clientY = "touches" in e ? (e as React.TouchEvent).touches[0].clientY : (e as React.PointerEvent).clientY;
    touchStartCoords.current = { x: clientX, y: clientY };

    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      if (typeof window !== "undefined") {
        try {
          window.getSelection()?.removeAllRanges();
        } catch {}
      }
      toggleReactionMenu(id);
      if (chatSound) soundFx.playPop();
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(40);
        } catch {}
      }
    }, 340);
  };

  const cancelLongPressIfMoved = (e: React.TouchEvent | React.PointerEvent) => {
    if (!touchStartCoords.current) return;
    const clientX = "touches" in e ? (e as React.TouchEvent).touches[0].clientX : (e as React.PointerEvent).clientX;
    const clientY = "touches" in e ? (e as React.TouchEvent).touches[0].clientY : (e as React.PointerEvent).clientY;
    const dist = Math.hypot(clientX - touchStartCoords.current.x, clientY - touchStartCoords.current.y);
    if (dist > 8) {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
      touchStartCoords.current = null;
    }
  };

  const endLongPress = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    touchStartCoords.current = null;
  };

  useOutsideClick(usersModalRef, () => setShowUsersModal(false));

  useEffect(() => {
    return subscribeOwnerAuth(() => {
      const authed = isOwnerAuthenticated();
      setIsOwner(authed);
      if (authed) {
        setName(getOwnerUsername());
      } else {
        const cur = getChatSession();
        if (cur.name) setName(cur.name);
      }
    });
  }, []);

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      touchChatActivity();
      setConnected(true);
      setConnecting(false);
      const cur = getChatSession();
      const joinName = isOwnerAuthenticated() ? getOwnerUsername() : cur.name;
      socket.emit("chat:join", { name: joinName });
    };
    const onDisconnect = () => {
      setConnected(false);
      setConnecting(false);
    };
    const onConnecting = () => setConnecting(true);
    const onInit = ({ sessionId: srvSessionId, token: srvToken, name: serverName, isOwner: srvIsOwner, history, pinned, users, online: onlineCount }: any) => {
      touchChatActivity();
      setConnected(true);
      setConnecting(false);
      if (srvSessionId && srvToken) {
        saveStoredSession({ sessionId: String(srvSessionId), token: String(srvToken) });
      }
      if (typeof srvIsOwner === "boolean") {
        setIsOwner(srvIsOwner || isOwnerAuthenticated());
      }
      const activeSessionId = String(srvSessionId || getStoredSession()?.sessionId || sessionIdRef.current || "");
      const cur = getChatSession();
      const chosenName =
        srvIsOwner || isOwnerAuthenticated()
          ? serverName || ADMIN_DISPLAY_NAME
          : serverName || cur.name || "Guest";
      setName(chosenName);
      saveChatName(chosenName);

      if (history) {
        setUserReactions((prev) => {
          const merged = { ...prev };
          for (const h of history) {
            if (activeSessionId && h.userReactions && h.userReactions[activeSessionId]) {
              merged[h.id] = h.userReactions[activeSessionId];
            }
          }
          try {
            localStorage.setItem("os_chat_user_reactions", JSON.stringify(merged));
          } catch {}
          return merged;
        });

        setMessages(scrubChatMessages(history));
      }
      if (pinned) setPinnedList(pinned);
      if (users && Array.isArray(users)) setActiveUsers(users);

      const realOnline =
        typeof onlineCount === "number"
          ? Math.max(1, onlineCount)
          : Array.isArray(users) && users.length > 0
          ? Math.max(1, users.length)
          : 1;
      setOnline(realOnline);
    };
    const onMessage = (msg: any) => {
      touchChatActivity();
      setMessages((m) => {
        if (m.some((x) => x.id === msg.id)) return m;

        const currentSid = getStoredSession()?.sessionId || sessionIdRef.current;
        const isFromThisClient = Boolean(
          (msg.tempId && mySentIds.current.has(msg.tempId)) ||
          (currentSid && msg.sessionId && msg.sessionId === currentSid) ||
          pendingTexts.current.some(
            (p) => p.text === msg.text && Math.abs(msg.ts - p.ts) < 30000
          )
        );

        if (isFromThisClient) {
          mySentIds.current.add(msg.id);
          pendingTexts.current = pendingTexts.current.filter(
            (p) => !(p.text === msg.text && Math.abs(msg.ts - p.ts) < 30000)
          );
        }

        const isRemoved = Boolean(msg.removed || isRemovedText(msg.text));
        const replyTargetRemoved = Boolean(
          msg.replyTo &&
          (msg.replyTo.removed ||
            isRemovedText(msg.replyTo.text) ||
            (msg.replyTo.id && m.some((x) => x.id === msg.replyTo.id && (x.removed || isRemovedText(x.text)))))
        );

        const normalizedMsg = {
          ...msg,
          removed: isRemoved,
          text: isRemoved ? "Message removed" : msg.text,
          replyTo: msg.replyTo
            ? replyTargetRemoved
              ? { ...msg.replyTo, text: "Removed message", removed: true }
              : msg.replyTo
            : undefined,
          sessionId: msg.sessionId || (isFromThisClient ? currentSid : undefined),
          reactions: isRemoved ? {} : normalizeReactions(msg.reactions),
        };

        const pendingIdx = m.findIndex(
          (x) =>
            x.pending &&
            ((msg.tempId && (x.id === msg.tempId || x.tempId === msg.tempId)) ||
              (isFromThisClient && x.text === msg.text))
        );

        if (pendingIdx !== -1) {
          const copy = [...m];
          copy[pendingIdx] = normalizedMsg;
          return copy;
        }

        return [...m, normalizedMsg];
      });

      const currentSid = getStoredSession()?.sessionId || sessionIdRef.current;
      if (chatSound && msg.sessionId !== currentSid && !mySentIds.current.has(msg.id)) {
        playPing();
      }
    };
    const onReacted = ({ id, emoji, reactions, sessionId: actorSessionId, userReactions: srvUserReactions, removed }: any) => {
      touchChatActivity();
      const canonicalKey = UNICODE_TO_KEY[emoji] || emoji || "heart";
      const currentSid = getStoredSession()?.sessionId || sessionIdRef.current;

      const isFromMe = Boolean(currentSid && actorSessionId && actorSessionId === currentSid);
      if (isFromMe) {
        setUserReactions((prev) => {
          const next = { ...prev };
          if (removed) {
            delete next[id];
          } else {
            next[id] = canonicalKey;
          }
          try {
            localStorage.setItem("os_chat_user_reactions", JSON.stringify(next));
          } catch {}
          return next;
        });
      } else if (!removed) {
        const burstId = `burst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setBursts((prev) => [
          ...prev,
          { id: burstId, messageId: id, emoji: canonicalKey, xOffset: (Math.random() - 0.5) * 24 },
        ]);
        setTimeout(() => {
          setBursts((prev) => prev.filter((b) => b.id !== burstId));
        }, 900);

        if (chatSound) soundFx.playPop();
      }

      setMessages((m) =>
        m.map((x) => {
          if (x.id !== id) return x;
          let nextReactions: Record<string, number>;
          if (reactions) {
            nextReactions = normalizeReactions(reactions);
          } else {
            nextReactions = normalizeReactions(x.reactions);
            if (removed) {
              if (nextReactions[canonicalKey]) {
                nextReactions[canonicalKey] = Math.max(0, nextReactions[canonicalKey] - 1);
                if (nextReactions[canonicalKey] === 0) delete nextReactions[canonicalKey];
              }
            } else {
              nextReactions[canonicalKey] = (nextReactions[canonicalKey] || 0) + 1;
            }
          }
          const nextUserReactions = { ...(srvUserReactions || x.userReactions || {}) };
          if (actorSessionId) {
            if (removed) {
              delete nextUserReactions[actorSessionId];
            } else {
              nextUserReactions[actorSessionId] = canonicalKey;
            }
          }
          return { ...x, reactions: nextReactions, userReactions: nextUserReactions };
        })
      );
    };
    const onPresence = ({ online: count, users }: any) => {
      const realOnline =
        typeof count === "number"
          ? Math.max(1, count)
          : Array.isArray(users) && users.length > 0
          ? Math.max(1, users.length)
          : 1;
      setOnline(realOnline);
      if (users && Array.isArray(users)) setActiveUsers(users);
    };
    const onUsersUpdated = (userList: any[]) => setActiveUsers(userList || []);
    const onPinned = ({ pinnedList: updatedList }: any) => {
      if (updatedList) setPinnedList(updatedList);
    };

    const onTyping = ({ name }: any) => {
      setTypingName(name);
      clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => setTypingName(null), 1500);
    };

    const onRateLimited = ({ message: rateMsg }: any) => {
      notify("Anti-Flood Notice", rateMsg || "Please wait a moment before sending more messages.", "warning", 3500);
    };

    const onRenameRejected = ({ error, name: currentName }: any) => {
      if (currentName) {
        setName(currentName);
        saveChatName(currentName);
      }
      notify("Reserved Name", error || "That display name is reserved. Please choose another.", "warning", 3200);
    };

    const onMessageRemoved = ({ id, name: removedByName, sessionId: removedBySessionId }: { id: string; name?: string; sessionId?: string }) => {
      setMessages((m) =>
        m.map((x) => {
          if (x.id === id) {
            return {
              ...x,
              removed: true,
              text: "Message removed",
              reactions: {},
              userReactions: {},
              name: x.name || removedByName || "Guest",
              sessionId: x.sessionId || removedBySessionId,
            };
          }
          if (x.replyTo && x.replyTo.id === id) {
            return {
              ...x,
              replyTo: {
                ...x.replyTo,
                text: "Removed message",
                removed: true,
              },
            };
          }
          return x;
        })
      );
      setPinnedList((p) => p.filter((x) => x.id !== id));
      setActiveReactionMenu((curr) => (curr === id ? null : curr));
      setReplyTarget((curr) => (curr?.id === id ? null : curr));
    };

    const onMessageDeleted = ({ id, name: removedByName, sessionId: removedBySessionId }: { id: string; removed?: boolean; name?: string; sessionId?: string }) => {
      onMessageRemoved({ id, name: removedByName, sessionId: removedBySessionId });
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("reconnect_attempt", onConnecting);
    socket.on("chat:init", onInit);
    socket.on("chat:message", onMessage);
    socket.on("chat:reacted", onReacted);
    socket.on("chat:presence", onPresence);
    socket.on("chat:users_updated", onUsersUpdated);
    socket.on("chat:pinned", onPinned);
    socket.on("chat:typing", onTyping);
    socket.on("chat:rate_limited", onRateLimited);
    socket.on("chat:rename_rejected", onRenameRejected);
    socket.on("chat:message_deleted", onMessageDeleted);
    socket.on("chat:message_removed", onMessageRemoved);

    if (socket.connected) {
      onConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("reconnect_attempt", onConnecting);
      socket.off("chat:init", onInit);
      socket.off("chat:message", onMessage);
      socket.off("chat:reacted", onReacted);
      socket.off("chat:presence", onPresence);
      socket.off("chat:users_updated", onUsersUpdated);
      socket.off("chat:pinned", onPinned);
      socket.off("chat:typing", onTyping);
      socket.off("chat:rate_limited", onRateLimited);
      socket.off("chat:rename_rejected", onRenameRejected);
      socket.off("chat:message_deleted", onMessageDeleted);
      socket.off("chat:message_removed", onMessageRemoved);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatSound]);

  useEffect(() => {
    const dividerEl = document.getElementById("chat-unread-divider");
    if (dividerEl) {
      dividerEl.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      return;
    }

    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [messages, typingName, reduceMotion]);

  useEffect(() => {
    if (!bgPickerOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setBgPickerOpen(false);
      themeButtonRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [bgPickerOpen]);

  useEffect(() => {
    if (!activeReactionMenu) return;
    const handleClose = () => setActiveReactionMenu(null);
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, [activeReactionMenu]);

  const scrollToMessage = (targetId: string) => {
    const el = document.getElementById(`msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-accent", "ring-offset-2", "ring-offset-black");
      setTimeout(() => {
        el.classList.remove("ring-2", "ring-accent", "ring-offset-2", "ring-offset-black");
      }, 1600);
    }
  };

  const reactToMessage = (id: string, rawKey: string) => {
    touchChatActivity();
    const canonicalKey = UNICODE_TO_KEY[rawKey] || rawKey;
    const currentReaction = userReactions[id];
    const unicodeEmoji = KEY_TO_UNICODE[canonicalKey] || canonicalKey;

    if (currentReaction) {
      if (currentReaction === canonicalKey) {
        setUserReactions((prev) => {
          const next = { ...prev };
          delete next[id];
          try {
            localStorage.setItem("os_chat_user_reactions", JSON.stringify(next));
          } catch {}
          return next;
        });

        getSocket().emit("chat:react", {
          id,
          emoji: unicodeEmoji,
          key: canonicalKey,
          action: "remove",
        });

        setMessages((m) =>
          m.map((x) => {
            if (x.id === id) {
              const current = normalizeReactions(x.reactions);
              if (current[canonicalKey]) {
                current[canonicalKey] = Math.max(0, current[canonicalKey] - 1);
                if (current[canonicalKey] === 0) delete current[canonicalKey];
              }
              const userRx = { ...(x.userReactions || {}) };
              const sid = getStoredSession()?.sessionId || sessionIdRef.current;
              if (sid) delete userRx[sid];
              return { ...x, reactions: current, userReactions: userRx };
            }
            return x;
          })
        );

        notify("Reaction Removed", "Removed your reaction.", "info", 1800);
        return;
      } else {
        notify("Already Reacted", "You have already reacted to this message. Tap your current reaction to remove it.", "info", 2500);
        return;
      }
    }

    setUserReactions((prev) => {
      const next = { ...prev, [id]: canonicalKey };
      try {
        localStorage.setItem("os_chat_user_reactions", JSON.stringify(next));
      } catch {}
      return next;
    });

    getSocket().emit("chat:react", {
      id,
      emoji: unicodeEmoji,
      key: canonicalKey,
      action: "add",
    });

    const burstId = `burst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [
      ...prev,
      { id: burstId, messageId: id, emoji: canonicalKey, xOffset: (Math.random() - 0.5) * 24 },
    ]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 900);

    soundFx.playPop();

    setMessages((m) =>
      m.map((x) => {
        if (x.id === id) {
          const current = normalizeReactions(x.reactions);
          current[canonicalKey] = (current[canonicalKey] || 0) + 1;
          const sid = getStoredSession()?.sessionId || sessionIdRef.current;
          const userRx = sid ? { ...(x.userReactions || {}), [sid]: canonicalKey } : { ...(x.userReactions || {}) };
          return { ...x, reactions: current, userReactions: userRx };
        }
        return x;
      })
    );
  };

  const togglePinMessage = async (id: string) => {
    try {
      const fetcher = isOwnerAuthenticated() ? ownerFetch : sessionFetch;
      const res = await fetcher(`${API_URL}/api/chat/${id}/pin`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setPinnedList(data.pinned || []);
        notify("Chat Pin", data.isPinned ? "Message pinned to top" : "Message unpinned", "info");
      } else if (res.status === 401) {
        notify("Admin Only", "Sign in to Owner Console in Settings to pin messages.", "info", 2600);
      }
    } catch {}
  };

  const removeMessage = useCallback(
    (id: string) => {
      const socket = getSocket();
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === id) {
            return { ...msg, removed: true, text: "Message removed", reactions: {}, userReactions: {} };
          }
          if (msg.replyTo && msg.replyTo.id === id) {
            return {
              ...msg,
              replyTo: { ...msg.replyTo, text: "Removed message", removed: true },
            };
          }
          return msg;
        })
      );
      setPinnedList((p) => p.filter((x) => x.id !== id));
      setActiveReactionMenu(null);
      setReplyTarget((curr) => (curr?.id === id ? null : curr));
      socket.emit("chat:delete", { id });
      const fetcher = isOwnerAuthenticated() ? ownerFetch : sessionFetch;
      fetcher(`${API_URL}/api/chat/${id}`, {
        method: "DELETE",
      }).catch(() => {});
      if (chatSound) soundFx.playPop();
      notify("Message Removed", isOwnerAuthenticated() ? "Admin removed a message." : "You removed a message.", "info", 2000);
    },
    [chatSound, notify]
  );

  const sendText = (t: string) => {
    touchChatActivity();
    markAsRead();
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const currentName = name || getChatSession().name || "Guest";

    mySentIds.current.add(tempId);
    pendingTexts.current.push({ tempId, text: t, ts: Date.now() });

    const currentSid = getStoredSession()?.sessionId || sessionIdRef.current;

    if (!connected && !connecting) {
      const localMsg = {
        id: tempId,
        sessionId: currentSid,
        name: currentName,
        text: t,
        ts: Date.now(),
        reactions: {},
        replyTo: replyTarget || undefined
      };
      setMessages((m) => [...m, localMsg]);
      setReplyTarget(null);

      setTimeout(() => {
        const lower = t.toLowerCase();
        let reply = "Hello! I am Portfolio Bot. The live Socket.IO chat server is currently reconnecting, but feel free to explore the desktop apps!";
        if (lower.includes("project") || lower.includes("work")) {
          reply = "Check out the Library app to view all featured projects, or open Resume to see work experience!";
        } else if (lower.includes("music") || lower.includes("song")) {
          reply = "Open the Music app from the dock to stream Lo-fi beats, synthwave, or search Apple Music tracks live!";
        } else if (lower.includes("game") || lower.includes("blast") || lower.includes("2048")) {
          reply = "You can play Block Blast and 2048 right now by launching the Games app from the dock!";
        }

        const botMsg = {
          id: `bot-${Date.now()}`,
          sessionId: "bot",
          name: "Portfolio Bot",
          text: reply,
          ts: Date.now(),
          reactions: { heart: 1 }
        };
        setMessages((m) => [...m, botMsg]);
        if (chatSound) playPing();
      }, 600);
      return;
    }

    const optimistic = {
      id: tempId,
      tempId,
      sessionId: currentSid,
      name: currentName,
      text: t,
      ts: Date.now(),
      channel: activeChannel,
      pending: true,
      reactions: {},
      replyTo: replyTarget || undefined
    };
    setMessages((m) => [...m, optimistic]);

    const payload = {
      text: t,
      tempId,
      channel: activeChannel,
      replyTo: replyTarget || undefined
    };
    setReplyTarget(null);

    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }

    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false, failed: true } : x)));
    }, ACK_TIMEOUT_MS);

    socket.emit("chat:message", payload, (res: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (res?.ok && res.message) {
        mySentIds.current.add(res.message.id);
        const resolved = {
          ...res.message,
          sessionId: res.message.sessionId || getStoredSession()?.sessionId || sessionIdRef.current,
          reactions: normalizeReactions(res.message.reactions)
        };
        setMessages((m) => {
          const hasRealMsg = m.some((x) => x.id === res.message.id);
          if (hasRealMsg) {
            return m.filter((x) => x.id !== tempId);
          }
          return m.map((x) => (x.id === tempId ? resolved : x));
        });
      } else {
        setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false, failed: true } : x)));
      }
    });
  };

  const send = () => {
    const t = text.trim();
    if (!t) return;
    sendText(t);
    setText("");
  };

  const retryMessage = (msg: any) => {
    setMessages((m) => m.filter((x) => x.id !== msg.id));
    sendText(msg.text);
  };

  const saveName = () => {
    const clean = draftName.trim().slice(0, 20);
    if (clean) {
      getSocket().emit("chat:rename", clean, (res: any) => {
        if (res?.ok === false) {
          return;
        }
        setName(clean);
        saveChatName(clean);
      });
    }
    setEditingName(false);
  };

  const changeTextScale = (delta: number) => {
    setTextScale((prev) => {
      const next = Math.max(0.7, Math.min(1.3, Math.round((prev + delta) * 10) / 10));
      localStorage.setItem("os_chat_text_scale", String(next));
      return next;
    });
  };

  const exportChat = () => {
    const json = JSON.stringify(scrubChatMessages(messages), null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-transcript-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify("Chat Exported", "Downloaded conversation transcript.", "success");
  };

  const adminBadgeClass = isLightTheme
    ? "px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-400/70 text-[9px] font-mono font-bold uppercase tracking-wider shrink-0"
    : "px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[9px] font-mono font-bold uppercase tracking-wider shrink-0";

  return (
    <div
      data-chat-bg={chatBg}
      data-chat-light={isLightTheme ? "true" : "false"}
      style={themeStyle}
      className={`flex flex-col h-full chat-surface chat-theme--${chatBg} relative select-none`}
    >
      <div className="chat-topbar chat-header flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--chat-border)] bg-[var(--chat-panel)] gap-2 shrink-0 sticky top-0 z-20 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="font-semibold text-xs leading-none text-[var(--chat-text)]">Chats</div>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              connected
                ? "bg-[var(--chat-accent)]/15 text-[var(--chat-accent)] border-[var(--chat-accent)]/35"
                : connecting
                ? isLightTheme
                  ? "bg-amber-100 text-amber-800 border-amber-400/60 animate-pulse"
                  : "bg-amber-500/15 text-amber-300 border-amber-500/30 animate-pulse"
                : "bg-[var(--chat-bg)] text-[var(--chat-muted)] border-[var(--chat-border)]"
            }`}
          >
            {connected ? "Active" : connecting ? "Connecting…" : "Offline"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {activeUsers.length > 0 && (
            <div className="hidden sm:flex items-center mr-0.5">
              <AvatarGroupHover
                maxVisible={4}
                onClick={() => {
                  setShowUsersModal(!showUsersModal);
                  touchChatActivity();
                }}
                items={activeUsers.map((u, i) => ({
                  id: u.sessionId || `${u.name || "guest"}-${i}`,
                  name: formatUsername(u.name),
                  color: nameColor(u.name || "Guest"),
                  badge: u.isOwner ? "Admin" : undefined,
                }))}
              />
            </div>
          )}

          <div className="relative">
            <button
              onClick={() => {
                setShowUsersModal(!showUsersModal);
                touchChatActivity();
              }}
              className="chat-icon-button !min-h-7 !h-7 !min-w-0 px-2.5 rounded-full text-xs gap-1.5 cursor-pointer bg-white/5 hover:bg-white/10 border border-white/10 transition"
              title="View active guests"
              aria-label="View active guests"
            >
              <GIconPersons size={13} className={connected ? "text-accent" : "text-amber-400"} aria-hidden="true" />
              <NumberPopIn value={connected ? Math.max(1, online, activeUsers.length) : 1} className="font-semibold" />
            </button>

            <AnimatePresence>
              {showUsersModal && (
                <motion.div
                  ref={usersModalRef}
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-1.5 w-56 rounded-xl bg-slate-900/95 backdrop-blur-2xl border border-white/15 p-2.5 shadow-2xl z-50 text-xs text-white"
                >
                  <div className="font-semibold text-[11px] text-white/60 px-1 pb-1.5 border-b border-white/10 mb-1.5 flex items-center justify-between">
                    <span>Active People</span>
                    <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/25 text-[10px] font-medium">
                      {connected ? Math.max(1, online, activeUsers.length) : 1} active
                    </span>
                  </div>
                  <div className="max-h-44 overflow-y-auto thin-scroll space-y-1">
                    {activeUsers && activeUsers.length > 0 ? (
                      activeUsers.map((u, i) => {
                        const isMe = Boolean((sessionId && u.sessionId && u.sessionId === sessionId) || (!u.sessionId && u.name === name));
                        const isIdle = Boolean(u.lastActive && Date.now() - u.lastActive > 120000);
                        return (
                          <div
                            key={u.sessionId || i}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border ${
                              isMe ? "bg-accent/15 border-accent/30" : "bg-white/5 border-white/5"
                            }`}
                          >
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 shadow-sm"
                              style={{ background: isMe ? "var(--color-accent, #38bdf8)" : nameColor(u.name) }}
                            >
                              {isMe ? "Y" : (u.name?.[0]?.toUpperCase() || "?")}
                            </span>
                            <span className="truncate text-white/90 font-medium" title={u.name}>
                              {formatUsername(u.name)}
                            </span>
                            {u.isOwner && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[9px] font-mono font-bold uppercase tracking-wider shrink-0">
                                Admin
                              </span>
                            )}
                            {isMe ? (
                              <span className="text-[10px] text-accent font-semibold ml-auto shrink-0 bg-accent/15 border border-accent/25 px-2 py-0.5 rounded-full">
                                Active · you
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] font-medium ml-auto shrink-0 px-2 py-0.5 rounded-full border ${
                                  isIdle
                                    ? "text-amber-300/80 bg-amber-500/10 border-amber-500/20"
                                    : "text-accent bg-accent/10 border-accent/20"
                                }`}
                              >
                                {isIdle ? "Idle" : "Active"}
                              </span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-accent/15 border border-accent/30">
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 shadow-sm bg-accent"
                        >
                          Y
                        </span>
                        <span className="truncate text-white/90 font-medium" title={name}>{formatUsername(name || "Guest")}</span>
                        <span className="text-[10px] text-accent font-semibold ml-auto shrink-0 bg-accent/15 border border-accent/25 px-2 py-0.5 rounded-full">
                          Active · you
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className={`chat-icon-button ${searchOpen ? "ring-2 ring-accent" : ""}`}
            title="Search messages"
          >
            <GIconSearch size={14} />
          </button>

          <button onClick={exportChat} className="chat-icon-button" title="Export Chat Transcript">
            <GIconDownload size={14} />
          </button>

          <button
            onClick={toggleChatSound}
            aria-label={chatSound ? "Mute chat sounds" : "Enable chat sounds"}
            title={chatSound ? "Mute chat sounds" : "Enable chat sounds"}
            className="chat-icon-button"
          >
            <IconSwap iconKey={chatSound}>
              {chatSound ? <GIconVolume size={14} /> : <GIconVolumeMute size={14} />}
            </IconSwap>
          </button>

          <div className="relative">
            <button
              ref={themeButtonRef}
              onClick={() => setBgPickerOpen((o) => !o)}
              aria-label="Choose chat color theme"
              className={`chat-icon-button ${bgPickerOpen ? "ring-2 ring-accent" : ""}`}
              title="Choose chat theme"
            >
              <GIconSliders size={14} />
            </button>
            <AnimatePresence>
              {bgPickerOpen && (
                <BgPicker
                  current={chatBg}
                  quickEmoji={quickEmoji}
                  customTheme={customTheme}
                  onPick={handleThemePick}
                  onUpdateCustom={handleUpdateCustomTheme}
                  onPickEmoji={handleQuickEmojiPick}
                  onClose={() => setBgPickerOpen(false)}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {pinnedList.length > 0 && (
        <div className="px-3.5 py-1.5 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-200">
          <div className="flex items-center gap-1.5 truncate">
            <GIconPin size={12} className="text-amber-500 shrink-0" />
            <span className="font-semibold text-[11px] shrink-0">Pinned:</span>
            <span className="truncate opacity-90 text-[11px]">{pinnedList[0].text}</span>
          </div>
          <button
            onClick={() => togglePinMessage(pinnedList[0].id)}
            className="text-[10px] text-amber-600 dark:text-amber-300 hover:underline shrink-0 cursor-pointer"
          >
            Unpin
          </button>
        </div>
      )}

      {searchOpen && (
        <div className="focus-stroke chat-search-bar p-2 border-b border-[var(--chat-border)] bg-[var(--chat-panel)] flex items-center gap-2 transition-all focus-within:border-[#0091ff] focus-within:ring-2 focus-within:ring-[#0091ff]/40 focus-within:shadow-[0_0_14px_rgba(0,145,255,0.28)]">
          <GIconSearch size={12} className="text-[var(--chat-muted)] ml-1" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversation..."
            className="flex-1 bg-transparent text-xs text-[var(--chat-text)] placeholder-[var(--chat-muted)] outline-none"
            autoFocus
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="text-[var(--chat-muted)] hover:text-[var(--chat-text)] cursor-pointer"
            >
              <GIconClose size={12} />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 border-b border-[var(--chat-border)] bg-[var(--chat-panel)] overflow-x-auto no-scrollbar shrink-0">
        {CHAT_CHANNELS.map((ch) => {
          const count = messages.filter((m) => (m.channel || "general") === ch.id && !m.removed).length;
          const active = activeChannel === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => setActiveChannel(ch.id)}
              title={ch.desc}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition cursor-pointer border ${
                active
                  ? "bg-[var(--chat-accent)]/15 text-[var(--chat-accent)] border-[var(--chat-accent)]/40 font-semibold"
                  : "bg-[var(--chat-bg)]/70 text-[var(--chat-muted)] border-[var(--chat-border)] hover:text-[var(--chat-text)] hover:border-[var(--chat-accent)]/35"
              }`}
            >
              <span>{ch.label}</span>
              {count > 0 && (
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.2 rounded-full ${
                    active
                      ? "bg-[var(--chat-accent)]/20 text-[var(--chat-accent)]"
                      : "bg-[var(--chat-panel)] text-[var(--chat-muted)] border border-[var(--chat-border)]"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        ref={listRef}
        role="log"
        aria-label="Chat messages"
        className="chat-thread flex-1 overflow-auto thin-scroll px-3.5 sm:px-5 py-4"
      >
        {!connected && !connecting && messages.length === 0 && (
          <div className="chat-empty-state max-w-sm mx-auto mt-8 p-5 rounded-2xl text-center">
            <p className="font-semibold mb-1">Welcome! You can start chatting right away.</p>
            <p className="text-sm">
              Live chat is offline, but <strong>Portfolio Bot</strong> is ready to guide you.
            </p>
          </div>
        )}

        {messages.length === 0 && connected && (
          <p className="chat-muted text-sm text-center mt-8">
            No messages yet. Say hi — no account needed, you're chatting as{" "}
            <span className="font-semibold">{name || "a guest"}</span>.
          </p>
        )}

        {displayedMessages.map((m, idx) => {
          const isSelf = Boolean(
            (sessionId && m.sessionId && m.sessionId === sessionId) ||
            mySentIds.current.has(m.id) ||
            (m.tempId && mySentIds.current.has(m.tempId))
          );
          const color = nameColor(m.name);
          const isPinned = pinnedList.some((p) => p.id === m.id);
          const myReactionOnMsg = userReactions[m.id] || (sessionId && m.userReactions && m.userReactions[sessionId]);
          const hasAlreadyReacted = Boolean(myReactionOnMsg);
          const isFirstUnread = showNewDivider && idx === firstUnreadIndex;
          const msgDateInfo = formatChatDateTime(m.ts);
          const prevMsg = idx > 0 ? displayedMessages[idx - 1] : null;
          const nextMsg = idx < displayedMessages.length - 1 ? displayedMessages[idx + 1] : null;
          const isNewDay = !prevMsg || new Date(prevMsg.ts).toDateString() !== new Date(m.ts).toDateString();
          const isNextNewDay = !nextMsg || new Date(nextMsg.ts).toDateString() !== new Date(m.ts).toDateString();

          const sameAuthor = (a: any, b: any) =>
            Boolean(
              a &&
              b &&
              ((a.sessionId && b.sessionId && a.sessionId === b.sessionId) ||
                (!a.sessionId && !b.sessionId && a.name && b.name && a.name === b.name))
            );

          const isGroupedWithPrev = Boolean(
            !isNewDay &&
            !isFirstUnread &&
            prevMsg &&
            !prevMsg.removed &&
            !m.removed &&
            !m.replyTo &&
            sameAuthor(prevMsg, m) &&
            Math.abs(Number(m.ts || 0) - Number(prevMsg.ts || 0)) < 5 * 60 * 1000
          );

          const isGroupedWithNext = Boolean(
            !isNextNewDay &&
            !(showNewDivider && idx + 1 === firstUnreadIndex) &&
            nextMsg &&
            !nextMsg.removed &&
            !m.removed &&
            !nextMsg.replyTo &&
            sameAuthor(m, nextMsg) &&
            Math.abs(Number(nextMsg.ts || 0) - Number(m.ts || 0)) < 5 * 60 * 1000
          );

          const bubbleRadiusClass = isSelf
            ? isGroupedWithPrev && isGroupedWithNext
              ? "!rounded-2xl !rounded-r-md"
              : isGroupedWithPrev
              ? "!rounded-2xl !rounded-tr-md !rounded-br-[5px]"
              : isGroupedWithNext
              ? "!rounded-2xl !rounded-br-md"
              : "!rounded-2xl !rounded-br-[5px]"
            : isGroupedWithPrev && isGroupedWithNext
            ? "!rounded-2xl !rounded-l-md"
            : isGroupedWithPrev
            ? "!rounded-2xl !rounded-tl-md !rounded-bl-[5px]"
            : isGroupedWithNext
            ? "!rounded-2xl !rounded-bl-md"
            : "!rounded-2xl !rounded-bl-[5px]";

          const rowSpacingClass =
            idx === 0 || isNewDay || isFirstUnread
              ? ""
              : isGroupedWithPrev
              ? "mt-1"
              : "mt-3.5";

          return (
            <div key={m.id || m.tempId} className={`w-full flex flex-col ${rowSpacingClass}`}>
              {isNewDay && (
                <div className="w-full my-3 sm:my-3.5 flex items-center justify-center select-none" role="separator">
                  <div className="h-px flex-1 bg-[var(--chat-border)]" />
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--chat-panel)] border border-[var(--chat-border)] text-[var(--chat-muted)] mx-2.5 shadow-xs">
                    {msgDateInfo.dateLabel}
                  </span>
                  <div className="h-px flex-1 bg-[var(--chat-border)]" />
                </div>
              )}

              {isFirstUnread && (
                <div
                  id="chat-unread-divider"
                  className="w-full my-3 sm:my-4 flex items-center gap-2 select-none pointer-events-none transition-all duration-700 ease-out"
                  role="separator"
                  aria-label="New messages divider"
                >
                  <div className="flex-1 h-[1px] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]" />
                  <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-500 text-white shadow-md shadow-rose-500/40 border border-rose-400/30 flex items-center">
                    NEW
                  </span>
                </div>
              )}

              <div
                id={`msg-${m.id || m.tempId}`}
                className={`group flex flex-col w-full chat-message-in transition-all duration-300 rounded-2xl ${
                  isSelf ? "items-end" : "items-start"
                }`}
              >
                {!isGroupedWithPrev && (
                  <div
                    className={`chat-meta text-[11px] font-medium mb-1 flex items-center gap-1.5 opacity-85 ${
                      isSelf ? "pr-[38px] flex-row-reverse" : "pl-[38px]"
                    }`}
                  >
                    <span className="font-semibold text-[var(--chat-text)]/90" title={m.name}>
                      {isSelf ? (isOwner ? formatUsername(m.name || ADMIN_DISPLAY_NAME) : "You") : formatUsername(m.name)}
                    </span>
                    {m.isOwner && (
                      <span className={adminBadgeClass}>
                        Admin
                      </span>
                    )}
                    <time
                      className="font-normal opacity-65 text-[10px]"
                      dateTime={new Date(m.ts).toISOString()}
                      title={`${new Date(m.ts).toLocaleDateString()} ${new Date(m.ts).toLocaleTimeString()}`}
                    >
                      {msgDateInfo.timeLabel}
                    </time>
                    {isPinned && <GIconPin size={10} className="text-amber-400" />}
                  </div>
                )}

                {!m.removed && m.replyTo && (() => {
                  const referenced = m.replyTo.id ? messageById.get(m.replyTo.id) : null;
                  const resolvedQuoteText = (m.replyTo.text || referenced?.text || "").trim();
                  const resolvedQuoteName = m.replyTo.name || referenced?.name || "Guest";
                  const isQuotedRemoved = Boolean(
                    m.replyTo.removed ||
                    (m.replyTo.id && removedMessageIds.has(m.replyTo.id)) ||
                    isRemovedText(resolvedQuoteText)
                  );
                  if (isQuotedRemoved) {
                    return (
                      <div className={`max-w-[84%] sm:max-w-[74%] mb-1 ${isSelf ? "pr-[38px]" : "pl-[38px]"}`}>
                        <div
                          className="text-[11px] px-2.5 py-1.5 rounded-xl border border-dashed border-[var(--chat-border)] bg-[var(--chat-panel)]/75 text-[var(--chat-muted)] flex items-center gap-1.5 max-w-full select-none text-left"
                          title="This message was removed"
                        >
                          <GIconRotateLeft size={11} className="opacity-70 shrink-0" />
                          <span className="italic truncate">Removed message</span>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className={`max-w-[84%] sm:max-w-[74%] mb-1 ${isSelf ? "pr-[38px]" : "pl-[38px]"}`}>
                      <button
                        type="button"
                        onClick={() => m.replyTo.id && scrollToMessage(m.replyTo.id)}
                        className="text-[11px] px-2.5 py-1.5 rounded-xl border border-[var(--chat-border)] border-l-2 border-l-accent bg-[var(--chat-panel)]/85 text-[var(--chat-muted)] hover:border-accent/50 hover:bg-[var(--chat-panel)] transition flex items-center gap-1.5 max-w-full text-left cursor-pointer group/quote"
                        title={resolvedQuoteText ? `Jump to @${resolvedQuoteName}: ${resolvedQuoteText}` : "Jump to quoted message"}
                      >
                        <GIconRotateLeft size={11} className="text-accent shrink-0 group-hover/quote:-rotate-45 transition-transform" />
                        <span className="font-semibold text-accent shrink-0" title={resolvedQuoteName}>
                          @{formatUsername(resolvedQuoteName)}
                        </span>
                        <span className={`truncate ${resolvedQuoteText ? "opacity-85" : "italic opacity-55"}`}>
                          {resolvedQuoteText || "Original message"}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                <div
                  className={`flex items-end gap-2.5 max-w-[86%] sm:max-w-[76%] ${
                    isSelf ? "flex-row-reverse" : "flex-row"
                  }`}
                >
                  {!isGroupedWithNext ? (
                    <div
                      aria-hidden="true"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 shadow-sm ring-1 ring-white/10"
                      style={{ background: isSelf ? "var(--color-accent, #38bdf8)" : color }}
                    >
                      {isSelf ? "You" : (m.name?.[0]?.toUpperCase() || "?")}
                    </div>
                  ) : (
                    <div className="w-7 shrink-0" aria-hidden="true" />
                  )}

                  {m.removed ? (
                    <div
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-[13px] border border-dashed select-none transition-all text-left bg-[var(--chat-panel)]/75 text-[var(--chat-muted)] border-[var(--chat-border)]"
                    >
                      <span className="italic">
                        {isSelf ? "You removed a message" : `${formatUsername(m.name)} removed a message`}
                      </span>
                    </div>
                  ) : (
                    <div className="relative group/bubble min-w-0">
                      <div
                        className={`absolute -top-8 ${
                          isSelf ? "right-0" : "left-0"
                        } z-30 pb-1.5 opacity-0 pointer-events-none group-hover/bubble:opacity-100 group-hover/bubble:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-all duration-150`}
                      >
                        <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#111827]/95 backdrop-blur-xl border border-white/15 shadow-lg">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleReactionMenu(m.id);
                            }}
                            className="p-1 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            title="React"
                            aria-label="React"
                          >
                            <GIconSmile size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyTarget({ id: m.id, name: m.name, text: m.text })}
                            className="p-1 rounded-full text-white/65 hover:text-accent hover:bg-white/10 transition cursor-pointer"
                            title="Reply"
                            aria-label="Reply"
                          >
                            <GIconRotateLeft size={13} />
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => togglePinMessage(m.id)}
                              className="p-1 rounded-full text-white/65 hover:text-amber-400 hover:bg-white/10 transition cursor-pointer"
                              title={isPinned ? "Unpin message" : "Pin message"}
                              aria-label="Pin"
                            >
                              <GIconPin size={12} className={isPinned ? "text-amber-400" : ""} />
                            </button>
                          )}
                          {(isSelf || isOwner) && (
                            <button
                              type="button"
                              onClick={() => removeMessage(m.id)}
                              className="p-1 rounded-full text-white/55 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
                              title={isSelf ? "Unsend / Remove message" : "Admin: Remove message"}
                              aria-label="Remove message"
                            >
                              <GIconTrash size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      <AnimatePresence>
                        {activeReactionMenu === m.id && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.6, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.6, y: 8 }}
                            transition={{ type: "spring", stiffness: 500, damping: 25 }}
                            className={`absolute ${
                              (reactionPlacement[m.id] || "top") === "bottom" ? "top-full mt-2" : "-top-12"
                            } ${
                              isSelf ? "right-0" : "left-0"
                            } z-40 bg-[#121927]/95 backdrop-blur-2xl border border-white/20 shadow-[0_12px_36px_rgba(0,0,0,0.6)] rounded-full px-2 py-1 flex items-center gap-1 select-none max-w-[calc(100vw-32px)]`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {hasAlreadyReacted && (
                              <span className="text-[10px] text-accent font-semibold px-2 py-0.5 bg-accent/15 border border-accent/25 rounded-full mr-0.5 shrink-0 select-none">
                                Reacted
                              </span>
                            )}
                            {CHAT_REACTIONS.map((r, rIdx) => {
                              const isMyCurrentReaction = myReactionOnMsg === r.id;
                              const isDisabled = hasAlreadyReacted && !isMyCurrentReaction;

                              return (
                                <motion.button
                                  key={r.id}
                                  initial={{ scale: 0, y: 4 }}
                                  animate={{ scale: 1, y: 0 }}
                                  transition={{ delay: rIdx * 0.03, type: "spring", stiffness: 450, damping: 20 }}
                                  whileHover={isDisabled ? undefined : { scale: 1.45, y: -6 }}
                                  whileTap={isDisabled ? undefined : { scale: 0.85 }}
                                  disabled={isDisabled}
                                  onClick={() => {
                                    if (isDisabled) return;
                                    reactToMessage(m.id, r.id);
                                    setActiveReactionMenu(null);
                                  }}
                                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all relative group/emo ${
                                    isMyCurrentReaction
                                      ? "bg-accent/25 ring-2 ring-accent scale-110 cursor-pointer"
                                      : isDisabled
                                      ? "opacity-30 cursor-not-allowed grayscale-[0.6]"
                                      : "hover:bg-white/15 cursor-pointer"
                                  }`}
                                  title={
                                    isMyCurrentReaction
                                      ? `${r.label} (Tap to remove your reaction)`
                                      : isDisabled
                                      ? "You have already reacted to this message"
                                      : r.label
                                  }
                                  aria-label={
                                    isMyCurrentReaction
                                      ? `Remove ${r.label} reaction`
                                      : isDisabled
                                      ? `Cannot react with ${r.label}`
                                      : `React with ${r.label}`
                                  }
                                >
                                  <PremiumEmoji emoji={r.id} size={18} />
                                  <span className="absolute -top-7 opacity-0 group-hover/emo:opacity-100 transition-opacity bg-black/90 text-[10px] text-white font-medium px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap">
                                    {isMyCurrentReaction ? `Remove ${r.label}` : isDisabled ? "Already reacted" : r.label}
                                  </span>
                                </motion.button>
                              );
                            })}

                            {isSelf && (
                              <motion.button
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                whileHover={{ scale: 1.08 }}
                                whileTap={{ scale: 0.92 }}
                                onClick={() => {
                                  removeMessage(m.id);
                                  setActiveReactionMenu(null);
                                }}
                                className="ml-1 pl-2 border-l border-white/20 flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 font-semibold px-2 py-1 rounded-full hover:bg-rose-500/20 transition cursor-pointer shrink-0"
                                title="Unsend / Remove message"
                              >
                                <GIconTrash size={12} />
                                <span>Remove</span>
                              </motion.button>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {bursts
                          .filter((b) => b.messageId === m.id)
                          .map((b) => {
                            const reactionDef =
                              CHAT_REACTIONS.find((r) => r.id === b.emoji || r.id === UNICODE_TO_KEY[b.emoji]) ||
                              CHAT_REACTIONS[0];

                            return (
                              <motion.div
                                key={b.id}
                                initial={{ opacity: 1, scale: 0.3, y: 0, x: b.xOffset }}
                                animate={{
                                  opacity: [1, 1, 0],
                                  scale: [0.3, 1.6, 1.2],
                                  y: -64,
                                  x: b.xOffset + (Math.random() - 0.5) * 12,
                                }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.8, ease: "easeOut" }}
                                className="absolute pointer-events-none z-50 flex items-center justify-center -top-2 left-1/2 -translate-x-1/2"
                              >
                                <div className="relative flex items-center justify-center">
                                  <div className="w-11 h-11 rounded-full flex items-center justify-center bg-black/60 backdrop-blur-md shadow-2xl border border-white/25">
                                    <PremiumEmoji emoji={reactionDef.id} size={26} />
                                  </div>
                                  <div className="absolute inset-0 rounded-full bg-accent/40 blur-md animate-ping" />
                                </div>
                              </motion.div>
                            );
                          })}
                      </AnimatePresence>

                      <div
                        onPointerDown={(e) => startLongPress(m.id, e)}
                        onPointerMove={cancelLongPressIfMoved}
                        onPointerUp={endLongPress}
                        onPointerCancel={endLongPress}
                        onTouchStart={(e) => startLongPress(m.id, e)}
                        onTouchMove={cancelLongPressIfMoved}
                        onTouchEnd={endLongPress}
                        onTouchCancel={endLongPress}
                        onContextMenu={(e) => {
                          e.preventDefault();
                        }}
                        onDoubleClick={() => {
                          if (hasAlreadyReacted && myReactionOnMsg !== "heart") {
                            notify("Already Reacted", "You have already reacted to this message and cannot use other emojis.", "info", 2000);
                            return;
                          }
                          reactToMessage(m.id, "heart");
                        }}
                        className={
                          isSingleQuickEmoji(m.text)
                            ? `text-left leading-none px-1 py-0.5 relative select-none touch-manipulation [-webkit-touch-callout:none] [-webkit-user-select:none] [user-select:none] ${
                                m.pending ? "opacity-60" : ""
                              }`
                            : `chat-bubble text-left whitespace-pre-wrap break-words px-3.5 py-2.5 leading-[1.48] relative transition-shadow select-none touch-manipulation [-webkit-touch-callout:none] [-webkit-user-select:none] [user-select:none] ${bubbleRadiusClass} ${
                                isSelf ? "chat-bubble-self shadow-md shadow-black/20" : ""
                              } ${m.pending ? "chat-bubble-pending" : ""} ${m.failed ? "chat-bubble-failed" : ""}`
                        }
                        style={{
                          fontSize: isSingleQuickEmoji(m.text) ? `${34 * textScale}px` : `${15 * textScale}px`,
                          touchAction: "manipulation",
                        }}
                        title="Hold on mobile or double-click to react"
                      >
                        {isSingleQuickEmoji(m.text) ? (
                          <span className="inline-flex items-center justify-center drop-shadow-md">
                            <PremiumEmoji emoji={m.text.trim()} size={Math.round(38 * textScale)} />
                          </span>
                        ) : (
                          <SafeChatMarkdown text={m.text} />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {!m.removed && m.reactions && Object.keys(m.reactions).length > 0 && (
                  <div className={`flex flex-wrap gap-1 mt-1.5 ${isSelf ? "pr-[38px] justify-end" : "pl-[38px] justify-start"}`}>
                    {Object.entries(m.reactions).map(([emo, count]: any) => {
                      const isMyBadge = myReactionOnMsg === emo;
                      return count > 0 ? (
                        <motion.button
                          key={emo}
                          whileHover={{ scale: 1.15 }}
                          whileTap={{ scale: 0.88 }}
                          transition={{ type: "spring", stiffness: 450, damping: 15 }}
                          onClick={() => {
                            if (hasAlreadyReacted && myReactionOnMsg !== emo) {
                              notify("Already Reacted", "You have already reacted to this message and cannot use other emojis.", "info", 2000);
                              return;
                            }
                            reactToMessage(m.id, emo);
                          }}
                          className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border backdrop-blur-md shadow-sm transition cursor-pointer ${
                            isMyBadge
                              ? "border-[var(--chat-accent)]/70 bg-[var(--chat-accent)]/15 text-[var(--chat-accent)] font-semibold"
                              : "border-[var(--chat-border)] bg-[var(--chat-panel)] text-[var(--chat-text)] hover:border-[var(--chat-accent)]/50"
                          }`}
                          title={`Reacted ${count} time(s). ${isMyBadge ? "(Your reaction)" : "Click to react!"}`}
                        >
                          <ReactionIcon emo={emo} size={12} />
                          <span className="font-semibold text-[10px]">{count}</span>
                        </motion.button>
                      ) : null;
                    })}
                  </div>
                )}

                {m.pending && (
                  <div role="status" className={`chat-muted text-[11px] mt-1 ${isSelf ? "pr-[38px]" : "pl-[38px]"}`}>
                    Sending…
                  </div>
                )}
                {m.failed && (
                  <button
                    onClick={() => retryMessage(m)}
                    className={`chat-error-link inline-flex items-center gap-1 text-xs font-semibold mt-1 rounded px-1 py-0.5 cursor-pointer ${
                      isSelf ? "mr-[38px]" : "ml-[38px]"
                    }`}
                  >
                    <GIconRotateRight size={12} /> Failed to send. Retry message
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {typingName && typingName !== name && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="flex items-end gap-2.5 max-w-[80%] mr-auto mt-3"
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 shadow-sm"
              style={{ background: nameColor(typingName) }}
            >
              {typingName?.[0]?.toUpperCase() || "?"}
            </div>
            <div className="bg-[var(--chat-incoming)] backdrop-blur-md rounded-2xl rounded-bl-[5px] px-3.5 py-2.5 flex items-center gap-1.5 border border-[var(--chat-border)] shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--chat-accent)] animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--chat-accent)] animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--chat-accent)] animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
            <span className="text-[11px] text-[var(--chat-muted)] pb-1 italic">{formatUsername(typingName)} is typing…</span>
          </motion.div>
        )}
      </div>

      {replyTarget && (
        <div className="px-3.5 py-1.5 bg-accent/15 border-t border-accent/30 flex items-center justify-between text-xs text-[var(--chat-text)]">
          <div className="truncate mr-2">
            <span className="font-semibold text-accent">Replying to @{formatUsername(replyTarget.name)}: </span>
            <span className="opacity-80 truncate">{replyTarget.text}</span>
          </div>
          <button
            onClick={() => setReplyTarget(null)}
            className="p-1 hover:text-[var(--chat-text)] text-[var(--chat-muted)] cursor-pointer"
            title="Cancel reply"
          >
            <GIconClose size={12} />
          </button>
        </div>
      )}

      <div className="chat-quick-bar px-3.5 py-2 border-t border-[var(--chat-border)] bg-[var(--chat-panel)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="text-[10px] text-[var(--chat-muted)] uppercase font-mono tracking-wider mr-1 shrink-0">Quick:</span>
        {QUICK_RESPONSES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => setText((prev) => (prev ? `${prev} ${phrase}` : phrase))}
            className="text-[11px] font-medium px-2.5 py-1 rounded-full border border-[var(--chat-border)] bg-[var(--chat-bg)] hover:border-accent text-[var(--chat-text)] hover:text-accent transition shrink-0 cursor-pointer"
          >
            {phrase}
          </button>
        ))}
      </div>

      <div className="chat-identity flex items-center justify-between gap-2 px-4 py-2 border-t border-[var(--chat-border)] bg-[var(--chat-panel)]">
        {editingName ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveName();
            }}
            className="flex items-center gap-2 flex-1 min-w-0"
          >
            <label htmlFor="chat-display-name" className="text-xs sm:text-sm font-medium text-[var(--chat-text)] shrink-0">
              Display name
            </label>
            <input
              id="chat-display-name"
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={20}
              className="chat-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:border-[#0091ff] focus:ring-2 focus:ring-[#0091ff]/40 focus:shadow-[0_0_14px_rgba(0,145,255,0.28)] transition-all"
              placeholder="Your guest name"
            />
            <button type="submit" aria-label="Save display name" className="chat-icon-button shrink-0" title="Save name">
              <GIconCheck size={16} />
            </button>
            <button
              type="button"
              onClick={() => setEditingName(false)}
              aria-label="Cancel editing"
              className="chat-icon-button shrink-0 text-[var(--chat-muted)] hover:text-[var(--chat-text)]"
              title="Cancel"
            >
              <GIconClose size={14} />
            </button>
          </form>
        ) : (
          <button
            onClick={() => {
              setDraftName(name);
              setEditingName(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs sm:text-sm text-[var(--chat-muted)] hover:text-[var(--chat-text)] hover:bg-[var(--chat-bg)] transition cursor-pointer truncate"
            title={`Click to change name (${name})`}
          >
            <GIconPencil size={13} className="shrink-0 text-[var(--chat-accent)]" />
            <span className="shrink-0">Chatting as</span>
            <span className="font-semibold text-[var(--chat-text)] truncate" title={name}>
              {isMobile && formatUsername(name || "guest").length > 8
                ? `${formatUsername(name || "guest").slice(0, 8)}...`
                : formatUsername(name || "guest")}
            </span>
            {isOwner && (
              <span className={adminBadgeClass}>
                Admin
              </span>
            )}
          </button>
        )}
        {!editingName && (
          <div role="group" className="flex items-center gap-1 select-none shrink-0" aria-label="Message text zoom">
            <span className="chat-muted text-xs mr-0.5">Zoom</span>
            <button
              type="button"
              onClick={() => changeTextScale(-0.1)}
              disabled={textScale <= 0.7}
              aria-label="Zoom out messages"
              className="chat-text-size-button"
              title="Zoom out (−)"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => {
                setTextScale(1);
                localStorage.setItem("os_chat_text_scale", "1");
              }}
              aria-label="Reset zoom"
              className="text-[10px] font-mono text-[var(--chat-muted)] hover:text-[var(--chat-text)] px-1 py-0.5 rounded hover:bg-white/5 transition cursor-pointer"
              title="Click to reset zoom (100%)"
            >
              {Math.round(textScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => changeTextScale(0.1)}
              disabled={textScale >= 1.3}
              aria-label="Zoom in messages"
              className="chat-text-size-button"
              title="Zoom in (+)"
            >
              +
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="chat-composer flex items-end gap-2 p-3 border-t border-[var(--chat-border)] bg-[var(--chat-panel)] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
      >
        <label htmlFor="chat-message" className="sr-only">
          Write a message
        </label>
        <textarea
          id="chat-message"
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            touchChatActivity();
            if (connected) getSocket().emit("chat:typing");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={connected ? "Write a message… (Enter to send)" : "Chat with Portfolio Bot…"}
          className="chat-input min-h-11 max-h-28 flex-1 resize-y rounded-xl px-3 py-2.5 text-sm focus:border-[#0091ff] focus:ring-2 focus:ring-[#0091ff]/40 focus:shadow-[0_0_14px_rgba(0,145,255,0.28)] transition-all"
        />
        <AnimatePresence mode="wait">
          {!text.trim() ? (
            <div key="quick-like-wrap" ref={emojiPickerRef} className="relative flex items-center gap-1 shrink-0">
              <AnimatePresence>
                {emojiPickerOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: 8 }}
                    transition={{ type: "spring", stiffness: 480, damping: 28 }}
                    className="absolute bottom-full right-0 mb-2 w-56 p-2.5 rounded-2xl bg-[#101524]/95 border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-2xl z-[1200] text-white"
                  >
                    <div className="flex items-center justify-between mb-1.5 px-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                        Change Quick Emoji
                      </span>
                      <button
                        type="button"
                        onClick={() => setEmojiPickerOpen(false)}
                        className="p-0.5 rounded hover:bg-white/10 text-white/45 hover:text-white cursor-pointer"
                      >
                        <GIconClose size={11} />
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {PREMIUM_QUICK_EMOJIS.map((item) => {
                        const active = quickEmoji === item.unicode;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              handleQuickEmojiPick(item.unicode);
                              soundFx.playPop();
                              setEmojiPickerOpen(false);
                            }}
                            title={item.label}
                            aria-label={`Set quick emoji to ${item.label}`}
                            className={`h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                              active
                                ? "bg-accent/25 border border-accent/60 ring-1 ring-accent/40"
                                : "bg-white/5 hover:bg-white/15 border border-transparent"
                            }`}
                          >
                            <PremiumEmoji emoji={item.unicode} size={18} />
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setEmojiPickerOpen((o) => !o);
                }}
                aria-label="Customize quick emoji"
                title="Change quick emoji"
                className={`inline-flex h-11 w-8 items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  emojiPickerOpen
                    ? "bg-accent/20 border-accent/50 text-accent"
                    : "bg-white/[0.04] hover:bg-white/10 border-[var(--chat-border)] text-[var(--chat-muted)] hover:text-[var(--chat-text)]"
                }`}
              >
                <GIconSmile size={15} />
              </button>

              <motion.button
                key={`quick-emoji-${quickEmoji}`}
                type="button"
                initial={{ scale: 0.78, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.78, opacity: 0 }}
                whileHover={{ scale: 1.12, rotate: -6 }}
                whileTap={{ scale: 0.88 }}
                transition={{ type: "spring", stiffness: 500, damping: 20 }}
                onClick={() => {
                  sendText(quickEmoji);
                  soundFx.playPop();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  soundFx.playClick();
                  setEmojiPickerOpen((o) => !o);
                }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--chat-accent)]/15 hover:bg-[var(--chat-accent)]/25 border border-[var(--chat-accent)]/35 hover:border-[var(--chat-accent)]/70 shadow-sm hover:shadow-md transition-colors cursor-pointer shrink-0"
                title={`Send ${quickEmoji} (Right-click or tap smile to change)`}
                aria-label={`Send ${quickEmoji}`}
              >
                <PremiumEmoji emoji={quickEmoji} size={23} />
              </motion.button>
            </div>
          ) : (
            <motion.button
              key="send-btn"
              type="submit"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className="chat-send-button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold shadow-md shadow-accent/20 cursor-pointer shrink-0"
            >
              <GIconPaperPlane size={16} aria-hidden="true" />
              <span>Send</span>
            </motion.button>
          )}
        </AnimatePresence>
      </form>
    </div>
  );
}
