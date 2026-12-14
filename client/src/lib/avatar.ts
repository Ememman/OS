import { Avatar, Style } from "@dicebear/core";
import loreleiJson from "@dicebear/styles/lorelei.json";
import botttsJson from "@dicebear/styles/bottts.json";
import avataaarsJson from "@dicebear/styles/avataaars.json";
import shapesJson from "@dicebear/styles/shapes.json";
import thumbsJson from "@dicebear/styles/thumbs.json";

export interface AvatarStyleOption {
  id: string;
  label: string;
  description: string;
}

export const AVATAR_STYLES: AvatarStyleOption[] = [
  { id: "lorelei", label: "Portraits", description: "Modern refined illustrated portraits" },
  { id: "bottts", label: "Robots", description: "Tech & cybernetic engineering avatars" },
  { id: "avataaars", label: "Personas", description: "Diverse expressive avatars" },
  { id: "shapes", label: "Geometric", description: "Minimalist abstract vector shapes" },
  { id: "thumbs", label: "Playful", description: "Subtle friendly thumb moods" },
];

export const PRESET_SEEDS: Record<string, string[]> = {
  lorelei: ["Julian", "Elena", "Marcus", "Aria", "Maya", "Sora"],
  bottts: ["Nexus7", "ByteWave", "AeroBot", "CyberNova", "PixelPulse", "Vortex"],
  avataaars: ["Jordan", "Taylor", "Morgan", "Casey", "Devon", "Sam"],
  shapes: ["Matrix", "Prism", "Echo", "Aura", "Quantum", "Orbit"],
  thumbs: ["Calm", "Happy", "Chill", "Wink", "Cheer", "Zen"],
};

const styleInstances: Record<string, Style<any>> = {
  lorelei: new Style(loreleiJson as any),
  bottts: new Style(botttsJson as any),
  avataaars: new Style(avataaarsJson as any),
  shapes: new Style(shapesJson as any),
  thumbs: new Style(thumbsJson as any),
};

const avatarCache = new Map<string, string>();

export function generateAvatarDataUri(style: string, seed: string): string {
  const cleanStyle = style.toLowerCase().trim() || "lorelei";
  const cleanSeed = (seed || "guest").trim();
  const cacheKey = `${cleanStyle}:${cleanSeed}`;

  if (avatarCache.has(cacheKey)) {
    return avatarCache.get(cacheKey)!;
  }

  const styleObj = styleInstances[cleanStyle];
  if (styleObj) {
    try {
      const avatar = new Avatar(styleObj, {
        seed: cleanSeed,
      });
      const dataUri = avatar.toDataUri();
      avatarCache.set(cacheKey, dataUri);
      return dataUri;
    } catch {
    }
  }

  const fallbackUri = `https://api.dicebear.com/9.x/${cleanStyle}/svg?seed=${encodeURIComponent(cleanSeed)}`;
  avatarCache.set(cacheKey, fallbackUri);
  return fallbackUri;
}

export function resolveAvatarSrc(avatarStr?: string, fallbackSeed = "guest"): string {
  if (!avatarStr || !avatarStr.trim()) {
    return generateAvatarDataUri("lorelei", fallbackSeed);
  }

  const trimmed = avatarStr.trim();

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:image/")) {
    return trimmed;
  }

  if (trimmed.includes(":")) {
    const [style, ...seedParts] = trimmed.split(":");
    const seed = seedParts.join(":");
    return generateAvatarDataUri(style, seed || fallbackSeed);
  }

  return generateAvatarDataUri("lorelei", trimmed);
}
