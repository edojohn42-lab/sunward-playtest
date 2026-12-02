// season.js — the 56-day Sunward year: two 28-day seasons (Highsun, then Harvest Moon)
// on one deterministic calendar of weather and events, the Sunfest quota, and the words
// the game uses to telegraph tomorrow a day ahead.

/** Days in the full year: Day 1 of Highsun to the Sunfest on Day 56. */
export const SEASON_DAYS = 56;

/** The day the year turns from Highsun into Harvest Moon. */
export const SEASON_TURN = 28;

/** Which of the two seasons a day belongs to. */
export function seasonNameOf(day) {
  return day <= SEASON_TURN ? 'Highsun' : 'Harvest Moon';
}

/** Coins of lifetime harvest earnings that win the year. Fitted from the
 *  measured canonical run (~10,400 over the year): a strong player crosses
 *  it in the last fortnight; the cover morning stands at ~93% of it. */
export const SUNFEST_QUOTA = 6500;

/** Market days pay a bonus on everything sold. */
export const MARKET_BONUS = 0.25;
export function isMarketDay(day) {
  return day % 4 === 0;
}

/** The seven kinds of day the calendar can hold. */
export const WEATHERS = {
  SUN: { name: 'Sun', glyph: '☀', evap: 18, rain: 0, note: 'Strong sun: beds dry fast, growth loves it.' },
  CLOUD: { name: 'Cloud', glyph: '☁', evap: 11, rain: 0, note: 'Soft light: gentle drying.' },
  RAIN: { name: 'Rain', glyph: '☂', evap: 4, rain: 38, note: 'Rain soaks every bed: +38 water.' },
  STORM: { name: 'Storm', glyph: '⛈', evap: 2, rain: 58, note: 'Storm soaks every bed: +58 water. Ripe crops left out are bruised (−½ price).' },
  DROUGHT: { name: 'Drought', glyph: '♨', evap: 32, rain: 0, note: 'Drought: beds lose water twice as fast.' },
  CROWS: { name: 'Crow morning', glyph: '🐦', evap: 14, rain: 0, note: 'Crows at dawn peck the ripest crop from every unguarded bed.' },
  BEETLES: { name: 'Beetle swarm', glyph: '🪲', evap: 14, rain: 0, note: 'Beetles chew leafing crops in beds with no sprinkler.' },
};

/** Small deterministic RNG (mulberry32) so a season seed always deals the same calendar. */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deal a year calendar: an array of 56 weather keys, Day 1 first. Gentle in week 1,
 * harsher later, and harsher again under the Harvest Moon; the Sunfest itself
 * (Day 56) is always sunny.
 */
export function makeCalendar(seed) {
  const rand = rng(seed);
  const bag = ['SUN', 'SUN', 'SUN', 'CLOUD', 'CLOUD', 'RAIN'];
  const wild = ['STORM', 'DROUGHT', 'CROWS', 'BEETLES'];
  const days = [];
  for (let day = 1; day <= SEASON_DAYS; day += 1) {
    if (day === SEASON_DAYS) { days.push('SUN'); continue; }
    if (day <= 6) { days.push(bag[Math.floor(rand() * bag.length)]); continue; }
    const roll = rand();
    const wildChance = day > SEASON_TURN ? 0.3 : 0.22;
    if (roll < wildChance) days.push(wild[Math.floor(rand() * wild.length)]);
    else days.push(bag[Math.floor(rand() * bag.length)]);
  }
  return days;
}

/** Season phase name for a day: the calendar strip's six acts. */
export function phaseOf(day) {
  if (day <= 9) return 'Spring';
  if (day <= 19) return 'High Summer';
  if (day <= SEASON_TURN) return 'Highsun Run';
  if (day <= 37) return 'First Harvest';
  if (day <= 47) return 'Harvest Moon';
  return 'Sunfest Run';
}

/* ---------------- the fair circuit ---------------- */

/**
 * The six weekly Garden Fairs, held at the end of Days 7, 14, 21 (Highsun) and
 * 35, 42, 49 (Harvest Moon); the Sunfest on Day 56 is the seventh and final
 * fair. A fair's target is the points a strong week should earn; one crop
 * family pays double fair points in each fair week, so the teaser always
 * names a real, live rule.
 */
/**
 * Fair targets: what a good week typically earns. Market days fall every 4
 * days and fair weeks every 7, so weeks hold one or two big sales and the
 * totals grow as the terraces fill and the purse buys better rows. Rivals
 * scale off the same targets, so every fair table stays competitive; a week
 * can still be lost (a D is a real outcome, not a bug). Fitted to the
 * canonical run — see REPORT.md for the measured table.
 */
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

/**
 * The six rival growers, in the order the fair table seeds them. All names are our own.
 * Mara Thistle is the NEMESIS: she studies the player's week and comes for their
 * strongest family — when the family the player harvested most is the fair week's
 * doubled family, her score grows by NEMESIS_BONUS and the fair sheet says so.
 */
export const RIVALS = [
  { name: 'Mara Thistle', base: 0.98, nemesis: true },
  { name: 'Bramwell Oakes', base: 0.92 },
  { name: 'Sister Lark', base: 0.86 },
  { name: 'Joss Merrick', base: 0.80 },
  { name: 'Petra Vale', base: 0.74 },
  { name: 'Granny Sorrel', base: 0.68 },
];

/** The nemesis's edge when she has read the player's week correctly. */
export const NEMESIS_BONUS = 0.08;

/**
 * A rival's fair score: the fair's target times their base, jittered by a
 * deterministic draw from the season seed, so the same season always deals
 * the same table and the numbers are never hand-picked. `mult` is the
 * nemesis's live bonus when it applies (1 otherwise).
 */
export function rivalScore(seed, fairDay, rivalIndex, mult = 1) {
  const rand = rng(seed * 1000 + fairDay * 31 + rivalIndex * 7);
  const jitter = 0.92 + rand() * 0.16;
  return Math.round(FAIR_TARGETS[fairDay] * RIVALS[rivalIndex].base * jitter * mult);
}
