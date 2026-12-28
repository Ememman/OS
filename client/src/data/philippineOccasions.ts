export type OccasionCategory =
  | "HOLIDAY"
  | "NATIONAL_EVENT"
  | "RELIGIOUS"
  | "CULTURAL"
  | "SCHOOL_EVENT"
  | "INTERNATIONAL"
  | "AWARENESS"
  | "MONTH_LONG"
  | "WEEK_LONG"
  | "FESTIVAL"
  | "POPULAR";

export type SeasonalEffectKind =
  | "snow"
  | "new-year"
  | "chinese-new-year"
  | "patriotic"
  | "hearts"
  | "petals"
  | "confetti"
  | "sacred"
  | "nature"
  | "pride"
  | "spooky"
  | "candles";

export interface PhilippineOccasion {
  id: string;
  name: string;
  description: string;
  categories: OccasionCategory[];
  isHoliday: boolean;
  holidayType?: "Regular Holiday" | "Special Non-Working" | "Special Working";
  effect: SeasonalEffectKind;
  /** Higher priority wins when multiple occasions overlap on the same date */
  priority: number;
  /** Start and end dates (inclusive) for the resolved year */
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
}

/**
 * Exact Gregorian dates (month 1–12, day 1–31) for Chinese New Year (2024–2040).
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

/**
 * Anonymous Gregorian Computus algorithm — returns exact Easter Sunday for any year.
 */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/** Returns the Nth weekday (0=Sun..6=Sat) of a given month (1–12). */
function getNthWeekdayOfMonth(year: number, month: number, weekday: number, nth: number): Date {
  const first = new Date(year, month - 1, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month - 1, 1 + offset + (nth - 1) * 7);
}

/** Returns the last weekday (0=Sun..6=Sat) of a given month (1–12). */
function getLastWeekdayOfMonth(year: number, month: number, weekday: number): Date {
  const last = new Date(year, month, 0);
  const offset = (last.getDay() - weekday + 7) % 7;
  return new Date(year, month - 1, last.getDate() - offset);
}

function spanFromDates(start: Date, end: Date) {
  return {
    startMonth: start.getMonth() + 1,
    startDay: start.getDate(),
    endMonth: end.getMonth() + 1,
    endDay: end.getDate(),
  };
}

/**
 * Generates the complete Philippine Events & Occasions calendar for a specific year,
 * combining fixed national holidays, movable religious/lunar observances, festivals,
 * school observances, and month-long cultural celebrations.
 */
export function getPhilippineOccasionsForYear(year: number): PhilippineOccasion[] {
  const easter = getEasterSunday(year);
  const ashWednesday = addDays(easter, -46);
  const palmSunday = addDays(easter, -7);
  const maundyThursday = addDays(easter, -3);
  const goodFriday = addDays(easter, -2);
  const blackSaturday = addDays(easter, -1);
  const divineMercySunday = addDays(easter, 7);

  const childrensDayJan = getNthWeekdayOfMonth(year, 1, 0, 3);
  const mothersDay = getNthWeekdayOfMonth(year, 5, 0, 2);
  const fathersDay = getNthWeekdayOfMonth(year, 6, 0, 3);
  const nationalHeroesDay = getLastWeekdayOfMonth(year, 8, 1);

  const cnyEntry = CHINESE_NEW_YEAR_DATES[year];
  const cnyDate = cnyEntry ? new Date(year, cnyEntry[0] - 1, cnyEntry[1]) : null;

  const list: PhilippineOccasion[] = [
    // ── JANUARY ──────────────────────────────────────────────────────────────
    {
      id: "new-years-day",
      name: "New Year's Day",
      description: "Welcoming the New Year with celebratory fireworks across the Philippines.",
      categories: ["HOLIDAY", "NATIONAL_EVENT", "POPULAR"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "new-year",
      priority: 100,
      startMonth: 1,
      startDay: 1,
      endMonth: 1,
      endDay: 2,
    },
    {
      id: "feast-black-nazarene",
      name: "Feast of the Black Nazarene (Traslación)",
      description: "Annual Quiapo religious devotion and grand procession in Manila.",
      categories: ["RELIGIOUS", "CULTURAL", "FESTIVAL"],
      isHoliday: false,
      effect: "sacred",
      priority: 82,
      startMonth: 1,
      startDay: 9,
      endMonth: 1,
      endDay: 9,
    },
    {
      id: "sinulog-ati-atihan",
      name: "Sinulog, Ati-Atihan & Dinagyang Festivals",
      description: "Vibrant January Sto. Niño cultural street festivals in Cebu, Aklan, and Iloilo.",
      categories: ["FESTIVAL", "CULTURAL", "RELIGIOUS"],
      isHoliday: false,
      effect: "confetti",
      priority: 72,
      startMonth: 1,
      startDay: 15,
      endMonth: 1,
      endDay: 21,
    },
    {
      id: "childrens-day-jan",
      name: "National Children's Day",
      description: "Celebrating Filipino children and the protection of human life.",
      categories: ["NATIONAL_EVENT", "AWARENESS"],
      isHoliday: false,
      effect: "confetti",
      priority: 65,
      ...spanFromDates(childrensDayJan, childrensDayJan),
    },
    {
      id: "araw-ng-republikang-filipino",
      name: "Araw ng Republikang Filipino",
      description: "Anniversary of the inauguration of the First Philippine Republic in Malolos.",
      categories: ["NATIONAL_EVENT", "CULTURAL"],
      isHoliday: false,
      effect: "patriotic",
      priority: 80,
      startMonth: 1,
      startDay: 23,
      endMonth: 1,
      endDay: 23,
    },
    {
      id: "national-bible-month",
      name: "National Bible Month",
      description: "Month-long observance celebrating scripture, reflection, and courtesy.",
      categories: ["MONTH_LONG", "RELIGIOUS"],
      isHoliday: false,
      effect: "sacred",
      priority: 20,
      startMonth: 1,
      startDay: 3,
      endMonth: 1,
      endDay: 31,
    },

    // ── FEBRUARY ─────────────────────────────────────────────────────────────
    {
      id: "valentines-day",
      name: "Valentine's Day",
      description: "Celebration of love, appreciation, and heartfelt connections.",
      categories: ["POPULAR", "CULTURAL"],
      isHoliday: false,
      effect: "hearts",
      priority: 90,
      startMonth: 2,
      startDay: 13,
      endMonth: 2,
      endDay: 15,
    },
    {
      id: "panagbenga-festival",
      name: "Panagbenga Flower Festival",
      description: "Baguio City's season of blooming flowers and vibrant floral parades.",
      categories: ["FESTIVAL", "CULTURAL"],
      isHoliday: false,
      effect: "petals",
      priority: 68,
      startMonth: 2,
      startDay: 18,
      endMonth: 2,
      endDay: 24,
    },
    {
      id: "edsa-people-power",
      name: "EDSA People Power Anniversary",
      description: "Commemorating the peaceful 1986 People Power Revolution and National Freedom Day.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Special Working",
      effect: "patriotic",
      priority: 92,
      startMonth: 2,
      startDay: 25,
      endMonth: 2,
      endDay: 25,
    },
    {
      id: "national-arts-month",
      name: "National Arts Month",
      description: "NCCA celebration of Philippine music, visual arts, theatre, cinema, and dance.",
      categories: ["MONTH_LONG", "CULTURAL"],
      isHoliday: false,
      effect: "confetti",
      priority: 20,
      startMonth: 2,
      startDay: 1,
      endMonth: 2,
      endDay: 28,
    },

    // ── MARCH ────────────────────────────────────────────────────────────────
    {
      id: "womens-day",
      name: "International & National Women's Day",
      description: "Honoring women's achievements, leadership, and equality.",
      categories: ["NATIONAL_EVENT", "INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "petals",
      priority: 84,
      startMonth: 3,
      startDay: 8,
      endMonth: 3,
      endDay: 8,
    },
    {
      id: "forests-and-water-days",
      name: "World Forests & Water Days",
      description: "Celebrating ecological stewardship, forests (Mar 21), and freshwater (Mar 22).",
      categories: ["INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "nature",
      priority: 76,
      startMonth: 3,
      startDay: 21,
      endMonth: 3,
      endDay: 22,
    },
    {
      id: "national-womens-month",
      name: "National Women's Month",
      description: "Philippine Commission on Women month-long observance celebrating women.",
      categories: ["MONTH_LONG", "NATIONAL_EVENT", "AWARENESS"],
      isHoliday: false,
      effect: "petals",
      priority: 20,
      startMonth: 3,
      startDay: 1,
      endMonth: 3,
      endDay: 31,
    },

    // ── MOVABLE LENT & HOLY WEEK (MARCH / APRIL) ─────────────────────────────
    {
      id: "ash-wednesday",
      name: "Ash Wednesday",
      description: "Beginning of the Lenten season of reflection.",
      categories: ["RELIGIOUS"],
      isHoliday: false,
      effect: "sacred",
      priority: 82,
      ...spanFromDates(ashWednesday, ashWednesday),
    },
    {
      id: "holy-week-palm",
      name: "Holy Week (Palm Sunday – Holy Wednesday)",
      description: "Start of Semana Santa / Holy Week observances across the Philippines.",
      categories: ["RELIGIOUS", "CULTURAL"],
      isHoliday: false,
      effect: "sacred",
      priority: 86,
      ...spanFromDates(palmSunday, addDays(maundyThursday, -1)),
    },
    {
      id: "maundy-thursday",
      name: "Maundy Thursday",
      description: "Regular Holiday during Holy Week.",
      categories: ["HOLIDAY", "RELIGIOUS"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "sacred",
      priority: 96,
      ...spanFromDates(maundyThursday, maundyThursday),
    },
    {
      id: "good-friday",
      name: "Good Friday",
      description: "Solemn Regular Holiday during Holy Week.",
      categories: ["HOLIDAY", "RELIGIOUS"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "sacred",
      priority: 96,
      ...spanFromDates(goodFriday, goodFriday),
    },
    {
      id: "black-saturday",
      name: "Black Saturday",
      description: "Special Non-Working Day preparing for Easter Vigil.",
      categories: ["HOLIDAY", "RELIGIOUS"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "sacred",
      priority: 95,
      ...spanFromDates(blackSaturday, blackSaturday),
    },
    {
      id: "easter-sunday",
      name: "Easter Sunday (Salubong)",
      description: "Joyful celebration of Easter Sunday across Filipino parishes.",
      categories: ["RELIGIOUS", "CULTURAL"],
      isHoliday: false,
      effect: "sacred",
      priority: 92,
      ...spanFromDates(easter, easter),
    },
    {
      id: "divine-mercy-sunday",
      name: "Divine Mercy Sunday",
      description: "Religious feast celebrated on the Sunday following Easter.",
      categories: ["RELIGIOUS"],
      isHoliday: false,
      effect: "sacred",
      priority: 65,
      ...spanFromDates(divineMercySunday, divineMercySunday),
    },

    // ── APRIL ────────────────────────────────────────────────────────────────
    {
      id: "araw-ng-kagitingan",
      name: "Araw ng Kagitingan (Day of Valor)",
      description: "Regular Holiday honoring Filipino and Allied heroism at Bataan.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 94,
      startMonth: 4,
      startDay: 9,
      endMonth: 4,
      endDay: 9,
    },
    {
      id: "earth-day",
      name: "Earth Day",
      description: "Global celebration of environmental conservation and sustainability.",
      categories: ["INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "nature",
      priority: 85,
      startMonth: 4,
      startDay: 22,
      endMonth: 4,
      endDay: 22,
    },
    {
      id: "national-literature-month",
      name: "National Literature Month",
      description: "Celebrating Filipino writers, poetry, and World Book Day (Apr 23).",
      categories: ["MONTH_LONG", "CULTURAL", "SCHOOL_EVENT"],
      isHoliday: false,
      effect: "nature",
      priority: 20,
      startMonth: 4,
      startDay: 1,
      endMonth: 4,
      endDay: 30,
    },

    // ── MAY ──────────────────────────────────────────────────────────────────
    {
      id: "labor-day",
      name: "Labor Day (Araw ng Paggawa)",
      description: "Regular Holiday honoring Filipino workers and labor contributions.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 94,
      startMonth: 5,
      startDay: 1,
      endMonth: 5,
      endDay: 1,
    },
    {
      id: "mothers-day",
      name: "Mother's Day",
      description: "Celebrating mothers and maternal figures with love and gratitude.",
      categories: ["POPULAR", "CULTURAL"],
      isHoliday: false,
      effect: "hearts",
      priority: 88,
      ...spanFromDates(mothersDay, mothersDay),
    },
    {
      id: "pahiyas-festival",
      name: "Pahiyas Festival",
      description: "Lucban, Quezon's colorful harvest festival decorated with kiping and blooms.",
      categories: ["FESTIVAL", "CULTURAL"],
      isHoliday: false,
      effect: "confetti",
      priority: 78,
      startMonth: 5,
      startDay: 15,
      endMonth: 5,
      endDay: 15,
    },
    {
      id: "flores-de-mayo",
      name: "Flores de Mayo & National Heritage Month",
      description: "Traditional May flower offerings, Santacruzan, and cultural heritage celebrations.",
      categories: ["MONTH_LONG", "CULTURAL", "RELIGIOUS", "FESTIVAL"],
      isHoliday: false,
      effect: "petals",
      priority: 25,
      startMonth: 5,
      startDay: 2,
      endMonth: 5,
      endDay: 31,
    },

    // ── JUNE ─────────────────────────────────────────────────────────────────
    {
      id: "world-environment-oceans",
      name: "World Environment & Oceans Days",
      description: "Honoring our planet's ecosystems (Jun 5) and marine life (Jun 8).",
      categories: ["INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "nature",
      priority: 76,
      startMonth: 6,
      startDay: 5,
      endMonth: 6,
      endDay: 8,
    },
    {
      id: "independence-day",
      name: "Philippine Independence Day (Araw ng Kalayaan)",
      description: "Regular Holiday celebrating Philippine independence and National Flag Days.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 98,
      startMonth: 6,
      startDay: 11,
      endMonth: 6,
      endDay: 13,
    },
    {
      id: "fathers-day",
      name: "Father's Day",
      description: "Honoring fathers and father figures across the Philippines.",
      categories: ["POPULAR", "CULTURAL"],
      isHoliday: false,
      effect: "hearts",
      priority: 84,
      ...spanFromDates(fathersDay, fathersDay),
    },
    {
      id: "pride-month",
      name: "Pride Month",
      description: "Celebrating diversity, inclusion, and equality throughout June.",
      categories: ["MONTH_LONG", "INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "pride",
      priority: 25,
      startMonth: 6,
      startDay: 1,
      endMonth: 6,
      endDay: 30,
    },

    // ── JULY ─────────────────────────────────────────────────────────────────
    {
      id: "republic-day",
      name: "Philippine Republic Day",
      description: "Historic anniversary of the 1946 recognition of Philippine independence.",
      categories: ["NATIONAL_EVENT"],
      isHoliday: false,
      effect: "patriotic",
      priority: 75,
      startMonth: 7,
      startDay: 4,
      endMonth: 7,
      endDay: 4,
    },
    {
      id: "apolinario-mabini-day",
      name: "Apolinario Mabini Day",
      description: "Honoring the Sublime Paralytic and Brains of the Revolution.",
      categories: ["NATIONAL_EVENT", "CULTURAL"],
      isHoliday: false,
      effect: "patriotic",
      priority: 75,
      startMonth: 7,
      startDay: 23,
      endMonth: 7,
      endDay: 23,
    },
    {
      id: "linggo-ng-musikang-pilipino",
      name: "Linggo ng Musikang Pilipino",
      description: "Last-week celebration spotlighting Original Pilipino Music (OPM).",
      categories: ["WEEK_LONG", "CULTURAL"],
      isHoliday: false,
      effect: "confetti",
      priority: 60,
      startMonth: 7,
      startDay: 25,
      endMonth: 7,
      endDay: 31,
    },
    {
      id: "nutrition-month",
      name: "Nutrition Month",
      description: "Nationwide school & community observance promoting healthy nutrition (PD 491).",
      categories: ["MONTH_LONG", "SCHOOL_EVENT", "AWARENESS"],
      isHoliday: false,
      effect: "nature",
      priority: 22,
      startMonth: 7,
      startDay: 1,
      endMonth: 7,
      endDay: 31,
    },

    // ── AUGUST ───────────────────────────────────────────────────────────────
    {
      id: "kadayawan-festival",
      name: "Kadayawan Festival",
      description: "Davao's joyful thanksgiving festival for abundant harvests and indigenous heritage.",
      categories: ["FESTIVAL", "CULTURAL"],
      isHoliday: false,
      effect: "confetti",
      priority: 72,
      startMonth: 8,
      startDay: 15,
      endMonth: 8,
      endDay: 18,
    },
    {
      id: "ninoy-aquino-day",
      name: "Ninoy Aquino Day",
      description: "Special Non-Working Holiday commemorating Sen. Benigno Aquino Jr.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "patriotic",
      priority: 92,
      startMonth: 8,
      startDay: 21,
      endMonth: 8,
      endDay: 21,
    },
    {
      id: "national-heroes-day",
      name: "National Heroes Day",
      description: "Regular Holiday honoring known and unsung Filipino heroes.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 96,
      ...spanFromDates(nationalHeroesDay, nationalHeroesDay),
    },
    {
      id: "buwan-ng-wika",
      name: "Buwan ng Wikang Pambansa & History Month",
      description: "Celebrating the Filipino language, Balagtasan, culture, and national history.",
      categories: ["MONTH_LONG", "CULTURAL", "SCHOOL_EVENT"],
      isHoliday: false,
      effect: "patriotic",
      priority: 24,
      startMonth: 8,
      startDay: 1,
      endMonth: 8,
      endDay: 31,
    },

    // ── SEPTEMBER ────────────────────────────────────────────────────────────
    {
      id: "peace-day",
      name: "International Day of Peace",
      description: "Promoting peace, unity, and compassion worldwide.",
      categories: ["INTERNATIONAL", "AWARENESS"],
      isHoliday: false,
      effect: "sacred",
      priority: 74,
      startMonth: 9,
      startDay: 21,
      endMonth: 9,
      endDay: 21,
    },
    {
      id: "family-civil-service-month",
      name: "National Family & Civil Service Month",
      description: "Celebrating Filipino families, literacy, and public servants.",
      categories: ["MONTH_LONG", "CULTURAL", "NATIONAL_EVENT"],
      isHoliday: false,
      effect: "hearts",
      priority: 20,
      startMonth: 9,
      startDay: 1,
      endMonth: 9,
      endDay: 30,
    },

    // ── OCTOBER ──────────────────────────────────────────────────────────────
    {
      id: "teachers-day",
      name: "National & World Teachers' Day",
      description: "Celebrating educators and mentors shaping future generations.",
      categories: ["SCHOOL_EVENT", "INTERNATIONAL", "NATIONAL_EVENT"],
      isHoliday: false,
      effect: "confetti",
      priority: 86,
      startMonth: 10,
      startDay: 5,
      endMonth: 10,
      endDay: 5,
    },
    {
      id: "masskara-festival",
      name: "MassKara Festival",
      description: "Bacolod's vibrant Festival of Smiles.",
      categories: ["FESTIVAL", "CULTURAL"],
      isHoliday: false,
      effect: "confetti",
      priority: 72,
      startMonth: 10,
      startDay: 17,
      endMonth: 10,
      endDay: 20,
    },
    {
      id: "united-nations-day",
      name: "United Nations Day",
      description: "School & global cultural observance celebrating international unity.",
      categories: ["INTERNATIONAL", "SCHOOL_EVENT"],
      isHoliday: false,
      effect: "confetti",
      priority: 82,
      startMonth: 10,
      startDay: 24,
      endMonth: 10,
      endDay: 24,
    },
    {
      id: "halloween",
      name: "Halloween",
      description: "Spooky autumn festivities, costumes, and nocturnal vibes.",
      categories: ["POPULAR"],
      isHoliday: false,
      effect: "spooky",
      priority: 92,
      startMonth: 10,
      startDay: 28,
      endMonth: 10,
      endDay: 31,
    },

    // ── NOVEMBER ─────────────────────────────────────────────────────────────
    {
      id: "undas-all-saints",
      name: "Undas (All Saints' & All Souls' Day)",
      description: "Special Non-Working Days remembering and lighting candles for departed loved ones.",
      categories: ["HOLIDAY", "RELIGIOUS", "CULTURAL"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "candles",
      priority: 97,
      startMonth: 11,
      startDay: 1,
      endMonth: 11,
      endDay: 2,
    },
    {
      id: "araw-ng-pagbasa",
      name: "Araw ng Pagbasa & National Book Week",
      description: "Celebrating literacy, books, and reading across Philippine schools.",
      categories: ["SCHOOL_EVENT", "CULTURAL"],
      isHoliday: false,
      effect: "nature",
      priority: 64,
      startMonth: 11,
      startDay: 24,
      endMonth: 11,
      endDay: 28,
    },
    {
      id: "bonifacio-day",
      name: "Bonifacio Day",
      description: "Regular Holiday honoring Gat Andres Bonifacio, Father of the Philippine Revolution.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 96,
      startMonth: 11,
      startDay: 30,
      endMonth: 11,
      endDay: 30,
    },
    {
      id: "childrens-values-month",
      name: "National Children's & Filipino Values Month",
      description: "Celebrating Filipino children, reading, rice awareness, and shared values.",
      categories: ["MONTH_LONG", "SCHOOL_EVENT", "CULTURAL"],
      isHoliday: false,
      effect: "hearts",
      priority: 20,
      startMonth: 11,
      startDay: 3,
      endMonth: 11,
      endDay: 29,
    },

    // ── DECEMBER ─────────────────────────────────────────────────────────────
    {
      id: "christmas-december-snow",
      name: "Christmas Season & Simbang Gabi",
      description: "Festive December snow — point your cursor to clear or erase snow on screen and widgets.",
      categories: ["MONTH_LONG", "CULTURAL", "POPULAR", "FESTIVAL"],
      isHoliday: false,
      effect: "snow",
      priority: 40,
      startMonth: 12,
      startDay: 1,
      endMonth: 12,
      endDay: 29,
    },
    {
      id: "immaculate-conception",
      name: "Feast of the Immaculate Conception",
      description: "Special Non-Working Holiday celebrating the Patroness of the Philippines.",
      categories: ["HOLIDAY", "RELIGIOUS"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "snow",
      priority: 85,
      startMonth: 12,
      startDay: 8,
      endMonth: 12,
      endDay: 8,
    },
    {
      id: "simbang-gabi",
      name: "Simbang Gabi & Giant Lantern Festival",
      description: "Nine dawn masses and Pampanga's luminous parol celebrations.",
      categories: ["RELIGIOUS", "CULTURAL", "FESTIVAL"],
      isHoliday: false,
      effect: "snow",
      priority: 65,
      startMonth: 12,
      startDay: 16,
      endMonth: 12,
      endDay: 23,
    },
    {
      id: "christmas-eve-day",
      name: "Christmas Eve & Christmas Day",
      description: "Noche Buena & Pasko — joyful holiday snow across your desktop.",
      categories: ["HOLIDAY", "RELIGIOUS", "CULTURAL"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "snow",
      priority: 99,
      startMonth: 12,
      startDay: 24,
      endMonth: 12,
      endDay: 25,
    },
    {
      id: "rizal-day",
      name: "Rizal Day",
      description: "Regular Holiday honoring Dr. Jose Rizal, Philippine National Hero.",
      categories: ["HOLIDAY", "NATIONAL_EVENT"],
      isHoliday: true,
      holidayType: "Regular Holiday",
      effect: "patriotic",
      priority: 97,
      startMonth: 12,
      startDay: 30,
      endMonth: 12,
      endDay: 30,
    },
    {
      id: "new-years-eve",
      name: "New Year's Eve (Media Noche)",
      description: "Special Non-Working Day counting down to the New Year with fireworks.",
      categories: ["HOLIDAY", "POPULAR", "CULTURAL"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "new-year",
      priority: 100,
      startMonth: 12,
      startDay: 31,
      endMonth: 12,
      endDay: 31,
    },
  ];

  // Add Chinese New Year (Lunar New Year Eve through Day 6)
  if (cnyDate) {
    const start = addDays(cnyDate, -1);
    const end = addDays(cnyDate, 5);
    list.push({
      id: "chinese-new-year",
      name: "Chinese New Year",
      description: "Special Non-Working Holiday celebrating the Lunar New Year with crimson & gold fireworks.",
      categories: ["HOLIDAY", "CULTURAL", "FESTIVAL"],
      isHoliday: true,
      holidayType: "Special Non-Working",
      effect: "chinese-new-year",
      priority: 99,
      ...spanFromDates(start, end),
    });
  }

  return list;
}

function isDateWithinOccasion(date: Date, occ: PhilippineOccasion): boolean {
  const year = date.getFullYear();
  const current = new Date(year, date.getMonth(), date.getDate()).getTime();
  const start = new Date(year, occ.startMonth - 1, occ.startDay).getTime();
  const end = new Date(year, occ.endMonth - 1, occ.endDay).getTime();
  return current >= start && current <= end;
}

/**
 * Returns all Philippine occasions active on a given date, sorted by highest priority first.
 */
export function getActivePhilippineOccasions(date: Date = new Date()): PhilippineOccasion[] {
  const all = getPhilippineOccasionsForYear(date.getFullYear());
  return all
    .filter((occ) => isDateWithinOccasion(date, occ))
    .sort((a, b) => b.priority - a.priority);
}

/**
 * Returns the primary (highest-priority) Philippine occasion active today, or null if none.
 */
export function getPrimaryPhilippineOccasion(date: Date = new Date()): PhilippineOccasion | null {
  return getActivePhilippineOccasions(date)[0] || null;
}

/**
 * Returns the next N upcoming major Philippine occasions (priority >= 60) from the given date.
 */
export function getUpcomingPhilippineOccasions(
  date: Date = new Date(),
  limit = 6
): Array<PhilippineOccasion & { dateLabel: string }> {
  const year = date.getFullYear();
  const todayMs = new Date(year, date.getMonth(), date.getDate()).getTime();

  const candidates = [
    ...getPhilippineOccasionsForYear(year).map((o) => ({
      occ: o,
      startMs: new Date(year, o.startMonth - 1, o.startDay).getTime(),
      year,
    })),
    ...getPhilippineOccasionsForYear(year + 1).map((o) => ({
      occ: o,
      startMs: new Date(year + 1, o.startMonth - 1, o.startDay).getTime(),
      year: year + 1,
    })),
  ]
    .filter((item) => item.occ.priority >= 65 && item.startMs >= todayMs)
    .sort((a, b) => a.startMs - b.startMs);

  const seen = new Set<string>();
  const result: Array<PhilippineOccasion & { dateLabel: string }> = [];

  for (const item of candidates) {
    if (seen.has(item.occ.id)) continue;
    seen.add(item.occ.id);
    const d = new Date(item.year, item.occ.startMonth - 1, item.occ.startDay);
    const dateLabel = d.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
    result.push({ ...item.occ, dateLabel });
    if (result.length >= limit) break;
  }

  return result;
}
