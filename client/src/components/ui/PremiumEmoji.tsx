import { useId } from "react";

export interface PremiumEmojiChoice {
  unicode: string;
  key: string;
  label: string;
}

export const PREMIUM_QUICK_EMOJIS: PremiumEmojiChoice[] = [
  { unicode: "👍", key: "thumbsup", label: "Like" },
  { unicode: "❤️", key: "heart", label: "Love" },
  { unicode: "🔥", key: "flame", label: "Fire" },
  { unicode: "😂", key: "laugh", label: "Haha" },
  { unicode: "🚀", key: "rocket", label: "Rocket" },
  { unicode: "🎉", key: "party", label: "Celebrate" },
  { unicode: "☕", key: "coffee", label: "Coffee" },
  { unicode: "💙", key: "blueheart", label: "Blue Heart" },
  { unicode: "✨", key: "sparkle", label: "Sparkles" },
  { unicode: "💯", key: "hundred", label: "100" },
  { unicode: "⚡", key: "zap", label: "Zap" },
  { unicode: "👑", key: "crown", label: "Crown" },
];

const UNICODE_TO_EMOJI_KEY: Record<string, string> = {
  "👍": "thumbsup",
  thumbsup: "thumbsup",
  "❤️": "heart",
  "❤": "heart",
  heart: "heart",
  "🔥": "flame",
  flame: "flame",
  "😂": "laugh",
  "😆": "laugh",
  smile: "laugh",
  laugh: "laugh",
  "🚀": "rocket",
  rocket: "rocket",
  "🎉": "party",
  party: "party",
  "☕": "coffee",
  coffee: "coffee",
  "💙": "blueheart",
  blueheart: "blueheart",
  "✨": "sparkle",
  sparkle: "sparkle",
  "🙌": "sparkle",
  "💯": "hundred",
  hundred: "hundred",
  "⚡": "zap",
  zap: "zap",
  "👑": "crown",
  crown: "crown",
  "👋": "wave",
  wave: "wave",
};

export function isPremiumEmojiText(text: string): boolean {
  const trimmed = (text || "").trim();
  if (!trimmed || trimmed.length > 8) return false;
  return Boolean(UNICODE_TO_EMOJI_KEY[trimmed]);
}

/**
 * Glossy, Fluent/Apple-inspired vector SVG emoji renderer so chat reactions,
 * quick-emoji buttons, and single-emoji messages look crisp and premium on every OS.
 */
export function PremiumEmoji({
  emoji,
  size = 20,
  className = "",
}: {
  emoji: string;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const key = UNICODE_TO_EMOJI_KEY[(emoji || "").trim()];

  if (!key) {
    return (
      <span
        className={`inline-flex items-center justify-center leading-none select-none ${className}`}
        style={{ fontSize: size * 0.9 }}
      >
        {emoji}
      </span>
    );
  }

  switch (key) {
    case "heart":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={`ht-${uid}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#ff7aa2" />
              <stop offset="48%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#9f1239" />
            </radialGradient>
          </defs>
          <path
            d="M16 28.2C16 28.2 4 20.6 4 11.8C4 7.7 7.2 4.5 11.2 4.5C13.6 4.5 15.6 5.7 16 7.4C16.4 5.7 18.4 4.5 20.8 4.5C24.8 4.5 28 7.7 28 11.8C28 20.6 16 28.2 16 28.2Z"
            fill={`url(#ht-${uid})`}
          />
          <ellipse cx="10.8" cy="10.2" rx="3" ry="1.8" transform="rotate(-28 10.8 10.2)" fill="rgba(255,255,255,0.45)" />
        </svg>
      );

    case "blueheart":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={`bh-${uid}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </radialGradient>
          </defs>
          <path
            d="M16 28.2C16 28.2 4 20.6 4 11.8C4 7.7 7.2 4.5 11.2 4.5C13.6 4.5 15.6 5.7 16 7.4C16.4 5.7 18.4 4.5 20.8 4.5C24.8 4.5 28 7.7 28 11.8C28 20.6 16 28.2 16 28.2Z"
            fill={`url(#bh-${uid})`}
          />
          <ellipse cx="10.8" cy="10.2" rx="3" ry="1.8" transform="rotate(-28 10.8 10.2)" fill="rgba(255,255,255,0.5)" />
        </svg>
      );

    case "thumbsup":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`tu-${uid}`} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id={`tuc-${uid}`} x1="4" y1="14" x2="11" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>
          </defs>
          <rect x="4" y="14" width="6.5" height="13" rx="2.2" fill={`url(#tuc-${uid})`} />
          <path
            d="M12 14.5L15.6 6.8C16.2 5.4 18 5 19.2 5.9C20.2 6.7 20.4 8.2 19.9 9.5L18.7 12.5H24.6C26.4 12.5 27.7 14.1 27.4 15.9L26 23.8C25.7 25.6 24.1 27 22.2 27H13.2C12.5 27 12 26.4 12 25.7V14.5Z"
            fill={`url(#tu-${uid})`}
          />
          <path d="M15.2 12.5L17.4 7.8" stroke="rgba(255,255,255,0.5)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case "flame":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`fl-${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="45%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <path
            d="M16.8 3C16.8 3 24.5 9.2 24.5 17.2C24.5 23.4 20.6 28.5 15.5 28.5C10.1 28.5 6.8 24.2 6.8 18.8C6.8 15.1 8.8 11.7 10.6 9.8C10.6 12.1 11.9 13.5 13 13.8C12.3 9.7 14.2 5.4 16.8 3Z"
            fill={`url(#fl-${uid})`}
          />
          <path
            d="M16 14.8C16 14.8 20 18.2 20 22C20 24.8 18.1 26.8 15.8 26.8C13.4 26.8 11.8 24.9 11.8 22.4C11.8 19.6 14.1 16.9 16 14.8Z"
            fill="#fef08a"
            opacity="0.9"
          />
        </svg>
      );

    case "laugh":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={`lg-${uid}`} cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="12.5" fill={`url(#lg-${uid})`} />
          <path d="M9.5 13C10.4 11.4 12.4 11.4 13.3 13" stroke="#713f12" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M18.7 13C19.6 11.4 21.6 11.4 22.5 13" stroke="#713f12" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M10 17.5H22C21.5 21.6 19.1 24.2 16 24.2C12.9 24.2 10.5 21.6 10 17.5Z" fill="#7c2d12" />
          <path d="M11.3 17.5H20.7V19.3H11.3V17.5Z" fill="#ffffff" />
          <circle cx="7.4" cy="16.4" r="2.2" fill="#38bdf8" />
          <circle cx="24.6" cy="16.4" r="2.2" fill="#38bdf8" />
        </svg>
      );

    case "rocket":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`rk-${uid}`} x1="10" y1="6" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <linearGradient id={`rkf-${uid}`} x1="6" y1="20" x2="12" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path d="M9 17.5L5.5 21.5L10.5 21.8L12.5 26.5L16.2 22.8" fill="#ef4444" />
          <path d="M10.5 21.8C8.4 22.2 6.8 23.8 6.5 25.8C8.5 25.5 10.2 24 10.5 21.8Z" fill={`url(#rkf-${uid})`} />
          <path d="M26.8 5.2C20.5 5.4 14.8 8.7 11.2 14.5L17.5 20.8C23.3 17.2 26.6 11.5 26.8 5.2Z" fill={`url(#rk-${uid})`} />
          <path d="M26.8 5.2C24.2 5.3 21.8 6.1 19.7 7.4L24.6 12.3C25.9 10.2 26.7 7.8 26.8 5.2Z" fill="#ef4444" />
          <circle cx="18.2" cy="13.8" r="2.7" fill="#38bdf8" stroke="#1e293b" strokeWidth="1.2" />
        </svg>
      );

    case "party":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`pt-${uid}`} x1="7" y1="14" x2="18" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f97316" />
            </linearGradient>
          </defs>
          <path d="M6 26L11.5 11.5L20.5 20.5L6 26Z" fill={`url(#pt-${uid})`} />
          <path d="M11.5 11.5L20.5 20.5" stroke="#fef08a" strokeWidth="1.6" />
          <circle cx="19" cy="9" r="2.1" fill="#f43f5e" />
          <circle cx="25" cy="14" r="2" fill="#38bdf8" />
          <circle cx="24" cy="7" r="1.6" fill="#a855f7" />
          <path d="M15 7L16.5 10.5M22 18L26 19" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "coffee":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`cf-${uid}`} x1="6" y1="12" x2="23" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
          </defs>
          <path d="M11 8.5C11 7 12.2 6.5 12.2 5" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 8C16 6.5 17.2 6 17.2 4.5" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22 14H24.2C25.9 14 27.2 15.3 27.2 17C27.2 18.7 25.9 20 24.2 20H22" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6.5 12.5H22.5V19.5C22.5 23.4 19.4 26.5 15.5 26.5H13.5C9.6 26.5 6.5 23.4 6.5 19.5V12.5Z" fill={`url(#cf-${uid})`} />
          <ellipse cx="14.5" cy="12.5" rx="8" ry="2.2" fill="#78350f" />
        </svg>
      );

    case "sparkle":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`sp-${uid}`} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M14.5 4L16.9 11.1L24 13.5L16.9 15.9L14.5 23L12.1 15.9L5 13.5L12.1 11.1L14.5 4Z" fill={`url(#sp-${uid})`} />
          <path d="M23.5 17.5L24.8 21.2L28.5 22.5L24.8 23.8L23.5 27.5L22.2 23.8L18.5 22.5L22.2 21.2L23.5 17.5Z" fill="#fde047" />
        </svg>
      );

    case "hundred":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`hd-${uid}`} x1="5" y1="6" x2="27" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>
          <text x="16" y="20" textAnchor="middle" fill={`url(#hd-${uid})`} fontSize="13.5" fontWeight="900" fontFamily="Inter, system-ui, sans-serif">
            100
          </text>
          <path d="M6 23.5H26M8 26.8H24" stroke={`url(#hd-${uid})`} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case "zap":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`zp-${uid}`} x1="12" y1="3" x2="20" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>
          <path d="M18.2 3.5L7.5 17.5H15.2L13.6 28.5L24.5 14.5H16.8L18.2 3.5Z" fill={`url(#zp-${uid})`} />
        </svg>
      );

    case "crown":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`cr-${uid}`} x1="6" y1="7" x2="26" y2="25" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path d="M5 23L7.5 10.5L13.5 15.5L16 8.5L18.5 15.5L24.5 10.5L27 23H5Z" fill={`url(#cr-${uid})`} />
          <rect x="6" y="23.5" width="20" height="3" rx="1.4" fill="#b45309" />
          <circle cx="16" cy="7.5" r="1.8" fill="#fef08a" />
          <circle cx="7" cy="9.8" r="1.5" fill="#fde047" />
          <circle cx="25" cy="9.8" r="1.5" fill="#fde047" />
        </svg>
      );

    default:
      return (
        <span
          className={`inline-flex items-center justify-center leading-none select-none ${className}`}
          style={{ fontSize: size * 0.9 }}
        >
          {emoji}
        </span>
      );
  }
}
