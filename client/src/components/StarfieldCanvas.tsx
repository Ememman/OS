import { useEffect, useRef } from "react";
import { useOS, type LiveShowParticleMode } from "../store/useOS";

interface AtmosphericParticle {
  x: number;
  y: number;
  r: number;
  speedY: number;
  swaySpeed: number;
  swayOffset: number;
  baseAlpha: number;
  pulseSpeed: number;
  palette: string;
  isBright?: boolean;
}

function createParticles(
  mode: Exclude<LiveShowParticleMode, "off">,
  width: number,
  height: number,
  isMobile: boolean,
  reduceMotion: boolean
): AtmosphericParticle[] {
  const speedScale = reduceMotion ? 0.15 : isMobile ? 0.65 : 1;

  if (mode === "stars") {
    const count = isMobile ? 28 : 75;
    return Array.from({ length: count }).map((_, i) => {
      const isBright = i % 5 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: isBright ? Math.random() * 1.9 + 1.1 : Math.random() * 1.15 + 0.45,
        speedY: -(Math.random() * 0.05 + 0.01) * speedScale,
        swaySpeed: Math.random() * 0.008 + 0.003,
        swayOffset: Math.random() * Math.PI * 2,
        baseAlpha: isBright ? Math.random() * 0.4 + 0.55 : Math.random() * 0.35 + 0.22,
        pulseSpeed: Math.random() * 0.04 + 0.018,
        isBright,
        palette: i % 3 === 0 ? "white" : i % 3 === 1 ? "gold" : "ice",
      };
    });
  }

  if (mode === "embers") {
    const count = isMobile ? 18 : 48;
    return Array.from({ length: count }).map((_, i) => {
      const isEmber = i % 3 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: isEmber ? Math.random() * 2.6 + 1.2 : Math.random() * 1.4 + 0.6,
        speedY: -(Math.random() * 0.55 + 0.2) * speedScale,
        swaySpeed: Math.random() * 0.025 + 0.014,
        swayOffset: Math.random() * Math.PI * 2,
        baseAlpha: isEmber ? Math.random() * 0.45 + 0.5 : Math.random() * 0.35 + 0.22,
        pulseSpeed: Math.random() * 0.045 + 0.02,
        palette: i % 3 === 0 ? "amber" : i % 3 === 1 ? "coral" : "gold",
      };
    });
  }

  const count = isMobile ? 18 : 44;
  return Array.from({ length: count }).map((_, i) => {
    const isFirefly = i % 3 === 0;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      r: isFirefly ? Math.random() * 2.4 + 1.2 : Math.random() * 1.4 + 0.6,
      speedY: -(Math.random() * 0.36 + 0.1) * speedScale,
      swaySpeed: Math.random() * 0.02 + 0.01,
      swayOffset: Math.random() * Math.PI * 2,
      baseAlpha: isFirefly ? Math.random() * 0.45 + 0.48 : Math.random() * 0.3 + 0.2,
      pulseSpeed: Math.random() * 0.035 + 0.015,
      palette: i % 3 === 0 ? "emerald" : i % 3 === 1 ? "teal" : "amber",
    };
  });
}

export default function StarfieldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesEnabled = useOS((s) => s.particlesEnabled);
  const particleMode = useOS((s) => s.liveShowParticleMode);
  const reduceMotion = useOS((s) => s.reduceMotion);
  const windows = useOS((s) => s.windows);

  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  const isActive = particlesEnabled && particleMode !== "off";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!particlesEnabled || particleMode === "off") {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let isMobile = width < 768;

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      isMobile = width < 768;
    };
    window.addEventListener("resize", onResize, { passive: true });

    const particles = createParticles(particleMode, width, height, isMobile, reduceMotion);

    let mouseX = -1000;
    let mouseY = -1000;
    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };
    if (!isMobile) {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
    }

    let frame = 0;
    const render = () => {
      const hasFullscreenWindow = isMobile && windowsRef.current.some((w) => !w.minimized);
      if (hasFullscreenWindow) {
        animId = requestAnimationFrame(render);
        return;
      }

      frame++;
      if (isMobile && frame % 2 !== 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!reduceMotion) {
          p.y += p.speedY;
          p.x += Math.sin(frame * p.swaySpeed + p.swayOffset) * (particleMode === "stars" ? 0.16 : 0.5);

          if (p.y < -20) {
            p.y = height + 12;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 12;
          if (p.x > width + 20) p.x = -12;
        }

        let mouseBonus = 0;
        if (!isMobile && mouseX !== -1000) {
          const mdx = mouseX - p.x;
          const mdy = mouseY - p.y;
          const mdist = Math.hypot(mdx, mdy);
          if (mdist < 130) mouseBonus = (1 - mdist / 130) * 0.28;
        }

        const pulse = Math.sin(frame * p.pulseSpeed + p.swayOffset);
        const alpha = Math.max(0.08, Math.min(1, p.baseAlpha + pulse * 0.26 + mouseBonus));
        const radius = p.r * (1 + pulse * 0.18);

        if (particleMode === "stars") {
          const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.8);
          if (p.palette === "gold") {
            glow.addColorStop(0, `rgba(254, 240, 138, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(250, 204, 21, ${alpha * 0.35})`);
            glow.addColorStop(1, "rgba(234, 179, 8, 0)");
          } else if (p.palette === "ice") {
            glow.addColorStop(0, `rgba(224, 242, 254, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(186, 230, 253, ${alpha * 0.35})`);
            glow.addColorStop(1, "rgba(125, 211, 252, 0)");
          } else {
            glow.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(241, 245, 249, ${alpha * 0.35})`);
            glow.addColorStop(1, "rgba(255, 255, 255, 0)");
          }

          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3.8, 0, Math.PI * 2);
          ctx.fill();

          if (p.isBright) {
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.65})`;
            ctx.lineWidth = 0.7;
            const spikeLen = radius * 3.4;
            ctx.beginPath();
            ctx.moveTo(p.x - spikeLen, p.y);
            ctx.lineTo(p.x + spikeLen, p.y);
            ctx.moveTo(p.x, p.y - spikeLen);
            ctx.lineTo(p.x, p.y + spikeLen);
            ctx.stroke();
          }

          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.6, radius * 0.72), 0, Math.PI * 2);
          ctx.fill();
        } else if (particleMode === "embers") {
          const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.8);
          if (p.palette === "amber") {
            glow.addColorStop(0, `rgba(251, 191, 36, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(245, 158, 11, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(217, 119, 6, 0)");
          } else if (p.palette === "coral") {
            glow.addColorStop(0, `rgba(251, 146, 60, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(234, 88, 12, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(194, 65, 12, 0)");
          } else {
            glow.addColorStop(0, `rgba(254, 215, 170, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(253, 186, 116, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(249, 115, 22, 0)");
          }

          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 247, 237, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 0.78, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 4);
          if (p.palette === "emerald") {
            glow.addColorStop(0, `rgba(52, 211, 153, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(16, 185, 129, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(5, 150, 105, 0)");
          } else if (p.palette === "teal") {
            glow.addColorStop(0, `rgba(45, 212, 191, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(20, 184, 166, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(13, 148, 136, 0)");
          } else {
            glow.addColorStop(0, `rgba(251, 191, 36, ${Math.min(1, alpha * 0.95)})`);
            glow.addColorStop(0.5, `rgba(245, 158, 11, ${alpha * 0.45})`);
            glow.addColorStop(1, "rgba(217, 119, 6, 0)");
          }

          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle =
            p.palette === "emerald"
              ? `rgba(209, 250, 229, ${alpha})`
              : p.palette === "teal"
              ? `rgba(204, 251, 241, ${alpha})`
              : `rgba(254, 243, 199, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      if (!isMobile) {
        window.removeEventListener("mousemove", onMouseMove);
      }
    };
  }, [particlesEnabled, particleMode, reduceMotion]);

  if (!isActive) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-0 opacity-90"
      style={{ touchAction: "none" }}
    />
  );
}
