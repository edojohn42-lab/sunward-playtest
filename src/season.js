// season.js — the 28-day Sunward season: a deterministic calendar of weather and events,
// the Sunfest quota, and the words the game uses to telegraph tomorrow a day ahead.

/** Days in one season: Day 1 of Spring to the Sunfest on Day 28. */
export const SEASON_DAYS = 28;

/** Coins of lifetime harvest earnings that win the season. */
export const SUNFEST_QUOTA = 300;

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
 * Deal a season calendar: an array of 28 weather keys, Day 1 first. Gentle in week 1,
 * harsher later; the Sunfest itself (Day 28) is always sunny.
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
    if (roll < 0.22) days.push(wild[Math.floor(rand() * wild.length)]);
    else days.push(bag[Math.floor(rand() * bag.length)]);
  }
  return days;
}

/** Season phase name for a day: the calendar strip's three acts. */
export function phaseOf(day) {
  if (day <= 9) return 'Spring';
  if (day <= 19) return 'High Summer';
  return 'Sunfest Run';
}
