import { useEffect, useRef, useState } from "react";
import { useOS } from "../store/useOS";
import { resolveActiveSeasonalEffect, type ActiveSeasonalEffect } from "../lib/seasonalEffects";

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  swaySpeed: number;
  swayAmp: number;
  swayPhase: number;
  baseAlpha: number;
  alpha: number;
  erased: boolean;
  tint: "white" | "ice";
}

interface SnowDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

type SnowSurfaceKind = "widget" | "icon" | "dock";

interface SnowLedge {
  id: string;
  kind: SnowSurfaceKind;
  x: number;
  y: number;
  width: number;
  elemHeight: number;
  step: number;
  cols: number;
  target: Float32Array;
  current: Float32Array;
  visible: boolean;
}

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
  style: "chrysanthemum" | "double-ring" | "willow";
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  twinkle: boolean;
  prevX: number;
  prevY: number;
}

interface BurstFlash {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

interface LanternEmber {
  x: number;
  y: number;
  r: number;
  speedY: number;
  swayPhase: number;
  swaySpeed: number;
  alpha: number;
  color: string;
}

const NEW_YEAR_PALETTE = [
  "#fde047", // champagne gold
  "#38bdf8", // electric sky
  "#f472b6", // festive pink
  "#a78bfa", // violet
  "#34d399", // emerald
  "#fb923c", // warm coral
  "#ffffff", // crisp white
];

const CNY_PALETTE = [
  "#ef4444", // imperial crimson
  "#dc2626", // auspicious red
  "#fbbf24", // lucky gold
  "#fde047", // bright gold
  "#f97316", // vermilion orange
  "#fef08a", // warm champagne
];

const SNOWBANK_STEP = 6;
const CURSOR_ERASE_RADIUS = 74;
const BANK_ERASE_RADIUS = 88;

function createSnowflake(width: number, height: number, randomY: boolean, speedScale: number): Snowflake {
  const depth = Math.random(); // 0 = far, 1 = close
  const r = 0.8 + depth * 2.1;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -10 - Math.random() * 40,
    r,
    speedY: (0.45 + depth * 1.15) * speedScale,
    driftX: (Math.random() - 0.5) * 0.25 * speedScale,
    swaySpeed: 0.008 + Math.random() * 0.016,
    swayAmp: 0.25 + depth * 0.55,
    swayPhase: Math.random() * Math.PI * 2,
    baseAlpha: 0.35 + depth * 0.55,
    alpha: 0.35 + depth * 0.55,
    erased: false,
    tint: Math.random() > 0.28 ? "white" : "ice",
  };
}

function buildTargetSnowbank(count: number): Float32Array {
  const arr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const wave =
      Math.sin(t * Math.PI * 5.2 + 0.4) * 4.5 +
      Math.sin(t * Math.PI * 11.7 + 1.8) * 2.4 +
      Math.cos(t * Math.PI * 2.3) * 3.2;
    arr[i] = Math.max(8, 16 + wave);
  }
  return arr;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function buildLedgeProfile(cols: number, kind: SnowSurfaceKind, seed: number): Float32Array {
  const arr = new Float32Array(cols);
  const phaseA = seed * Math.PI * 2;
  const phaseB = (seed * 7.31) % (Math.PI * 2);

  // Keep icon caps subtle so they never engorge or hide app icons
  const basePeak = kind === "icon" ? 5.2 : kind === "dock" ? 6.2 : 10.5;
  const waveAmp = kind === "icon" ? 1.4 : kind === "dock" ? 2.1 : 3.4;

  for (let i = 0; i < cols; i++) {
    const t = cols <= 1 ? 0.5 : i / (cols - 1);
    // Smooth rounded taper at both ends to hug rounded corners naturally
    const edgeTaper = Math.pow(Math.sin(t * Math.PI), kind === "icon" ? 0.65 : 0.48);
    const wave =
      Math.sin(t * Math.PI * (kind === "icon" ? 2.2 : 3.6) + phaseA) * waveAmp +
      Math.cos(t * Math.PI * (kind === "icon" ? 4.4 : 7.2) + phaseB) * (waveAmp * 0.42);
    arr[i] = Math.max(0, (basePeak + wave) * edgeTaper);
  }
  return arr;
}

export default function SeasonalEffectsOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const seasonalEffectMode = useOS((s) => s.seasonalEffectMode);
  const reduceMotion = useOS((s) => s.reduceMotion);
  const isLiveShowActive = useOS((s) => s.isLiveShowActive);
  const isSleeping = useOS((s) => s.isSleeping);
  const isPoweredOff = useOS((s) => s.isPoweredOff);

  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Re-evaluate date once per hour in case the session crosses midnight into a holiday
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 3_600_000);
    return () => window.clearInterval(id);
  }, []);

  const activeEffect: ActiveSeasonalEffect =
    isLiveShowActive || isSleeping || isPoweredOff
      ? null
      : resolveActiveSeasonalEffect(seasonalEffectMode, new Date(nowTick));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeEffect) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let isHidden = document.hidden;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onVisibilityChange = () => {
      isHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // ─── SNOW MODE ───────────────────────────────────────────────────────────
    if (activeEffect === "snow") {
      const speedScale = reduceMotion ? 0.25 : isMobile ? 0.78 : 1;
      const flakeCount = isMobile ? 55 : 135;
      const flakes: Snowflake[] = Array.from({ length: flakeCount }, () =>
        createSnowflake(width, height, true, speedScale)
      );
      const dust: SnowDust[] = [];

      let bankCols = Math.ceil(width / SNOWBANK_STEP) + 2;
      let targetBank = buildTargetSnowbank(bankCols);
      let currentBank = new Float32Array(targetBank);
      // Start with a soft visible snowbank right away (like Claude's bottom snow drift)
      for (let i = 0; i < bankCols; i++) {
        currentBank[i] = targetBank[i] * 0.75;
      }

      // Tracked snow ledges on widgets, desktop app icons, and bottom dock
      const ledgeMap = new Map<string, SnowLedge>();

      const isPointOccludedByWindow = (px: number, py: number, kind: SnowSurfaceKind): boolean => {
        if (kind === "dock") return false;
        const activeWins = useOS.getState().windows;
        for (let i = 0; i < activeWins.length; i++) {
          const w = activeWins[i];
          if (w.minimized) continue;
          if (w.maximized) return true;
          if (px >= w.x && px <= w.x + w.w && py >= w.y && py <= w.y + w.h) {
            return true;
          }
        }
        return false;
      };

      const syncLedges = () => {
        const nodes = document.querySelectorAll<HTMLElement>("[data-snow-surface]");
        const seen = new Set<string>();

        nodes.forEach((el, idx) => {
          const rawKind = el.dataset.snowSurface;
          if (rawKind !== "widget" && rawKind !== "icon" && rawKind !== "dock") return;
          const kind: SnowSurfaceKind = rawKind;
          const rect = el.getBoundingClientRect();

          // Ignore collapsed, invisible, or offscreen elements
          if (rect.width < 20 || rect.height < 20) return;
          if (rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) return;

          const id = el.dataset.snowId || `${kind}-${idx}`;
          seen.add(id);

          // Inset slightly on rounded corners; icons get a tighter inset so snow stays crisp and never engorges them
          const insetX = kind === "icon" ? Math.min(5, rect.width * 0.1) : Math.min(8, rect.width * 0.04);
          const ledgeX = rect.left + insetX;
          const ledgeW = Math.max(12, rect.width - insetX * 2);
          const ledgeY = rect.top;
          const step = kind === "icon" ? 4 : 5;
          const cols = Math.max(6, Math.ceil(ledgeW / step) + 1);
          const occluded = isPointOccludedByWindow(rect.left + rect.width * 0.5, rect.top + 4, kind);

          const existing = ledgeMap.get(id);
          if (existing && existing.cols === cols && existing.kind === kind) {
            existing.x = ledgeX;
            existing.y = ledgeY;
            existing.width = ledgeW;
            existing.elemHeight = rect.height;
            existing.visible = !occluded;
          } else {
            const seed = hashSeed(id);
            const target = buildLedgeProfile(cols, kind, seed);
            const current = new Float32Array(cols);
            for (let i = 0; i < cols; i++) {
              current[i] = target[i] * 0.82;
            }
            ledgeMap.set(id, {
              id,
              kind,
              x: ledgeX,
              y: ledgeY,
              width: ledgeW,
              elemHeight: rect.height,
              step,
              cols,
              target,
              current,
              visible: !occluded,
            });
          }
        });

        for (const key of ledgeMap.keys()) {
          if (!seen.has(key)) ledgeMap.delete(key);
        }
      };

      syncLedges();
      const ledgeSyncInterval = window.setInterval(syncLedges, 260);
      window.addEventListener("scroll", syncLedges, { capture: true, passive: true });

      const pointer = { x: -9999, y: -9999, prevX: -9999, prevY: -9999, active: false };

      const onResizeSnow = () => {
        resize();
        const nextCols = Math.ceil(width / SNOWBANK_STEP) + 2;
        const nextTarget = buildTargetSnowbank(nextCols);
        const nextCurrent = new Float32Array(nextCols);
        for (let i = 0; i < nextCols; i++) {
          const oldIdx = Math.min(bankCols - 1, Math.floor((i / nextCols) * bankCols));
          nextCurrent[i] = Math.min(nextTarget[i], currentBank[oldIdx] ?? nextTarget[i] * 0.7);
        }
        bankCols = nextCols;
        targetBank = nextTarget;
        currentBank = nextCurrent;
        syncLedges();
      };

      const onPointerMove = (e: PointerEvent) => {
        pointer.prevX = pointer.active ? pointer.x : e.clientX;
        pointer.prevY = pointer.active ? pointer.y : e.clientY;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      };

      const onPointerLeave = () => {
        pointer.active = false;
        pointer.x = -9999;
        pointer.y = -9999;
      };

      window.addEventListener("resize", onResizeSnow, { passive: true });
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave, { passive: true });

      let frame = 0;
      const renderSnow = () => {
        if (isHidden) {
          animId = requestAnimationFrame(renderSnow);
          return;
        }

        frame++;
        ctx.clearRect(0, 0, width, height);

        // 1. Erase bottom snowbank where cursor points/sweeps
        if (pointer.active && pointer.y >= height - 110) {
          const startCol = Math.max(0, Math.floor((pointer.x - BANK_ERASE_RADIUS) / SNOWBANK_STEP));
          const endCol = Math.min(bankCols - 1, Math.ceil((pointer.x + BANK_ERASE_RADIUS) / SNOWBANK_STEP));

          for (let i = startCol; i <= endCol; i++) {
            const colX = i * SNOWBANK_STEP;
            const bankTopY = height - currentBank[i];
            const dx = colX - pointer.x;
            const dy = bankTopY - pointer.y;
            const dist = Math.hypot(dx, dy);

            if (dist < BANK_ERASE_RADIUS && currentBank[i] > 0.25) {
              const strength = 1 - dist / BANK_ERASE_RADIUS;
              const removed = Math.min(currentBank[i], strength * strength * 5.8);
              currentBank[i] = Math.max(0, currentBank[i] - removed);

              // Kick up a few delicate snow-dust particles when wiping snow
              if (removed > 0.6 && dust.length < 90 && Math.random() < 0.35) {
                const vxBase = Math.max(-3, Math.min(3, (pointer.x - pointer.prevX) * 0.14));
                dust.push({
                  x: colX + (Math.random() - 0.5) * 8,
                  y: bankTopY + Math.random() * 4,
                  vx: vxBase + (Math.random() - 0.5) * 1.6,
                  vy: -0.6 - Math.random() * 1.9,
                  r: 1 + Math.random() * 1.8,
                  life: 0,
                  maxLife: 24 + Math.random() * 20,
                });
              }
            }
          }
        }

        // 1b. Erase snow stuck on widgets, icons, and dock where cursor points/sweeps
        if (pointer.active) {
          ledgeMap.forEach((ledge) => {
            if (!ledge.visible) return;
            const eraseR = ledge.kind === "icon" ? 42 : 58;
            if (
              pointer.x < ledge.x - eraseR ||
              pointer.x > ledge.x + ledge.width + eraseR ||
              pointer.y < ledge.y - eraseR - 14 ||
              pointer.y > ledge.y + eraseR
            ) {
              return;
            }

            const startCol = Math.max(0, Math.floor((pointer.x - eraseR - ledge.x) / ledge.step));
            const endCol = Math.min(ledge.cols - 1, Math.ceil((pointer.x + eraseR - ledge.x) / ledge.step));

            for (let i = startCol; i <= endCol; i++) {
              const colX = ledge.x + i * ledge.step;
              const topY = ledge.y - ledge.current[i] * 0.5;
              const dist = Math.hypot(colX - pointer.x, topY - pointer.y);
              if (dist < eraseR && ledge.current[i] > 0.15) {
                const strength = 1 - dist / eraseR;
                const removed = Math.min(ledge.current[i], strength * strength * 4.5);
                ledge.current[i] = Math.max(0, ledge.current[i] - removed);

                if (removed > 0.35 && dust.length < 110 && Math.random() < 0.32) {
                  const vxBase = Math.max(-2.6, Math.min(2.6, (pointer.x - pointer.prevX) * 0.12));
                  dust.push({
                    x: colX + (Math.random() - 0.5) * 6,
                    y: topY + Math.random() * 3,
                    vx: vxBase + (Math.random() - 0.5) * 1.4,
                    vy: -0.5 - Math.random() * 1.5,
                    r: 0.9 + Math.random() * 1.4,
                    life: 0,
                    maxLife: 20 + Math.random() * 18,
                  });
                }
              }
            }
          });
        }

        // Gently re-accumulate snowbank & widget/icon snow caps over time as snow falls
        if (!reduceMotion && frame % 3 === 0) {
          for (let i = 0; i < bankCols; i++) {
            if (currentBank[i] < targetBank[i]) {
              currentBank[i] = Math.min(targetBank[i], currentBank[i] + 0.025);
            }
          }
          ledgeMap.forEach((ledge) => {
            if (!ledge.visible) return;
            const rate = ledge.kind === "icon" ? 0.014 : 0.02;
            for (let i = 0; i < ledge.cols; i++) {
              if (ledge.current[i] < ledge.target[i]) {
                ledge.current[i] = Math.min(ledge.target[i], ledge.current[i] + rate);
              }
            }
          });
        }

        // 2. Update & draw falling snowflakes (erased when cursor points over them)
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];

          if (pointer.active && !f.erased) {
            const dx = f.x - pointer.x;
            const dy = f.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < CURSOR_ERASE_RADIUS * CURSOR_ERASE_RADIUS) {
              f.erased = true;
              if (dust.length < 90 && Math.random() < 0.45) {
                dust.push({
                  x: f.x,
                  y: f.y,
                  vx: (dx / (Math.sqrt(distSq) + 1)) * 0.9 + (Math.random() - 0.5) * 0.7,
                  vy: -0.4 + (Math.random() - 0.5) * 0.8,
                  r: Math.max(0.8, f.r * 0.7),
                  life: 0,
                  maxLife: 16 + Math.random() * 12,
                });
              }
            }
          }

          if (f.erased) {
            f.alpha -= 0.085;
            f.r *= 0.94;
            if (f.alpha <= 0.02 || f.r <= 0.25) {
              flakes[i] = createSnowflake(width, height, false, speedScale);
              continue;
            }
          } else {
            f.y += f.speedY;
            f.x += f.driftX + Math.sin(frame * f.swaySpeed + f.swayPhase) * f.swayAmp;

            if (f.x < -12) f.x = width + 10;
            if (f.x > width + 12) f.x = -10;

            // Check if snowflake lands on a widget, icon, or dock snow ledge
            let landedOnLedge = false;
            if (f.y > 24 && f.y < height - 16) {
              for (const ledge of ledgeMap.values()) {
                if (!ledge.visible) continue;
                if (f.x >= ledge.x && f.x <= ledge.x + ledge.width) {
                  const col = Math.max(0, Math.min(ledge.cols - 1, Math.round((f.x - ledge.x) / ledge.step)));
                  const surfaceY = ledge.y - ledge.current[col] * 0.65;
                  if (f.y >= surfaceY && f.y <= surfaceY + f.speedY + 3.5) {
                    if (ledge.current[col] < ledge.target[col]) {
                      ledge.current[col] = Math.min(ledge.target[col], ledge.current[col] + 0.25);
                    }
                    landedOnLedge = true;
                    break;
                  }
                }
              }
            }
            if (landedOnLedge) {
              flakes[i] = createSnowflake(width, height, false, speedScale);
              continue;
            }

            const col = Math.max(0, Math.min(bankCols - 1, Math.round(f.x / SNOWBANK_STEP)));
            const landingY = height - currentBank[col];
            if (f.y >= landingY) {
              // Slightly nourish snowbank where flake lands
              if (currentBank[col] < targetBank[col]) {
                currentBank[col] = Math.min(targetBank[col], currentBank[col] + 0.18);
              }
              flakes[i] = createSnowflake(width, height, false, speedScale);
              continue;
            }
          }

          if (f.r > 2.0) {
            const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.4);
            if (f.tint === "ice") {
              glow.addColorStop(0, `rgba(224, 242, 254, ${f.alpha})`);
              glow.addColorStop(1, "rgba(186, 230, 253, 0)");
            } else {
              glow.addColorStop(0, `rgba(255, 255, 255, ${f.alpha})`);
              glow.addColorStop(1, "rgba(255, 255, 255, 0)");
            }
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 2.4, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle =
            f.tint === "ice"
              ? `rgba(226, 244, 255, ${f.alpha})`
              : `rgba(255, 255, 255, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Draw snow-clear dust particles
        for (let i = dust.length - 1; i >= 0; i--) {
          const d = dust[i];
          d.life++;
          if (d.life >= d.maxLife) {
            dust.splice(i, 1);
            continue;
          }
          d.x += d.vx;
          d.y += d.vy;
          d.vx *= 0.96;
          d.vy += 0.04;
          const a = (1 - d.life / d.maxLife) * 0.72;
          ctx.fillStyle = `rgba(240, 249, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r * (1 - (d.life / d.maxLife) * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }

        // 4a. Draw snow caps stuck on widgets, desktop app icons (subtle), and dock
        ledgeMap.forEach((ledge) => {
          if (!ledge.visible) return;
          let maxH = 0;
          for (let i = 0; i < ledge.cols; i++) {
            if (ledge.current[i] > maxH) maxH = ledge.current[i];
          }
          if (maxH < 0.35) return;

          // Keep overhang subtle: icons get a delicate top cap that never engorges the glyph
          const overhang = ledge.kind === "icon" ? 2.2 : ledge.kind === "dock" ? 2.5 : 4.2;
          const riseScale = ledge.kind === "icon" ? 0.72 : 0.85;
          const rightX = ledge.x + ledge.width;

          ctx.save();
          ctx.beginPath();
          // Bottom lip resting cleanly along the top rim of the widget/icon
          ctx.moveTo(ledge.x, ledge.y + 1);
          // Organic wavy top snow crest
          for (let i = 0; i < ledge.cols - 1; i++) {
            const xCurr = Math.min(rightX, ledge.x + i * ledge.step);
            const yCurr = ledge.y - ledge.current[i] * riseScale;
            const xNext = Math.min(rightX, ledge.x + (i + 1) * ledge.step);
            const yNext = ledge.y - ledge.current[i + 1] * riseScale;
            const midX = (xCurr + xNext) * 0.5;
            const midY = (yCurr + yNext) * 0.5;
            if (i === 0) {
              ctx.lineTo(xCurr, yCurr);
            }
            ctx.quadraticCurveTo(xCurr, yCurr, midX, midY);
          }
          ctx.lineTo(rightX, ledge.y - ledge.current[ledge.cols - 1] * riseScale);
          // Soft gently scalloped underside clinging to the top edge
          ctx.lineTo(rightX, ledge.y + 1);
          for (let i = ledge.cols - 1; i >= 0; i--) {
            const xCurr = Math.min(rightX, ledge.x + i * ledge.step);
            const ratio = ledge.target[i] > 0.01 ? ledge.current[i] / ledge.target[i] : 0;
            const dip = overhang * ratio * (0.65 + 0.35 * Math.sin(i * 0.9));
            ctx.lineTo(xCurr, ledge.y + dip);
          }
          ctx.closePath();

          const capGrad = ctx.createLinearGradient(0, ledge.y - maxH, 0, ledge.y + overhang);
          capGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
          capGrad.addColorStop(0.65, "rgba(236, 246, 255, 0.92)");
          capGrad.addColorStop(1, "rgba(203, 224, 245, 0.86)");
          ctx.fillStyle = capGrad;
          ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
          ctx.shadowBlur = ledge.kind === "icon" ? 3 : 6;
          ctx.shadowOffsetY = 1.5;
          ctx.fill();
          ctx.restore();
        });

        // 4b. Draw soft Claude-style bottom snowbank drift
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, height);
        ctx.lineTo(0, height - currentBank[0]);
        for (let i = 1; i < bankCols - 1; i++) {
          const xCurr = i * SNOWBANK_STEP;
          const yCurr = height - currentBank[i];
          const xNext = (i + 1) * SNOWBANK_STEP;
          const yNext = height - currentBank[i + 1];
          const midX = (xCurr + xNext) * 0.5;
          const midY = (yCurr + yNext) * 0.5;
          ctx.quadraticCurveTo(xCurr, yCurr, midX, midY);
        }
        ctx.lineTo(width, height - currentBank[bankCols - 1]);
        ctx.lineTo(width, height);
        ctx.closePath();

        const bankGrad = ctx.createLinearGradient(0, height - 32, 0, height);
        bankGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
        bankGrad.addColorStop(0.55, "rgba(232, 243, 255, 0.88)");
        bankGrad.addColorStop(1, "rgba(203, 224, 245, 0.85)");
        ctx.fillStyle = bankGrad;
        ctx.shadowColor = "rgba(255, 255, 255, 0.45)";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.restore();

        animId = requestAnimationFrame(renderSnow);
      };

      animId = requestAnimationFrame(renderSnow);

      return () => {
        cancelAnimationFrame(animId);
        window.clearInterval(ledgeSyncInterval);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("resize", onResizeSnow);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
        window.removeEventListener("scroll", syncLedges, { capture: true });
      };
    }

    // ─── FIREWORKS MODES (NEW YEAR & CHINESE NEW YEAR) ───────────────────────
    if (activeEffect === "new-year" || activeEffect === "chinese-new-year") {
    const isCNY = activeEffect === "chinese-new-year";
    const palette = isCNY ? CNY_PALETTE : NEW_YEAR_PALETTE;
    const rockets: FireworkRocket[] = [];
    const sparks: FireworkSpark[] = [];
    const flashes: BurstFlash[] = [];

    const lanternEmbers: LanternEmber[] = isCNY
      ? Array.from({ length: isMobile ? 16 : 34 }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1.4 + Math.random() * 2.2,
          speedY: 0.25 + Math.random() * 0.5,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.012 + Math.random() * 0.015,
          alpha: 0.35 + Math.random() * 0.45,
          color: Math.random() > 0.4 ? "#fbbf24" : "#ef4444",
        }))
      : [];

    const pickColor = () => palette[Math.floor(Math.random() * palette.length)];

    const launchRocket = (targetX?: number, targetY?: number) => {
      const startX = targetX !== undefined ? targetX + (Math.random() - 0.5) * 60 : width * (0.12 + Math.random() * 0.76);
      const destY = targetY !== undefined ? Math.max(70, Math.min(height * 0.65, targetY)) : height * (0.14 + Math.random() * 0.36);
      const destX = targetX !== undefined ? targetX : startX + (Math.random() - 0.5) * 140;
      const flightFrames = 38 + Math.random() * 18;
      const gravity = 0.08;
      const vy = (destY - height - 0.5 * gravity * flightFrames * flightFrames) / flightFrames;
      const vx = (destX - startX) / flightFrames;
      const styles: FireworkRocket["style"][] = isCNY
        ? ["willow", "double-ring", "chrysanthemum", "willow"]
        : ["chrysanthemum", "double-ring", "willow"];

      rockets.push({
        x: startX,
        y: height + 4,
        vx,
        vy,
        targetY: destY,
        color: pickColor(),
        trail: [],
        style: styles[Math.floor(Math.random() * styles.length)],
      });
    };

    const explodeRocket = (rocket: FireworkRocket) => {
      const primaryColor = rocket.color;
      const secondaryColor = isCNY
        ? primaryColor === "#fbbf24" || primaryColor === "#fde047"
          ? "#ef4444"
          : "#fbbf24"
        : pickColor();

      flashes.push({
        x: rocket.x,
        y: rocket.y,
        r: isMobile ? 48 : 74,
        color: primaryColor,
        alpha: 0.42,
      });

      const baseCount = reduceMotion ? 22 : isMobile ? 42 : 76;

      if (rocket.style === "double-ring") {
        const outerCount = Math.floor(baseCount * 0.65);
        const innerCount = Math.floor(baseCount * 0.35);
        for (let i = 0; i < outerCount; i++) {
          const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.08;
          const speed = 3.2 + Math.random() * 2.1;
          sparks.push({
            x: rocket.x,
            y: rocket.y,
            prevX: rocket.x,
            prevY: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.7 + Math.random() * 1.1,
            color: primaryColor,
            alpha: 1,
            decay: 0.013 + Math.random() * 0.01,
            gravity: 0.048,
            drag: 0.968,
            twinkle: Math.random() < 0.45,
          });
        }
        for (let i = 0; i < innerCount; i++) {
          const angle = (Math.PI * 2 * i) / innerCount;
          const speed = 1.6 + Math.random() * 0.9;
          sparks.push({
            x: rocket.x,
            y: rocket.y,
            prevX: rocket.x,
            prevY: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.5 + Math.random() * 0.8,
            color: secondaryColor,
            alpha: 1,
            decay: 0.015 + Math.random() * 0.01,
            gravity: 0.042,
            drag: 0.965,
            twinkle: true,
          });
        }
      } else if (rocket.style === "willow") {
        for (let i = 0; i < baseCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.4 + Math.random() * 3.4;
          sparks.push({
            x: rocket.x,
            y: rocket.y,
            prevX: rocket.x,
            prevY: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.5,
            r: 1.5 + Math.random() * 1.1,
            color: i % 4 === 0 ? secondaryColor : isCNY ? "#fde047" : primaryColor,
            alpha: 1,
            decay: 0.009 + Math.random() * 0.008,
            gravity: 0.072,
            drag: 0.974,
            twinkle: Math.random() < 0.65,
          });
        }
      } else {
        for (let i = 0; i < baseCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.2 + Math.random() * 4.4;
          sparks.push({
            x: rocket.x,
            y: rocket.y,
            prevX: rocket.x,
            prevY: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.4 + Math.random() * 1.3,
            color: Math.random() < 0.75 ? primaryColor : secondaryColor,
            alpha: 1,
            decay: 0.014 + Math.random() * 0.011,
            gravity: 0.052,
            drag: 0.966,
            twinkle: Math.random() < 0.4,
          });
        }
      }
    };

    // Launch an initial celebratory burst right away so the user sees it immediately
    launchRocket();
    if (!isMobile && !reduceMotion) {
      window.setTimeout(() => launchRocket(), 420);
    }

    const onDesktopClick = (e: MouseEvent) => {
      if (reduceMotion) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("button, a, input, textarea, select, [role='menu'], [role='dialog'], .glass")) {
        return;
      }
      launchRocket(e.clientX, e.clientY);
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("click", onDesktopClick, { passive: true });

    let frame = 0;
    let nextLaunchFrame = reduceMotion ? 150 : isMobile ? 75 : 48;

    const renderFireworks = () => {
      if (isHidden) {
        animId = requestAnimationFrame(renderFireworks);
        return;
      }

      frame++;
      ctx.clearRect(0, 0, width, height);

      // Periodic launches
      if (frame >= nextLaunchFrame) {
        launchRocket();
        if (!reduceMotion && !isMobile && Math.random() < 0.28) {
          launchRocket();
        }
        nextLaunchFrame =
          frame + (reduceMotion ? 150 + Math.random() * 80 : isMobile ? 65 + Math.random() * 55 : 42 + Math.random() * 46);
      }

      // Chinese New Year rising golden/crimson lantern embers
      if (isCNY && !reduceMotion) {
        for (let i = 0; i < lanternEmbers.length; i++) {
          const e = lanternEmbers[i];
          e.y -= e.speedY;
          e.x += Math.sin(frame * e.swaySpeed + e.swayPhase) * 0.35;
          if (e.y < -12) {
            e.y = height + 12;
            e.x = Math.random() * width;
          }
          const glow = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 3.5);
          glow.addColorStop(0, e.color === "#fbbf24" ? `rgba(251, 191, 36, ${e.alpha})` : `rgba(239, 68, 68, ${e.alpha})`);
          glow.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r * 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Update & draw rising rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 9) r.trail.shift();

        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.08;

        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          const ratio = (t + 1) / r.trail.length;
          ctx.fillStyle = r.color;
          ctx.globalAlpha = ratio * 0.55;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.1 + ratio * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (r.vy >= 0 || r.y <= r.targetY) {
          explodeRocket(r);
          rockets.splice(i, 1);
        }
      }

      // Draw burst halo flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        fl.alpha -= 0.032;
        fl.r += 2.2;
        if (fl.alpha <= 0) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
        grad.addColorStop(0, fl.color);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalAlpha = fl.alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Update & draw firework sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.prevX = s.x;
        s.prevY = s.y;
        s.vx *= s.drag;
        s.vy *= s.drag;
        s.vy += s.gravity;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker = s.twinkle && frame % 4 < 2 ? 0.45 : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.alpha * flicker);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.r;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(s.prevX, s.prevY);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = Math.max(0, s.alpha * 0.7 * flicker);
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(0.6, s.r * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animId = requestAnimationFrame(renderFireworks);
    };

    animId = requestAnimationFrame(renderFireworks);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", resize);
      window.removeEventListener("click", onDesktopClick);
    };
    }

    // ─── PHILIPPINE OCCASION AMBIENT MODES ───────────────────────────────────
    interface OccasionParticle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      rot: number;
      rotSpeed: number;
      swayPhase: number;
      swaySpeed: number;
      swayAmp: number;
      alpha: number;
      color: string;
      variant: number;
      pulseSpeed: number;
    }

    const PALETTES: Record<string, string[]> = {
      patriotic: ["#0038a8", "#ce1126", "#fcd116", "#ffffff"],
      hearts: ["#fb7185", "#f43f5e", "#fda4af", "#e11d48", "#fecdd3"],
      petals: ["#f9a8d4", "#f472b6", "#fbcfe8", "#fde68a", "#ffffff", "#fda4af"],
      confetti: ["#38bdf8", "#f43f5e", "#facc15", "#34d399", "#a855f7", "#fb923c"],
      sacred: ["#fde68a", "#fbbf24", "#fef3c7", "#ffffff"],
      nature: ["#34d399", "#10b981", "#86efac", "#4ade80", "#a7f3d0"],
      pride: ["#ef4444", "#f97316", "#facc15", "#22c55e", "#3b82f6", "#a855f7"],
      spooky: ["#a855f7", "#f97316", "#7e22ce", "#fb923c", "#c084fc"],
      candles: ["#fbbf24", "#f59e0b", "#fde68a", "#fb923c"],
    };

    const colors = PALETTES[activeEffect] || PALETTES.confetti;
    const speedScale = reduceMotion ? 0.22 : isMobile ? 0.78 : 1;
    const risesUp =
      activeEffect === "hearts" ||
      activeEffect === "sacred" ||
      activeEffect === "pride" ||
      activeEffect === "candles";

    const countBase =
      activeEffect === "candles" || activeEffect === "sacred" || activeEffect === "pride"
        ? isMobile ? 22 : 46
        : activeEffect === "spooky"
          ? isMobile ? 20 : 38
          : isMobile ? 32 : 68;

    const spawnOccasionParticle = (randomY: boolean): OccasionParticle => {
      const size =
        activeEffect === "hearts"
          ? 6 + Math.random() * 7
          : activeEffect === "petals" || activeEffect === "nature"
            ? 5 + Math.random() * 6
            : activeEffect === "confetti" || activeEffect === "patriotic"
              ? 4.5 + Math.random() * 5.5
              : activeEffect === "spooky"
                ? 5 + Math.random() * 6.5
                : activeEffect === "candles"
                  ? 4 + Math.random() * 4.5
                  : 3 + Math.random() * 5;

      const baseSpeed =
        activeEffect === "sacred" || activeEffect === "candles" || activeEffect === "pride"
          ? 0.28 + Math.random() * 0.45
          : activeEffect === "hearts"
            ? 0.45 + Math.random() * 0.7
            : activeEffect === "spooky"
              ? 0.35 + Math.random() * 0.55
              : 0.65 + Math.random() * 1.15;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : risesUp ? height + 20 + Math.random() * 40 : -20 - Math.random() * 40,
        vx:
          activeEffect === "petals" || activeEffect === "nature"
            ? (0.25 + Math.random() * 0.55) * speedScale
            : (Math.random() - 0.5) * 0.35 * speedScale,
        vy: (risesUp ? -baseSpeed : baseSpeed) * speedScale,
        size,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.05 * speedScale,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.012 + Math.random() * 0.02,
        swayAmp: activeEffect === "candles" || activeEffect === "sacred" ? 0.25 : 0.45 + Math.random() * 0.65,
        alpha: 0.38 + Math.random() * 0.48,
        color: colors[Math.floor(Math.random() * colors.length)],
        variant: Math.floor(Math.random() * 3),
        pulseSpeed: 0.03 + Math.random() * 0.04,
      };
    };

    const items: OccasionParticle[] = Array.from({ length: countBase }, () => spawnOccasionParticle(true));

    const pointer = { x: -9999, y: -9999, active: false };
    const onPointerMoveOcc = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onPointerLeaveOcc = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMoveOcc, { passive: true });
    window.addEventListener("pointerleave", onPointerLeaveOcc, { passive: true });

    let frame = 0;
    const renderOccasion = () => {
      if (isHidden) {
        animId = requestAnimationFrame(renderOccasion);
        return;
      }

      frame++;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        p.x += p.vx + Math.sin(frame * p.swaySpeed + p.swayPhase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.rotSpeed;

        // Gentle cursor dispersion so elements never obstruct what the user points at
        if (pointer.active && !reduceMotion) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 72 * 72 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / 72) * 1.4;
            p.x += (dx / dist) * push;
            p.y += (dy / dist) * push;
          }
        }

        if (risesUp && p.y < -30) {
          items[i] = spawnOccasionParticle(false);
          continue;
        }
        if (!risesUp && p.y > height + 30) {
          items[i] = spawnOccasionParticle(false);
          continue;
        }
        if (p.x < -30) p.x = width + 24;
        if (p.x > width + 30) p.x = -24;

        ctx.save();
        ctx.translate(p.x, p.y);
        const pulse = 0.85 + 0.15 * Math.sin(frame * p.pulseSpeed + p.swayPhase);
        ctx.globalAlpha = Math.max(0.1, Math.min(0.92, p.alpha * pulse));

        if (activeEffect === "hearts") {
          ctx.rotate(Math.sin(frame * p.swaySpeed + p.swayPhase) * 0.22);
          const s = p.size * 0.55;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.7);
          ctx.bezierCurveTo(-s * 1.4, -s * 0.35, -s * 0.8, -s * 1.45, 0, -s * 0.55);
          ctx.bezierCurveTo(s * 0.8, -s * 1.45, s * 1.4, -s * 0.35, 0, s * 0.7);
          ctx.fill();
        } else if (activeEffect === "petals" || activeEffect === "nature") {
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(frame * 0.04 + p.swayPhase)));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          if (activeEffect === "nature") {
            ctx.strokeStyle = "rgba(255,255,255,0.35)";
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(-p.size * 0.7, 0);
            ctx.lineTo(p.size * 0.7, 0);
            ctx.stroke();
          }
        } else if (activeEffect === "confetti" || activeEffect === "patriotic") {
          if (activeEffect === "patriotic" && p.color === "#fcd116" && p.variant === 0) {
            // 8-ray Philippine sun mote
            const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.2);
            glow.addColorStop(0, "rgba(252, 209, 22, 0.95)");
            glow.addColorStop(1, "rgba(252, 209, 22, 0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
            ctx.lineWidth = 1;
            for (let r = 0; r < 8; r++) {
              const ang = (Math.PI * 2 * r) / 8 + p.rot * 0.5;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(Math.cos(ang) * p.size * 1.4, Math.sin(ang) * p.size * 1.4);
              ctx.stroke();
            }
          } else {
            ctx.rotate(p.rot);
            const flip = 0.35 + 0.65 * Math.abs(Math.cos(frame * 0.06 + p.swayPhase));
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size * 0.65, -p.size * 0.3 * flip, p.size * 1.3, p.size * 0.6 * flip);
          }
        } else if (activeEffect === "candles") {
          // Warm flickering candlelight halo + teardrop flame
          const flicker = 0.88 + 0.12 * Math.sin(frame * 0.18 + p.swayPhase);
          const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 4.2 * flicker);
          halo.addColorStop(0, "rgba(254, 243, 199, 0.92)");
          halo.addColorStop(0.35, "rgba(245, 158, 11, 0.42)");
          halo.addColorStop(1, "rgba(217, 119, 6, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 4.2 * flicker, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#fffbeb";
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 1.15);
          ctx.quadraticCurveTo(p.size * 0.58, 0, 0, p.size * 0.72);
          ctx.quadraticCurveTo(-p.size * 0.58, 0, 0, -p.size * 1.15);
          ctx.fill();
        } else if (activeEffect === "spooky") {
          if (p.variant === 0) {
            // Subtle flapping bat silhouette
            const flap = Math.sin(frame * 0.16 + p.swayPhase) * p.size * 0.55;
            ctx.fillStyle = "rgba(30, 20, 48, 0.82)";
            ctx.strokeStyle = "rgba(192, 132, 252, 0.35)";
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-p.size * 0.7, -p.size * 0.7 + flap, -p.size * 1.4, flap);
            ctx.quadraticCurveTo(-p.size * 0.6, p.size * 0.35, 0, p.size * 0.25);
            ctx.quadraticCurveTo(p.size * 0.6, p.size * 0.35, p.size * 1.4, flap);
            ctx.quadraticCurveTo(p.size * 0.7, -p.size * 0.7 + flap, 0, 0);
            ctx.fill();
            ctx.stroke();
          } else {
            const wisp = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.8);
            wisp.addColorStop(0, p.color);
            wisp.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = wisp;
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Sacred golden light & Pride prismatic orbs
          const orb = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 3.4);
          orb.addColorStop(0, p.color);
          orb.addColorStop(0.55, `${p.color}55`);
          orb.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = orb;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 3.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "rgba(255,255,255,0.82)";
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, p.size * 0.38), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      animId = requestAnimationFrame(renderOccasion);
    };

    animId = requestAnimationFrame(renderOccasion);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMoveOcc);
      window.removeEventListener("pointerleave", onPointerLeaveOcc);
    };
  }, [activeEffect, reduceMotion]);

  if (!activeEffect) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-seasonal-effect={activeEffect}
      className="pointer-events-none fixed inset-0 z-950"
      style={{ touchAction: "none" }}
    />
  );
}
