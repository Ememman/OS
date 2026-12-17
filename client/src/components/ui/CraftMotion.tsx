import React, { useId, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { useOS } from "../../store/useOS";
import { GIconClose, GIconHeart, GIconPlus, GIconSearch, GIconChevronRight } from "../icons/GravityIcons";

/* 1. 3D Tilt */
export function Tilt3DCard({
  children,
  className = "",
  maxTilt = 7,
  glare = true,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
  onClick?: () => void;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  const cardRef = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0.5);
  const rawY = useMotionValue(0.5);

  const springX = useSpring(rawX, { stiffness: 280, damping: 24, mass: 0.5 });
  const springY = useSpring(rawY, { stiffness: 280, damping: 24, mass: 0.5 });

  const rotateX = useTransform(springY, [0, 1], [maxTilt, -maxTilt]);
  const rotateY = useTransform(springX, [0, 1], [-maxTilt, maxTilt]);
  const glareX = useTransform(springX, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(springY, [0, 1], ["0%", "100%"]);
  const glareBg = useMotionTemplate`radial-gradient(260px circle at ${glareX} ${glareY}, rgba(255,255,255,0.13), transparent 70%)`;

  const [hovering, setHovering] = useState(false);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    rawX.set(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
    rawY.set(Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)));
  };

  const handleLeave = () => {
    setHovering(false);
    rawX.set(0.5);
    rawY.set(0.5);
  };

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseEnter={() => setHovering(true)}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        onClick={onClick}
        style={
          reduceMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: "preserve-3d",
              }
        }
        className={`relative h-full will-change-transform ${className}`}
      >
        {children}
        {glare && !reduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            animate={{ opacity: hovering ? 1 : 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] z-20"
          />
        )}
      </motion.div>
    </div>
  );
}

/* 2. Number Pop-In */
export function NumberPopIn({
  value,
  className = "",
}: {
  value: number | string;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  const chars = String(value).split("");

  if (reduceMotion) {
    return <span className={`inline-flex tabular-nums ${className}`}>{value}</span>;
  }

  return (
    <span className={`inline-flex items-baseline overflow-hidden tabular-nums leading-none ${className}`}>
      {chars.map((ch, idx) => (
        <span key={idx} className="relative inline-block overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${idx}-${ch}`}
              initial={{ y: "65%", opacity: 0, scale: 0.72, filter: "blur(3px)" }}
              animate={{ y: "0%", opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ y: "-65%", opacity: 0, scale: 0.72, filter: "blur(3px)" }}
              transition={{ type: "spring", stiffness: 520, damping: 28, mass: 0.55 }}
              className="inline-block"
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/* 3. Text State Swaps */
export function TextStateSwap({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);

  if (reduceMotion) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={`relative inline-flex overflow-hidden align-middle ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          initial={{ y: 12, opacity: 0, filter: "blur(4px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -12, opacity: 0, filter: "blur(4px)" }}
          transition={{ type: "spring", stiffness: 460, damping: 28 }}
          className="inline-block whitespace-nowrap"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* 4. Confetti Burst */
const CONFETTI_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#f43f5e", "#a855f7", "#38bdf8"];

export function ConfettiBurst({
  triggerKey,
  count = 18,
  spread = 78,
}: {
  triggerKey: number;
  count?: number;
  spread?: number;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  if (!triggerKey || reduceMotion) return null;

  const pieces = Array.from({ length: count }).map((_, i) => {
    const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.14;
    const dist = spread * (0.55 + ((i * 37) % 45) / 100);
    return {
      id: `${triggerKey}-${i}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 14,
      rotate: ((i * 73) % 360) - 180,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      isCircle: i % 3 === 0,
    };
  });

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-40"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.x,
            y: [0, p.y, p.y + 26],
            scale: [0, 1.15, 0.8, 0],
            opacity: [1, 1, 0.85, 0],
            rotate: p.rotate,
          }}
          transition={{ duration: 0.78, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: p.color }}
          className={`absolute block ${
            p.isCircle ? "w-1.5 h-1.5 rounded-full" : "w-2 h-1 rounded-[2px]"
          }`}
        />
      ))}
    </div>
  );
}

/* 5. Gooey Plus Reveal */
export interface GooeyActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  colorClass?: string;
}

export function GooeyPlusMenu({
  actions,
  direction = "up",
  className = "",
}: {
  actions: GooeyActionItem[];
  direction?: "up" | "left";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rawId = useId().replace(/:/g, "");
  const filterId = `gooey-${rawId}`;
  const reduceMotion = useOS((s) => s.reduceMotion);

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <svg aria-hidden="true" className="absolute w-0 h-0 overflow-hidden">
        <defs>
          <filter id={filterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        className="relative flex items-center justify-center"
        style={!reduceMotion ? { filter: `url(#${filterId})` } : undefined}
      >
        {actions.map((action, idx) => {
          const offset = (idx + 1) * 44;
          const x = direction === "left" ? (open ? -offset : 0) : 0;
          const y = direction === "up" ? (open ? -offset : 0) : 0;
          return (
            <motion.button
              key={action.id}
              type="button"
              initial={false}
              animate={{
                x,
                y,
                scale: open ? 1 : 0.35,
                opacity: open ? 1 : 0,
              }}
              transition={{
                type: "spring",
                stiffness: 380,
                damping: 22,
                delay: open ? idx * 0.035 : 0,
              }}
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
              style={{ pointerEvents: open ? "auto" : "none" }}
              title={action.label}
              aria-label={action.label}
              className={`absolute w-9 h-9 rounded-full flex items-center justify-center shadow-lg cursor-pointer ${
                action.colorClass || "bg-accent text-white"
              }`}
            >
              {action.icon}
            </motion.button>
          );
        })}

        <motion.button
          type="button"
          onClick={() => setOpen((v) => !v)}
          animate={{ rotate: open ? 45 : 0 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 460, damping: 24 }}
          aria-expanded={open}
          aria-label={open ? "Close quick actions" : "Open quick actions"}
          title={open ? "Close quick actions" : "Quick actions"}
          className="relative z-10 w-10 h-10 rounded-full bg-accent text-white shadow-lg shadow-accent/35 flex items-center justify-center cursor-pointer"
        >
          <GIconPlus size={16} />
        </motion.button>
      </div>
    </div>
  );
}

/* 6. Icon Swap */
export function IconSwap({
  iconKey,
  children,
  className = "",
}: {
  iconKey: string | boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);

  if (reduceMotion) {
    return <span className={`inline-flex items-center justify-center ${className}`}>{children}</span>;
  }

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={String(iconKey)}
          initial={{ scale: 0.5, rotate: -45, opacity: 0, filter: "blur(3px)" }}
          animate={{ scale: 1, rotate: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ scale: 0.5, rotate: 45, opacity: 0, filter: "blur(3px)" }}
          transition={{ type: "spring", stiffness: 520, damping: 26 }}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* 7. Success Check (Self-Drawing SVG Checkmark) */
export function SuccessCheck({
  size = 24,
  className = "",
  strokeWidth = 2.4,
}: {
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
    >
      <motion.circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.75}
        strokeOpacity="0.35"
        initial={reduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      />
      <motion.path
        d="M7.5 12.4 L10.6 15.5 L16.8 9"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.36, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      />
    </motion.svg>
  );
}

/* 8. Avatar Group Hover */
export interface CraftAvatarItem {
  id: string;
  name: string;
  color: string;
  badge?: string;
  avatarUrl?: string;
}

export function AvatarGroupHover({
  items,
  maxVisible = 4,
  onClick,
  className = "",
}: {
  items: CraftAvatarItem[];
  maxVisible?: number;
  onClick?: () => void;
  className?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [groupHovered, setGroupHovered] = useState(false);
  const visible = items.slice(0, maxVisible);
  const extra = Math.max(0, items.length - visible.length);

  if (visible.length === 0) return null;

  return (
    <div
      onMouseEnter={() => setGroupHovered(true)}
      onMouseLeave={() => {
        setGroupHovered(false);
        setHoveredIdx(null);
      }}
      onClick={onClick}
      className={`inline-flex items-center cursor-pointer select-none ${className}`}
    >
      {visible.map((u, idx) => {
        const isHovered = hoveredIdx === idx;
        return (
          <motion.div
            key={u.id}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            animate={{
              marginLeft: idx === 0 ? 0 : groupHovered ? -2 : -8,
              y: isHovered ? -4 : 0,
              scale: isHovered ? 1.18 : 1,
            }}
            transition={{ type: "spring", stiffness: 460, damping: 24 }}
            style={{ zIndex: isHovered ? 30 : visible.length - idx }}
            className="relative"
            title={u.badge ? `${u.name} (${u.badge})` : u.name}
          >
            <div
              className="w-6 h-6 rounded-full border-2 border-[#0e1320] flex items-center justify-center text-[9px] font-bold text-white shadow-md overflow-hidden"
              style={{ background: u.color }}
            >
              {u.avatarUrl ? (
                <img src={u.avatarUrl} alt={u.name} className="w-full h-full object-cover" />
              ) : (
                (u.name?.[0] || "?").toUpperCase()
              )}
            </div>
            <AnimatePresence>
              {isHovered && (
                <motion.span
                  initial={{ opacity: 0, y: 4, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.9 }}
                  transition={{ duration: 0.14 }}
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-1.5 px-2 py-0.5 rounded-full bg-[#0b101c] border border-white/15 text-[10px] font-medium text-white whitespace-nowrap shadow-xl z-40"
                >
                  {u.name}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
      {extra > 0 && (
        <motion.span
          animate={{ marginLeft: groupHovered ? 2 : -6 }}
          transition={{ type: "spring", stiffness: 460, damping: 24 }}
          className="w-6 h-6 rounded-full border-2 border-[#0e1320] bg-white/15 text-[9px] font-mono font-semibold text-white/85 flex items-center justify-center shrink-0"
        >
          +{extra}
        </motion.span>
      )}
    </div>
  );
}

/* 9. Card Stack Hover */
export interface CardStackItem {
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  tag?: string;
  onClick?: () => void;
}

export function CardStackHover({
  items,
  className = "",
}: {
  items: CardStackItem[];
  className?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useOS((s) => s.reduceMotion);
  const stack = items.slice(0, 3);
  if (stack.length === 0) return null;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative h-28 w-full flex items-center justify-center select-none ${className}`}
    >
      {stack.map((item, idx) => {
        const mid = (stack.length - 1) / 2;
        const delta = idx - mid;
        const restRotate = delta * 5;
        const restX = delta * 14;
        const restY = Math.abs(delta) * 4;
        const hoverRotate = delta * 11;
        const hoverX = delta * 96;
        const hoverY = Math.abs(delta) * 6 - 4;

        return (
          <motion.button
            key={item.id}
            type="button"
            onClick={item.onClick}
            animate={
              reduceMotion
                ? { x: delta * 76, y: 0, rotate: 0 }
                : hovered
                ? { x: hoverX, y: hoverY, rotate: hoverRotate, scale: 1.03 }
                : { x: restX, y: restY, rotate: restRotate, scale: 1 }
            }
            whileHover={{ y: hoverY - 8, scale: 1.07, zIndex: 30 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            style={{ zIndex: idx + 1 }}
            className="absolute w-40 sm:w-44 h-24 rounded-xl border border-white/15 bg-[#101624]/95 shadow-xl overflow-hidden text-left cursor-pointer group"
          >
            {item.image && (
              <img
                src={item.image}
                alt={item.title}
                className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-65 transition-opacity"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="relative z-10 h-full p-2.5 flex flex-col justify-between">
              {item.tag && (
                <span className="self-start px-1.5 py-0.5 rounded bg-accent/25 border border-accent/40 text-[9px] font-mono text-white/95 uppercase">
                  {item.tag}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white truncate">{item.title}</div>
                {item.subtitle && (
                  <div className="text-[9px] text-white/60 truncate">{item.subtitle}</div>
                )}
              </div>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}

/* 10. Error State Shake */
export function ErrorShake({
  shakeKey,
  children,
  className = "",
}: {
  shakeKey: number;
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  return (
    <motion.div
      key={shakeKey}
      animate={
        !reduceMotion && shakeKey > 0
          ? { x: [0, -7, 7, -5, 5, -2, 0] }
          : { x: 0 }
      }
      transition={{ duration: 0.42, ease: "easeInOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* 11. Input Clear with Dissolve */
export function DissolveClearInput({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
  inputClassName = "",
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}) {
  const [dissolvingText, setDissolvingText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    if (!value) return;
    setDissolvingText(value);
    onChange("");
    inputRef.current?.focus();
    setTimeout(() => setDissolvingText(null), 260);
  };

  return (
    <div
      className={`relative flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 h-8 transition-all focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/40 ${className}`}
    >
      <GIconSearch size={13} className="text-white/40 shrink-0" />
      <div className="relative flex-1 min-w-0 flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full bg-transparent text-xs text-white placeholder:text-white/35 outline-none ${inputClassName}`}
        />
        <AnimatePresence>
          {dissolvingText && (
            <motion.span
              key={dissolvingText}
              initial={{ opacity: 0.85, filter: "blur(0px)", scale: 1, x: 0 }}
              animate={{ opacity: 0, filter: "blur(6px)", scale: 0.94, x: 8 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-xs text-white/80 truncate max-w-full"
            >
              {dissolvingText}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {value && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.5, rotate: -45 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.4, rotate: 45, filter: "blur(2px)" }}
            transition={{ type: "spring", stiffness: 520, damping: 26 }}
            onClick={handleClear}
            className="text-white/45 hover:text-white cursor-pointer shrink-0 p-0.5 rounded"
            title="Clear"
            aria-label="Clear search"
          >
            <GIconClose size={11} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/* 12. Skeleton Loader and Reveal */
export function SkeletonReveal({
  loading,
  skeleton,
  children,
  className = "",
}: {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  return (
    <AnimatePresence mode="wait" initial={false}>
      {loading ? (
        <motion.div
          key="skeleton-state"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, filter: "blur(4px)", scale: 0.99 }}
          transition={{ duration: 0.22 }}
          className={className}
        >
          {skeleton}
        </motion.div>
      ) : (
        <motion.div
          key="content-state"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 13. Text Reveal */
export function TextReveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  if (reduceMotion) return <span className={className}>{children}</span>;

  return (
    <span className={`inline-block overflow-hidden align-bottom ${className}`}>
      <motion.span
        initial={{ y: "85%", opacity: 0, filter: "blur(5px)" }}
        animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
        transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
        className="inline-block"
      >
        {children}
      </motion.span>
    </span>
  );
}

/* 14. Shimmer Text */
export function ShimmerText({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`craft-shimmer-text ${className}`}>{children}</span>;
}

/* 15. Organic Shimmer Block */
export function OrganicShimmer({ className = "" }: { className?: string }) {
  return <div className={`craft-organic-shimmer ${className}`} aria-hidden="true" />;
}

/* 18. High-Craft Like Button */
export function CraftLikeButton({
  liked,
  count,
  onClick,
  disabled = false,
  className = "",
  title = "Like project",
}: {
  liked: boolean;
  count: number;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);
  const [burstId, setBurstId] = useState(0);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!liked && !reduceMotion) {
      setBurstId((b) => b + 1);
    }
    onClick(e);
  };

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.9 }}
      title={title}
      className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer select-none ${
        liked
          ? "bg-rose-500/20 border-rose-400/45 text-rose-300 shadow-sm shadow-rose-500/20"
          : "bg-white/[0.05] hover:bg-white/10 border-white/10 text-white/65 hover:text-white"
      } ${className}`}
    >
      <span className="relative inline-flex items-center justify-center">
        <motion.span
          key={liked ? "liked" : "unliked"}
          initial={reduceMotion ? false : { scale: liked ? 0.5 : 1 }}
          animate={{ scale: liked ? [0.6, 1.35, 1] : 1 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex"
        >
          <GIconHeart
            size={13}
            className={liked ? "text-rose-400 fill-rose-400" : "text-white/55"}
          />
        </motion.span>

        {burstId > 0 && !reduceMotion && (
          <React.Fragment key={burstId}>
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.4, opacity: 0.9 }}
              animate={{ scale: 2.3, opacity: 0 }}
              transition={{ duration: 0.48, ease: "easeOut" }}
              className="pointer-events-none absolute inset-0 rounded-full border border-rose-400"
            />
            {[0, 60, 120, 180, 240, 300].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <motion.span
                  key={deg}
                  aria-hidden="true"
                  initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                  animate={{
                    x: Math.cos(rad) * 16,
                    y: Math.sin(rad) * 16,
                    scale: [0, 1.1, 0],
                    opacity: [1, 1, 0],
                  }}
                  transition={{ duration: 0.48, ease: "easeOut" }}
                  className="pointer-events-none absolute w-1 h-1 rounded-full bg-rose-400"
                />
              );
            })}
          </React.Fragment>
        )}
      </span>
      <NumberPopIn value={count} className="font-mono text-[11px]" />
    </motion.button>
  );
}

/* 19. Learn More Hover */
export function LearnMoreButton({
  label = "Learn more",
  onClick,
  href,
  className = "",
}: {
  label?: string;
  onClick?: (e: React.MouseEvent) => void;
  href?: string;
  className?: string;
}) {
  const inner = (
    <>
      <span className="relative">
        <span>{label}</span>
        <span className="absolute left-0 -bottom-0.5 h-[1.5px] w-full origin-left scale-x-0 bg-accent transition-transform duration-300 ease-out group-hover/learn:scale-x-100" />
      </span>
      <span className="relative inline-flex w-4 h-4 overflow-hidden items-center justify-center">
        <GIconChevronRight
          size={12}
          className="transition-transform duration-300 ease-out group-hover/learn:translate-x-4"
        />
        <GIconChevronRight
          size={12}
          className="absolute -translate-x-4 text-accent transition-transform duration-300 ease-out group-hover/learn:translate-x-0"
        />
      </span>
    </>
  );

  const sharedClass = `group/learn inline-flex items-center gap-1 text-xs font-semibold text-white/80 hover:text-white transition-colors cursor-pointer ${className}`;

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={sharedClass}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={sharedClass}>
      {inner}
    </button>
  );
}

/* 20. Checkbox Check (Elastic Box + Self-Drawing SVG Checkmark) */
export function CraftCheckbox({
  checked,
  onChange,
  label,
  className = "",
  labelClassName = "",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: React.ReactNode;
  className?: string;
  labelClassName?: string;
}) {
  const reduceMotion = useOS((s) => s.reduceMotion);

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-2 text-left cursor-pointer select-none group ${className}`}
    >
      <motion.span
        animate={
          reduceMotion
            ? undefined
            : { scale: checked ? [1, 0.86, 1.08, 1] : [1, 0.92, 1] }
        }
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={`relative w-4.5 h-4.5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors duration-200 ${
          checked
            ? "bg-accent border-accent text-white shadow-sm shadow-accent/35"
            : "bg-white/[0.04] border-white/25 group-hover:border-white/45"
        }`}
      >
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <motion.path
            d="M3 7.3 L5.8 10.1 L11.2 4.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{
              pathLength: checked ? 1 : 0,
              opacity: checked ? 1 : 0,
            }}
            transition={{ duration: reduceMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      </motion.span>
      {label && <span className={labelClassName}>{label}</span>}
    </button>
  );
}
