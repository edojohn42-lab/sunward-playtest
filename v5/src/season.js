// season.js — the 56-day Sunward year: two 28-day seasons on one deterministic weather calendar, the Sunfest quota, and tomorrow's telegraph.

/** Days in the full year: Day 1 to the Sunfest on Day 56. */
export const SEASON_DAYS = 56;

/** The day the year turns to Harvest Moon. */
export const SEASON_TURN = 28;


/** Coins of lifetime earnings that win the year. */
export const SUNFEST_QUOTA = 6500;

/** Market days pay a bonus on everything sold. */
export const MARKET_BONUS = 0.25;
export function isMarketDay(day) {
  return day % 4 === 0;
}

/** The seven kinds of day the calendar can hold. */
export const WEATHERS = {
  SUN: { name: 'Sun', evap: 18, rain: 0, note: 'Strong sun: beds dry fast.' },
  CLOUD: { name: 'Cloud', evap: 11, rain: 0, note: 'Soft light: gentle drying.' },
  RAIN: { name: 'Rain', evap: 4, rain: 38, note: 'Rain soaks every bed: +38 water.' },
  STORM: { name: 'Storm', evap: 2, rain: 58, note: 'Storm soaks: +58 water. Ripe crops left out bruise (−½ price).' },
  DROUGHT: { name: 'Drought', evap: 32, rain: 0, note: 'Drought: beds lose water twice as fast.' },
  CROWS: { name: 'Crow morning', evap: 14, rain: 0, note: 'Crows peck the ripest crop from every unguarded bed.' },
  BEETLES: { name: 'Beetle swarm', evap: 14, rain: 0, note: 'Beetles chew leafing crops in beds with no sprinkler.' },
};

/** Deterministic RNG (mulberry32): a seed always deals the same year. */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deal a year calendar: 56 weather keys, Day 1 first. Gentle in week 1, harsher later; the Sunfest is always sunny. */
export function makeCalendar(seed) {
  const rand = rng(seed);
  const bag = ['SUN', 'SUN', 'SUN', 'CLOUD', 'CLOUD', 'RAIN'];
  const wild = ['STORM', 'DROUGHT', 'CROWS', 'BEETLES'];
  const days = [];
  for (let day = 1; day <= SEASON_DAYS; day++) {
    if (day === SEASON_DAYS) { days.push('SUN'); continue; }
    if (day <= 6) { days.push(bag[Math.floor(rand() * bag.length)]); continue; }
    const roll = rand();
    const wildChance = day > SEASON_TURN ? 0.3 : 0.22;
    if (roll < wildChance) days.push(wild[Math.floor(rand() * wild.length)]);
    else days.push(bag[Math.floor(rand() * bag.length)]);
  }
  return days;
}

/** Season phase name for a day. */
export function phaseOf(day) {
  if (day <= 9) return 'Spring';
  if (day <= 19) return 'High Summer';
  if (day <= SEASON_TURN) return 'Highsun Run';
  if (day <= 37) return 'First Harvest';
  if (day <= 47) return 'Harvest Moon';
  return 'Sunfest Run';
}

/* ---------------- the fair circuit ---------------- */

/** The six weekly Garden Fairs (Days 7, 14, 21, 35, 42, 49); the Sunfest is the seventh. One family pays double each week. */
/** Fair targets: what a good week earns. Rivals scale off the same targets, so a week can still be lost. */
export const FAIR_DAYS = [7, 14, 21, 35, 42, 49];
export const FAIR_TARGETS = { 7: 80, 14: 300, 21: 850, 35: 2200, 42: 5200, 49: 2900, 56: 8000 };
export const FAIR_DOUBLE_FAMILY = { 7: 'Roots', 14: 'Greens', 21: 'Fruits', 35: 'Greens', 42: 'Fruits', 49: 'Roots', 56: 'Fruits' };
export const FAIR_NAMES = {
  7: 'THE FIRST BLOOM FAIR',
  14: 'THE HIGHSUN FAIR',
  21: 'THE LONG DAY FAIR',
  35: 'THE FIRST HARVEST FAIR',
  42: 'THE HARVEST MOON FAIR',
  49: 'THE LANTERN FAIR',
  56: 'THE SUNFEST',
};

/** The six rival growers, in fair-table seed order. Mara Thistle is the NEMESIS: when the player's most-harvested family is the doubled family, her score grows by NEMESIS_BONUS. */
export const RIVALS = [
  { name: 'Mara Thistle', base: 0.98, nemesis: true },
  { name: 'Bramwell Oakes', base: 0.92 },
  { name: 'Sister Lark', base: 0.86 },
  { name: 'Joss Merrick', base: 0.80 },
  { name: 'Petra Vale', base: 0.74 },
  { name: 'Granny Sorrel', base: 0.68 },
];

/** The nemesis's edge when she has read the week. */
export const NEMESIS_BONUS = 0.08;

/** A rival's fair score: target × base, jittered by a deterministic draw from the season seed. `mult` is the nemesis bonus. */
export function rivalScore(seed, fairDay, rivalIndex, mult = 1) {
  const rand = rng(seed * 1000 + fairDay * 31 + rivalIndex * 7);
  const jitter = 0.92 + rand() * 0.16;
  return Math.round(FAIR_TARGETS[fairDay] * RIVALS[rivalIndex].base * jitter * mult);
}
