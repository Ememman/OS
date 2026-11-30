import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

export interface DockTooltipData {
  id: string;
  label: string;
  sub?: string;
  color?: string;
  status?: "active" | "running" | "minimized";
  rect: DOMRect;
}

interface DockTooltipProps {
  tooltip: DockTooltipData | null;
  placement?: "top" | "left" | "right";
}

export default function DockTooltip({ tooltip, placement = "top" }: DockTooltipProps) {
  if (typeof document === "undefined") return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;

  let left = 0;
  let top = 0;
  let transform = "translate(-50%, -100%)";

  if (tooltip) {
    const { rect } = tooltip;
    if (placement === "top") {
      const centerX = rect.left + rect.width / 2;
      left = Math.max(72, Math.min(centerX, vw - 72));
      top = Math.max(12, rect.top - 12);
      transform = "translate(-50%, -100%)";
    } else if (placement === "right") {
      left = rect.right + 12;
      top = Math.max(24, Math.min(rect.top + rect.height / 2, vh - 24));
      transform = "translate(0, -50%)";
    } else {
      left = rect.left - 12;
      top = Math.max(24, Math.min(rect.top + rect.height / 2, vh - 24));
      transform = "translate(-100%, -50%)";
    }
  }

  return createPortal(
    <AnimatePresence>
      {tooltip && (
        <div
          key="dock-tooltip-anchor"
          style={{
            position: "fixed",
            left,
            top,
            transform,
            zIndex: 9995,
            pointerEvents: "none",
          }}
        >
          <motion.div
            key={tooltip.id}
            initial={{
              opacity: 0,
              scale: 0.88,
              y: placement === "top" ? 6 : 0,
              x: placement === "right" ? -6 : placement === "left" ? 6 : 0,
            }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={{
              opacity: 0,
              scale: 0.9,
              y: placement === "top" ? 4 : 0,
              x: placement === "right" ? -4 : placement === "left" ? 4 : 0,
            }}
            transition={{ type: "spring", stiffness: 520, damping: 30, mass: 0.6 }}
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#eceef2]/98 text-[#11141a] shadow-[0_10px_28px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.2)] border border-white/80 whitespace-nowrap select-none backdrop-blur-md"
          >
            {tooltip.status && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  tooltip.status === "active"
                    ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]"
                    : tooltip.status === "running"
                      ? "bg-sky-500"
                      : "bg-amber-500"
                }`}
              />
            )}
            <span className="text-[12px] font-semibold tracking-tight leading-none">
              {tooltip.label}
            </span>
            {tooltip.sub && (
              <span className="text-[10px] font-mono font-medium text-[#11141a]/55 bg-black/[0.06] px-1.5 py-0.5 rounded-full leading-none">
                {tooltip.sub}
              </span>
            )}

            {/* Speech-bubble pointer caret */}
            {placement === "top" && (
              <span
                aria-hidden="true"
                className="absolute -bottom-[5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-[#eceef2]/98 shadow-[2px_2px_4px_rgba(0,0,0,0.12)]"
              />
            )}
            {placement === "right" && (
              <span
                aria-hidden="true"
                className="absolute top-1/2 -left-[5px] -translate-y-1/2 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-[#eceef2]/98"
              />
            )}
            {placement === "left" && (
              <span
                aria-hidden="true"
                className="absolute top-1/2 -right-[5px] -translate-y-1/2 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-[#eceef2]/98"
              />
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
