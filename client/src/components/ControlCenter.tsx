import { useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOS } from "../store/useOS";
import { usePlayer } from "../store/usePlayer";
import { soundFx } from "../lib/soundFx";
import {
  getSeasonalModeLabel,
  resolveActiveSeasonalEffect,
  SEASONAL_EFFECT_META,
  SEASONAL_EFFECT_ORDER,
  type SeasonalEffectMode,
} from "../lib/seasonalEffects";
import {
  GIconVolume,
  GIconVolumeMute,
  GIconSignal,
  GIconSun,
  GIconDisplayPulse,
  GIconSliders,
  GIconPower,
  GIconPlay,
  GIconPause,
  GIconLayoutCells,
  GIconClose,
  GIconMoon,
  GIconStar,
} from "./icons/GravityIcons";

export default function ControlCenter() {
  const {
    controlCenterOpen,
    closeControlCenter,
    osMode,
    setOsMode,
    glassAlpha,
    setGlassAlpha,
    particlesEnabled,
    toggleParticles,
    seasonalEffectMode,
    setSeasonalEffectMode,
    widgetsVisible,
    toggleWidgets,
    reduceMotion,
    toggleMotion,
    systemSounds,
    themeMode,
    setThemeMode,
  } = useOS();

  const { queue, queueIdx, playing, togglePlay, volume, setVolume } = usePlayer();
  const currentTrack = queue[queueIdx];

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!controlCenterOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      if (target.closest("[data-control-center-trigger]")) return;
      closeControlCenter();
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [controlCenterOpen, closeControlCenter]);

  const isWin = osMode === "win";

  useEffect(() => {
    if (!controlCenterOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeControlCenter();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [controlCenterOpen, closeControlCenter]);

  return (
    <AnimatePresence>
      {controlCenterOpen && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, scale: 0.94, y: isWin ? 14 : -14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: isWin ? 10 : -10 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className={`fixed z-[1600] w-[calc(100vw-24px)] sm:w-[350px] max-w-[360px] max-h-[calc(100vh-80px)] overflow-y-auto thin-scroll glass rounded-3xl border border-white/20 shadow-2xl p-4 text-white text-xs select-none backdrop-blur-2xl ${
            isWin
              ? "bottom-14 right-3 sm:right-6 origin-bottom-right"
              : "top-10 right-3 sm:right-6 origin-top-right"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <span className="font-display font-semibold text-xs tracking-wide text-white/90 uppercase">
          {isWin ? "Quick Settings" : "Control Center"}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              const next = isWin ? "mac" : "win";
              setOsMode(next);
              if (systemSounds) soundFx.playClick();
            }}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-white/80 transition cursor-pointer"
          >
            <GIconPower size={11} className="text-accent" />
            <span className="hidden xs:inline">Switch to {isWin ? "macOS" : "Windows 11"}</span>
          </button>
          <button
            onClick={closeControlCenter}
            className="p-1 rounded-full hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
            title="Close Control Center"
            aria-label="Close"
          >
            <GIconClose size={13} />
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="w-7 h-7 aspect-square shrink-0 rounded-full bg-accent/20 text-accent flex items-center justify-center">
                <GIconSignal size={14} />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-semibold text-white/90 text-[11px]">API Gateway</div>
              <div className="text-[10px] text-accent font-medium">Connected · Ready</div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="w-7 h-7 aspect-square shrink-0 rounded-full bg-accent/20 text-accent flex items-center justify-center">
                <GIconSignal size={14} />
              </div>
              <span className="text-[10px] text-accent font-semibold">5 GHz</span>
            </div>
            <div className="mt-2">
              <div className="font-semibold text-white/90 text-[11px] truncate">Portfolio-Fiber</div>
              <div className="text-[10px] text-white/40 font-medium">Wi-Fi Connected</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <button
            onClick={() => {
              toggleParticles();
              if (systemSounds) soundFx.playClick();
            }}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              particlesEnabled
                ? "bg-accent/20 border-accent/50 text-white"
                : "bg-white/5 border-white/10 text-white/60 hover:text-white"
            }`}
          >
            <GIconDisplayPulse size={14} />
            <span className="text-[10px] font-medium leading-tight">Starfield</span>
          </button>

          <button
            onClick={() => {
              toggleWidgets();
              if (systemSounds) soundFx.playClick();
            }}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              widgetsVisible
                ? "bg-accent/20 border-accent/50 text-white"
                : "bg-white/5 border-white/10 text-white/60 hover:text-white"
            }`}
          >
            <GIconLayoutCells size={14} />
            <span className="text-[10px] font-medium leading-tight">Widgets</span>
          </button>

          <button
            onClick={() => {
              toggleMotion();
              if (systemSounds) soundFx.playClick();
            }}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              reduceMotion
                ? "bg-accent/20 border-accent/50 text-white"
                : "bg-white/5 border-white/10 text-white/60 hover:text-white"
            }`}
          >
            <GIconSliders size={14} />
            <span className="text-[10px] font-medium leading-tight">No Motion</span>
          </button>
          <button
            onClick={() => {
              const nextMode = themeMode === "night" ? "dark" : "night";
              setThemeMode(nextMode);
              if (systemSounds) soundFx.playClick();
            }}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
              themeMode === "night"
                ? "bg-accent/20 border-accent/50 text-white"
                : "bg-white/5 border-white/10 text-white/60 hover:text-white"
            }`}
            title="Toggle between Dark and Night Mode"
          >
            <GIconMoon size={14} className={themeMode === "night" ? "text-accent" : ""} />
            <span className="text-[10px] font-medium leading-tight">
              {themeMode === "night" ? "Night" : "Dark"}
            </span>
          </button>
        </div>

        <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-white/85 flex items-center gap-1.5 shrink-0">
              <GIconStar size={12} className="text-accent" /> PH Seasonal FX
            </span>
            <span className="text-[10px] font-mono text-accent truncate">
              {getSeasonalModeLabel(seasonalEffectMode, resolveActiveSeasonalEffect(seasonalEffectMode))}
            </span>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: "auto", label: "Auto" },
                ...SEASONAL_EFFECT_ORDER.map((id) => ({
                  id,
                  label: SEASONAL_EFFECT_META[id].shortLabel,
                  dot: SEASONAL_EFFECT_META[id].accentHex,
                })),
                { id: "off", label: "Off" },
              ] as Array<{ id: SeasonalEffectMode; label: string; dot?: string }>
            ).map((opt) => {
              const active = seasonalEffectMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSeasonalEffectMode(opt.id);
                    if (systemSounds) soundFx.playClick();
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? "bg-accent text-accent-contrast shadow-sm"
                      : "bg-white/5 text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {opt.dot && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: active ? "currentColor" : opt.dot }}
                    />
                  )}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-3">
          <div>
            <div className="flex justify-between text-[11px] mb-1.5 text-white/70">
              <span className="flex items-center gap-1.5 font-medium">
                <GIconSun size={13} className="text-amber-300" /> Glass Opacity
              </span>
              <span className="font-mono text-white/40">{Math.round(glassAlpha * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.25"
              max="0.85"
              step="0.05"
              value={glassAlpha}
              onChange={(e) => setGlassAlpha(parseFloat(e.target.value))}
              className="w-full accent-accent h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1.5 text-white/70">
              <span className="flex items-center gap-1.5 font-medium">
                {volume === 0 ? (
                  <GIconVolumeMute size={13} className="text-white/40" />
                ) : (
                  <GIconVolume size={13} className="text-cyan-300" />
                )}
                Sound Volume
              </span>
              <span className="font-mono text-white/40">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-full accent-accent h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        {currentTrack && (
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={currentTrack.cover}
                alt={currentTrack.title}
                className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-md"
              />
              <div className="min-w-0">
                <div className="font-semibold text-white/90 text-xs truncate leading-tight">
                  {currentTrack.title}
                </div>
                <div className="text-[10px] text-white/45 truncate mt-0.5">
                  {currentTrack.artist}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                togglePlay();
                if (systemSounds) soundFx.playClick();
              }}
              className="w-8 h-8 aspect-square shrink-0 rounded-full bg-accent hover:bg-accent/80 text-white flex items-center justify-center shadow-lg shadow-accent/20 transition-transform active:scale-95"
            >
              {playing ? <GIconPause size={13} /> : <GIconPlay size={13} className="ml-0.5" />}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  )}
</AnimatePresence>
  );
}

