// shots.js — the screenshot DIRECTOR behind ?shot=cover|fair|night|market.
// One canonical staged run behind all four scenes, played with the game's

import { CROPS, CROP_BY_ID } from './crops.js';
import {
  BED_COUNT, PLOTS_PER_BED, SUN_BEDS, advanceDay, harvest, plant, plotAt, preserveCrate, stageAt, waterBed,
} from './garden.js';
import { SEASON_DAYS, isMarketDay } from './season.js';
import { UPGRADES, buySeed, buyUpgrade, nextFairDay, sellCrate, upgradeOwned } from './market.js';
import { ZONE2_X, addFloater, gardenerSpot, plotCenter, pourParticles } from './render.js';

/** The scenes' seed. */
export const CANONICAL_SEED = 32;

const COVER_DAY = 48;

/** First rows: fast, long, one Sunmelon. */
const FIRST_PLANTINGS = [
  { crop: 'sunradish', bed: 0, plot: 0 },
  { crop: 'cloudpea', bed: 0, plot: 1 },
  { crop: 'sunpoppy', bed: 1, plot: 2 },
  { crop: 'starbeet', bed: 2, plot: 2 },
  { crop: 'moonmelon', bed: 3, plot: 2 },
];

/** Day-5 plantings for fair + cover. */
const DAY_PLANTINGS = [
  { day: 5, crop: 'goldencob', bed: 0, plot: 3 },
  { day: 5, crop: 'sunroot', bed: 3, plot: 0 },
  { day: 39, crop: 'cindermelon', bed: 0, plot: 7 },
  { day: 40, crop: 'mooncabbage', bed: 1, plot: 7 },
  { day: 42, crop: 'starbeet', bed: 2, plot: 7 },
  { day: 43, crop: 'cloudpea', bed: 1, plot: 6 },
  { day: 43, crop: 'sunfig', bed: 3, plot: 6 },
  { day: 44, crop: 'emberpepper', bed: 0, plot: 6 },
];

/** Floater slots. */
const SLOT_B = { x: 900, y: 266 }; // the gain, over the market cart

/* ---------- the canonical run ---------- */

const UPGRADE_PLAN = [
  ['copper-can', 0], ['scarecrow', 1], ['trowel', 0], ['sun-tank', 0],
  ['sprinkler', 1], ['sluice', 0], ['sprinkler', 3],
];

/** One staged day. */
export function playScriptedDay(state) {
  for (let b = 0; b < BED_COUNT; b++) {
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      if (plotAt(state, b, p) && stageAt(state, b, p) >= 4) harvest(state, b, p);
    }
  }
  const fairIn = nextFairDay(state.day) - state.day;
  if (fairIn <= 3) {
    const crateCount = Object.values(state.harvest).reduce((n, c) => n + c, 0);
    if (crateCount >= 4) {
      for (let i = 0; i < 2; i++) {
        const before = state.jars;
        preserveCrate(state);
        if (state.jars === before) break;
      }
    }
  }
  if (isMarketDay(state.day)) sellCrate(state);
  if (state.day <= 4) {
    for (const { crop } of FIRST_PLANTINGS) {
      if ((state.seeds[crop] || 0) < 1 && state.coins >= CROP_BY_ID[crop].seed) buySeed(state, CROP_BY_ID[crop]);
    }
  } else {
    for (const crop of CROPS) {
      if (crop.moon) continue;
      const want = crop.days <= 2 ? 3 : 2;
      while ((state.seeds[crop.id] || 0) < want && state.coins >= crop.seed + 4) buySeed(state, crop);
    }
  }
  for (const [id, bed] of UPGRADE_PLAN) {
    const up = UPGRADES.find((u) => u.id === id);
    if (!upgradeOwned(state, up, bed) && state.coins >= up.price + 70) buyUpgrade(state, up, bed);
  }
  if (state.scarecrowBed >= 0) state.scarecrowBed = 1; // it watches the middle beds
  if (state.day <= 4) {
    for (const { crop, bed, plot } of FIRST_PLANTINGS) {
      if (!plotAt(state, bed, plot) && (state.seeds[crop] || 0) > 0) {
        state.selectedSeed = crop;
        plant(state, bed, plot);
      }
    }
  }
  for (const { day, crop, bed, plot } of DAY_PLANTINGS) {
    if (state.day === day && !plotAt(state, bed, plot)) {
      if ((state.seeds[crop] || 0) < 1 && state.coins >= CROP_BY_ID[crop].seed) buySeed(state, CROP_BY_ID[crop]);
      if ((state.seeds[crop] || 0) > 0) { state.selectedSeed = crop; plant(state, bed, plot); }
    }
  }
  if (state.day > 4) {
    const order = [0, 1, 2, 3].map((i) => (i + state.day) % SUN_BEDS);
    let plantedToday = 0;
    for (let p = 0; p < PLOTS_PER_BED && plantedToday < 12; p++) {
      for (const b of order) {
        if (plantedToday >= 12) break;
        if (plotAt(state, b, p) || (b * PLOTS_PER_BED + p + state.day) % 5 === 4) continue;
        const choices = CROPS
          .filter((crop) => (state.seeds[crop.id] || 0) > 0 && state.day + crop.days <= SEASON_DAYS)
          .sort((a, z) => (z.days - a.days) || (z.sell - a.sell));
        if (!choices.length) break;
        let pick = choices[0];
        const hasSunmelon = state.beds.some((bed) => bed.plots.some((cell) => cell && cell.cropId === 'sunmelon'));
        if (state.day <= 12 && !hasSunmelon && (state.seeds.sunmelon || 0) > 0) pick = CROP_BY_ID.sunmelon;
        state.selectedSeed = pick.id;
        plant(state, b, p);
        if (plotAt(state, b, p)) plantedToday++;
      }
    }
  }
  const byDryness = [0, 1, 2, 3].sort((a, z) => state.beds[a].moisture - state.beds[z].moisture);
  for (const b of byDryness) {
    if (state.canLeft > 0 && state.beds[b].moisture < 78) waterBed(state, b);
  }
}

/** One scripted day. */
export function stepCanonical(state) {
  playScriptedDay(state);
  advanceDay(state);
}

function buildCanonicalRun(state) {
  const snaps = {};
  while (state.day <= COVER_DAY) {
    playScriptedDay(state);
    if (state.day === 11) snaps.night = structuredClone(state);
    advanceDay(state);
    if (state.day === 8) snaps.fair = structuredClone(state);
    if (state.day === COVER_DAY) {
      snaps.cover = structuredClone(state);
      outer: for (let b = 0; b < BED_COUNT; b++) {
        for (let p = 0; p < PLOTS_PER_BED; p++) {
          if (plotAt(state, b, p) && stageAt(state, b, p) >= 4) {
            harvest(state, b, p);
            sellCrate(state);
            break outer;
          }
        }
      }
    }
    if (state.day === 12) snaps.market = structuredClone(state);
  }
  return snaps;
}

/** Load a snapshot. */
function loadSnap(state, snap) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, structuredClone(snap));
}

/* ---------- the scenes ---------- */

export function stageShot(name, state, view) {
  const snaps = buildCanonicalRun(state);

  if (name === 'fair') {
    loadSnap(state, snaps.fair);
    state.focus = { bed: 0, plot: 1 };
    view.gardener = { ...gardenerSpot(0, 1) };
    view.dayPhase = 0.3; // late morning
    return 'summary';
  }

  if (name === 'night') {
    loadSnap(state, snaps.night);
    state.tank = 46;
    for (const bed of state.beds) bed.moisture = 35;
    advanceDay(state);
    const moonRows = [
      ['gloambeet', 4, 1, 6], ['moonlace', 4, 3, 5], ['gloamberry', 4, 5, 4], ['gloambeet', 4, 6, 2],
      ['moonlace', 5, 2, 5], ['gloamberry', 5, 4, 3], ['gloambeet', 5, 6, 3],
    ];
    for (const [crop, bed, plot, prog] of moonRows) {
      state.seeds[crop] = (state.seeds[crop] || 0) + 1;
      state.selectedSeed = crop;
      plant(state, bed, plot);
      if (plotAt(state, bed, plot)) plotAt(state, bed, plot).progress = prog;
    }
    state.beds[4].moisture = 62;
    state.beds[5].moisture = 58;
    state.focus = { bed: 4, plot: 3 };
    view.gardener = { ...gardenerSpot(4, 3) };
    view.camX = ZONE2_X;
    document.getElementById('summaryPanel').classList.add('sideSheet');
    return 'summary';
  }

  if (name === 'market') {
    loadSnap(state, snaps.market);
    state.focus = { bed: 3, plot: 1 };
    view.gardener = { ...gardenerSpot(3, 1) };
    view.dayPhase = 0.62; // afternoon
    return 'shop';
  }

  loadSnap(state, snaps.cover);
  view.dayPhase = 0.18; // morning — under the day's storm front, grey and early

  const lastFair = state.fairLog[state.fairLog.length - 1];
  if (lastFair) {
    const mi = lastFair.rows.findIndex((row) => row.nemesis);
    if (mi >= 0) view.rival = { name: lastFair.rows[mi].name, rank: mi + 1, points: lastFair.rows[mi].points, day: lastFair.day };
  }

  const dryBed = [2, 3].sort((a, z) => state.beds[z].plots.filter(Boolean).length - state.beds[a].plots.filter(Boolean).length)[0];
  state.beds[dryBed].moisture = 11;
  let wiltPlot = -1;
  let wiltProgress = -1;
  state.beds[dryBed].plots.forEach((cell, p) => {
    if (cell && cell.progress > wiltProgress) { wiltProgress = cell.progress; wiltPlot = p; }
  });
  if (wiltPlot >= 0) state.beds[dryBed].plots[wiltPlot].dryDays = 2;
  state.canLeft = 1;
  state.tank = 4;

  const nearly = [];
  state.beds.forEach((bed, b) => bed.plots.forEach((cell, p) => {
    if (cell) nearly.push({ b, p, cell, left: CROP_BY_ID[cell.cropId].days - cell.progress });
  }));
  nearly.sort((a, z) => a.left - z.left);
  for (const { cell } of nearly.slice(0, 6)) {
    if (cell.progress < CROP_BY_ID[cell.cropId].days) cell.progress = CROP_BY_ID[cell.cropId].days;
  }

  const wetBed = 1;
  state.focus = { bed: wetBed, plot: 2 };
  view.gardener = { ...gardenerSpot(wetBed, 2) };
  view.wateringBed = wetBed;
  view.wateringUntil = Infinity;
  waterBed(state, wetBed);
  pourParticles(view, wetBed);
  const wet = plotCenter(wetBed, 2);
  addFloater(view, wet.x, Math.max(30, wet.y - 160), `-1 WATER · BED ${wetBed + 1} AT ${Math.round(state.beds[wetBed].moisture)}%`, '#1c5fbf'); // slot A — the live mapper's own words

  let soldLine = '';
  outer: for (let b = 0; b < BED_COUNT; b++) {
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      if (plotAt(state, b, p) && stageAt(state, b, p) >= 4) {
        const cropName = CROP_BY_ID[plotAt(state, b, p).cropId].name.toUpperCase();
        harvest(state, b, p);
        const gained = sellCrate(state);
        soldLine = gained > 0 ? `+1 ${cropName} · +${gained} COINS` : `+1 ${cropName}`;
        break outer;
      }
    }
  }
  if (soldLine) addFloater(view, SLOT_B.x, SLOT_B.y, soldLine, '#b8860b'); // slot B

  if (wiltPlot >= 0) {
    const dry = plotCenter(dryBed, wiltPlot);
    addFloater(view, dry.x, dry.y + 36, 'WILTING!', '#d93a2b');
  }
  return null;
}
