export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface HarmonizedPalette {
  raw: string;
  rgb: string;
  hex: string;
  hsl: HSL;
  contrastText: "#ffffff" | "#0b0f19";
  hoverRgb: string;
  activeRgb: string;
  subtle: string;
  border: string;
  glow: string;
  gradient: string;
  wcagContrast: string;
  mode: "dark" | "night" | "light";
}

export function parseColor(input: string): RGB {
  const trimmed = input.trim();

  const spaceParts = trimmed.split(/\s+/).map(Number);
  if (spaceParts.length === 3 && spaceParts.every((n) => !isNaN(n) && n >= 0 && n <= 255)) {
    return { r: spaceParts[0], g: spaceParts[1], b: spaceParts[2] };
  }

  let cleanHex = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (cleanHex.length === 3) {
    cleanHex = cleanHex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleanHex)) {
    return {
      r: parseInt(cleanHex.slice(0, 2), 16),
      g: parseInt(cleanHex.slice(2, 4), 16),
      b: parseInt(cleanHex.slice(4, 6), 16),
    };
  }

  const rgbMatch = trimmed.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    return {
      r: parseInt(rgbMatch[1], 10),
      g: parseInt(rgbMatch[2], 10),
      b: parseInt(rgbMatch[3], 10),
    };
  }

  return { r: 59, g: 130, b: 246 };
}

export function rgbToHsl(rgb: RGB): HSL {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / delta + 2) * 60;
        break;
      case b:
        h = ((r - g) / delta + 4) * 60;
        break;
    }
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(hsl: HSL): RGB {
  const h = (hsl.h % 360) / 360;
  const s = Math.max(0, Math.min(100, hsl.s)) / 100;
  const l = Math.max(0, Math.min(100, hsl.l)) / 100;

  if (s === 0) {
    const val = Math.round(l * 255);
    return { r: val, g: val, b: val };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tAdj = t;
    if (tAdj < 0) tAdj += 1;
    if (tAdj > 1) tAdj -= 1;
    if (tAdj < 1 / 6) return p + (q - p) * 6 * tAdj;
    if (tAdj < 1 / 2) return q;
    if (tAdj < 2 / 3) return p + (q - p) * (2 / 3 - tAdj) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  };
}

export function rgbToHex(rgb: RGB): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function getRelativeLuminance(rgb: RGB): number {
  const [rs, gs, bs] = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function getContrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function harmonizeAccentColor(
  rawInput: string,
  modeOrNight: boolean | "dark" | "night" | "light" = "dark"
): HarmonizedPalette {
  const mode: "dark" | "night" | "light" =
    typeof modeOrNight === "boolean"
      ? modeOrNight
        ? "night"
        : "dark"
      : modeOrNight;

  const rawRgb = parseColor(rawInput);
  const hsl = rgbToHsl(rawRgb);

  let targetS = hsl.s;
  if (targetS > 86) {
    targetS = 84;
  } else if (targetS < 45 && hsl.l < 90 && hsl.l > 10) {
    targetS = 58;
  }

  let targetL = hsl.l;
  const isHighLuminanceHue = hsl.h >= 45 && hsl.h <= 190;
  const isBlueOrViolet = hsl.h >= 210 && hsl.h <= 275;

  if (mode === "night") {
    if (isHighLuminanceHue) {
      targetL = Math.max(50, Math.min(60, targetL));
    } else if (isBlueOrViolet) {
      targetL = Math.max(60, Math.min(68, targetL));
    } else {
      targetL = Math.max(54, Math.min(66, targetL));
    }
  } else if (mode === "light") {
    if (isHighLuminanceHue) {
      targetL = Math.max(34, Math.min(44, targetL));
    } else if (isBlueOrViolet) {
      targetL = Math.max(45, Math.min(52, targetL));
    } else {
      targetL = Math.max(38, Math.min(48, targetL));
    }
  } else {
    if (isHighLuminanceHue) {
      targetL = Math.max(48, Math.min(58, targetL));
    } else if (isBlueOrViolet) {
      targetL = Math.max(58, Math.min(66, targetL));
    } else {
      targetL = Math.max(52, Math.min(64, targetL));
    }
  }

  const harmonizedHsl: HSL = {
    h: hsl.h,
    s: targetS,
    l: targetL,
  };

  const harmonizedRgb = hslToRgb(harmonizedHsl);
  const hex = rgbToHex(harmonizedRgb);
  const rgbString = `${harmonizedRgb.r} ${harmonizedRgb.g} ${harmonizedRgb.b}`;

  const lum = getRelativeLuminance(harmonizedRgb);
  const whiteLum = 1.0;
  const darkLum = getRelativeLuminance({ r: 11, g: 15, b: 25 });

  const whiteContrast = getContrastRatio(whiteLum, lum);
  const darkContrast = getContrastRatio(lum, darkLum);

  const contrastText: "#ffffff" | "#0b0f19" =
    darkContrast > whiteContrast ? "#0b0f19" : "#ffffff";
  const activeRatio = Math.max(whiteContrast, darkContrast);

  const hoverHsl: HSL = {
    h: harmonizedHsl.h,
    s: Math.min(95, harmonizedHsl.s + 4),
    l: mode === "light"
      ? Math.max(30, harmonizedHsl.l - 6)
      : Math.min(78, harmonizedHsl.l + 8),
  };
  const hoverRgbObj = hslToRgb(hoverHsl);
  const hoverRgb = `${hoverRgbObj.r} ${hoverRgbObj.g} ${hoverRgbObj.b}`;

  const activeHsl: HSL = {
    h: harmonizedHsl.h,
    s: Math.min(100, harmonizedHsl.s + 6),
    l: mode === "light"
      ? Math.min(65, harmonizedHsl.l + 8)
      : Math.max(42, harmonizedHsl.l - 8),
  };
  const activeRgbObj = hslToRgb(activeHsl);
  const activeRgb = `${activeRgbObj.r} ${activeRgbObj.g} ${activeRgbObj.b}`;

  const gradientHsl: HSL = {
    h: (harmonizedHsl.h + 20) % 360,
    s: harmonizedHsl.s,
    l: harmonizedHsl.l,
  };
  const gradientRgbObj = hslToRgb(gradientHsl);

  return {
    raw: rawInput,
    rgb: rgbString,
    hex,
    hsl: harmonizedHsl,
    contrastText,
    hoverRgb,
    activeRgb,
    subtle: `rgba(${rgbString.split(" ").join(", ")}, 0.16)`,
    border: `rgba(${rgbString.split(" ").join(", ")}, 0.36)`,
    glow: `0 0 24px rgba(${rgbString.split(" ").join(", ")}, 0.42)`,
    gradient: `linear-gradient(135deg, rgb(${rgbString.split(" ").join(", ")}), rgb(${gradientRgbObj.r}, ${gradientRgbObj.g}, ${gradientRgbObj.b}))`,
    wcagContrast: `${activeRatio.toFixed(1)}:1`,
    mode,
  };
}

export function applyHarmonizedPaletteToDoc(
  palette: HarmonizedPalette,
  modeOrNight: boolean | "dark" | "night" | "light" = "dark"
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const mode: "dark" | "night" | "light" =
    typeof modeOrNight === "boolean"
      ? modeOrNight
        ? "night"
        : "dark"
      : modeOrNight;

  root.style.setProperty("--accent", palette.rgb);
  root.style.setProperty("--accent-hex", palette.hex);
  root.style.setProperty("--accent-hover", palette.hoverRgb);
  root.style.setProperty("--accent-active", palette.activeRgb);
  root.style.setProperty("--accent-contrast", palette.contrastText);
  root.style.setProperty("--accent-subtle", palette.subtle);
  root.style.setProperty("--accent-border", palette.border);
  root.style.setProperty("--accent-glow", palette.glow);
  root.style.setProperty("--accent-gradient", palette.gradient);

  root.setAttribute("data-theme", mode);
  root.classList.remove("dark-theme", "night-theme", "light-theme");
  root.classList.add(`${mode}-theme`);

  if (mode === "night") {
    root.style.setProperty("--glass", "5 7 12");
    root.style.setProperty("--surface-border", "rgba(255, 255, 255, 0.08)");
    root.style.setProperty("--surface-shadow", "0 24px 80px rgba(0, 0, 0, 0.85)");
    root.style.setProperty("--theme-bg", "#020408");
    root.style.setProperty("--theme-text", "#e2e8f0");
  } else if (mode === "light") {
    root.style.setProperty("--glass", "248 250 252");
    root.style.setProperty("--surface-border", "rgba(0, 0, 0, 0.12)");
    root.style.setProperty("--surface-shadow", "0 20px 50px rgba(0, 0, 0, 0.18)");
    root.style.setProperty("--theme-bg", "#f1f5f9");
    root.style.setProperty("--theme-text", "#0f172a");
  } else {
    root.style.setProperty("--glass", "15 22 36");
    root.style.setProperty("--surface-border", "rgba(255, 255, 255, 0.13)");
    root.style.setProperty("--surface-shadow", "0 20px 60px rgba(0, 0, 0, 0.48)");
    root.style.setProperty("--theme-bg", "#080c16");
    root.style.setProperty("--theme-text", "#f0f4fc");
  }
}
