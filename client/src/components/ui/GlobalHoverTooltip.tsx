import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

interface ActiveTooltip {
  target: HTMLElement;
  label: string;
  shortcut?: string;
  rect: DOMRect;
  placement: "top" | "bottom";
}

const SHORTCUT_SUFFIX_RE = /\s*\(([^()]{1,18})\)\s*$/;
const SHORTCUT_HINT_RE = /^(⌘|⌥|⌃|⇧|Ctrl|Alt|Win|Shift|Esc|Enter|Tab|F\d{1,2}|[+\-−]|[A-Z0-9]{1,2}|.*(\+|\/).*)$/i;

function splitLabelAndShortcut(raw: string): { label: string; shortcut?: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(SHORTCUT_SUFFIX_RE);
  if (match && SHORTCUT_HINT_RE.test(match[1].trim())) {
    const label = trimmed.slice(0, match.index).trim();
    if (label.length >= 2) {
      return { label, shortcut: match[1].trim() };
    }
  }
  return { label: trimmed };
}

function findTooltipElement(start: EventTarget | null): HTMLElement | null {
  let el = start instanceof HTMLElement ? start : null;
  while (el && el !== document.body) {
    if (el.tagName === "IFRAME" || el.dataset.noTooltip === "true") {
      return null;
    }
    const nativeTitle = el.getAttribute("title");
    if (nativeTitle && nativeTitle.trim()) {
      // Suppress native browser white tooltip box while preserving accessibility
      el.dataset.tooltip = nativeTitle.trim();
      el.removeAttribute("title");
      if (!el.getAttribute("aria-label")) {
        el.setAttribute("aria-label", nativeTitle.trim());
      }
      return el;
    }
    if (el.dataset.tooltip && el.dataset.tooltip.trim()) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

export default function GlobalHoverTooltip() {
  const [active, setActive] = useState<ActiveTooltip | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const activeTargetRef = useRef<HTMLElement | null>(null);
  const isShowingRef = useRef(false);
  const showTimerRef = useRef<number | null>(null);
  const [pillWidth, setPillWidth] = useState(120);

  useEffect(() => {
    // Skip on coarse-pointer (touch-only) devices
    if (typeof window === "undefined") return;
    const isTouchPrimary = window.matchMedia?.("(pointer: coarse)").matches;
    if (isTouchPrimary) return;

    const clearTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const dismiss = () => {
      clearTimer();
      activeTargetRef.current = null;
      isShowingRef.current = false;
      setActive(null);
    };

    const handleMouseOver = (e: MouseEvent) => {
      // Do not show while dragging or holding a mouse button
      if (e.buttons !== 0) {
        dismiss();
        return;
      }
      const el = findTooltipElement(e.target);
      if (!el) {
        if (activeTargetRef.current) dismiss();
        return;
      }
      if (el === activeTargetRef.current) return;

      const rect = el.getBoundingClientRect();
      // Ignore invisible auto-hide edge sensor strips
      if (rect.width <= 6 || rect.height <= 6) {
        dismiss();
        return;
      }

      const rawText = el.dataset.tooltip || "";
      if (!rawText) {
        dismiss();
        return;
      }

      clearTimer();
      activeTargetRef.current = el;

      const { label, shortcut } = splitLabelAndShortcut(rawText);
      const placement: "top" | "bottom" = rect.top < 62 ? "bottom" : "top";

      // Short hover delay when opening fresh; instant switch when gliding across buttons
      const delay = isShowingRef.current ? 20 : 120;
      showTimerRef.current = window.setTimeout(() => {
        if (activeTargetRef.current !== el || !document.contains(el)) return;
        const freshRect = el.getBoundingClientRect();
        if (freshRect.width <= 6 || freshRect.height <= 6) return;
        isShowingRef.current = true;
        setActive({
          target: el,
          label,
          shortcut,
          rect: freshRect,
          placement: freshRect.top < 62 ? "bottom" : placement,
        });
      }, delay);
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!activeTargetRef.current) return;
      const related = e.relatedTarget as Node | null;
      if (related && activeTargetRef.current.contains(related)) return;
      const nextEl = findTooltipElement(related);
      if (nextEl === activeTargetRef.current) return;
      dismiss();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };

    document.addEventListener("mouseover", handleMouseOver, true);
    document.addEventListener("mouseout", handleMouseOut, true);
    document.addEventListener("mousedown", dismiss, true);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("dragstart", dismiss, true);
    document.addEventListener("wheel", dismiss, { passive: true, capture: true });
    document.addEventListener("scroll", dismiss, { passive: true, capture: true });
    window.addEventListener("blur", dismiss);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimer();
      document.removeEventListener("mouseover", handleMouseOver, true);
      document.removeEventListener("mouseout", handleMouseOut, true);
      document.removeEventListener("mousedown", dismiss, true);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("dragstart", dismiss, true);
      document.removeEventListener("wheel", dismiss, true);
      document.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("keydown", handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (pillRef.current) {
      const w = pillRef.current.offsetWidth;
      if (w > 0 && w !== pillWidth) setPillWidth(w);
    }
  }, [active, pillWidth]);

  if (typeof document === "undefined") return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  let pillLeft = 0;
  let pillTop = 0;
  let arrowLeft = 60;

  if (active) {
    const { rect, placement } = active;
    const centerX = rect.left + rect.width / 2;
    const halfW = pillWidth / 2;
    const clampedCenter = Math.max(halfW + 10, Math.min(centerX, vw - halfW - 10));
    pillLeft = clampedCenter - halfW;
    pillTop = placement === "bottom" ? rect.bottom + 10 : rect.top - 10;
    arrowLeft = Math.max(14, Math.min(centerX - pillLeft, pillWidth - 14));
  }

  return createPortal(
    <AnimatePresence>
      {active && (
        <div
          key="global-hover-tooltip-anchor"
          style={{
            position: "fixed",
            left: pillLeft,
            top: pillTop,
            transform: active.placement === "bottom" ? "translateY(0)" : "translateY(-100%)",
            zIndex: 9995,
            pointerEvents: "none",
          }}
        >
          <motion.div
            ref={pillRef}
            key={`${active.label}-${active.shortcut || ""}`}
            initial={{
              opacity: 0,
              scale: 0.9,
              y: active.placement === "bottom" ? -5 : 5,
            }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{
              opacity: 0,
              scale: 0.92,
              y: active.placement === "bottom" ? -3 : 3,
            }}
            transition={{ type: "spring", stiffness: 520, damping: 30, mass: 0.55 }}
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#eceef2]/98 text-[#11141a] shadow-[0_10px_28px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.2)] border border-white/80 max-w-[280px] select-none backdrop-blur-md"
          >
            <span className="text-[11.5px] font-semibold tracking-tight leading-snug truncate">
              {active.label}
            </span>
            {active.shortcut && (
              <span className="text-[10px] font-mono font-medium text-[#11141a]/60 bg-black/[0.07] px-1.5 py-0.5 rounded-full leading-none shrink-0">
                {active.shortcut}
              </span>
            )}

            {/* Dynamic pointer caret aligned directly with the hovered control */}
            <span
              aria-hidden="true"
              style={{ left: arrowLeft }}
              className={`absolute -translate-x-1/2 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-[#eceef2]/98 ${
                active.placement === "bottom"
                  ? "-top-[5px] shadow-[-1px_-1px_2px_rgba(0,0,0,0.08)]"
                  : "-bottom-[5px] shadow-[2px_2px_4px_rgba(0,0,0,0.12)]"
              }`}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
