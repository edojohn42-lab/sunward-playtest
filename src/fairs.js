// fairs.js — the Garden Fair circuit: the weekly points tally, the 7-grower
// leaderboard, the rosette grade, and the two show classes. Everything here
// reads real state (weekly points, jars, best sale, fruit harvests) — the
// fair sheet can only ever print what the player actually did, and every
// rival score is a deterministic draw from the season seed.

import {
  FAIR_DAYS, FAIR_DOUBLE_FAMILY, FAIR_NAMES, FAIR_TARGETS, RIVALS, rivalScore,
} from './season.js';

/** Fair points a preserved jar is worth in the week it is put up. */
export const JAR_POINTS = 8;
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
 * Settle the fair that ends on `fairDay` (7, 14, 21, or the Sunfest 28).
 * Reads state.weekPoints / weekJars / weekBestSale / weekFruitHarvest, which
 * the market and garden modules keep during the week, then resets the weekly
 * counters for the next fair. Returns the fair result document the sheet prints.
 */
export function settleFair(state, fairDay) {
  const ours = state.weekPoints;
  const rows = RIVALS.map((rival, i) => ({
    name: rival.name,
    points: rivalScore(state.seed, fairDay, i),
    you: false,
  }));
  rows.push({ name: 'YOU', points: ours, you: true });
  rows.sort((a, z) => z.points - a.points);
  const rank = rows.findIndex((row) => row.you) + 1;
  const grade = gradeForRank(rank);
  const truss = state.weekBestSale >= TRUSS_BAR;
  const berries = state.weekFruitHarvest >= BERRIES_BAR;
  const result = {
    day: fairDay,
    name: FAIR_NAMES[fairDay],
    target: FAIR_TARGETS[fairDay],
    doubleFamily: FAIR_DOUBLE_FAMILY[fairDay],
    points: ours,
    rows,
    rank,
    grade,
    classes: [
      { name: 'Heaviest Truss', won: truss, detail: `best single sale ${state.weekBestSale}c (needs ${TRUSS_BAR}c)` },
      { name: 'Best Berries', won: berries, detail: `${state.weekFruitHarvest} fruit crops harvested (needs ${BERRIES_BAR})` },
    ],
    jars: state.weekJars,
    jarPoints: state.weekJars * JAR_POINTS,
  };
  state.fairLog.push(result);
  state.rosettes.push(grade);
  state.weekPoints = 0;
  state.weekJars = 0;
  state.weekBestSale = 0;
  state.weekFruitHarvest = 0;
  return result;
}

/** The next fair's teaser: its name, target, and which family pays double. */
export function nextFairTeaser(state) {
  const next = [...FAIR_DAYS, 28].find((d) => d > state.day);
  if (!next) return 'THE SUNFEST IS DONE — the terraces rest until next spring.';
  return `NEXT: ${FAIR_NAMES[next]} NEEDS ${FAIR_TARGETS[next]} POINTS, PAYS DOUBLE FOR ${FAIR_DOUBLE_FAMILY[next].toUpperCase()}`;
}
