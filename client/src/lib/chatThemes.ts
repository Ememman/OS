import type { CSSProperties } from "react";

export interface ChatThemePreset {
  id: string;
  label: string;
  desc: string;
  mode: "dark" | "light";
  swatch: string;
  accentSwatch: string;
  border: string;
  defaultReaction: string;
  vars: Record<string, string>;
}

/**
 * 10 curated gradient chat themes (5 Dark Gradients + 5 Light Gradients).
 */
export const CHAT_THEME_PRESETS: ChatThemePreset[] = [
  // ── 5 Dark Gradient Themes ────────────────────────────────────────────────
  {
    id: "ink",
    label: "Midnight Indigo",
    desc: "Deep obsidian to indigo twilight",
    mode: "dark",
    swatch: "linear-gradient(135deg, #0b1020, #171e38)",
    accentSwatch: "#3fb950",
    border: "border-indigo-500/40",
    defaultReaction: "thumbsup",
    vars: {
      "--chat-bg": "#0b1020",
      "--chat-bg-pattern":
        "radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px), linear-gradient(145deg, #0b1020 0%, #111932 52%, #171f3b 100%)",
      "--chat-bg-size": "14px 14px, 100% 100%",
      "--chat-panel": "#13192b",
      "--chat-text": "#f1f5f9",
      "--chat-muted": "#94a3b8",
      "--chat-border": "#26314d",
      "--chat-incoming": "#1c2540",
      "--chat-own": "#14533c",
      "--chat-own-text": "#ecfdf5",
      "--chat-accent": "#3fb950",
      "--chat-send-bg": "#238636",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "action",
    label: "Ocean Slate",
    desc: "Abyssal navy to sapphire dusk",
    mode: "dark",
    swatch: "linear-gradient(135deg, #0c1829, #1b365d)",
    accentSwatch: "#38bdf8",
    border: "border-sky-500/45",
    defaultReaction: "flame",
    vars: {
      "--chat-bg": "#0e1b2d",
      "--chat-bg-pattern":
        "radial-gradient(rgba(56, 189, 248, 0.08) 1px, transparent 1px), linear-gradient(145deg, #0c1829 0%, #142742 55%, #1b365d 100%)",
      "--chat-bg-size": "16px 16px, 100% 100%",
      "--chat-panel": "#152338",
      "--chat-text": "#f8fafc",
      "--chat-muted": "#94a3b8",
      "--chat-border": "#293d5a",
      "--chat-incoming": "#1e304a",
      "--chat-own": "#1d4ed8",
      "--chat-own-text": "#eff6ff",
      "--chat-accent": "#38bdf8",
      "--chat-send-bg": "#0284c7",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "aurora",
    label: "Aurora Borealis",
    desc: "Nordic pine & glowing teal mist",
    mode: "dark",
    swatch: "linear-gradient(135deg, #06151e, #0d3b38)",
    accentSwatch: "#2dd4bf",
    border: "border-teal-500/45",
    defaultReaction: "star",
    vars: {
      "--chat-bg": "#07151f",
      "--chat-bg-pattern":
        "radial-gradient(circle at 18% 18%, rgba(45, 212, 191, 0.16), transparent 46%), radial-gradient(circle at 82% 78%, rgba(56, 189, 248, 0.14), transparent 50%), linear-gradient(145deg, #06151e 0%, #0a252d 55%, #0d3636 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%, 100% 100%",
      "--chat-panel": "#0d1f2b",
      "--chat-text": "#ecfeff",
      "--chat-muted": "#8fb7c4",
      "--chat-border": "#1d3b4a",
      "--chat-incoming": "#142c3b",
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
    desc: "Velvet plum to electric amethyst",
    mode: "dark",
    swatch: "linear-gradient(135deg, #160b29, #36135e)",
    accentSwatch: "#c084fc",
    border: "border-purple-500/50",
    defaultReaction: "rocket",
    vars: {
      "--chat-bg": "#150b26",
      "--chat-bg-pattern":
        "radial-gradient(circle at 80% 15%, rgba(232, 121, 249, 0.12), transparent 45%), linear-gradient(145deg, #140a24 0%, #22103d 55%, #321557 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#1d1133",
      "--chat-text": "#faf5ff",
      "--chat-muted": "#bca7db",
      "--chat-border": "#38235e",
      "--chat-incoming": "#271745",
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
    desc: "Smoked charcoal to warm bronze",
    mode: "dark",
    swatch: "linear-gradient(135deg, #12100e, #2f2414)",
    accentSwatch: "#f59e0b",
    border: "border-amber-500/50",
    defaultReaction: "trophy",
    vars: {
      "--chat-bg": "#13110e",
      "--chat-bg-pattern":
        "radial-gradient(circle at 75% 20%, rgba(251, 191, 36, 0.12), transparent 48%), linear-gradient(145deg, #12100e 0%, #1e1913 55%, #2b2216 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#1b1814",
      "--chat-text": "#fefce8",
      "--chat-muted": "#b0a79b",
      "--chat-border": "#362e23",
      "--chat-incoming": "#252019",
      "--chat-own": "#92400e",
      "--chat-own-text": "#fef3c7",
      "--chat-accent": "#fbbf24",
      "--chat-send-bg": "#d97706",
      "--chat-send-text": "#ffffff",
    },
  },

  // ── 5 Light Gradient Themes ───────────────────────────────────────────────
  {
    id: "halftone",
    label: "Soft Paper",
    desc: "Warm ivory to linen mist",
    mode: "light",
    swatch: "linear-gradient(135deg, #f8f5ee, #ebe4d5)",
    accentSwatch: "#176b55",
    border: "border-stone-400/55",
    defaultReaction: "thumbsup",
    vars: {
      "--chat-bg": "#f4f1ea",
      "--chat-bg-pattern":
        "radial-gradient(rgba(0, 0, 0, 0.055) 1px, transparent 1px), linear-gradient(145deg, #faf8f2 0%, #f3efe6 55%, #ebe4d6 100%)",
      "--chat-bg-size": "12px 12px, 100% 100%",
      "--chat-panel": "#ffffff",
      "--chat-text": "#17212b",
      "--chat-muted": "#4f5e6c",
      "--chat-border": "#d6d1c6",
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
    label: "Sky Frost",
    desc: "Crisp glacier white to pastel azure",
    mode: "light",
    swatch: "linear-gradient(135deg, #f5f9ff, #dcebff)",
    accentSwatch: "#2563eb",
    border: "border-sky-400/60",
    defaultReaction: "heart",
    vars: {
      "--chat-bg": "#eef5ff",
      "--chat-bg-pattern":
        "radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.14), transparent 45%), linear-gradient(145deg, #f7fbff 0%, #edf4ff 55%, #e0ecff 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#ffffff",
      "--chat-text": "#0f2036",
      "--chat-muted": "#48617d",
      "--chat-border": "#c5d7ea",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#dbeafe",
      "--chat-own-text": "#1e3a8a",
      "--chat-accent": "#2563eb",
      "--chat-send-bg": "#1d4ed8",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "plain",
    label: "Sunset Sand",
    desc: "Creamy peach to golden oat",
    mode: "light",
    swatch: "linear-gradient(135deg, #fff7ed, #f5e2c8)",
    accentSwatch: "#b45309",
    border: "border-amber-300/70",
    defaultReaction: "flame",
    vars: {
      "--chat-bg": "#f8efe4",
      "--chat-bg-pattern":
        "radial-gradient(circle at 20% 80%, rgba(251, 146, 60, 0.12), transparent 50%), linear-gradient(145deg, #fffaf3 0%, #f9efe2 55%, #f3e2ce 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#fffdf9",
      "--chat-text": "#2c2016",
      "--chat-muted": "#6a5746",
      "--chat-border": "#e2d4c1",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#ffedd5",
      "--chat-own-text": "#7c2d12",
      "--chat-accent": "#b45309",
      "--chat-send-bg": "#b45309",
      "--chat-send-text": "#ffffff",
    },
  },
  {
    id: "sakura",
    label: "Sakura Bloom",
    desc: "Blush petal to soft rose mist",
    mode: "light",
    swatch: "linear-gradient(135deg, #fff1f5, #fbd5e5)",
    accentSwatch: "#db2777",
    border: "border-pink-300/70",
    defaultReaction: "heart",
    vars: {
      "--chat-bg": "#fdf0f5",
      "--chat-bg-pattern":
        "radial-gradient(circle at 80% 20%, rgba(244, 114, 182, 0.14), transparent 48%), linear-gradient(145deg, #fff5f8 0%, #fcebf2 55%, #f8dce9 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#ffffff",
      "--chat-text": "#3b1325",
      "--chat-muted": "#77475d",
      "--chat-border": "#f0cada",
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
    label: "Matcha Sage",
    desc: "Oat milk to botanical sage mist",
    mode: "light",
    swatch: "linear-gradient(135deg, #f4f9f1, #d9edd3)",
    accentSwatch: "#15803d",
    border: "border-emerald-300/70",
    defaultReaction: "star",
    vars: {
      "--chat-bg": "#eff6ec",
      "--chat-bg-pattern":
        "radial-gradient(circle at 22% 20%, rgba(52, 211, 153, 0.13), transparent 48%), linear-gradient(145deg, #f7fbf5 0%, #edf5ea 55%, #dfecd9 100%)",
      "--chat-bg-size": "100% 100%, 100% 100%",
      "--chat-panel": "#fbfdf9",
      "--chat-text": "#162a1c",
      "--chat-muted": "#496552",
      "--chat-border": "#cddfcc",
      "--chat-incoming": "#ffffff",
      "--chat-own": "#dcfce7",
      "--chat-own-text": "#14532d",
      "--chat-accent": "#15803d",
      "--chat-send-bg": "#166534",
      "--chat-send-text": "#ffffff",
    },
  },
];

export function resolveChatThemePreset(themeId: string): ChatThemePreset {
  return CHAT_THEME_PRESETS.find((t) => t.id === themeId) || CHAT_THEME_PRESETS[0];
}

export function resolveChatThemeStyle(themeId: string): {
  preset: ChatThemePreset;
  style: CSSProperties;
  isLight: boolean;
} {
  const preset = resolveChatThemePreset(themeId);
  return {
    preset,
    style: preset.vars as CSSProperties,
    isLight: preset.mode === "light",
  };
}
