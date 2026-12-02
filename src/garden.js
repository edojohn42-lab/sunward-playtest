// garden.js — the garden itself: four terraced beds of six plots, the soil moisture each
// bed carries from day to day, and every rule that changes a plant — planting, watering,
// growing overnight, wilting, harvesting. The renderer and panels only read this state.

import { CROP_BY_ID, stageOf } from './crops.js';
import { FAIR_DAYS, SEASON_DAYS, SUNFEST_QUOTA, WEATHERS, makeCalendar } from './season.js';
import { JAR_POINTS, JAR_SUNFEST_COINS, settleFair } from './fairs.js';

export const BED_COUNT = 4;
export const PLOTS_PER_BED = 6;
export const PLOT_COUNT = BED_COUNT * PLOTS_PER_BED;

/** The four beds' own names — the night report and the fair sheets use them. */
export const BED_NAMES = ['Sun Terrace', 'Clover Step', 'Dew Hollow', 'High Bed'];

/** Watering-can tiers: charges refilled every morning. Index = owned tier. */
export const CAN_TIERS = [
  { name: 'Tin Can', charges: 4 },
  { name: 'Copper Can', charges: 6 },
  { name: 'Sunspout Can', charges: 10 },
];

/** Moisture a single watering pour adds to one bed. */
export const POUR_WATER = 34;
/** Moisture a sprinkler adds to its own bed every morning. */
export const SPRINKLER_WATER = 12;
/** Moisture at or above this grows a crop a full step overnight. */
export const MOIST_FULL = 35;
/** Moisture at or above this grows a crop half a step; below it, the crop goes thirsty. */
export const MOIST_HALF = 15;

/** The twelve feats, in journal order. `test` reads the state after any change. */
export const FEATS = [
  { id: 'first-sprout', name: 'First Sprout', hint: 'See a crop reach Sprout' },
  { id: 'first-harvest', name: 'First Harvest', hint: 'Harvest any ripe crop' },
  { id: 'full-house', name: 'Full House', hint: 'All 24 plots planted at once' },
  { id: 'five-stages', name: 'Five Seasons in One Bed', hint: 'One bed shows all 5 stages at once' },
  { id: 'rain-dancer', name: 'Rain Dancer', hint: 'Harvest on a rain or storm day' },
  { id: 'market-day', name: 'Market Timing', hint: 'Sell on a market day (+25%)' },
  { id: 'all-families', name: 'Three Families', hint: 'Harvest one crop of each family' },
  { id: 'coin-100', name: '100 Coins Earned', hint: 'Earn 100 lifetime coins' },
  { id: 'sunmelon', name: 'The Royal Itself', hint: 'Harvest a Sunmelon Royal' },
  { id: 'early-quota', name: 'Early Sunfest', hint: 'Reach the quota by Day 21' },
  { id: 'quota', name: 'Sunfest Quota', hint: 'Earn 300 lifetime coins' },
  { id: 'season-end', name: 'Season Complete', hint: 'Play to the Sunfest on Day 28' },
];

/** A fresh garden on Day 1 of a season dealt from `seed`. */
export function createGarden(seed) {
  const beds = [];
  for (let b = 0; b < BED_COUNT; b += 1) {
    const plots = [];
    for (let p = 0; p < PLOTS_PER_BED; p += 1) plots.push(null);
    beds.push({ moisture: 55, plots, sprinkler: false });
  }
  return {
    seed,
    calendar: makeCalendar(seed),
    day: 1,
    coins: 60,
    earned: 0, // lifetime coins from sales — the Sunfest quota counts this
    canTier: 0,
    canLeft: CAN_TIERS[0].charges,
    seeds: { sunradish: 3, cloudpea: 2, dewberry: 2, sunroot: 1 },
    harvest: {}, // cropId -> count waiting at the cart
    harvestBruised: {}, // cropId -> storm-bruised count, sells for half
    beds,
    scarecrowBed: -1, // bed the scarecrow stands on; it guards that bed and its neighbours
    birdGuard: false, // seeds have a second use: scattered, they buy the birds' watch for one night
    boiler: 0, // water has a second use too: kettles for the Sunfest boiler (5 = a 50-coin bonus)
    boilerPaid: false,
    trowel: false,
    stall: false,
    focus: { bed: 0, plot: 2 },
    selectedSeed: 'sunradish',
    feats: {},
    familiesHarvested: {},
    log: [], // harvest log lines, newest last
    lastNight: null, // day-end summary of the night just passed
    over: false,
    won: false,
    // The fair circuit's weekly tally, reset by settleFair after each fair.
    weekPoints: 0, // fair points earned this week (sales + jars, doubled family counts twice)
    weekJars: 0, // jars preserved this week
    weekBestSale: 0, // biggest single crate sale this week (Heaviest Truss)
    weekFruitHarvest: 0, // fruit-family crops harvested this week (Best Berries)
    jars: 0, // jars in the pantry, carried to the Sunfest
    rosettes: [], // rosette grade per fair, in fair order
    fairLog: [], // settled fair results, in fair order
  };
}

export const weatherOf = (state, day = state.day) => WEATHERS[state.calendar[day - 1]];
export const bedAt = (state, bed) => state.beds[bed];
export const plotAt = (state, bed, plot) => state.beds[bed].plots[plot];
export const stageAt = (state, bed, plot) => {
  const cell = plotAt(state, bed, plot);
  return cell ? stageOf(cell.progress, CROP_BY_ID[cell.cropId].days) : -1;
};
/** A bed is guarded when the scarecrow stands on it or next to it. */
export const bedGuarded = (state, bed) => state.scarecrowBed >= 0 && Math.abs(state.scarecrowBed - bed) <= 1;
/** Beds the dawn crows would raid tomorrow, counted for the telegraph. */
export const unguardedBeds = (state) => {
  let n = 0;
  for (let b = 0; b < BED_COUNT; b += 1) if (!bedGuarded(state, b)) n += 1;
  return n;
};

/** Plant the selected seed in a plot. Returns a result line for the message bar. */
export function plant(state, bed, plot) {
  if (plotAt(state, bed, plot)) return 'That plot is already planted.';
  const cropId = state.selectedSeed;
  if (!state.seeds[cropId]) return `No ${CROP_BY_ID[cropId].name} seeds left — buy more at the market (M).`;
  state.seeds[cropId] -= 1;
  state.beds[bed].plots[plot] = { cropId, progress: state.trowel ? 0.5 : 0, dryDays: 0, bruised: false };
  checkFeats(state);
  return `Planted ${CROP_BY_ID[cropId].name} — ripe in ${CROP_BY_ID[cropId].days} watered days.`;
}

/** Pour one can charge over a whole bed. */
export function waterBed(state, bed) {
  if (state.canLeft <= 0) return 'The can is empty — it refills at dawn.';
  state.canLeft -= 1;
  const b = bedAt(state, bed);
  b.moisture = Math.min(100, b.moisture + POUR_WATER);
  for (const cell of b.plots) if (cell) cell.dryDays = 0;
  return `Watered bed ${bed + 1} — soil at ${Math.round(b.moisture)}%.`;
}

/**
 * Scatter one selected seed to the birds instead of planting it: fed birds answer
 * tonight's crows and beetles. The seed's second use — the trade-off is the plant
 * that seed will never become.
 */
export function feedBirds(state) {
  if (state.birdGuard) return 'The birds are already fed and watching.';
  const crop = CROP_BY_ID[state.selectedSeed];
  if ((state.seeds[crop.id] || 0) <= 0) return `No ${crop.name} seed to scatter — select a seed row you hold.`;
  state.seeds[crop.id] -= 1;
  state.birdGuard = true;
  return `Scattered a ${crop.name} seed — the birds will answer tonight's pests.`;
}

/**
 * Spend one can charge on the Sunfest boiler instead of on a bed: five kettles
 * steam out a 50-coin bonus at the Sunfest. Water's second use.
 */
export function fillBoiler(state) {
  if (state.boiler >= 5) return 'The Sunfest boiler is full — five kettles, ready to steam.';
  if (state.canLeft <= 0) return 'The can is empty — it refills at dawn.';
  state.canLeft -= 1;
  state.boiler += 1;
  return `Kettle ${state.boiler} of 5 into the Sunfest boiler — a full boiler pays 50 coins at the Sunfest.`;
}

/** Harvest a ripe plot into the cart inventory. */
export function harvest(state, bed, plot) {
  const cell = plotAt(state, bed, plot);
  if (!cell || stageAt(state, bed, plot) < 4) return 'Not ripe yet.';
  const crop = CROP_BY_ID[cell.cropId];
  state.beds[bed].plots[plot] = null;
  if (cell.bruised) state.harvestBruised[cell.cropId] = (state.harvestBruised[cell.cropId] || 0) + 1;
  else state.harvest[cell.cropId] = (state.harvest[cell.cropId] || 0) + 1;
  if (crop.family === 'Fruits') state.weekFruitHarvest += 1;
  state.familiesHarvested[crop.family] = true;
  const w = weatherOf(state);
  if (w.rain > 0) unlockFeat(state, 'rain-dancer');
  if (cell.cropId === 'sunmelon') unlockFeat(state, 'sunmelon');
  unlockFeat(state, 'first-harvest');
  state.log.push(`Day ${state.day}: harvested ${crop.name}${cell.bruised ? ' (bruised)' : ''}`);
  checkFeats(state);
  return `Harvested ${crop.name} — take it to the cart to sell.`;
}

/**
 * Preserve one harvested crop into a pantry jar: the harvest's second use.
 * A jar is worth 8 fair points in the week it is put up, and 6 coins at the
 * Sunfest. Always the cheapest crop in the crate — a jar is for surplus, and
 * no gardener pickles their prize Sunmelon for 8 points.
 */
export function preserveCrate(state) {
  const cheapest = Object.keys(state.harvest)
    .sort((a, z) => CROP_BY_ID[a].sell - CROP_BY_ID[z].sell)[0];
  if (!cheapest) return 'The crate is empty — harvest something ripe first, then preserve it.';
  state.harvest[cheapest] -= 1;
  if (state.harvest[cheapest] === 0) delete state.harvest[cheapest];
  const picked = cheapest;
  state.jars += 1;
  state.weekJars += 1;
  state.weekPoints += JAR_POINTS;
  state.log.push(`Day ${state.day}: preserved a jar of ${CROP_BY_ID[picked].name} (+${JAR_POINTS} fair points)`);
  return `Preserved a jar of ${CROP_BY_ID[picked].name} — +${JAR_POINTS} fair points this week, and jars pay ${JAR_SUNFEST_COINS} coins each at the Sunfest. Pantry: ${state.jars} jar${state.jars === 1 ? '' : 's'}.`;
}

/** The one context action: plant an empty plot, water a thirsty bed, harvest a ripe crop. */
export function tendPlot(state, bed, plot) {
  const cell = plotAt(state, bed, plot);
  if (!cell) return plant(state, bed, plot);
  if (stageAt(state, bed, plot) >= 4) return harvest(state, bed, plot);
  return waterBed(state, bed);
}

/**
 * End the day: tonight's weather falls, crops grow by the water in their bed, beds dry by
 * today's sun, dawn events land, the can refills. Returns the summary lines for the panel.
 */
export function advanceDay(state) {
  const lines = [];
  const today = weatherOf(state);
  const endedDay = state.day;
  // Per-bed night report: what each named bed grew, ripened and lost.
  const bedStats = BED_NAMES.map((name) => ({ name, grew: 0, ripe: 0, lost: 0, wilted: 0 }));

  // Rain falls on every bed before anything grows.
  const rain = Math.max(today.rain, 0);
  if (rain > 0) for (const bed of state.beds) bed.moisture = Math.min(100, bed.moisture + rain);

  // Growth: a crop drinks from its own bed's moisture.
  let grew = 0;
  let wilted = 0;
  let died = 0;
  for (let b = 0; b < BED_COUNT; b += 1) {
    const bed = state.beds[b];
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const cell = bed.plots[p];
      if (!cell) continue;
      const before = stageOf(cell.progress, CROP_BY_ID[cell.cropId].days);
      if (bed.moisture >= MOIST_FULL) { cell.progress += 1; cell.dryDays = 0; }
      else if (bed.moisture >= MOIST_HALF) { cell.progress += 0.5; }
      else {
        cell.dryDays += 1;
        if (cell.dryDays >= 3) { bed.plots[p] = null; died += 1; bedStats[b].lost += 1; continue; }
      }
      const after = stageOf(cell.progress, CROP_BY_ID[cell.cropId].days);
      if (after > before) {
        grew += 1;
        bedStats[b].grew += 1;
        if (after === 4) bedStats[b].ripe += 1;
        if (before < 1 && after >= 1) unlockFeat(state, 'first-sprout');
        lines.push(`${CROP_BY_ID[cell.cropId].name} (${BED_NAMES[b]}) reached ${['Seed', 'Sprout', 'Leafing', 'Budding', 'Ripe'][after]}.`);
      }
      if (cell.dryDays === 2) { wilted += 1; bedStats[b].wilted += 1; }
    }
  }

  // The day's sun dries the beds; sprinklers top theirs up at dawn.
  for (const bed of state.beds) {
    bed.moisture = Math.max(0, bed.moisture - today.evap);
    if (bed.sprinkler) bed.moisture = Math.min(100, bed.moisture + SPRINKLER_WATER);
  }

  // Dawn events of the day that is ending.
  if (state.calendar[state.day - 1] === 'STORM') {
    let bruised = 0;
    for (const bed of state.beds) for (const cell of bed.plots) {
      if (cell && stageOf(cell.progress, CROP_BY_ID[cell.cropId].days) >= 4 && !cell.bruised) { cell.bruised = true; bruised += 1; }
    }
    if (bruised) lines.push(`The storm bruised ${bruised} ripe crop${bruised > 1 ? 's' : ''} — they sell for half.`);
  }
  if (state.calendar[state.day - 1] === 'CROWS' && state.birdGuard) {
    lines.push('Crows at dawn — the birds you fed chased them off. Every crop stands.');
  }
  if (state.calendar[state.day - 1] === 'CROWS' && !state.birdGuard) {
    let taken = 0;
    for (let b = 0; b < BED_COUNT; b += 1) {
      if (bedGuarded(state, b)) continue;
      let best = -1;
      let bestProgress = -1;
      state.beds[b].plots.forEach((cell, p) => {
        if (cell && cell.progress > bestProgress) { bestProgress = cell.progress; best = p; }
      });
      if (best >= 0) { state.beds[b].plots[best] = null; taken += 1; bedStats[b].lost += 1; }
    }
    if (taken) lines.push(`Crows at dawn took ${taken} crop${taken > 1 ? 's' : ''} from unguarded beds.`);
    else lines.push('Crows circled at dawn but found every bed guarded.');
  }
  if (state.calendar[state.day - 1] === 'BEETLES' && state.birdGuard) {
    lines.push('Beetles at dawn — the fed birds picked the leaves clean before they could chew.');
  }
  if (state.calendar[state.day - 1] === 'BEETLES' && !state.birdGuard) {
    let chewed = 0;
    for (const bed of state.beds) {
      if (bed.sprinkler) continue;
      for (const cell of bed.plots) {
        if (cell && stageOf(cell.progress, CROP_BY_ID[cell.cropId].days) === 2) { cell.progress = Math.max(0, cell.progress - 0.5); chewed += 1; }
      }
    }
    if (chewed) lines.push(`Beetles chewed ${chewed} leafing crop${chewed > 1 ? 's' : ''} in sprinkler-less beds.`);
  }

  state.birdGuard = false; // the birds' watch lasts exactly one night

  if (grew === 0 && lines.length === 0) lines.push('A quiet night — nothing changed stage. Water deep tomorrow.');
  if (wilted) lines.push(`${wilted} crop${wilted > 1 ? 's are' : ' is'} wilting — two dry days in a row. Water today!`);
  if (died) lines.push(`${died} crop${died > 1 ? 's' : ''} died of thirst after three dry days.`);

  state.day += 1;
  state.canLeft = CAN_TIERS[state.canTier].charges;
  let fair = null;
  if (FAIR_DAYS.includes(endedDay)) fair = settleFair(state, endedDay);
  if (state.day > SEASON_DAYS) {
    state.day = SEASON_DAYS;
    state.over = true;
    if (state.boiler >= 5 && !state.boilerPaid) {
      state.boilerPaid = true;
      state.earned += 50;
      state.coins += 50;
      lines.push('The Sunfest boiler, filled kettle by kettle all season, steams out its 50-coin bonus.');
    }
    if (state.jars > 0) {
      const jarCoins = state.jars * JAR_SUNFEST_COINS;
      state.earned += jarCoins;
      state.coins += jarCoins;
      lines.push(`The pantry opens at the Sunfest: ${state.jars} jar${state.jars === 1 ? '' : 's'} sell for ${jarCoins} coins.`);
    }
    fair = settleFair(state, SEASON_DAYS);
    state.won = state.earned >= SUNFEST_QUOTA;
    unlockFeat(state, 'season-end');
    if (state.won) unlockFeat(state, 'quota');
  }
  state.lastNight = {
    lines,
    moisture: state.beds.map((bed) => Math.round(bed.moisture)),
    beds: bedStats.map((s, i) => ({ ...s, moisture: Math.round(state.beds[i].moisture) })),
    fair,
  };
  checkFeats(state);
  return state.lastNight;
}

/** Count of plots currently planted, for the manifest and feats. */
export function plantedCount(state) {
  let n = 0;
  for (const bed of state.beds) for (const cell of bed.plots) if (cell) n += 1;
  return n;
}

function unlockFeat(state, id) {
  if (!state.feats[id]) state.feats[id] = state.day;
}

/** Feats that can be derived from totals are checked after every change. */
export function checkFeats(state) {
  if (plantedCount(state) >= PLOT_COUNT) unlockFeat(state, 'full-house');
  if (state.earned >= 100) unlockFeat(state, 'coin-100');
  if (state.earned >= SUNFEST_QUOTA) {
    unlockFeat(state, 'quota');
    if (state.day <= 21) unlockFeat(state, 'early-quota');
  }
  if (Object.keys(state.familiesHarvested).length >= 3) unlockFeat(state, 'all-families');
  for (let b = 0; b < BED_COUNT; b += 1) {
    const stages = new Set();
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const s = stageAt(state, b, p);
      if (s >= 0) stages.add(s);
    }
    if (stages.size >= 5) unlockFeat(state, 'five-stages');
  }
}
