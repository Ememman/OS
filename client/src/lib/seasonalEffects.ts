import {
  getPrimaryPhilippineOccasion,
  type PhilippineOccasion,
  type SeasonalEffectKind,
} from "../data/philippineOccasions";

export type ActiveSeasonalEffect = SeasonalEffectKind | null;
export type SeasonalEffectMode = "auto" | SeasonalEffectKind | "off";

export interface SeasonalEffectMeta {
  id: SeasonalEffectKind;
  label: string;
  shortLabel: string;
  description: string;
  schedule: string;
  accentHex: string;
}

export const SEASONAL_EFFECT_ORDER: SeasonalEffectKind[] = [
  "snow",
  "new-year",
  "chinese-new-year",
  "patriotic",
  "hearts",
  "petals",
  "confetti",
  "sacred",
  "nature",
  "pride",
  "spooky",
  "candles",
];

export const SEASONAL_EFFECT_META: Record<SeasonalEffectKind, SeasonalEffectMeta> = {
  snow: {
    id: "snow",
    label: "Christmas Snow",
    shortLabel: "Snow",
    description: "Falling snow & widget/icon snowbank drift — point cursor to clear or erase snow.",
    schedule: "Dec 1 – Dec 29",
    accentHex: "#e0f2fe",
  },
  "new-year": {
    id: "new-year",
    label: "New Year Fireworks",
    shortLabel: "New Year",
    description: "Celebratory multi-color fireworks welcoming the New Year.",
    schedule: "Dec 31 – Jan 2",
    accentHex: "#38bdf8",
  },
  "chinese-new-year": {
    id: "chinese-new-year",
    label: "Chinese New Year",
    shortLabel: "Lunar NY",
    description: "Festive crimson & gold fireworks with floating lantern embers.",
    schedule: "Lunar NY Eve – Day 6",
    accentHex: "#ef4444",
  },
  patriotic: {
    id: "patriotic",
    label: "Philippine National Pride",
    shortLabel: "PH Pride",
    description: "Royal blue, crimson, white & golden sun-ray motes for PH national holidays.",
    schedule: "EDSA, Independence, Heroes, Rizal",
    accentHex: "#fcd116",
  },
  hearts: {
    id: "hearts",
    label: "Love & Family Hearts",
    shortLabel: "Hearts",
    description: "Warm floating blush & crimson hearts for Valentine's, Mother's, Father's & Family Month.",
    schedule: "Feb 14, May, Jun, Sep",
    accentHex: "#f43f5e",
  },
  petals: {
    id: "petals",
    label: "Blossoms & Petals",
    shortLabel: "Petals",
    description: "Drifting floral petals for Panagbenga, Women's Month & Flores de Mayo.",
    schedule: "Panagbenga, Mar, May",
    accentHex: "#f472b6",
  },
  confetti: {
    id: "confetti",
    label: "Philippine Fiesta Confetti",
    shortLabel: "Fiesta",
    description: "Vibrant tumbling festival ribbons for Sinulog, Arts, Teachers', UN & MassKara.",
    schedule: "Sinulog, Kadayawan, Oct",
    accentHex: "#a855f7",
  },
  sacred: {
    id: "sacred",
    label: "Sacred Golden Light",
    shortLabel: "Sacred",
    description: "Serene warm golden light motes for Holy Week, Easter, Traslación & Peace Day.",
    schedule: "Holy Week, Easter, Jan 9",
    accentHex: "#fbbf24",
  },
  nature: {
    id: "nature",
    label: "Nature & Leaves",
    shortLabel: "Nature",
    description: "Fresh emerald leaves & dewdrops for Earth Day, Environment & Nutrition Month.",
    schedule: "Mar 21–22, Apr 22, Jul",
    accentHex: "#34d399",
  },
  pride: {
    id: "pride",
    label: "Pride Prism",
    shortLabel: "Pride",
    description: "Iridescent prismatic rainbow light orbs celebrating Pride Month.",
    schedule: "June (Pride Month)",
    accentHex: "#ec4899",
  },
  spooky: {
    id: "spooky",
    label: "Halloween Night",
    shortLabel: "Halloween",
    description: "Atmospheric violet mist, amber embers & nocturnal silhouettes for Halloween.",
    schedule: "Oct 28 – Oct 31",
    accentHex: "#f97316",
  },
  candles: {
    id: "candles",
    label: "Undas Candlelight",
    shortLabel: "Undas",
    description: "Peaceful warm flickering candlelights honoring All Saints' & All Souls' Day.",
    schedule: "Nov 1 – Nov 2",
    accentHex: "#f59e0b",
  },
};

/**
 * Resolves today's primary Philippine occasion & corresponding seasonal effect.
 */
export function detectSeasonalOccasion(date: Date = new Date()): {
  occasion: PhilippineOccasion | null;
  effect: ActiveSeasonalEffect;
} {
  const occasion = getPrimaryPhilippineOccasion(date);
  return {
    occasion,
    effect: occasion ? occasion.effect : null,
  };
}

export function detectSeasonalEffect(date: Date = new Date()): ActiveSeasonalEffect {
  return detectSeasonalOccasion(date).effect;
}

export function resolveActiveSeasonalEffect(
  mode: SeasonalEffectMode,
  date: Date = new Date()
): ActiveSeasonalEffect {
  if (mode === "off") return null;
  if (mode === "auto") return detectSeasonalEffect(date);
  if (mode in SEASONAL_EFFECT_META) return mode;
  return null;
}

export function getSeasonalModeLabel(
  mode: SeasonalEffectMode,
  activeEffect: ActiveSeasonalEffect,
  date: Date = new Date()
): string {
  if (mode === "off") return "Off";
  if (mode === "auto") {
    const { occasion } = detectSeasonalOccasion(date);
    if (occasion) return `Auto · ${occasion.name}`;
    return activeEffect ? `Auto (${SEASONAL_EFFECT_META[activeEffect].shortLabel})` : "Auto (Standby)";
  }
  return SEASONAL_EFFECT_META[mode]?.shortLabel || "Auto";
}
