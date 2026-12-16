export type CursorStyle = "prism" | "code" | "diamond" | "ring" | "system";

export interface CursorStyleMeta {
  id: CursorStyle;
  label: string;
  desc: string;
}

export const CURSOR_STYLES: CursorStyleMeta[] = [
  { id: "prism", label: "Prism", desc: "Minimal outlined geometric pointer" },
  { id: "code", label: "Code Mark", desc: "Delicate <·> developer reticle" },
  { id: "diamond", label: "Diamond Nib", desc: "Fine geometric stylus diamond" },
  { id: "ring", label: "Gravity Ring", desc: "Precision hollow ring & dot" },
  { id: "system", label: "Native OS", desc: "Default browser cursor" },
];

function svgToCursorUrl(svg: string, hotX: number, hotY: number): string {
  const compact = svg.replace(/\s+/g, " ").trim();
  return `url("data:image/svg+xml,${encodeURIComponent(compact)}") ${hotX} ${hotY}`;
}

function normalizeHex(hex?: string): string {
  if (!hex || !/^#[0-9a-fA-F]{3,8}$/.test(hex.trim())) return "#3b82f6";
  return hex.trim();
}

function buildCursorSvgs(style: Exclude<CursorStyle, "system">, accentHex: string) {
  const accent = normalizeHex(accentHex);

  if (style === "code") {
    const defaultSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M10 9.5 L5.5 14 L10 18.5 M18 9.5 L22.5 14 L18 18.5" stroke="#090d16" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="14" cy="14" r="2.7" fill="#090d16"/>
        <path d="M10 9.5 L5.5 14 L10 18.5 M18 9.5 L22.5 14 L18 18.5" stroke="#f8fafc" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="14" cy="14" r="1.55" fill="${accent}"/>
      </svg>`;
    const pointerSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M10.5 9 L6 14 L10.5 19 M17.5 9 L22 14 L17.5 19" stroke="#090d16" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="14" cy="14" r="3.4" fill="#090d16"/>
        <path d="M10.5 9 L6 14 L10.5 19 M17.5 9 L22 14 L17.5 19" stroke="${accent}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="14" cy="14" r="2.1" fill="#ffffff"/>
      </svg>`;
    return {
      defaultCursor: svgToCursorUrl(defaultSvg, 14, 14),
      pointerCursor: svgToCursorUrl(pointerSvg, 14, 14),
    };
  }

  if (style === "diamond") {
    const defaultSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M14 5 L22.5 14 L14 23 L5.5 14 Z" stroke="#090d16" stroke-width="3.4" stroke-linejoin="round"/>
        <path d="M14 5 L22.5 14 L14 23 L5.5 14 Z" fill="rgba(9,13,22,0.45)" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="14" cy="14" r="1.75" fill="${accent}"/>
      </svg>`;
    const pointerSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M14 4.5 L23 14 L14 23.5 L5 14 Z" stroke="#090d16" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M14 4.5 L23 14 L14 23.5 L5 14 Z" fill="${accent}" fill-opacity="0.28" stroke="${accent}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M14 10.5 L17.5 14 L14 17.5 L10.5 14 Z" fill="#ffffff"/>
      </svg>`;
    return {
      defaultCursor: svgToCursorUrl(defaultSvg, 14, 14),
      pointerCursor: svgToCursorUrl(pointerSvg, 14, 14),
    };
  }

  if (style === "ring") {
    const defaultSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <circle cx="14" cy="14" r="8.5" stroke="#090d16" stroke-width="3.4"/>
        <circle cx="14" cy="14" r="8.5" stroke="#f8fafc" stroke-width="1.6"/>
        <circle cx="14" cy="14" r="2.7" fill="#090d16"/>
        <circle cx="14" cy="14" r="1.6" fill="${accent}"/>
      </svg>`;
    const pointerSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <circle cx="14" cy="14" r="9" stroke="#090d16" stroke-width="3.6"/>
        <circle cx="14" cy="14" r="9" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="1.85"/>
        <circle cx="14" cy="14" r="2.3" fill="#ffffff"/>
      </svg>`;
    return {
      defaultCursor: svgToCursorUrl(defaultSvg, 14, 14),
      pointerCursor: svgToCursorUrl(pointerSvg, 14, 14),
    };
  }

  const defaultSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M4.5 3.5 L21.5 12.2 L13.8 14.4 L10.8 22.2 Z" stroke="#090d16" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M4.5 3.5 L21.5 12.2 L13.8 14.4 L10.8 22.2 Z" fill="rgba(12,17,29,0.88)" stroke="#f8fafc" stroke-width="1.55" stroke-linejoin="round"/>
      <circle cx="11.3" cy="11.6" r="1.45" fill="${accent}"/>
    </svg>`;
  const pointerSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M4.5 3.5 L22 12.4 L14.1 14.7 L11 22.6 Z" stroke="#090d16" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M4.5 3.5 L22 12.4 L14.1 14.7 L11 22.6 Z" fill="${accent}" stroke="#ffffff" stroke-width="1.65" stroke-linejoin="round"/>
      <circle cx="11.5" cy="11.8" r="1.5" fill="#ffffff"/>
    </svg>`;
  return {
    defaultCursor: svgToCursorUrl(defaultSvg, 4, 3),
    pointerCursor: svgToCursorUrl(pointerSvg, 4, 3),
  };
}

export function applyCustomCursorToDoc(style: CursorStyle, accentHex: string): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.cursor = style;

  if (style === "system") {
    root.style.removeProperty("--os-cursor-default");
    root.style.removeProperty("--os-cursor-pointer");
    return;
  }

  const { defaultCursor, pointerCursor } = buildCursorSvgs(style, accentHex);
  root.style.setProperty("--os-cursor-default", defaultCursor);
  root.style.setProperty("--os-cursor-pointer", pointerCursor);
}
