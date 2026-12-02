// crops.js — the catalogue: twenty-seven crops in three families, each
// with its schedule, prices, silhouette and jar. Twenty-one carry a RULE.

/** The five growth stages, in order. */
export const STAGE_NAMES = ['Seed', 'Sprout', 'Leafing', 'Budding', 'Ripe'];

/** Stage index for a crop at `progress` of `growDays`. */
export function stageOf(progress, growDays) {
  if (progress >= growDays) return 4;
  return Math.min(3, Math.floor((progress / growDays) * 5));
}

/**
 * The twenty-seven crops: `days` to ripe, `shape` the silhouette,
 * `leaf`/`fruit` colours, `jar` the pantry preserve. Rule flags
 * (enforced by garden/market, printed on the card):
 *   drink — bed dries faster · frugal — full step on half water ·
 *   deepRoot — full step at 25% soil · hardy — storm-proof ·
 *   fragile — bruises from Budding · pestBait — crows take it first ·
 *   sunDrunk — +½ on Sun days · rainLover — +½ on rainy nights ·
 *   fairStar — +50% fair points · moon — the Moon Terrace only.
 */
export const CROPS = [
  { id: 'dawnradish', name: 'Dawnradish', family: 'Roots', seed: 3, sell: 7, days: 1, shape: 'bulb', leaf: '#4caf50', fruit: '#f2f0e4', jar: 'pickle', frugal: true },
  { id: 'sunradish', name: 'Sunradish', family: 'Roots', seed: 4, sell: 11, days: 2, shape: 'bulb', leaf: '#3f9e4d', fruit: '#e5484d', jar: 'pickle' },
  { id: 'sunroot', name: 'Sunroot', family: 'Roots', seed: 8, sell: 23, days: 4, shape: 'bulb', leaf: '#46a355', fruit: '#f08c21', jar: 'pickle' },
  { id: 'mistturnip', name: 'Mistturnip', family: 'Roots', seed: 9, sell: 24, days: 5, shape: 'bulb', leaf: '#5da75f', fruit: '#cfd8dc', jar: 'pickle', deepRoot: true },
  { id: 'emberyam', name: 'Emberyam', family: 'Roots', seed: 13, sell: 38, days: 6, shape: 'bulb', leaf: '#3f9e4d', fruit: '#b3543f', jar: 'chutney', drink: 2 },
  { id: 'starbeet', name: 'Starbeet', family: 'Roots', seed: 15, sell: 48, days: 7, shape: 'bulb', leaf: '#5d9c59', fruit: '#8e44ad', jar: 'chutney', deepRoot: true },
  { id: 'frostbeet', name: 'Frostbeet', family: 'Roots', seed: 17, sell: 55, days: 8, shape: 'bulb', leaf: '#7fb3c8', fruit: '#5b7fa6', jar: 'pickle', hardy: true },
  { id: 'cloudpea', name: 'Cloudpea', family: 'Greens', seed: 5, sell: 13, days: 2, shape: 'vine', leaf: '#57b25e', fruit: '#b7e39a', jar: 'salt' },
  { id: 'starlettuce', name: 'Starlettuce', family: 'Greens', seed: 4, sell: 10, days: 2, shape: 'rosette', leaf: '#8fd07a', fruit: '#d9edbe', jar: 'salt', rainLover: true },
  { id: 'dewkale', name: 'Dewkale', family: 'Greens', seed: 7, sell: 19, days: 3, shape: 'rosette', leaf: '#2f7d4f', fruit: '#4c9a58', jar: 'salt', hardy: true },
  { id: 'cloudleaf', name: 'Cloudleaf', family: 'Greens', seed: 8, sell: 22, days: 4, shape: 'rosette', leaf: '#6fbf4a', fruit: '#a8d97c', jar: 'salt' },
  { id: 'sunchard', name: 'Sunchard', family: 'Greens', seed: 11, sell: 30, days: 5, shape: 'stalk', leaf: '#57b25e', fruit: '#e5484d', jar: 'salt', drink: 2 },
  { id: 'pearlcauli', name: 'Pearlcauli', family: 'Greens', seed: 15, sell: 47, days: 7, shape: 'rosette', leaf: '#5da75f', fruit: '#f3ecd8', jar: 'salt' },
  { id: 'mooncabbage', name: 'Mooncabbage', family: 'Greens', seed: 16, sell: 50, days: 8, shape: 'rosette', leaf: '#6aa84f', fruit: '#b7d3a8', jar: 'pickle', deepRoot: true },
  { id: 'dewberry', name: 'Dewberry', family: 'Fruits', seed: 6, sell: 15, days: 2, shape: 'bush', leaf: '#2e7d46', fruit: '#4a6fd4', jar: 'jam' },
  { id: 'honeyberry', name: 'Honeyberry', family: 'Fruits', seed: 8, sell: 21, days: 3, shape: 'bush', leaf: '#35824a', fruit: '#f2b134', jar: 'jam', pestBait: true },
  { id: 'goldencob', name: 'Goldencob', family: 'Fruits', seed: 9, sell: 26, days: 4, shape: 'stalk', leaf: '#4da34f', fruit: '#f6c945', jar: 'honey', pestBait: true },
  { id: 'emberpepper', name: 'Emberpepper', family: 'Fruits', seed: 10, sell: 29, days: 4, shape: 'bush', leaf: '#35824a', fruit: '#d93a2b', jar: 'chutney', sunDrunk: true },
  { id: 'sunfig', name: 'Sunfig', family: 'Fruits', seed: 12, sell: 33, days: 5, shape: 'bush', leaf: '#2e7d46', fruit: '#6a4a8c', jar: 'honey', sunDrunk: true },
  { id: 'cloudplum', name: 'Cloudplum', family: 'Fruits', seed: 14, sell: 40, days: 6, shape: 'bush', leaf: '#4c9a58', fruit: '#7a5fd0', jar: 'jam', fragile: true },
  { id: 'sunpoppy', name: 'Sunpoppy', family: 'Fruits', seed: 14, sell: 45, days: 7, shape: 'flower', leaf: '#4c9a58', fruit: '#ef6c1a', jar: 'honey', fragile: true },
  { id: 'moonmelon', name: 'Moonmelon', family: 'Fruits', seed: 16, sell: 52, days: 7, shape: 'gourd', leaf: '#3d9950', fruit: '#37b8a5', jar: 'marmalade', rainLover: true },
  { id: 'cindermelon', name: 'Cindermelon', family: 'Fruits', seed: 24, sell: 95, days: 9, shape: 'gourd', leaf: '#459a4e', fruit: '#d96a2b', jar: 'marmalade', fairStar: true },
  { id: 'sunmelon', name: 'Sunmelon Royal', family: 'Fruits', seed: 30, sell: 120, days: 10, shape: 'gourd', leaf: '#459a4e', fruit: '#ffb400', jar: 'marmalade', fairStar: true },
  { id: 'gloambeet', name: 'Gloambeet', family: 'Roots', seed: 14, sell: 44, days: 6, shape: 'bulb', leaf: '#3f7d8c', fruit: '#5a4fd0', jar: 'chutney', moon: true },
  { id: 'moonlace', name: 'Moonlace', family: 'Greens', seed: 12, sell: 34, days: 5, shape: 'rosette', leaf: '#7fae9d', fruit: '#dfe9d8', jar: 'salt', moon: true },
  { id: 'gloamberry', name: 'Gloamberry', family: 'Fruits', seed: 11, sell: 31, days: 4, shape: 'bush', leaf: '#2f6d5a', fruit: '#b48ae0', jar: 'jam', moon: true },
];

/** Rule wording lives once: derived from each crop's flag. */
const RULE_TEXT = {
  frugal: 'FRUGAL — a full step on half water; wilts only in dust',
  deepRoot: 'DEEP ROOT — full step at 25% soil, half at 10%',
  drink: 'THIRSTY — its bed loses extra water overnight',
  hardy: 'HARDY — storms never bruise it',
  pestBait: 'PEST BAIT — beetles chew it at Budding; crows take it first',
  sunDrunk: 'SUN DRUNK — an extra half step on Sun days',
  rainLover: 'RAIN LOVER — an extra half step on rainy nights',
  fragile: 'FRAGILE — storms bruise it from Budding, not just ripe',
  fairStar: 'FAIR STAR — worth half as much again in fair points',
  moon: 'MOONLIT — the Moon Terrace only, by moonlight',
};
for (const crop of CROPS) {
  const flag = Object.keys(RULE_TEXT).find((k) => crop[k]);
  if (flag) crop.rule = RULE_TEXT[flag];
}

/** Crop lookup by id. */
export const CROP_BY_ID = Object.fromEntries(CROPS.map((crop) => [crop.id, crop]));

/** How many crops carry a rule (printed, boot-checked). */
export const RULED_CROPS = CROPS.filter((crop) => crop.rule).length;

