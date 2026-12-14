import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GIconClose, GIconDownload, GIconSparkles } from "./icons/GravityIcons";

const SHORTCUT_GROUPS = [
  {
    title: "Navigation & Search",
    items: [
      { keys: ["⌘ / Ctrl", "K"], desc: "Open Spotlight Search & Ask AI" },
      { keys: ["⌘ / Ctrl", "/"], desc: "Toggle this Keyboard Shortcut Cheat Sheet" },
      { keys: ["F3"], desc: "Toggle Mission Control / Task View" },
      { keys: ["Esc"], desc: "Dismiss active modal, menu, or overlay" },
    ],
  },
  {
    title: "Window Management",
    items: [
      { keys: ["Drag Top"], desc: "Snap window to left, right, or fullscreen" },
      { keys: ["Double-Click Bar"], desc: "Maximize or restore active window" },
      { keys: ["Right-Click Dock"], desc: "App options, Copy Web Link & Get Info" },
    ],
  },
  {
    title: "Productivity & Power User",
    items: [
      { keys: ["Enter"], desc: "Send chat message / execute terminal command" },
      { keys: ["↑ / ↓"], desc: "Cycle Spotlight items or Terminal history" },
      { keys: ["Alt + Shift + O"], desc: "Reveal Owner Console inside Settings" },
    ],
  },
];

export default function ShortcutCheatSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {}
    setDeferredPrompt(null);
  };

  return (
    <>
      {deferredPrompt && !installBannerDismissed && !open && (
        <div className="fixed top-10 right-4 z-[9000] flex items-center gap-2 px-3 py-2 rounded-xl border border-accent/35 bg-[#0c111e]/95 backdrop-blur-xl shadow-xl text-xs text-white">
          <GIconDownload size={14} className="text-accent shrink-0" />
          <span className="text-white/85">Install Portfolio OS App</span>
          <button
            type="button"
            onClick={triggerInstall}
            className="px-2.5 py-1 rounded-lg bg-accent hover:brightness-110 text-white font-semibold text-[11px] cursor-pointer"
          >
            Install
          </button>
          <button
            type="button"
            onClick={() => setInstallBannerDismissed(true)}
            className="p-1 text-white/45 hover:text-white cursor-pointer"
            title="Dismiss"
          >
            <GIconClose size={12} />
          </button>
        </div>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9600] bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -12 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0c111e]/95 shadow-2xl overflow-hidden text-white"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/[0.03]">
                <div className="flex items-center gap-2">
                  <GIconSparkles size={15} className="text-accent" />
                  <h2 className="text-sm font-semibold">Keyboard Shortcuts</h2>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                    ⌘/ · Ctrl+/
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-lg hover:bg-white/10 text-white/55 hover:text-white cursor-pointer"
                >
                  <GIconClose size={14} />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto thin-scroll">
                {SHORTCUT_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-2">
                    <h3 className="text-[10px] font-mono uppercase tracking-wider text-white/45">
                      {group.title}
                    </h3>
                    <div className="space-y-1.5">
                      {group.items.map((item) => (
                        <div
                          key={item.desc}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5"
                        >
                          <span className="text-xs text-white/80">{item.desc}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            {item.keys.map((k) => (
                              <kbd
                                key={k}
                                className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-mono text-white/90"
                              >
                                {k}
                              </kbd>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {deferredPrompt && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs text-white/65">Install Portfolio OS as a desktop/mobile PWA</span>
                    <button
                      type="button"
                      onClick={triggerInstall}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold cursor-pointer"
                    >
                      <GIconDownload size={12} /> Install PWA
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
