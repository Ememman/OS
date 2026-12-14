import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOS } from "../store/useOS";
import {
  GIconResume,
  GIconLibrary,
  GIconUpdates,
  GIconMail,
  GIconClose,
  GIconSparkles,
  GIconChevronLeft,
  GIconChevronRight,
} from "./icons/GravityIcons";

export const GUIDED_TOUR_STORAGE_KEY = "portfolio_os_guided_tour_seen_v1";

const TOUR_STEPS = [
  {
    app: "resume",
    title: "1. Interactive Resume",
    subtitle: "Background, Education & Experience",
    description:
      "Start with James Emmanuel Mendoza's full-stack background, Magna Cum Laude credentials, and experience at Dowinn Group and Straive.",
    icon: GIconResume,
    accent: "text-sky-400",
    bg: "bg-sky-500/15 border-sky-400/30",
  },
  {
    app: "library",
    title: "2. Engineering Library",
    subtitle: "Shipped Production Projects",
    description:
      "Explore live full-stack case studies including Portfolio OS, DevTrack, Reneverse, SandreaLee Salon, and Straive IMS with architecture notes.",
    icon: GIconLibrary,
    accent: "text-teal-400",
    bg: "bg-teal-500/15 border-teal-400/30",
  },
  {
    app: "updates",
    title: "3. Live GitHub Updates",
    subtitle: "Real Pull Requests & Changelog",
    description:
      "Inspect every pull request merged into Ememman/OS with live category filtering, pagination, and real-time community reactions.",
    icon: GIconUpdates,
    accent: "text-emerald-400",
    bg: "bg-emerald-500/15 border-emerald-400/30",
  },
  {
    app: "contact",
    title: "4. Contact & Hire Me",
    subtitle: "Direct Inquiry Inbox",
    description:
      "Check live hiring availability and send a direct inquiry right from the desktop — or press Cmd/Ctrl+K anytime to Ask AI or search.",
    icon: GIconMail,
    accent: "text-amber-400",
    bg: "bg-amber-500/15 border-amber-400/30",
  },
];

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

  const finishTour = () => {
    try {
      localStorage.setItem(GUIDED_TOUR_STORAGE_KEY, "1");
    } catch {}
    setVisible(false);
    onClose?.();
  };

  const goToStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
    setStepIdx(clamped);
    openApp(TOUR_STEPS[clamped].app);
  };

  const step = TOUR_STEPS[stepIdx];
  const Icon = step.icon;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className="fixed bottom-20 right-4 sm:right-6 z-[9500] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-white/15 bg-[#0c111e]/95 backdrop-blur-xl shadow-2xl p-4 text-white"
          role="dialog"
          aria-label="30-Second Guided Tour"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className={`w-8 h-8 rounded-xl border flex items-center justify-center ${step.bg} ${step.accent}`}>
                <Icon size={16} />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <GIconSparkles size={11} className="text-amber-400" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-white/50">
                    30s Guided Tour · {stepIdx + 1}/{TOUR_STEPS.length}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-white">{step.title}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={finishTour}
              title="Skip Guided Tour"
              className="p-1 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <GIconClose size={14} />
            </button>
          </div>

          <p className="text-xs text-white/75 leading-relaxed mb-3.5">{step.description}</p>

          <div className="flex items-center gap-1.5 mb-3.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.app}
                type="button"
                onClick={() => goToStep(idx)}
                className={`h-1.5 flex-1 rounded-full transition cursor-pointer ${
                  idx <= stepIdx ? "bg-accent" : "bg-white/15 hover:bg-white/30"
                }`}
                title={s.title}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={finishTour}
              className="text-[11px] text-white/50 hover:text-white transition cursor-pointer px-2 py-1"
            >
              Skip Tour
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
                onClick={() => {
                  openApp(step.app);
                }}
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
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 transition cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
