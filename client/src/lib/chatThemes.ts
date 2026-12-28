import type { CSSProperties } from "react";

export type ChatPatternType = "none" | "dots" | "grid" | "lines";

export interface ChatThemePreset {
  id: string;
  label: string;
  desc: string;
  mode: "dark" | "light";
  swatch: string;
  accentSwatch: string;
  border: string;
  defaultEmoji: string;
  vars: Record<string, string>;
}

export interface CustomChatThemeConfig {
  bg: string;
  bgEnd: string;
  useGradient: boolean;
  accent: string;
  pattern: ChatPatternType;
  surfaceMode: "auto" | "light" | "dark";
  bgImageUrl: string;
}

export const CUSTOM_CHAT_THEME_STORAGE_KEY = "os_chat_custom_theme_v1";

export const DEFAULT_CUSTOM_CHAT_THEME: CustomChatThemeConfig = {
  bg: "#131826",
  bgEnd: "#1e1b4b",
  useGradient: true,
  accent: "#6366f1",
  pattern: "dots",
  surfaceMode: "auto",
  bgImageUrl: "",
};

export const CHAT_THEME_PRESETS: ChatThemePreset[] = [
  // Dark themes
  {
    id: "ink",
    label: "Midnight Dark",
    desc: "Deep OLED night mode",
    mode: "dark",
    swatch: "#0d1117",
    accentSwatch: "#3fb950",
    border: "border-slate-700",
    defaultEmoji: "👍",
    vars: {
      "--chat-bg": "#0d1117",
      "--chat-bg-pattern": "radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
      "--chat-bg-size": "12px 12px",
      "--chat-panel": "#161b22",
      "--chat-text": "#f0f6fc",
      "--chat-muted": "#8b949e",
      "--chat-border": "#30363d",
      "--chat-incoming": "#21262d",
      "--chat-own": "#14533c",
      "--chat-own-text": "#ecfdf5",
      "--chat-accent": "#3fb950",
      "--chat-send-bg": "#238636",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "action",
    label: "Evening Slate",
    desc: "Graphite ink & sky tone",
    mode: "dark",
    swatch: "#151d28",
    accentSwatch: "#38bdf8",
    border: "border-slate-600",
    defaultEmoji: "🔥",
    vars: {
      "--chat-bg": "#151d28",
      "--chat-bg-pattern": "radial-gradient(rgba(56, 189, 248, 0.09) 1px, transparent 1px)",
      "--chat-bg-size": "14px 14px",
      "--chat-panel": "#1e293b",
      "--chat-text": "#f8fafc",
      "--chat-muted": "#94a3b8",
      "--chat-border": "#334155",
      "--chat-incoming": "#283548",
      "--chat-own": "#1d4ed8",
      "--chat-own-text": "#eff6ff",
      "--chat-accent": "#38bdf8",
      "--chat-send-bg": "#0284c7",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "aurora",
    label: "Aurora Dusk",
    desc: "Nordic teal & deep night",
    mode: "dark",
    swatch: "linear-gradient(135deg, #07131e, #0d2b2e)",
    accentSwatch: "#2dd4bf",
    border: "border-teal-700/60",
    defaultEmoji: "✨",
    vars: {
      "--chat-bg": "#08151f",
      "--chat-bg-pattern":
        "radial-gradient(circle at 20% 20%, rgba(45, 212, 191, 0.14), transparent 48%), radial-gradient(circle at 80% 75%, rgba(56, 189, 248, 0.12), transparent 50%)",
      "--chat-bg-size": "100% 100%",
      "--chat-panel": "#0f202c",
      "--chat-text": "#ecfeff",
      "--chat-muted": "#8fb7c4",
      "--chat-border": "#1e3a4a",
      "--chat-incoming": "#152b3a",
      "--chat-own": "#0f766e",
      "--chat-own-text": "#f0fdfa",
      "--chat-accent": "#2dd4bf",
      "--chat-send-bg": "#0d9488",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "cyber",
    label: "Cyber Violet",
    desc: "Electric plum & neon grid",
    mode: "dark",
    swatch: "linear-gradient(135deg, #160c28, #2b124c)",
    accentSwatch: "#c084fc",
    border: "border-purple-500/50",
    defaultEmoji: "🚀",
    vars: {
      "--chat-bg": "#140b24",
      "--chat-bg-pattern":
        "linear-gradient(rgba(192, 132, 252, 0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(192, 132, 252, 0.06) 1px, transparent 1px)",
      "--chat-bg-size": "22px 22px",
      "--chat-panel": "#1d1233",
      "--chat-text": "#faf5ff",
      "--chat-muted": "#b8a5d6",
      "--chat-border": "#362259",
      "--chat-incoming": "#261842",
      "--chat-own": "#7e22ce",
      "--chat-own-text": "#faf5ff",
      "--chat-accent": "#c084fc",
      "--chat-send-bg": "#9333ea",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "obsidian",
    label: "Obsidian Gold",
    desc: "Charcoal & warm champagne",
    mode: "dark",
    swatch: "linear-gradient(135deg, #121110, #262118)",
    accentSwatch: "#f59e0b",
    border: "border-amber-600/50",
    defaultEmoji: "👑",
    vars: {
      "--chat-bg": "#121110",
      "--chat-bg-pattern": "radial-gradient(rgba(251, 191, 36, 0.08) 1px, transparent 1px)",
      "--chat-bg-size": "14px 14px",
      "--chat-panel": "#1b1916",
      "--chat-text": "#fefce8",
      "--chat-muted": "#a8a29e",
      "--chat-border": "#332e26",
      "--chat-incoming": "#24201b",
      "--chat-own": "#92400e",
      "--chat-own-text": "#fef3c7",
      "--chat-accent": "#fbbf24",
      "--chat-send-bg": "#d97706",
      "--chat-send-text": "#ffffff",
    },
  },

  // Light themes
  {
    id: "halftone",
    label: "Soft Paper",
    desc: "Vintage newsprint halftone",
    mode: "light",
    swatch: "#f4f1ea",
    accentSwatch: "#176b55",
    border: "border-stone-400/50",
    defaultEmoji: "☕",
    vars: {
      "--chat-bg": "#f4f1ea",
      "--chat-bg-pattern": "radial-gradient(rgba(0, 0, 0, 0.08) 1px, transparent 1px)",
      "--chat-bg-size": "10px 10px",
      "--chat-panel": "#ffffff",
      "--chat-text": "#17212b",
      "--chat-muted": "#52606e",
      "--chat-border": "#d8d4c9",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#d8f3e8",
      "--chat-own-text": "#173d30",
      "--chat-accent": "#176b55",
      "--chat-send-bg": "#155c49",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "notebook",
    label: "Notebook",
    desc: "Lined legal blue rules",
    mode: "light",
    swatch: "#f4f8fc",
    accentSwatch: "#2563eb",
    border: "border-sky-300/60",
    defaultEmoji: "💙",
    vars: {
      "--chat-bg": "#f4f8fc",
      "--chat-bg-pattern":
        "repeating-linear-gradient(#f4f8fc 0 27px, rgba(59, 130, 246, 0.16) 27px 28px), linear-gradient(90deg, transparent 0 38px, rgba(239, 68, 68, 0.22) 38px 39px, transparent 39px)",
      "--chat-bg-size": "100% 28px, 100% 100%",
      "--chat-panel": "#ffffff",
      "--chat-text": "#102136",
      "--chat-muted": "#4b6482",
      "--chat-border": "#c8d8e6",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#dbeafe",
      "--chat-own-text": "#1e3a8a",
      "--chat-accent": "#2563eb",
      "--chat-send-bg": "#214f7c",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "plain",
    label: "Warm Neutral",
    desc: "Creamy editorial paper",
    mode: "light",
    swatch: "#f5f0e6",
    accentSwatch: "#785a3c",
    border: "border-stone-300/60",
    defaultEmoji: "❤️",
    vars: {
      "--chat-bg": "#f5f0e6",
      "--chat-bg-pattern": "none",
      "--chat-bg-size": "auto",
      "--chat-panel": "#fcfaf6",
      "--chat-text": "#2a241e",
      "--chat-muted": "#665c51",
      "--chat-border": "#ded7c9",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#ede4d5",
      "--chat-own-text": "#3d2b1f",
      "--chat-accent": "#785a3c",
      "--chat-send-bg": "#785a3c",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "sakura",
    label: "Sakura Bloom",
    desc: "Soft blush & rose petals",
    mode: "light",
    swatch: "linear-gradient(135deg, #fff1f2, #fce7f3)",
    accentSwatch: "#db2777",
    border: "border-pink-300/70",
    defaultEmoji: "❤️",
    vars: {
      "--chat-bg": "#fdf2f5",
      "--chat-bg-pattern": "radial-gradient(rgba(219, 39, 119, 0.09) 1px, transparent 1px)",
      "--chat-bg-size": "12px 12px",
      "--chat-panel": "#ffffff",
      "--chat-text": "#3b1325",
      "--chat-muted": "#7d4a60",
      "--chat-border": "#f3d0dc",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#fce7f3",
      "--chat-own-text": "#831843",
      "--chat-accent": "#db2777",
      "--chat-send-bg": "#be185d",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "matcha",
    label: "Matcha Latte",
    desc: "Botanical sage & oat milk",
    mode: "light",
    swatch: "linear-gradient(135deg, #f3f7f0, #e6f0e2)",
    accentSwatch: "#15803d",
    border: "border-emerald-300/70",
    defaultEmoji: "✨",
    vars: {
      "--chat-bg": "#f2f6ef",
      "--chat-bg-pattern": "radial-gradient(rgba(21, 128, 61, 0.08) 1px, transparent 1px)",
      "--chat-bg-size": "12px 12px",
      "--chat-panel": "#fafcf8",
      "--chat-text": "#172a1d",
      "--chat-muted": "#4b6653",
      "--chat-border": "#d2dfd0",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#dcfce7",
      "--chat-own-text": "#14532d",
      "--chat-accent": "#15803d",
      "--chat-send-bg": "#166534",
      "--chat-send-text": "#ffffff",
    },
  },
];

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || "#131826").replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [19, 24, 38];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mixHex(hexA: string, hexB: string, ratio: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * ratio);
  const g = Math.round(g1 + (g2 - g1) * ratio);
  const b = Math.round(b1 + (b2 - b1) * ratio);
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

export function loadCustomChatTheme(): CustomChatThemeConfig {
  if (typeof window === "undefined") return DEFAULT_CUSTOM_CHAT_THEME;
  try {
    const raw = localStorage.getItem(CUSTOM_CHAT_THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CUSTOM_CHAT_THEME, ...parsed };
    }
  } catch {}
  return DEFAULT_CUSTOM_CHAT_THEME;
}

export function saveCustomChatTheme(cfg: CustomChatThemeConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CUSTOM_CHAT_THEME_STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

export function isLightChatTheme(themeId: string, customCfg?: CustomChatThemeConfig): boolean {
  if (themeId === "custom") {
    const cfg = customCfg || loadCustomChatTheme();
    if (cfg.surfaceMode === "light") return true;
    if (cfg.surfaceMode === "dark") return false;
    return relativeLuminance(cfg.bg) > 0.42;
  }
  const preset = CHAT_THEME_PRESETS.find((t) => t.id === themeId);
  return preset ? preset.mode === "light" : false;
}

export function getChatThemeDefaultEmoji(themeId: string): string {
  if (themeId === "custom") return "✨";
  return CHAT_THEME_PRESETS.find((t) => t.id === themeId)?.defaultEmoji || "👍";
}

export function resolveChatThemeStyle(
  themeId: string,
  customCfg: CustomChatThemeConfig
): { style: CSSProperties; isLight: boolean } {
  if (themeId !== "custom") {
    const preset = CHAT_THEME_PRESETS.find((t) => t.id === themeId) || CHAT_THEME_PRESETS[0];
    return {
      style: preset.vars as CSSProperties,
      isLight: preset.mode === "light",
    };
  }

  const isLight = isLightChatTheme("custom", customCfg);
  const accent = customCfg.accent || "#6366f1";
  const accentLum = relativeLuminance(accent);
  const sendText = accentLum > 0.52 ? "#0f172a" : "#ffffff";

  const dotColor = isLight ? "rgba(15, 23, 42, 0.09)" : "rgba(255, 255, 255, 0.09)";
  const lineColor = isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.07)";

  let patternLayer = "";
  let patternSize = "auto";
  if (customCfg.pattern === "dots") {
    patternLayer = `radial-gradient(${dotColor} 1px, transparent 1px)`;
    patternSize = "12px 12px";
  } else if (customCfg.pattern === "grid") {
    patternLayer = `linear-gradient(${lineColor} 1px, transparent 1px), linear-gradient(90deg, ${lineColor} 1px, transparent 1px)`;
    patternSize = "22px 22px";
  } else if (customCfg.pattern === "lines") {
    patternLayer = `repeating-linear-gradient(transparent 0 26px, ${lineColor} 26px 27px)`;
    patternSize = "100% 27px";
  }

  const layers: string[] = [];
  const sizes: string[] = [];
  if (patternLayer) {
    layers.push(patternLayer);
    sizes.push(patternSize);
  }
  const safeUrl = (customCfg.bgImageUrl || "").trim();
  if (safeUrl && /^https?:\/\//i.test(safeUrl)) {
    const scrim = isLight ? "rgba(255,255,255,0.68)" : "rgba(10,14,24,0.62)";
    layers.push(`linear-gradient(${scrim}, ${scrim})`);
    sizes.push("cover");
    layers.push(`url("${safeUrl.replace(/"/g, "%22")}")`);
    sizes.push("cover");
  } else if (customCfg.useGradient && customCfg.bgEnd) {
    layers.push(`linear-gradient(145deg, ${customCfg.bg}, ${customCfg.bgEnd})`);
    sizes.push("100% 100%");
  }

  const panel = isLight ? mixHex(customCfg.bg, "#ffffff", 0.78) : mixHex(customCfg.bg, "#ffffff", 0.06);
  const border = isLight ? mixHex(customCfg.bg, "#0f172a", 0.16) : mixHex(customCfg.bg, "#ffffff", 0.16);
  const incoming = isLight ? "#ffffff" : mixHex(customCfg.bg, "#ffffff", 0.12);
  const own = isLight ? mixHex(accent, "#ffffff", 0.76) : mixHex(accent, "#090d16", 0.35);
  const ownText = isLight ? mixHex(accent, "#0f172a", 0.62) : "#f8fafc";

  const vars: Record<string, string> = {
    "--chat-bg": customCfg.bg,
    "--chat-bg-pattern": layers.length > 0 ? layers.join(", ") : "none",
    "--chat-bg-size": sizes.length > 0 ? sizes.join(", ") : "auto",
    "--chat-panel": panel,
    "--chat-text": isLight ? "#111827" : "#f8fafc",
    "--chat-muted": isLight ? "#4b5563" : "#94a3b8",
    "--chat-border": border,
    "--chat-incoming": incoming,
    "--chat-own": own,
    "--chat-own-text": ownText,
    "--chat-accent": accent,
    "--chat-send-bg": accent,
    "--chat-send-text": sendText,
  };

  return { style: vars as CSSProperties, isLight };
}
