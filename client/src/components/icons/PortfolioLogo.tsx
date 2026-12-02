import * as React from "react";

interface PortfolioLogoProps extends React.SVGProps<SVGSVGElement> {
  variant?: "badge" | "glyph";
}

export const PortfolioLogo = ({
  variant = "badge",
  className = "w-full h-full",
  ...props
}: PortfolioLogoProps) => {
  const uid = React.useId().replace(/:/g, "");
  const id = (name: string) => `pos-code-${name}-${uid}`;

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <defs>
        {/* Soft ambient radial glow behind 3D </> mark */}
        <radialGradient id={id("glow")} cx="50%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.3" />
          <stop offset="65%" stopColor="#4F46E5" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0" />
        </radialGradient>

        {/* Left chevron glossy 3D face (sky -> blue -> indigo) */}
        <linearGradient
          id={id("left-face")}
          x1="6"
          y1="27"
          x2="37"
          y2="74"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="25%" stopColor="#60A5FA" />
          <stop offset="62%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>

        {/* Right chevron glossy 3D face (sky -> royal blue -> indigo -> violet) */}
        <linearGradient
          id={id("right-face")}
          x1="63"
          y1="27"
          x2="94"
          y2="74"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="28%" stopColor="#3B82F6" />
          <stop offset="68%" stopColor="#4338CA" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>

        {/* Upper specular glass sheen */}
        <linearGradient
          id={id("glass-sheen")}
          x1="50"
          y1="24"
          x2="50"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
          <stop offset="55%" stopColor="#BAE6FD" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        {/* Left / front illuminated 3D bevel */}
        <linearGradient
          id={id("bevel-left")}
          x1="6"
          y1="48"
          x2="37"
          y2="80"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>

        {/* Right / deeper shadow 3D bevel */}
        <linearGradient
          id={id("bevel-right")}
          x1="63"
          y1="52"
          x2="94"
          y2="80"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="55%" stopColor="#312E81" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>

        {/* Inner shaded underside bevel */}
        <linearGradient
          id={id("bevel-inner")}
          x1="18"
          y1="34"
          x2="37"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="60%" stopColor="#312E81" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </linearGradient>

        {/* Center / slash luminous cyan-ice 3D face */}
        <linearGradient
          id={id("slash-face")}
          x1="58"
          y1="16"
          x2="42"
          y2="82"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="26%" stopColor="#A5F3FC" />
          <stop offset="62%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>

        {/* Center / slash 3D extruded bevel */}
        <linearGradient
          id={id("slash-bevel")}
          x1="62"
          y1="20"
          x2="42"
          y2="86"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>

        {/* Outer floating drop shadow */}
        <filter
          id={id("shadow")}
          x="-25%"
          y="-25%"
          width="150%"
          height="155%"
        >
          <feDropShadow
            dx="0"
            dy="4.5"
            stdDeviation="3.8"
            floodColor="#020617"
            floodOpacity="0.44"
          />
        </filter>

        {/* Detail elevation shadow for the center / slash */}
        <filter
          id={id("detail-shadow")}
          x="-30%"
          y="-30%"
          width="160%"
          height="160%"
        >
          <feDropShadow
            dx="0"
            dy="2.5"
            stdDeviation="2"
            floodColor="#0F172A"
            floodOpacity="0.48"
          />
        </filter>
      </defs>

      {/* Ambient radial glow for badge variant */}
      {variant === "badge" && (
        <circle cx="50" cy="50" r="46" fill={`url(#${id("glow")})`} />
      )}

      {/* ============================= */}
      {/* 3D SCULPTED < AND > CHEVRONS  */}
      {/* ============================= */}
      <g filter={`url(#${id("shadow")})`}>
        {/* --- Left Chevron < 3D Bevels --- */}
        <path
          d="M 18 50 L 36 33.5 L 36 39.8 L 18 56.3 Z"
          fill={`url(#${id("bevel-inner")})`}
        />
        <path
          d="M 6 50 L 30 72.5 L 30 78.8 L 6 56.3 Z"
          fill={`url(#${id("bevel-left")})`}
        />
        <path
          d="M 30 72.5 L 36 66.5 L 36 72.8 L 30 78.8 Z"
          fill={`url(#${id("bevel-right")})`}
        />
        {/* Left Chevron Front Glossy Face */}
        <path
          d="M 6 50 L 30 27.5 L 36 33.5 L 18 50 L 36 66.5 L 30 72.5 Z"
          fill={`url(#${id("left-face")})`}
        />
        {/* Left Chevron Upper Glass Sheen */}
        <path
          d="M 6 50 L 30 27.5 L 36 33.5 L 18 50 Z"
          fill={`url(#${id("glass-sheen")})`}
        />
        {/* Crisp 3D Top Specular Edge */}
        <path
          d="M 7.5 48.6 L 30 28.4 L 35 33.4"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.86"
        />
        {/* Subtle front rim */}
        <path
          d="M 7.6 51.3 L 30 71.6 L 35 66.6"
          stroke="#BAE6FD"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.45"
        />

        {/* --- Right Chevron > 3D Bevels --- */}
        <path
          d="M 64 33.5 L 82 50 L 82 56.3 L 64 39.8 Z"
          fill={`url(#${id("bevel-left")})`}
        />
        <path
          d="M 64 66.5 L 70 72.5 L 70 78.8 L 64 72.8 Z"
          fill={`url(#${id("bevel-left")})`}
        />
        <path
          d="M 94 50 L 70 72.5 L 70 78.8 L 94 56.3 Z"
          fill={`url(#${id("bevel-right")})`}
        />
        {/* Right Chevron Front Glossy Face */}
        <path
          d="M 70 27.5 L 94 50 L 70 72.5 L 64 66.5 L 82 50 L 64 33.5 Z"
          fill={`url(#${id("right-face")})`}
        />
        {/* Right Chevron Upper Glass Sheen */}
        <path
          d="M 70 27.5 L 94 50 L 82 50 L 64 33.5 Z"
          fill={`url(#${id("glass-sheen")})`}
        />
        {/* Crisp 3D Top Specular Edge */}
        <path
          d="M 65 33.4 L 70 28.4 L 92.5 48.6"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.82"
        />
        {/* Subtle front rim */}
        <path
          d="M 65 66.6 L 70 71.6 L 92.4 51.3"
          stroke="#BAE6FD"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.4"
        />
      </g>

      {/* ============================= */}
      {/* 3D LUMINOUS CENTER SLASH /    */}
      {/* ============================= */}
      <g filter={`url(#${id("detail-shadow")})`}>
        {/* Right-side & bottom extruded 3D bevel */}
        <path
          d="M 62 17 L 62 23.3 L 46.5 86.3 L 38 86.3 L 38 80 L 46.5 80 Z"
          fill={`url(#${id("slash-bevel")})`}
        />
        {/* Slash Front Luminous Glossy Face */}
        <path
          d="M 53.5 17 L 62 17 L 46.5 80 L 38 80 Z"
          fill={`url(#${id("slash-face")})`}
        />
        {/* Top & Left Specular Glass Highlight */}
        <path
          d="M 61 17.9 L 54.1 17.9 L 41.8 67.8"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.9"
        />
        {/* Bottom rim bounce */}
        <path
          d="M 39.4 79.1 L 45.8 79.1"
          stroke="#E0F2FE"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeOpacity="0.6"
        />
      </g>
    </svg>
  );
};

export const PORTFOLIO_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><defs><radialGradient id="pos-code-glow" cx="50%" cy="48%" r="48%"><stop offset="0%" stop-color="#3B82F6" stop-opacity="0.3"/><stop offset="65%" stop-color="#4F46E5" stop-opacity="0.1"/><stop offset="100%" stop-color="#020617" stop-opacity="0"/></radialGradient><linearGradient id="pos-code-left-face" x1="6" y1="27" x2="37" y2="74" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#E0F2FE"/><stop offset="25%" stop-color="#60A5FA"/><stop offset="62%" stop-color="#2563EB"/><stop offset="100%" stop-color="#4338CA"/></linearGradient><linearGradient id="pos-code-right-face" x1="63" y1="27" x2="94" y2="74" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#BAE6FD"/><stop offset="28%" stop-color="#3B82F6"/><stop offset="68%" stop-color="#4338CA"/><stop offset="100%" stop-color="#6D28D9"/></linearGradient><linearGradient id="pos-code-glass-sheen" x1="50" y1="24" x2="50" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.62"/><stop offset="55%" stop-color="#BAE6FD" stop-opacity="0.18"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient><linearGradient id="pos-code-bevel-left" x1="6" y1="48" x2="37" y2="80" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="55%" stop-color="#2563EB"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient><linearGradient id="pos-code-bevel-right" x1="63" y1="52" x2="94" y2="80" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#1E3A8A"/><stop offset="55%" stop-color="#312E81"/><stop offset="100%" stop-color="#4C1D95"/></linearGradient><linearGradient id="pos-code-bevel-inner" x1="18" y1="34" x2="37" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#1D4ED8"/><stop offset="60%" stop-color="#312E81"/><stop offset="100%" stop-color="#1E1B4B"/></linearGradient><linearGradient id="pos-code-slash-face" x1="58" y1="16" x2="42" y2="82" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="26%" stop-color="#A5F3FC"/><stop offset="62%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient><linearGradient id="pos-code-slash-bevel" x1="62" y1="20" x2="42" y2="86" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#0284C7"/><stop offset="55%" stop-color="#1D4ED8"/><stop offset="100%" stop-color="#1E3A8A"/></linearGradient><filter id="pos-code-shadow" x="-25%" y="-25%" width="150%" height="155%"><feDropShadow dx="0" dy="4.5" stdDeviation="3.8" flood-color="#020617" flood-opacity="0.44"/></filter><filter id="pos-code-detail-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#0F172A" flood-opacity="0.48"/></filter></defs><circle cx="50" cy="50" r="46" fill="url(#pos-code-glow)"/><g filter="url(#pos-code-shadow)"><path d="M 18 50 L 36 33.5 L 36 39.8 L 18 56.3 Z" fill="url(#pos-code-bevel-inner)"/><path d="M 6 50 L 30 72.5 L 30 78.8 L 6 56.3 Z" fill="url(#pos-code-bevel-left)"/><path d="M 30 72.5 L 36 66.5 L 36 72.8 L 30 78.8 Z" fill="url(#pos-code-bevel-right)"/><path d="M 6 50 L 30 27.5 L 36 33.5 L 18 50 L 36 66.5 L 30 72.5 Z" fill="url(#pos-code-left-face)"/><path d="M 6 50 L 30 27.5 L 36 33.5 L 18 50 Z" fill="url(#pos-code-glass-sheen)"/><path d="M 7.5 48.6 L 30 28.4 L 35 33.4" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.86"/><path d="M 7.6 51.3 L 30 71.6 L 35 66.6" stroke="#BAE6FD" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.45"/><path d="M 64 33.5 L 82 50 L 82 56.3 L 64 39.8 Z" fill="url(#pos-code-bevel-left)"/><path d="M 64 66.5 L 70 72.5 L 70 78.8 L 64 72.8 Z" fill="url(#pos-code-bevel-left)"/><path d="M 94 50 L 70 72.5 L 70 78.8 L 94 56.3 Z" fill="url(#pos-code-bevel-right)"/><path d="M 70 27.5 L 94 50 L 70 72.5 L 64 66.5 L 82 50 L 64 33.5 Z" fill="url(#pos-code-right-face)"/><path d="M 70 27.5 L 94 50 L 82 50 L 64 33.5 Z" fill="url(#pos-code-glass-sheen)"/><path d="M 65 33.4 L 70 28.4 L 92.5 48.6" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.82"/><path d="M 65 66.6 L 70 71.6 L 92.4 51.3" stroke="#BAE6FD" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.4"/></g><g filter="url(#pos-code-detail-shadow)"><path d="M 62 17 L 62 23.3 L 46.5 86.3 L 38 86.3 L 38 80 L 46.5 80 Z" fill="url(#pos-code-slash-bevel)"/><path d="M 53.5 17 L 62 17 L 46.5 80 L 38 80 Z" fill="url(#pos-code-slash-face)"/><path d="M 61 17.9 L 54.1 17.9 L 41.8 67.8" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/><path d="M 39.4 79.1 L 45.8 79.1" stroke="#E0F2FE" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.6"/></g></svg>`;

export const PORTFOLIO_FAVICON_DATA_URI = `data:image/svg+xml,${encodeURIComponent(PORTFOLIO_LOGO_SVG)}`;

export default PortfolioLogo;
