import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOS } from "../store/useOS";
import {
  GIconResume,
  GIconLibrary,
  GIconUpdates,
  GIconMail,
  GIconClose,
  GIconChevronLeft,
  GIconChevronRight,
} from "./icons/GravityIcons";

export const GUIDED_TOUR_STORAGE_KEY = "portfolio_os_guided_tour_seen_v1";

const TOUR_STEPS = [
  {
    app: "resume",
    shortLabel: "Resume",
    title: "Interactive Resume",
    subtitle: "Background, Education & Experience",
    description:
      "Review James Emmanuel Mendoza's full-stack background, Magna Cum Laude credentials, and engineering experience at Dowinn Group and Straive.",
    icon: GIconResume,
  },
  {
    app: "library",
    shortLabel: "Library",
    title: "Engineering Library",
    subtitle: "Shipped Production Projects",
    description:
      "Explore live full-stack case studies including Portfolio OS, DevTrack, Reneverse, SandreaLee Salon, and Straive IMS with stack breakdowns.",
    icon: GIconLibrary,
  },
  {
    app: "updates",
    shortLabel: "Updates",
    title: "Live GitHub Updates",
    subtitle: "Real Pull Requests & Changelog",
    description:
      "Browse every pull request merged into Ememman/OS with category filters, search, pagination, and real-time reactions.",
    icon: GIconUpdates,
  },
  {
    app: "contact",
    shortLabel: "Contact",
    title: "Contact & Freelance Inquiries",
    subtitle: "Direct Inbox",
    description:
      "Check freelance and part-time availability and send a direct inquiry right from the desktop — or press Cmd/Ctrl+K anytime to Ask AI.",
    icon: GIconMail,
  },
];

export function triggerGuidedTour() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("os:start-tour"));
  }
}

export default function GuidedTour({
  forceOpen = false,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const { booted, osChosen, openApp } = useOS();
  const [visible, setVisible] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(GUIDED_TOUR_STORAGE_KEY, "1");
    } catch {}
    setVisible(false);
    onClose?.();
  }, [onClose]);

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
      setStepIdx(clamped);
      openApp(TOUR_STEPS[clamped].app);
    },
    [openApp]
  );

  useEffect(() => {
    const onStartTour = () => {
      setStepIdx(0);
      setVisible(true);
      openApp(TOUR_STEPS[0].app);
    };
    window.addEventListener("os:start-tour", onStartTour);
    return () => window.removeEventListener("os:start-tour", onStartTour);
  }, [openApp]);

  useEffect(() => {
    if (forceOpen) {
      setStepIdx(0);
      setVisible(true);
      return;
    }
    if (!booted || !osChosen) return;
    try {
      const seen = localStorage.getItem(GUIDED_TOUR_STORAGE_KEY);
      if (seen) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx(0);
      setVisible(true);
    }, 900);
    return () => clearTimeout(timer);
  }, [booted, osChosen, forceOpen]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishTour();
      } else if (e.key === "ArrowRight" && stepIdx < TOUR_STEPS.length - 1) {
        goToStep(stepIdx + 1);
      } else if (e.key === "ArrowLeft" && stepIdx > 0) {
        goToStep(stepIdx - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, stepIdx, finishTour, goToStep]);

  const step = TOUR_STEPS[stepIdx];
  const Icon = step.icon;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className="fixed bottom-20 right-4 sm:right-6 z-[9500] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-white/15 bg-[#0c111e]/95 backdrop-blur-xl shadow-2xl p-4 text-white"
          role="dialog"
          aria-label="30-Second Guided Tour"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl border border-accent/30 bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <Icon size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-white/50">
                  Guided Tour · Step {stepIdx + 1} of {TOUR_STEPS.length}
                </div>
                <h3 className="text-sm font-semibold text-white truncate">{step.title}</h3>
                <div className="text-[11px] text-accent/90 truncate">{step.subtitle}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={finishTour}
              title="Close Guided Tour"
              className="p-1 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <GIconClose size={14} />
            </button>
          </div>

          <p className="text-xs text-white/75 leading-relaxed mb-3.5">{step.description}</p>

          <div className="grid grid-cols-4 gap-1.5 mb-3.5">
            {TOUR_STEPS.map((s, idx) => {
              const isCurrent = idx === stepIdx;
              const isCompleted = idx < stepIdx;
              return (
                <button
                  key={s.app}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`px-1.5 py-1 rounded-lg text-[10px] font-medium border transition cursor-pointer truncate ${
                    isCurrent
                      ? "bg-accent/20 text-white border-accent/45"
                      : isCompleted
                        ? "bg-white/10 text-white/80 border-white/15"
                        : "bg-white/[0.03] text-white/45 border-white/5 hover:bg-white/10 hover:text-white/80"
                  }`}
                >
                  {s.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={finishTour}
              className="text-[11px] text-white/50 hover:text-white transition cursor-pointer px-1.5 py-1"
            >
              Skip
            </button>

            <div className="flex items-center gap-1.5">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => goToStep(stepIdx - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white/85 transition cursor-pointer"
                >
                  <GIconChevronLeft size={12} />
                  Back
                </button>
              )}

              <button
                type="button"
                onClick={() => openApp(step.app)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white/90 transition cursor-pointer"
              >
                Open
              </button>

              {stepIdx < TOUR_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToStep(stepIdx + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent hover:brightness-110 text-xs font-semibold text-white transition cursor-pointer"
                >
                  Next
                  <GIconChevronRight size={12} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    openApp("contact");
                    finishTour();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-accent hover:brightness-110 text-xs font-semibold text-white transition cursor-pointer"
                >
                  Finish
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
