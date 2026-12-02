// crops.js — the SUNWARD ACRE crop catalogue: twenty-four crops in three families, each with
// its own payoff schedule, seed price, harvest price and drawn silhouette. Fifteen of them
// carry a RULE of their own (a thirst, a hardiness, a fair-day shine...) and every crop
// names the pantry jar it preserves into. Everything the game knows about a crop lives
// here; the garden, market and renderer only read this table.

/** The five growth stages every crop passes through, in order. */
export const STAGE_NAMES = ['Seed', 'Sprout', 'Leafing', 'Budding', 'Ripe'];

/** Stage index of a crop whose growth progress is `progress` of `growDays` good days. */
export function stageOf(progress, growDays) {
  if (progress >= growDays) return 4;
  return Math.min(3, Math.floor((progress / growDays) * 5));
}

/**
 * The twenty-four crops. `days` = good-watered days from planting to ripe. `shape` picks
 * the silhouette the renderer draws; `leaf` / `fruit` are its two colours at full growth.
 * `jar` names the pantry preserve it becomes (see JAR_TYPES in fairs.js). Rule fields,
 * all enforced by garden.js / market.js and printed on the market card:
 *   drink: 2    — thirsty: its bed loses extra water overnight
 *   frugal      — grows a full step on half water, wilts only in dust
 *   deepRoot    — drinks from deep down: full step at 25% soil, half at 10%
 *   hardy       — storms never bruise it
 *   fragile     — storms bruise it from Budding, not just when ripe
 *   pestBait    — beetles chew it at Budding too, and crows take it first
 *   sunDrunk    — grows an extra half step on Sun days
 *   rainLover   — grows an extra half step on nights when rain falls
 *   fairStar    — worth half as much again in fair points
 * Schedules: one 1-day sprint, five 2-day, two 3-day, four 4-day, three 5-day,
 * two 6-day, four 7-day, two 8-day, one 9-day, one 10-day season finale.
 */
export const CROPS = [
  { id: 'dawnradish', name: 'Dawnradish', family: 'Roots', seed: 3, sell: 7, days: 1, shape: 'bulb', leaf: '#4caf50', fruit: '#f2f0e4', jar: 'pickle', frugal: true, rule: 'FRUGAL — a full step on half water; wilts only in dust' },
  { id: 'sunradish', name: 'Sunradish', family: 'Roots', seed: 4, sell: 11, days: 2, shape: 'bulb', leaf: '#3f9e4d', fruit: '#e5484d', jar: 'pickle' },
  { id: 'sunroot', name: 'Sunroot', family: 'Roots', seed: 8, sell: 23, days: 4, shape: 'bulb', leaf: '#46a355', fruit: '#f08c21', jar: 'pickle' },
  { id: 'mistturnip', name: 'Mistturnip', family: 'Roots', seed: 9, sell: 24, days: 5, shape: 'bulb', leaf: '#5da75f', fruit: '#cfd8dc', jar: 'pickle', deepRoot: true, rule: 'DEEP ROOT — full step at 25% soil, half at 10%' },
  { id: 'emberyam', name: 'Emberyam', family: 'Roots', seed: 13, sell: 38, days: 6, shape: 'bulb', leaf: '#3f9e4d', fruit: '#b3543f', jar: 'chutney', drink: 2, rule: 'THIRSTY — its bed loses extra water overnight' },
  { id: 'starbeet', name: 'Starbeet', family: 'Roots', seed: 15, sell: 48, days: 7, shape: 'bulb', leaf: '#5d9c59', fruit: '#8e44ad', jar: 'chutney', deepRoot: true, rule: 'DEEP ROOT — full step at 25% soil, half at 10%' },
  { id: 'frostbeet', name: 'Frostbeet', family: 'Roots', seed: 17, sell: 55, days: 8, shape: 'bulb', leaf: '#7fb3c8', fruit: '#5b7fa6', jar: 'pickle', hardy: true, rule: 'HARDY — storms never bruise it' },
  { id: 'cloudpea', name: 'Cloudpea', family: 'Greens', seed: 5, sell: 13, days: 2, shape: 'vine', leaf: '#57b25e', fruit: '#b7e39a', jar: 'salt' },
  { id: 'starlettuce', name: 'Starlettuce', family: 'Greens', seed: 4, sell: 10, days: 2, shape: 'rosette', leaf: '#8fd07a', fruit: '#d9edbe', jar: 'salt', rainLover: true, rule: 'RAIN LOVER — an extra half step on rainy nights' },
  { id: 'dewkale', name: 'Dewkale', family: 'Greens', seed: 7, sell: 19, days: 3, shape: 'rosette', leaf: '#2f7d4f', fruit: '#4c9a58', jar: 'salt', hardy: true, rule: 'HARDY — storms never bruise it' },
  { id: 'cloudleaf', name: 'Cloudleaf', family: 'Greens', seed: 8, sell: 22, days: 4, shape: 'rosette', leaf: '#6fbf4a', fruit: '#a8d97c', jar: 'salt' },
  { id: 'sunchard', name: 'Sunchard', family: 'Greens', seed: 11, sell: 30, days: 5, shape: 'stalk', leaf: '#57b25e', fruit: '#e5484d', jar: 'salt', drink: 2, rule: 'THIRSTY — its bed loses extra water overnight' },
  { id: 'pearlcauli', name: 'Pearlcauli', family: 'Greens', seed: 15, sell: 47, days: 7, shape: 'rosette', leaf: '#5da75f', fruit: '#f3ecd8', jar: 'salt' },
  { id: 'mooncabbage', name: 'Mooncabbage', family: 'Greens', seed: 16, sell: 50, days: 8, shape: 'rosette', leaf: '#6aa84f', fruit: '#b7d3a8', jar: 'pickle', deepRoot: true, rule: 'DEEP ROOT — full step at 25% soil, half at 10%' },
  { id: 'dewberry', name: 'Dewberry', family: 'Fruits', seed: 6, sell: 15, days: 2, shape: 'bush', leaf: '#2e7d46', fruit: '#4a6fd4', jar: 'jam' },
  { id: 'honeyberry', name: 'Honeyberry', family: 'Fruits', seed: 8, sell: 21, days: 3, shape: 'bush', leaf: '#35824a', fruit: '#f2b134', jar: 'jam', pestBait: true, rule: 'PEST BAIT — beetles chew it at Budding; crows take it first' },
  { id: 'goldencob', name: 'Goldencob', family: 'Fruits', seed: 9, sell: 26, days: 4, shape: 'stalk', leaf: '#4da34f', fruit: '#f6c945', jar: 'honey', pestBait: true, rule: 'PEST BAIT — beetles chew it at Budding; crows take it first' },
  { id: 'emberpepper', name: 'Emberpepper', family: 'Fruits', seed: 10, sell: 29, days: 4, shape: 'bush', leaf: '#35824a', fruit: '#d93a2b', jar: 'chutney', sunDrunk: true, rule: 'SUN DRUNK — an extra half step on Sun days' },
  { id: 'sunfig', name: 'Sunfig', family: 'Fruits', seed: 12, sell: 33, days: 5, shape: 'bush', leaf: '#2e7d46', fruit: '#6a4a8c', jar: 'honey', sunDrunk: true, rule: 'SUN DRUNK — an extra half step on Sun days' },
  { id: 'cloudplum', name: 'Cloudplum', family: 'Fruits', seed: 14, sell: 40, days: 6, shape: 'bush', leaf: '#4c9a58', fruit: '#7a5fd0', jar: 'jam', fragile: true, rule: 'FRAGILE — storms bruise it from Budding, not just ripe' },
  { id: 'sunpoppy', name: 'Sunpoppy', family: 'Fruits', seed: 14, sell: 45, days: 7, shape: 'flower', leaf: '#4c9a58', fruit: '#ef6c1a', jar: 'honey', fragile: true, rule: 'FRAGILE — storms bruise it from Budding, not just ripe' },
  { id: 'moonmelon', name: 'Moonmelon', family: 'Fruits', seed: 16, sell: 52, days: 7, shape: 'gourd', leaf: '#3d9950', fruit: '#37b8a5', jar: 'marmalade', rainLover: true, rule: 'RAIN LOVER — an extra half step on rainy nights' },
  { id: 'cindermelon', name: 'Cindermelon', family: 'Fruits', seed: 24, sell: 95, days: 9, shape: 'gourd', leaf: '#459a4e', fruit: '#d96a2b', jar: 'marmalade', fairStar: true, rule: 'FAIR STAR — worth half as much again in fair points' },
  { id: 'sunmelon', name: 'Sunmelon Royal', family: 'Fruits', seed: 30, sell: 120, days: 10, shape: 'gourd', leaf: '#459a4e', fruit: '#ffb400', jar: 'marmalade', fairStar: true, rule: 'FAIR STAR — worth half as much again in fair points' },
];

/** Crop lookup by id. */
export const CROP_BY_ID = Object.fromEntries(CROPS.map((crop) => [crop.id, crop]));

/** How many of the crops carry a rule of their own (printed, and boot-checked). */
export const RULED_CROPS = CROPS.filter((crop) => crop.rule).length;

/** The three families, in planting-menu order. */
export const FAMILIES = ['Roots', 'Greens', 'Fruits'];
