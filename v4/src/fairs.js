// fairs.js — the Garden Fair circuit: the weekly points tally, the 7-grower
// leaderboard with each grower's terrace strip, the rosette grade, the two
// show classes, the nemesis who reads the player's week, and one line of
// banter drawn from the real standings. Everything here reads real state
// (weekly points, jars, best sale, family harvests) — the fair sheet can
// only ever print what the player actually did, and every rival score is a
// deterministic draw from the season seed.

import {
  FAIR_DAYS, FAIR_DOUBLE_FAMILY, FAIR_NAMES, FAIR_TARGETS, NEMESIS_BONUS, RIVALS, rng, rivalScore,
} from './season.js';
import { CROP_BY_ID } from './crops.js';

/**
 * The six pantry preserves. Every crop names its jar in crops.js; a jar is
 * worth its `points` in fair points in the week it is put up, and
 * JAR_SUNFEST_COINS at the Sunfest whatever its kind.
 */
export const JAR_TYPES = {
  pickle: { name: 'Pickled Roots', points: 8 },
  salt: { name: 'Herb Salt', points: 7 },
  jam: { name: 'Berry Jam', points: 10 },
  chutney: { name: 'Spiced Chutney', points: 11 },
  honey: { name: 'Honey Glaze', points: 12 },
  marmalade: { name: 'Moon Marmalade', points: 12 },
};
/** Coins a jar left in the pantry pays at the Sunfest. */
export const JAR_SUNFEST_COINS = 6;
/** A single crate sale this big wins the Heaviest Truss class. */
export const TRUSS_BAR = 40;
/** Fruit-family harvests in a week this many win the Best Berries class. */
export const BERRIES_BAR = 5;

/** Rosette grade for a rank among the seven growers. */
export function gradeForRank(rank) {
  if (rank === 1) return 'A';
  if (rank <= 3) return 'B';
  if (rank <= 5) return 'C';
  return 'D';
}

/**
 * A rival's terrace strip for a fair week: six plots whose stages are a
 * deterministic draw from the season seed, coloured by real crops from the
 * catalogue. The strip is the rival's week at a glance — it is drawn from
 * the same seed as their score, so a strong score never wears an empty strip.
 */
export function rivalStrip(seed, fairDay, rivalIndex, points, target) {
  const rand = rng(seed * 7919 + fairDay * 131 + rivalIndex * 17);
  const fill = Math.max(0.25, Math.min(1, points / Math.max(1, target)));
  const ids = Object.keys(CROP_BY_ID);
  const cells = [];
  for (let i = 0; i < 6; i += 1) {
    if (rand() > fill + 0.25) { cells.push(null); continue; }
    const crop = CROP_BY_ID[ids[Math.floor(rand() * ids.length)]];
    const stage = Math.min(4, Math.floor(rand() * 3 + fill * 2.4));
    cells.push({ crop, stage });
  }
  return cells;
}

/** One banter line per fair, chosen from the real standings — never scripted ahead. */
const BANTER = {
  win: [
    (n) => `${n.toUpperCase()}: "Fine. FINE. The rosette looks better on your gate anyway."`,
    (n) => `${n.toUpperCase()}: "I counted your jars twice. Twice! Still lost."`,
  ],
  nemesis: [
    () => 'MARA THISTLE: "I grew exactly what you grew. Only more of it."',
    () => 'MARA THISTLE: "Your best row? I have three. Sleep well."',
  ],
  lose: [
    (n) => `${n.toUpperCase()}: "The terraces remember, gardener. So do I."`,
    (n) => `${n.toUpperCase()}: "Bring jars next week. Jars are honest points."`,
  ],
};

function banterFor(result, prevRows) {
  const topRival = result.rows.find((row) => !row.you);
  if (result.nemesisStruck && result.rank > 1) {
    const pick = BANTER.nemesis[result.day % BANTER.nemesis.length];
    return pick();
  }
  if (result.rank === 1) {
    const second = result.rows[1];
    const pick = BANTER.win[result.day % BANTER.win.length];
    return pick(second ? second.name : topRival.name);
  }
  const pick = BANTER.lose[result.day % BANTER.lose.length];
  return pick(topRival.name);
}

/**
 * Settle the fair that ends on `fairDay` (one of FAIR_DAYS, or the Sunfest 56).
 * Reads state.weekPoints / weekJars / weekBestSale / weekFruitHarvest and the
 * week's per-family harvest counts, which the market and garden modules keep
 * during the week, then resets the weekly counters for the next fair. Returns
 * the fair result document the sheet prints.
 */
export function settleFair(state, fairDay) {
  const ours = state.weekPoints;
  const doubled = FAIR_DOUBLE_FAMILY[fairDay];
  // The nemesis reads the week: the family the player harvested most. If it
  // is the family this fair pays double for, she has come for it on purpose.
  const topFamily = Object.entries(state.weekFamilyHarvest)
    .sort((a, z) => z[1] - a[1])[0];
  const nemesisStruck = !!topFamily && topFamily[1] > 0 && topFamily[0] === doubled;
  const prev = state.fairLog[state.fairLog.length - 1];
  const prevRankOf = (name) => {
    if (!prev) return null;
    const idx = prev.rows.findIndex((row) => row.name === name);
    return idx >= 0 ? idx + 1 : null;
  };
  const rows = RIVALS.map((rival, i) => {
    const mult = rival.nemesis && nemesisStruck ? 1 + NEMESIS_BONUS : 1;
    const points = rivalScore(state.seed, fairDay, i, mult);
    return {
      name: rival.name,
      points,
      you: false,
      nemesis: !!rival.nemesis,
      prevRank: prevRankOf(rival.name),
      strip: rivalStrip(state.seed, fairDay, i, points, FAIR_TARGETS[fairDay]),
    };
  });
  rows.push({ name: 'YOU', points: ours, you: true, prevRank: prevRankOf('YOU'), strip: null });
  rows.sort((a, z) => z.points - a.points);
  const rank = rows.findIndex((row) => row.you) + 1;
  const grade = gradeForRank(rank);
  const truss = state.weekBestSale >= TRUSS_BAR;
  const berries = state.weekFruitHarvest >= BERRIES_BAR;
  const result = {
    day: fairDay,
    name: FAIR_NAMES[fairDay],
    target: FAIR_TARGETS[fairDay],
    doubleFamily: doubled,
    points: ours,
    rows,
    rank,
    grade,
    classes: [
      { name: 'Heaviest Truss', won: truss, detail: `best single sale ${state.weekBestSale}c (needs ${TRUSS_BAR}c)` },
      { name: 'Best Berries', won: berries, detail: `${state.weekFruitHarvest} fruit crops harvested (needs ${BERRIES_BAR})` },
    ],
    jars: state.weekJars,
    jarPoints: state.weekJarPoints,
    nemesisStruck,
    nemesisFamily: nemesisStruck ? doubled : null,
  };
  result.banter = banterFor(result, prev ? prev.rows : null);
  state.fairLog.push(result);
  state.rosettes.push(grade);
  state.weekPoints = 0;
  state.weekJars = 0;
  state.weekJarPoints = 0;
  state.weekBestSale = 0;
  state.weekFruitHarvest = 0;
  state.weekFamilyHarvest = {};
  return result;
}

/** The next fair's teaser: its name, target, and which family pays double. */
export function nextFairTeaser(state) {
  const next = [...FAIR_DAYS, 56].find((d) => d > state.day);
  if (!next) return 'THE SUNFEST IS DONE — the terraces rest until next spring.';
  return `NEXT: ${FAIR_NAMES[next]} NEEDS ${FAIR_TARGETS[next]} POINTS, PAYS DOUBLE FOR ${FAIR_DOUBLE_FAMILY[next].toUpperCase()}`;
}
