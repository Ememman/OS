import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GIconClose } from "../../icons/GravityIcons";

interface GameConfirmModalProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function GameConfirmModal({
  open,
  title = "End Current Game?",
  message,
  confirmLabel = "End Game",
  cancelLabel = "Keep Playing",
  onConfirm,
  onCancel,
}: GameConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onCancel}
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 select-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="game-confirm-title"
            className="relative w-full max-w-xs rounded-2xl bg-[#121724]/98 border border-white/15 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.85)] ring-1 ring-white/10 text-center"
          >
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
              className="absolute top-3 right-3 p-1 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <GIconClose size={13} />
            </button>

            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center mx-auto mb-3 shadow-inner">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>

            <h3
              id="game-confirm-title"
              className="font-display text-base font-bold text-white mb-1.5"
            >
              {title}
            </h3>

            <p className="text-xs text-white/65 leading-relaxed mb-5">
              {message}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-semibold text-xs border border-white/10 transition cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="flex-1 py-2 px-3 rounded-xl bg-rose-500 hover:bg-rose-400 active:scale-95 text-white font-bold text-xs shadow-lg shadow-rose-500/25 transition cursor-pointer"
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
