import { useState, useRef, type ComponentType, type KeyboardEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOutsideClick } from "../../lib/useOutsideClick";
import { GIconChevronDown, GIconCheck } from "../icons/GravityIcons";
import { soundFx } from "../../lib/soundFx";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ComponentType<{ size?: number; className?: string; color?: string }>;
  badge?: string;
  badgeColor?: string;
}

interface CustomDropdownProps<T extends string = string> {
  value: T;
  onChange: (val: T) => void;
  options: DropdownOption<T>[];
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  containerClassName?: string;
  align?: "left" | "right";
  size?: "xs" | "sm" | "md";
  disabled?: boolean;
}

export default function CustomDropdown<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className = "",
  menuClassName = "",
  containerClassName = "",
  align = "left",
  size = "sm",
  disabled = false,
}: CustomDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useOutsideClick(containerRef, () => setIsOpen(false));

  const selectedOption = options.find((o) => o.value === value);

  const handleSelect = (val: T) => {
    soundFx.playClick();
    onChange(val);
    setIsOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
      e.preventDefault();
      setIsOpen(true);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const sizeClasses = {
    xs: "px-2 py-0.5 text-[10px] rounded-md gap-1",
    sm: "px-2.5 py-1 text-xs rounded-lg gap-1.5",
    md: "px-3 py-1.5 text-xs sm:text-sm rounded-xl gap-2",
  }[size];

  const menuMinW = {
    xs: "min-w-[130px]",
    sm: "min-w-[160px]",
    md: "min-w-[180px]",
  }[size];

  const itemPadding = {
    xs: "px-2 py-1 text-[11px] rounded-md",
    sm: "px-2.5 py-1.5 text-xs rounded-lg",
    md: "px-3 py-1.5 text-xs sm:text-sm rounded-lg",
  }[size];

  return (
    <div
      ref={containerRef}
      className={`relative ${containerClassName || "inline-block"} text-left ${isOpen ? "z-50" : "z-10"}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            soundFx.playClick();
            setIsOpen(!isOpen);
          }
        }}
        onKeyDown={handleKeyDown}
        className={`focus-stroke flex items-center justify-between bg-white/5 border border-white/10 text-white/90 font-medium transition-all cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? "border-accent ring-2 ring-accent/35 shadow-[0_0_14px_rgba(var(--accent),0.22)] bg-white/10 text-white"
            : "hover:bg-white/10 hover:border-white/20"
        } ${sizeClasses} ${className}`}
      >
        <span className="flex items-center gap-1.5 truncate min-w-0 flex-1">
          {selectedOption?.icon && (
            <selectedOption.icon size={size === "xs" ? 11 : 13} className="shrink-0 text-white/60" />
          )}
          <span className="truncate min-w-0">{selectedOption ? selectedOption.label : placeholder}</span>
          {selectedOption?.badge && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono border ${
                selectedOption.badgeColor || "bg-white/10 text-white/60 border-white/10"
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>

        <motion.span
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.18 }}
          className="text-white/40 shrink-0 ml-1"
        >
          <GIconChevronDown size={size === "xs" ? 10 : 12} />
        </motion.span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scaleY: 0.78, scaleX: 0.94, y: -8, filter: "blur(6px)" }}
            animate={{ opacity: 1, scaleY: 1, scaleX: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scaleY: 0.82, scaleX: 0.95, y: -6, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 480, damping: 28, mass: 0.7 }}
            style={{ transformOrigin: align === "right" ? "top right" : "top left" }}
            className={`absolute top-full z-[300] mt-1.5 ${menuMinW} w-max max-w-[calc(100vw-32px)] sm:max-w-[280px] max-h-60 overflow-y-auto thin-scroll p-1 rounded-xl bg-[#0b101c]/95 border border-white/15 shadow-[0_18px_42px_rgba(0,0,0,0.75)] backdrop-blur-2xl ring-1 ring-white/10 space-y-0.5 ${
              align === "right" ? "right-0" : "left-0"
            } ${menuClassName}`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const Icon = opt.icon;

              return (
                <motion.button
                  key={opt.value}
                  type="button"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, delay: Math.min(idx * 0.025, 0.12) }}
                  onClick={() => handleSelect(opt.value)}
                  className={`relative w-full flex items-center justify-between ${itemPadding} transition cursor-pointer select-none text-left ${
                    isSelected
                      ? "bg-accent/20 text-white font-semibold border border-accent/40 shadow-xs"
                      : "text-white/75 hover:text-white hover:bg-white/10 border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    {Icon && <Icon size={12} className={isSelected ? "text-accent" : "text-white/45"} />}
                    <span className="truncate">{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono border ${
                          opt.badgeColor || "bg-white/10 text-white/50 border-white/10"
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </span>

                  {isSelected && (
                    <GIconCheck size={12} className="text-accent shrink-0 ml-2" />
                  )}
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
