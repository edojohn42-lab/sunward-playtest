// crops.js — the SUNWARD ACRE crop catalogue: twelve crops in three families, each with its
// own payoff schedule, seed price, harvest price and drawn silhouette. Everything the game
// knows about a crop lives here; the garden, market and renderer only read this table.

/** The five growth stages every crop passes through, in order. */
export const STAGE_NAMES = ['Seed', 'Sprout', 'Leafing', 'Budding', 'Ripe'];

/** Stage index of a crop whose growth progress is `progress` of `growDays` good days. */
export function stageOf(progress, growDays) {
  if (progress >= growDays) return 4;
  return Math.min(3, Math.floor((progress / growDays) * 5));
}

/**
 * The twelve crops. `days` = good-watered days from planting to ripe. `shape` picks the
 * silhouette the renderer draws; `leaf` / `fruit` are its two colours at full growth.
 * Schedules: three 2-day quick crops, four 4-day, four 7-day, one 10-day season finale.
 */
export const CROPS = [
  { id: 'sunradish', name: 'Sunradish', family: 'Roots', seed: 4, sell: 11, days: 2, shape: 'bulb', leaf: '#3f9e4d', fruit: '#e5484d' },
  { id: 'cloudpea', name: 'Cloudpea', family: 'Greens', seed: 5, sell: 13, days: 2, shape: 'vine', leaf: '#57b25e', fruit: '#b7e39a' },
  { id: 'dewberry', name: 'Dewberry', family: 'Fruits', seed: 6, sell: 15, days: 2, shape: 'bush', leaf: '#2e7d46', fruit: '#4a6fd4' },
  { id: 'sunroot', name: 'Sunroot', family: 'Roots', seed: 8, sell: 23, days: 4, shape: 'bulb', leaf: '#46a355', fruit: '#f08c21' },
  { id: 'cloudleaf', name: 'Cloudleaf', family: 'Greens', seed: 8, sell: 22, days: 4, shape: 'rosette', leaf: '#6fbf4a', fruit: '#a8d97c' },
  { id: 'goldencob', name: 'Goldencob', family: 'Fruits', seed: 9, sell: 26, days: 4, shape: 'stalk', leaf: '#4da34f', fruit: '#f6c945' },
  { id: 'emberpepper', name: 'Emberpepper', family: 'Fruits', seed: 10, sell: 29, days: 4, shape: 'bush', leaf: '#35824a', fruit: '#d93a2b' },
  { id: 'starbeet', name: 'Starbeet', family: 'Roots', seed: 15, sell: 48, days: 7, shape: 'bulb', leaf: '#5d9c59', fruit: '#8e44ad' },
  { id: 'sunpoppy', name: 'Sunpoppy', family: 'Fruits', seed: 14, sell: 45, days: 7, shape: 'flower', leaf: '#4c9a58', fruit: '#ef6c1a' },
  { id: 'pearlcauli', name: 'Pearlcauli', family: 'Greens', seed: 15, sell: 47, days: 7, shape: 'rosette', leaf: '#5da75f', fruit: '#f3ecd8' },
  { id: 'moonmelon', name: 'Moonmelon', family: 'Fruits', seed: 16, sell: 52, days: 7, shape: 'gourd', leaf: '#3d9950', fruit: '#37b8a5' },
  { id: 'sunmelon', name: 'Sunmelon Royal', family: 'Fruits', seed: 30, sell: 120, days: 10, shape: 'gourd', leaf: '#459a4e', fruit: '#ffb400' },
];

/** Crop lookup by id. */
export const CROP_BY_ID = Object.fromEntries(CROPS.map((crop) => [crop.id, crop]));

/** The three families, in planting-menu order. */
export const FAMILIES = ['Roots', 'Greens', 'Fruits'];
