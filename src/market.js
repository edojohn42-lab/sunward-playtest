// market.js — the market cart at the garden's edge: seed packets and tool upgrades for
// sale, and the selling of everything in the harvest crate. Prices bend on market days
// and with the Market Stall upgrade; bruised crops always sell for half.

import { CROPS } from './crops.js';
import { FAIR_DOUBLE_FAMILY, MARKET_BONUS, SEASON_DAYS, isMarketDay } from './season.js';
import { CAN_TIERS, TANK_UPGRADED_CAP, checkFeats } from './garden.js';

/** The eleven tool upgrades, in shop order. `bed` items are bought once per bed. */
export const UPGRADES = [
  { id: 'copper-can', name: 'Copper Can', price: 40, blurb: '6 water charges a day (from 4).' },
  { id: 'sunspout-can', name: 'Sunspout Can', price: 90, blurb: '10 water charges a day. Needs the Copper Can.' },
  { id: 'scarecrow', name: 'Scarecrow', price: 35, blurb: 'Guards its bed and both neighbours from crows. Move it with G.' },
  { id: 'sprinkler', name: 'Sprinkler', price: 30, blurb: 'One bed: +12 water every dawn, and beetles keep off. Buy per bed.', perBed: true },
  { id: 'trowel', name: 'Fine Trowel', price: 45, blurb: 'New plantings start half a stage ahead.' },
  { id: 'stall', name: 'Market Stall', price: 55, blurb: 'Everything sells for +15%, every day.' },
  { id: 'sun-tank', name: 'Sun Tank', price: 70, blurb: `The rain tank holds ${TANK_UPGRADED_CAP} water instead of 60 — a bigger SUNFALL at dusk.` },
  { id: 'sluice', name: 'Brass Sluice', price: 45, blurb: 'On SUNFALL nights the beds dry at half rate — released water stays in the soil.' },
];

/** Total upgrade lines the manifest counts (sprinkler counts once per bed). */
export const UPGRADE_LINES = 11;

/** Sell-price multiplier in force today. */
export function priceFactor(state) {
  let factor = 1;
  if (isMarketDay(state.day)) factor += MARKET_BONUS;
  if (state.stall) factor += 0.15;
  return factor;
}

/** What one crop sells for right now (before the bruised halving). */
export function sellPrice(state, crop) {
  return Math.max(1, Math.round(crop.sell * priceFactor(state)));
}

/** Coins the whole harvest crate would fetch if sold this moment. */
export function crateValue(state) {
  let total = 0;
  for (const crop of CROPS) {
    total += (state.harvest[crop.id] || 0) * sellPrice(state, crop);
    total += (state.harvestBruised[crop.id] || 0) * Math.max(1, Math.floor(sellPrice(state, crop) / 2));
  }
  return total;
}

/**
 * Fair points for a crate sale: one point per coin, doubled for crops of the
 * fair week's doubled family, and half as much again for FAIR STAR crops.
 * Bruised crops count at their halved price. Computed from the crate's real
 * contents before it is cleared.
 */
export function cratePoints(state) {
  const doubled = FAIR_DOUBLE_FAMILY[nextFairDay(state.day)] || 'Roots';
  let points = 0;
  for (const crop of CROPS) {
    const good = state.harvest[crop.id] || 0;
    const bruised = state.harvestBruised[crop.id] || 0;
    let mult = crop.family === doubled ? 2 : 1;
    if (crop.fairStar) mult *= 1.5;
    points += Math.round(good * sellPrice(state, crop) * mult);
    points += Math.round(bruised * Math.max(1, Math.floor(sellPrice(state, crop) / 2)) * mult);
  }
  return points;
}

/**
 * The sale's arithmetic, for floaters that print their own maths: the crate
 * at plain prices, the multiplier in force, and the fair points it earns.
 */
export function crateBreakdown(state) {
  let base = 0;
  for (const crop of CROPS) {
    base += (state.harvest[crop.id] || 0) * crop.sell;
    base += (state.harvestBruised[crop.id] || 0) * Math.max(1, Math.floor(crop.sell / 2));
  }
  return {
    base,
    factor: priceFactor(state),
    total: crateValue(state),
    points: cratePoints(state),
    doubled: FAIR_DOUBLE_FAMILY[nextFairDay(state.day)] || 'Roots',
  };
}

/** The fair day the current week's points belong to (7, 14, 21, 35, 42, 49, or the Sunfest 56). */
export function nextFairDay(day) {
  if (day <= 7) return 7;
  if (day <= 14) return 14;
  if (day <= 21) return 21;
  if (day <= 35) return 35;
  if (day <= 42) return 42;
  if (day <= 49) return 49;
  return 56;
}

/** Sell the whole crate. Returns the coins gained. */
export function sellCrate(state) {
  const value = crateValue(state);
  if (value <= 0) return 0;
  const points = cratePoints(state);
  state.coins += value;
  state.earned += value;
  state.weekPoints += points;
  state.weekBestSale = Math.max(state.weekBestSale, value);
  state.harvest = {};
  state.harvestBruised = {};
  if (value >= 200) state.feats['big-crate'] = state.feats['big-crate'] || state.day;
  if (isMarketDay(state.day)) state.feats['market-day'] = state.feats['market-day'] || state.day;
  state.log.push(`Day ${state.day}: sold the crate for ${value} coins (+${points} fair points)${isMarketDay(state.day) ? ' (market day +25%)' : ''}`);
  checkFeats(state);
  return value;
}

/** Buy one seed packet of a crop. */
export function buySeed(state, crop) {
  if (state.coins < crop.seed) return `Not enough coins for ${crop.name} seed (${crop.seed}).`;
  state.coins -= crop.seed;
  state.seeds[crop.id] = (state.seeds[crop.id] || 0) + 1;
  return `Bought ${crop.name} seed for ${crop.seed} coins.`;
}

/** Whether an upgrade line can still be bought (bed = target bed for per-bed items). */
export function upgradeOwned(state, upgrade, bed = 0) {
  switch (upgrade.id) {
    case 'copper-can': return state.canTier >= 1;
    case 'sunspout-can': return state.canTier >= 2;
    case 'scarecrow': return state.scarecrowBed >= 0;
    case 'sprinkler': return state.beds[bed].sprinkler;
    case 'trowel': return state.trowel;
    case 'stall': return state.stall;
    case 'sun-tank': return state.tankCap > 60;
    case 'sluice': return state.sluice;
    default: return false;
  }
}

/** Buy an upgrade. For the sprinkler, `bed` is the bed it is fitted to. */
export function buyUpgrade(state, upgrade, bed = 0) {
  if (upgradeOwned(state, upgrade, bed)) return 'Already yours.';
  if (upgrade.id === 'sunspout-can' && state.canTier < 1) return 'Buy the Copper Can first.';
  if (state.coins < upgrade.price) return `Not enough coins (${upgrade.price} needed).`;
  state.coins -= upgrade.price;
  switch (upgrade.id) {
    case 'copper-can':
      state.canTier = 1;
      state.canLeft = CAN_TIERS[1].charges;
      break;
    case 'sunspout-can':
      state.canTier = 2;
      state.canLeft = CAN_TIERS[2].charges;
      break;
    case 'scarecrow':
      state.scarecrowBed = bed;
      break;
    case 'sprinkler':
      state.beds[bed].sprinkler = true;
      break;
    case 'trowel':
      state.trowel = true;
      break;
    case 'stall':
      state.stall = true;
      break;
    case 'sun-tank':
      state.tankCap = TANK_UPGRADED_CAP;
      break;
    case 'sluice':
      state.sluice = true;
      break;
    default:
      break;
  }
  return `Bought ${upgrade.name} for ${upgrade.price} coins.`;
}

/** Planting advice for the shop card: when this crop would ripen if planted today. */
export function plantAdvice(state, crop) {
  const ripeDay = state.day + crop.days;
  if (ripeDay > SEASON_DAYS) return { text: `TOO LATE — ripens Day ${ripeDay}, after the Sunfest`, late: true };
  if (ripeDay === SEASON_DAYS) return { text: `PLANT NOW — ripens on Sunfest morning, Day ${ripeDay}`, late: false };
  return { text: `PLANT NOW — ripens Day ${ripeDay}, ${SEASON_DAYS - ripeDay} days to spare`, late: false };
}
