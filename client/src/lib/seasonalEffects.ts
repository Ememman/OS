export type ActiveSeasonalEffect = "snow" | "new-year" | "chinese-new-year" | null;
export type SeasonalEffectMode = "auto" | "snow" | "new-year" | "chinese-new-year" | "off";

export interface SeasonalEffectMeta {
  id: Exclude<ActiveSeasonalEffect, null>;
  label: string;
  shortLabel: string;
  description: string;
  schedule: string;
}

/**
 * Exact Gregorian dates (month 1-12, day 1-31) for Chinese New Year (Lunar New Year).
 * Covers 2024 through 2040 so the effect automatically triggers every year.
 */
const CHINESE_NEW_YEAR_DATES: Record<number, [month: number, day: number]> = {
  2024: [2, 10],
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
  2036: [1, 28],
  2037: [2, 15],
  2038: [2, 4],
  2039: [1, 24],
  2040: [2, 12],
};

export const SEASONAL_EFFECT_META: Record<Exclude<ActiveSeasonalEffect, null>, SeasonalEffectMeta> = {
  snow: {
    id: "snow",
    label: "December Snow",
    shortLabel: "Snow",
    description: "Gentle falling snow & soft snowbank drift — point your cursor to clear or erase snow.",
    schedule: "Dec 1 – Dec 29",
  },
  "new-year": {
    id: "new-year",
    label: "New Year Fireworks",
    shortLabel: "New Year",
    description: "Celebratory multi-color fireworks welcoming the New Year.",
    schedule: "Dec 30 – Jan 2",
  },
  "chinese-new-year": {
    id: "chinese-new-year",
    label: "Chinese New Year",
    shortLabel: "Lunar NY",
    description: "Festive crimson & gold Lunar New Year fireworks with floating lantern embers.",
    schedule: "Lunar NY Eve – Day 6",
  },
};

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function isWithinChineseNewYearWindow(date: Date): boolean {
  const year = date.getFullYear();
  const entry = CHINESE_NEW_YEAR_DATES[year];
  if (!entry) return false;

  const [cnyMonth, cnyDay] = entry;
  const cnyMs = new Date(year, cnyMonth - 1, cnyDay).getTime();
  const currentMs = startOfLocalDay(date);
  const diffDays = Math.round((currentMs - cnyMs) / 86_400_000);

  // Active from Lunar New Year's Eve (-1) through Day 6 (+5)
  return diffDays >= -1 && diffDays <= 5;
}

/**
 * Detects which seasonal holiday effect should automatically run for a given date.
 * Priority:
 *   1. New Year fireworks: Dec 30 – Jan 2 (when New Year is coming & New Year's Day)
 *   2. Chinese New Year fireworks: Lunar New Year's Eve through Day 6
 *   3. Christmas / December Snow: Dec 1 – Dec 29
 */
export function detectSeasonalEffect(date: Date = new Date()): ActiveSeasonalEffect {
  const month = date.getMonth() + 1; // 1–12
  const day = date.getDate(); // 1–31

  // New Year countdown & celebration (Dec 30 – Jan 2)
  if ((month === 12 && day >= 30) || (month === 1 && day <= 2)) {
    return "new-year";
  }

  // Chinese New Year (Lunar New Year)
  if (isWithinChineseNewYearWindow(date)) {
    return "chinese-new-year";
  }

  // December / Christmas season
  if (month === 12) {
    return "snow";
  }

  return null;
}

/**
 * Resolves the active seasonal effect given the user's selected mode and current date.
 */
export function resolveActiveSeasonalEffect(
  mode: SeasonalEffectMode,
  date: Date = new Date()
): ActiveSeasonalEffect {
  if (mode === "off") return null;
  if (mode === "auto") return detectSeasonalEffect(date);
  return mode;
}

export function getSeasonalModeLabel(mode: SeasonalEffectMode, activeEffect: ActiveSeasonalEffect): string {
  if (mode === "off") return "Off";
  if (mode === "auto") {
    return activeEffect ? `Auto (${SEASONAL_EFFECT_META[activeEffect].shortLabel})` : "Auto (Standby)";
  }
  return SEASONAL_EFFECT_META[mode].shortLabel;
}
