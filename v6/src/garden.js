// garden.js — the garden: terraced beds of plots, soil moisture, the sun
// tank and SUNFALL, and every rule that changes a plant. Panels only read.

import { CROP_BY_ID, stageOf } from './crops.js';
import { FAIR_DAYS, SEASON_DAYS, SEASON_TURN, SUNFEST_QUOTA, WEATHERS, makeCalendar } from './season.js';
import { JAR_SUNFEST_COINS, JAR_TYPES, settleFair } from './fairs.js';

/** Sun beds (zone 1); beds past these are the Moon Terrace. */
export const SUN_BEDS = 4;
/** All beds: 4 sun terraces + the Moon Terrace's 2. */
export const BED_COUNT = 6;
export const PLOTS_PER_BED = 8;
export const PLOT_COUNT = BED_COUNT * PLOTS_PER_BED;

/** Tank capacity before the Sun Tank upgrade. */
export const TANK_BASE_CAP = 60;
export const TANK_UPGRADED_CAP = 140;
/** A bed's SUNFALL share stops here — never flooded. */
export const SUNFALL_TARGET = 85;

/** The six beds' own names — four in the sun, two on the Moon Terrace. */
export const BED_NAMES = ['Sun Terrace', 'Clover Step', 'Dew Hollow', 'High Bed', 'Moon Terrace', 'Moonrise Step'];

/** Can tiers: charges refilled every morning. */
export const CAN_TIERS = [
  { name: 'Tin Can', charges: 4 },
  { name: 'Copper Can', charges: 6 },
  { name: 'Sunspout Can', charges: 10 },
];

/** Moisture one pour adds to a bed. */
export const POUR_WATER = 34;
/** Moisture a sprinkler adds to its bed each morning. */
export const SPRINKLER_WATER = 12;
/** Moisture for a full overnight growth step. */
export const MOIST_FULL = 35;
/** Moisture for a half step; below it, thirst. */
export const MOIST_HALF = 15;

/** The twenty-one feats, in journal order. */
export const FEATS = [
  { id: 'first-sprout', name: 'First Sprout', hint: 'See a crop reach Sprout' },
  { id: 'first-harvest', name: 'First Harvest', hint: 'Harvest any ripe crop' },
  { id: 'full-house', name: 'Full House', hint: 'All 32 sun plots planted at once' },
  { id: 'five-stages', name: 'Five Seasons in One Bed', hint: 'One bed shows all 5 stages at once' },
  { id: 'rain-dancer', name: 'Rain Dancer', hint: 'Harvest on a rain or storm day' },
  { id: 'market-day', name: 'Market Timing', hint: 'Sell on a market day (+25%)' },
  { id: 'all-families', name: 'Three Families', hint: 'Harvest one crop of each family' },
  { id: 'coin-100', name: '100 Coins Earned', hint: 'Earn 100 lifetime coins' },
  { id: 'sunmelon', name: 'The Royal Itself', hint: 'Harvest a Sunmelon Royal' },
  { id: 'early-quota', name: 'Early Sunfest', hint: 'Reach the quota by Day 49' },
  { id: 'quota', name: 'Sunfest Quota', hint: 'Earn 6,500 lifetime coins' },
  { id: 'season-end', name: 'Year Complete', hint: 'Play to the Sunfest on Day 56' },
  { id: 'sunfall', name: 'Sunfall Witness', hint: 'See the sun tank release 15+ water at dusk' },
  { id: 'two-seasons', name: 'The Season Turn', hint: 'Reach the Harvest Moon on Day 29' },
  { id: 'jar-rainbow', name: 'The Full Pantry', hint: 'Preserve all 6 jar types' },
  { id: 'fair-crown', name: 'Rosette Winner', hint: 'Take rank 1 at any fair' },
  { id: 'nemesis-down', name: 'Nemesis Answered', hint: 'Win a fair Mara Thistle came hunting at' },
  { id: 'rule-harvest', name: 'Rule Keeper', hint: 'Harvest a crop with a rule of its own' },
  { id: 'big-crate', name: 'The Heavy Cart', hint: 'Sell one crate for 200+ coins' },
  { id: 'storm-clean', name: 'Storm Clean', hint: 'Harvest a ripe crop unbruised the morning after a storm' },
  { id: 'moon-gardener', name: 'Moon Gardener', hint: 'Harvest a crop from the Moon Terrace' },
];

/** A fresh garden, Day 1 of a season dealt from `seed`. */
export function createGarden(seed) {
  const beds = [];
  for (let b = 0; b < BED_COUNT; b++) {
    const plots = [];
    for (let p = 0; p < PLOTS_PER_BED; p++) plots.push(null);
    beds.push({ moisture: 55, plots, sprinkler: false });
  }
  return {
    seed,
    calendar: makeCalendar(seed),
    day: 1,
    coins: 60,
    earned: 0, // lifetime sales — the quota counts this
    canTier: 0,
    canLeft: CAN_TIERS[0].charges,
    seeds: { dawnradish: 2, sunradish: 3, cloudpea: 2, dewberry: 2, sunroot: 1 },
    tank: 0, // sun tank water, caught from rain, released at dusk
    tankCap: TANK_BASE_CAP,
    sluice: false, // Brass Sluice: SUNFALL nights dry at half rate
    harvest: {}, // cropId -> count waiting at the cart
    harvestBruised: {}, // cropId -> bruised count (sells half)
    beds,
    scarecrowBed: -1, // scarecrow's bed; guards it and its neighbours
    birdGuard: false, // scattered seed buys the birds' watch for one night
    boiler: 0, // Sunfest boiler kettles (5 = a 50-coin bonus)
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
    seedPage: 0, // which page of twelve the seed keys point at
    // The fair circuit's weekly tally, reset by settleFair.
    weekPoints: 0, // fair points this week (sales + jars)
    weekJars: 0, // jars preserved this week
    weekJarPoints: 0, // fair points those jars carried
    weekBestSale: 0, // biggest single sale this week (Heaviest Truss)
    weekFruitHarvest: 0, // fruit crops harvested this week (Best Berries)
    weekFamilyHarvest: {}, // family -> harvests this week (the nemesis reads this)
    jars: 0, // pantry jars, carried to the Sunfest
    pantry: {}, // jar type -> jars of that kind in the pantry
    rosettes: [], // rosette grade per fair, in fair order
    fairLog: [], // settled fair results, in fair order
  };
}

export const weatherOf = (state, day = state.day) => WEATHERS[state.calendar[day - 1]];
export const plotAt = (state, bed, plot) => state.beds[bed].plots[plot];
export const stageAt = (state, bed, plot) => {
  const cell = plotAt(state, bed, plot);
  return cell ? stageOf(cell.progress, CROP_BY_ID[cell.cropId].days) : -1;
};
/** Zone of a bed: 0 = sun terraces, 1 = the Moon Terrace. */
export const zoneOf = (bed) => (bed < SUN_BEDS ? 0 : 1);
/** A bed is guarded when the scarecrow stands on/near it, same zone. */
export const bedGuarded = (state, bed) => state.scarecrowBed >= 0
  && Math.abs(state.scarecrowBed - bed) <= 1 && zoneOf(state.scarecrowBed) === zoneOf(bed);
/** Beds the dawn crows would raid tomorrow. */
export const unguardedBeds = (state) => {
  let n = 0;
  for (let b = 0; b < BED_COUNT; b++) if (!bedGuarded(state, b)) n++;
  return n;
};

/** Plant the selected seed in a plot. Returns a result line. */
export function plant(state, bed, plot) {
  if (plotAt(state, bed, plot)) return 'That plot is already planted.';
  const cropId = state.selectedSeed;
  const crop = CROP_BY_ID[cropId];
  if (crop.moon && bed < SUN_BEDS) return `${crop.name} grows by moonlight — plant it on the Moon Terrace (Beds 5–6).`;
  if (!crop.moon && bed >= SUN_BEDS) return `The Moon Terrace grows night crops only — ${crop.name} wants the sun terraces.`;
  if (!state.seeds[cropId]) return `No ${crop.name} seeds left — buy more at the market (M).`;
  state.seeds[cropId] -= 1;
  state.beds[bed].plots[plot] = { cropId, progress: state.trowel ? 0.5 : 0, dryDays: 0, bruised: false };
  checkFeats(state);
  return `Planted ${crop.name} — ripe in ${crop.days} watered days.`;
}

/** Pour one can charge over a whole bed. */
export function waterBed(state, bed) {
  if (state.canLeft <= 0) return 'The can is empty — it refills at dawn.';
  state.canLeft -= 1;
  const b = state.beds[bed];
  b.moisture = Math.min(100, b.moisture + POUR_WATER);
  for (const cell of b.plots) if (cell) cell.dryDays = 0;
  return `Watered bed ${bed + 1} — soil at ${Math.round(b.moisture)}%.`;
}

/** Scatter a seed to the birds: fed birds answer tonight's crows/beetles. */
export function feedBirds(state) {
  if (state.birdGuard) return 'The birds are already fed and watching.';
  const crop = CROP_BY_ID[state.selectedSeed];
  if ((state.seeds[crop.id] || 0) <= 0) return `No ${crop.name} seed to scatter — select a seed row you hold.`;
  state.seeds[crop.id] -= 1;
  state.birdGuard = true;
  return `Scattered a ${crop.name} seed — the birds will answer tonight's pests.`;
}

/** Spend a can charge on the Sunfest boiler: a 50-coin bonus. Water's second use. */
export function fillBoiler(state) {
  if (state.boiler >= 5) return 'The Sunfest boiler is full — five kettles, ready to steam.';
  if (state.canLeft <= 0) return 'The can is empty — it refills at dawn.';
  state.canLeft -= 1;
  state.boiler++;
  return `Kettle ${state.boiler} of 5 into the Sunfest boiler — a full boiler pays 50 coins at the Sunfest.`;
}

/** Harvest a ripe plot into the cart. */
export function harvest(state, bed, plot) {
  const cell = plotAt(state, bed, plot);
  if (!cell || stageAt(state, bed, plot) < 4) return 'Not ripe yet.';
  const crop = CROP_BY_ID[cell.cropId];
  state.beds[bed].plots[plot] = null;
  if (cell.bruised) state.harvestBruised[cell.cropId] = (state.harvestBruised[cell.cropId] || 0) + 1;
  else state.harvest[cell.cropId] = (state.harvest[cell.cropId] || 0) + 1;
  if (crop.family === 'Fruits') state.weekFruitHarvest++;
  state.weekFamilyHarvest[crop.family] = (state.weekFamilyHarvest[crop.family] || 0) + 1;
  state.familiesHarvested[crop.family] = true;
  const w = weatherOf(state);
  if (w.rain > 0) unlockF(state, 'rain-dancer');
  if (cell.cropId === 'sunmelon') unlockF(state, 'sunmelon');
  if (crop.rule) unlockF(state, 'rule-harvest');
  if (!cell.bruised && state.day >= 2 && state.calendar[state.day - 2] === 'STORM') unlockF(state, 'storm-clean');
  unlockF(state, 'first-harvest');
  if (bed >= SUN_BEDS) unlockF(state, 'moon-gardener');
  state.log.push(`Day ${state.day}: harvested ${crop.name}${cell.bruised ? ' (bruised)' : ''}`);
  checkFeats(state);
  return `Harvested ${crop.name} — take it to the cart to sell.`;
}

/** Preserve a harvested crop into a pantry jar: the crop decides
 *  the jar; jars carry fair points + 6 Sunfest coins. Cheapest first. */
export function preserveCrate(state) {
  const cheapest = Object.keys(state.harvest)
    .sort((a, z) => CROP_BY_ID[a].sell - CROP_BY_ID[z].sell)[0];
  if (!cheapest) return 'The crate is empty — harvest something ripe first, then preserve it.';
  state.harvest[cheapest] -= 1;
  if (state.harvest[cheapest] === 0) delete state.harvest[cheapest];
  const crop = CROP_BY_ID[cheapest];
  const jar = JAR_TYPES[crop.jar];
  state.jars++;
  state.pantry[crop.jar] = (state.pantry[crop.jar] || 0) + 1;
  state.weekJars++;
  state.weekJarPoints += jar.points;
  state.weekPoints += jar.points;
  state.log.push(`Day ${state.day}: preserved ${crop.name} as ${jar.name} (+${jar.points} fair points)`);
  checkFeats(state);
  return `Preserved ${crop.name} as ${jar.name} — +${jar.points} fair points this week, and jars pay ${JAR_SUNFEST_COINS} coins each at the Sunfest. Pantry: ${state.jars} jar${state.jars === 1 ? '' : 's'}, ${Object.keys(state.pantry).length} of 6 kinds.`;
}

/** The context action: plant empty, water thirsty, harvest ripe. */
export function tendPlot(state, bed, plot) {
  const cell = plotAt(state, bed, plot);
  if (!cell) return plant(state, bed, plot);
  if (stageAt(state, bed, plot) >= 4) return harvest(state, bed, plot);
  return waterBed(state, bed);
}

/** End the day: weather, growth on bed water, drying, dawn events. */
export function advanceDay(state) {
  const lines = [];
  const today = weatherOf(state);
  const endedDay = state.day;
  // Per-bed night report: grew, ripened, lost.
  const bedStats = BED_NAMES.map((name) => ({ name, grew: 0, ripe: 0, lost: 0, wilted: 0 }));

  // Rain falls before anything grows.
  const rain = Math.max(today.rain, 0);
  if (rain > 0) for (const bed of state.beds) bed.moisture = Math.min(100, bed.moisture + rain);

  // The tank catches the rain, then SUNFALL releases it at dusk:
  // an even share per sun bed, topped toward SUNFALL_TARGET,
  // pre-growth. The Moon Terrace drinks rain and the can only.
  if (rain > 0) state.tank = Math.min(state.tankCap, state.tank + rain);
  const sunfall = BED_NAMES.map((name) => ({ name, flow: 0 }));
  if (state.tank > 0) {
    let share = state.tank / SUN_BEDS;
    for (let pass = 0; pass < 2 && state.tank > 0.01; pass++) {
      for (let b = 0; b < SUN_BEDS && state.tank > 0.01; b++) {
        const room = Math.max(0, SUNFALL_TARGET - state.beds[b].moisture);
        const give = Math.min(state.tank, room, pass === 0 ? share : room);
        if (give > 0) {
          state.beds[b].moisture += give;
          state.tank -= give;
          sunfall[b].flow += give;
        }
      }
      share = state.tank; // second pass spends the rest
    }
    for (const s of sunfall) s.flow = Math.round(s.flow);
  }
  const sunfallTotal = sunfall.reduce((n, s) => n + s.flow, 0);
  if (sunfallTotal > 0) {
    lines.push(`SUNFALL — the tank released ${sunfallTotal} water down the terraces at dusk.`);
    if (sunfallTotal >= 15) unlockF(state, 'sunfall');
  }

  // Growth: a crop drinks its bed's moisture. Ruled crops bend the
  // thresholds; sun-drunk/rain-loving take a bonus half step.
  let grew = 0;
  let wilted = 0;
  let died = 0;
  for (let b = 0; b < BED_COUNT; b++) {
    const bed = state.beds[b];
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      const cell = bed.plots[p];
      if (!cell) continue;
      const crop = CROP_BY_ID[cell.cropId];
      const before = stageOf(cell.progress, crop.days);
      let fullAt = MOIST_FULL;
      let halfAt = MOIST_HALF;
      if (crop.frugal) { fullAt = MOIST_HALF; halfAt = 8; }
      if (crop.deepRoot) { fullAt = 25; halfAt = 10; }
      let gain = 0;
      if (bed.moisture >= fullAt) { gain = 1; cell.dryDays = 0; }
      else if (bed.moisture >= halfAt) { gain = 0.5; if (crop.frugal) cell.dryDays = 0; }
      else {
        cell.dryDays++;
        if (cell.dryDays >= 3) { bed.plots[p] = null; died++; bedStats[b].lost++; continue; }
      }
      if (gain > 0) {
        if (crop.sunDrunk && state.calendar[endedDay - 1] === 'SUN') gain += 0.5;
        if (crop.rainLover && rain > 0) gain += 0.5;
        cell.progress += gain;
      }
      const after = stageOf(cell.progress, crop.days);
      if (after > before) {
        grew++;
        bedStats[b].grew++;
        if (after === 4) bedStats[b].ripe++;
        if (before < 1 && after >= 1) unlockF(state, 'first-sprout');
        lines.push(`${CROP_BY_ID[cell.cropId].name} (${BED_NAMES[b]}) reached ${['Seed', 'Sprout', 'Leafing', 'Budding', 'Ripe'][after]}.`);
      }
      if (cell.dryDays === 2) { wilted++; bedStats[b].wilted++; }
    }
  }

  // Thirsty rows drink their bed down overnight.
  for (const bed of state.beds) {
    let thirsty = 0;
    for (const cell of bed.plots) if (cell && CROP_BY_ID[cell.cropId].drink) thirsty++;
    if (thirsty) bed.moisture = Math.max(0, bed.moisture - thirsty * 3);
  }

  // Sun dries the beds; sprinklers top theirs at dawn.
  // On a SUNFALL night the Sluice halves the drying.
  const evap = state.sluice && sunfallTotal > 0 ? today.evap / 2 : today.evap;
  for (const bed of state.beds) {
    bed.moisture = Math.max(0, bed.moisture - evap);
    if (bed.sprinkler) bed.moisture = Math.min(100, bed.moisture + SPRINKLER_WATER);
  }

  // Dawn events of the day that is ending.
  if (state.calendar[endedDay - 1] === 'STORM') {
    let bruised = 0;
    for (const bed of state.beds) for (const cell of bed.plots) {
      if (!cell || cell.bruised) continue;
      const crop = CROP_BY_ID[cell.cropId];
      if (crop.hardy) continue; // hardy rows shrug the storm off entirely
      const stage = stageOf(cell.progress, crop.days);
      // Ripe crops bruise; fragile rows from Budding.
      if (stage >= 4 || (crop.fragile && stage >= 3)) { cell.bruised = true; bruised++; }
    }
    if (bruised) lines.push(`The storm bruised ${bruised} crop${bruised > 1 ? 's' : ''} — they sell for half.`);
  }
  if (state.calendar[endedDay - 1] === 'CROWS' && state.birdGuard) {
    lines.push('Crows at dawn — the birds you fed chased them off.');
  }
  if (state.calendar[endedDay - 1] === 'CROWS' && !state.birdGuard) {
    let taken = 0;
    for (let b = 0; b < BED_COUNT; b++) {
      if (bedGuarded(state, b)) continue;
      // Crows take pest-bait first, then the furthest-grown.
      let best = -1;
      let bestScore = -1;
      state.beds[b].plots.forEach((cell, p) => {
        if (!cell) return;
        const score = cell.progress + (CROP_BY_ID[cell.cropId].pestBait ? 100 : 0);
        if (score > bestScore) { bestScore = score; best = p; }
      });
      if (best >= 0) { state.beds[b].plots[best] = null; taken++; bedStats[b].lost++; }
    }
    if (taken) lines.push(`Crows at dawn took ${taken} crop${taken > 1 ? 's' : ''} from unguarded beds.`);
    else lines.push('Crows circled at dawn but found every bed guarded.');
  }
  if (state.calendar[endedDay - 1] === 'BEETLES' && state.birdGuard) {
    lines.push('Beetles at dawn — the fed birds picked the leaves clean.');
  }
  if (state.calendar[endedDay - 1] === 'BEETLES' && !state.birdGuard) {
    let chewed = 0;
    for (const bed of state.beds) {
      if (bed.sprinkler) continue;
      for (const cell of bed.plots) {
        if (!cell) continue;
        const stage = stageOf(cell.progress, CROP_BY_ID[cell.cropId].days);
        // Leafing rows are chewed; pest-bait at Budding too.
        if (stage === 2 || (stage === 3 && CROP_BY_ID[cell.cropId].pestBait)) { cell.progress = Math.max(0, cell.progress - 0.5); chewed++; }
      }
    }
    if (chewed) lines.push(`Beetles chewed ${chewed} leafing crop${chewed > 1 ? 's' : ''} in sprinkler-less beds.`);
  }

  state.birdGuard = false; // the birds' watch lasts exactly one night

  if (grew === 0 && lines.length === 0) lines.push('A quiet night — nothing changed stage. Water deep tomorrow.');
  if (wilted) lines.push(`${wilted} crop${wilted > 1 ? 's are' : ' is'} wilting — two dry days in a row. Water today!`);
  if (died) lines.push(`${died} crop${died > 1 ? 's' : ''} died of thirst after three dry days.`);

  state.day++;
  state.canLeft = CAN_TIERS[state.canTier].charges;
  if (endedDay === SEASON_TURN) {
    lines.push('THE SEASON TURNS — Highsun gives way to the Harvest Moon.');
    unlockF(state, 'two-seasons');
  }
  let fair = null;
  const noteFair = (f) => {
    if (!f) return;
    if (f.rank === 1) {
      unlockF(state, 'fair-crown');
      if (f.nemesisStruck) unlockF(state, 'nemesis-down');
    }
  };
  if (FAIR_DAYS.includes(endedDay)) { fair = settleFair(state, endedDay); noteFair(fair); }
  if (state.day > SEASON_DAYS) {
    state.day = SEASON_DAYS;
    state.over = true;
    if (state.boiler >= 5 && !state.boilerPaid) {
      state.boilerPaid = true;
      state.earned += 50;
      state.coins += 50;
      lines.push('The Sunfest boiler steams out its 50-coin bonus.');
    }
    if (state.jars > 0) {
      const jarCoins = state.jars * JAR_SUNFEST_COINS;
      state.earned += jarCoins;
      state.coins += jarCoins;
      lines.push(`The pantry opens at the Sunfest: ${state.jars} jar${state.jars === 1 ? '' : 's'} sell for ${jarCoins} coins.`);
    }
    fair = settleFair(state, SEASON_DAYS);
    noteFair(fair);
    state.won = state.earned >= SUNFEST_QUOTA;
    unlockF(state, 'season-end');
    if (state.won) unlockF(state, 'quota');
  }
  state.lastNight = {
    lines,
    moisture: state.beds.map((bed) => Math.round(bed.moisture)),
    beds: bedStats.map((s, i) => ({ ...s, moisture: Math.round(state.beds[i].moisture) })),
    sunfall,
    sunfallTotal,
    tank: Math.round(state.tank),
    fair,
  };
  checkFeats(state);
  return state.lastNight;
}

/** Plots currently planted. */
export function plantedCount(state) {
  let n = 0;
  for (const bed of state.beds) for (const cell of bed.plots) if (cell) n++;
  return n;
}

function unlockF(state, id) {
  if (!state.feats[id]) state.feats[id] = state.day;
}

/** Total-derived feats, checked after every change. */
export function checkFeats(state) {
  let sunPlanted = 0;
  for (let b = 0; b < SUN_BEDS; b++) for (const cell of state.beds[b].plots) if (cell) sunPlanted++;
  if (sunPlanted >= SUN_BEDS * PLOTS_PER_BED) unlockF(state, 'full-house');
  if (state.earned >= 100) unlockF(state, 'coin-100');
  if (Object.keys(state.pantry).length >= 6) unlockF(state, 'jar-rainbow');
  if (state.earned >= SUNFEST_QUOTA) {
    unlockF(state, 'quota');
    if (state.day <= 49) unlockF(state, 'early-quota');
  }
  if (Object.keys(state.familiesHarvested).length >= 3) unlockF(state, 'all-families');
  for (let b = 0; b < BED_COUNT; b++) {
    const stages = new Set();
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      const s = stageAt(state, b, p);
      if (s >= 0) stages.add(s);
    }
    if (stages.size >= 5) unlockF(state, 'five-stages');
  }
}
