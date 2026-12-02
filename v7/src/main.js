// main.js — day loop + interface: rails, market, journal, sheets, input. Rules in garden/market/season.

import { CROPS, CROP_BY_ID, RULED_CROPS, STAGE_NAMES } from './crops.js';
import {
  BED_COUNT, BED_NAMES, CAN_TIERS, FEATS, PLOTS_PER_BED, PLOT_COUNT, SUN_BEDS, advanceDay, bedGuarded, createGarden,
  feedBirds, fillBoiler, harvest, plant, plantedCount, preserveCrate, stageAt, tendPlot,
  unguardedBeds, waterBed,
} from './garden.js';
import {
  FAIR_DAYS, FAIR_DOUBLE_FAMILY, FAIR_NAMES, FAIR_TARGETS, RIVALS,
  SEASON_DAYS, SUNFEST_QUOTA, WEATHERS, isMarketDay, phaseOf,
} from './season.js';
import { JAR_TYPES, nextFairTeaser } from './fairs.js';
import { CUSTOMERS, deliverOrder } from './orders.js';
import { UPGRADES, UPGRADE_LINES, buySeed, buyUpgrade, crateBreakdown, crateValue, plantAdvice, sellCrate, sellPrice, upgradeOwned } from './market.js';
import { CART_POS, addFloater, createView, drawGarden, plotCenter, pourParticles } from './render.js';
import { sfxDay, sfxHarvest, sfxNo, sfxPlant, sfxSell, sfxWater, unlockAudio } from './audio.js';
import { CANONICAL_SEED, stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || CANONICAL_SEED);
const state = createGarden(seed);
const view = createView();
const shotMode = params.has('shot');

const $ = (id) => document.getElementById(id);
const canvas = $('garden');
const ctx = canvas.getContext('2d');

/* ---- the vector icon set: 24-grid, currentColor, inline SVG ---- */
const ICON_PATHS = {
  sun: '<circle cx="12" cy="12" r="5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"><path d="M12 3V5M12 19v3M3 12H5M19 12h3M5 5l2 2M17 17 19 19M19 5l-2 2M7 17 5 19"/></g>',
  cloud: '<path fill="currentColor" d="M7 19a5 5 0 0 1-.5-9A6 6 0 0 1 17 9 4 4 0 0 1 18 19Z"/>',
  rain: '<path fill="currentColor" d="M7 15a5 5 0 0 1-.5-9A6 6 0 0 1 17 5 4 4 0 0 1 18 15Z"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18 8 21M13 18l-1 3M18 18l-1 3"/></g>',
  storm: '<path fill="currentColor" d="M7 14a5 5 0 0 1-.5-9A6 6 0 0 1 17 4 4 4 0 0 1 18 14Z"/><path fill="currentColor" d="M13 13 9 18h3l-1 5L15 16h-3l.7-4Z"/>',
  drought: '<circle cx="12" cy="9" r="4" fill="currentColor"/><g stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M5 17c2-2 5 2 7 0s5 2 7 0M5 21c2-2 5 2 7 0s5 2 7 0"/></g>',
  bird: '<path fill="currentColor" d="M3 15c5 1 9-2 11-7l4-3-1 4c3 1 4 3 4 6-3-2-6-1-7 2-2 3-6 5-10 4-1-2-1-4-1-6Z"/>',
  bug: '<ellipse cx="12" cy="14" rx="4" ry="5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"><path d="M8 11 5 8M8 14H4M8 17 5 20M16 11 19 8M16 14h4M16 17l3 3M12 9v11"/></g>',
  drop: '<path fill="currentColor" d="M12 3c3 4 6 8 6 11a6 6 0 1 1-12 0C6 11 9 7 12 3Z"/>',
  moon: '<path fill="currentColor" d="M20 15A9 9 0 1 1 9 4a7 7 0 0 0 11 11Z"/>',
  dusk: '<path fill="currentColor" d="M6 17a7 7 0 0 1 13 0Z"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5V3M5 8l1 1M19 8l-1 1M3 21h18"/></g>',
  cart: '<path fill="currentColor" d="M3 5h3l2 11h11l2-8H7l-.7-3H3Z"/><circle cx="10" cy="20" r="2" fill="currentColor"/><circle cx="17" cy="20" r="2" fill="currentColor"/>',
  sprout: '<g stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M12 21v-8"/></g><path fill="currentColor" d="M12 14C12 10 10 7 6 7c0 4 2 6 6 6ZM12 12c0-3 2-5 5-5 0 4-2 6-5 5Z"/>',
};
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24">${ICON_PATHS[name] || ''}</svg>`;
const WICON = { SUN: 'sun', CLOUD: 'cloud', RAIN: 'rain', STORM: 'storm', DROUGHT: 'drought', CROWS: 'bird', BEETLES: 'bug' };

/** A crop's seed glyph, in its two colours. */
const SEED_SHAPES = {
  bulb: (f, l) => `<circle cx="12" cy="15" r="6" fill="${f}"/><path d="M12 9.4C11 6.8 9 5.4 6.5 5.4c.3 2.7 1.8 4.3 4 4.7M12.5 9.6c.8-2.4 2.6-3.8 5-4-.2 2.6-1.6 4.2-3.7 4.6" fill="${l}"/>`,
  rosette: (f, l) => `<g fill="${l}"><ellipse cx="12" cy="9" rx="3" ry="4.6"/><ellipse cx="6.8" cy="14" rx="4.6" ry="3"/><ellipse cx="17.2" cy="14" rx="4.6" ry="3"/></g><circle cx="12" cy="13.5" r="3.4" fill="${f}"/>`,
  vine: (f, l) => `<path d="M7 20c6-1 4-6 8-7 3-.8 4-4 2-6" stroke="${l}" stroke-width="2.6" fill="none" stroke-linecap="round"/><g fill="${f}"><circle cx="9" cy="15" r="2.6"/><circle cx="14.5" cy="10.5" r="2.6"/><circle cx="17" cy="16.5" r="2.6"/></g>`,
  stalk: (f, l) => `<path d="M10 21V8" stroke="${l}" stroke-width="3" stroke-linecap="round"/><ellipse cx="15.5" cy="9" rx="3.6" ry="6" fill="${f}"/>`,
  bush: (f, l) => `<ellipse cx="12" cy="13" rx="8" ry="6.4" fill="${l}"/><g fill="${f}"><circle cx="8.6" cy="12" r="2.5"/><circle cx="13" cy="10" r="2.5"/><circle cx="15.8" cy="14.6" r="2.5"/><circle cx="10.6" cy="15.8" r="2.5"/></g>`,
  flower: (f, l) => `<g fill="${f}"><ellipse cx="12" cy="6.8" rx="2.8" ry="3.6"/><ellipse cx="12" cy="17.2" rx="2.8" ry="3.6"/><ellipse cx="6.8" cy="12" rx="3.6" ry="2.8"/><ellipse cx="17.2" cy="12" rx="3.6" ry="2.8"/></g><circle cx="12" cy="12" r="3" fill="${l}"/>`,
  gourd: (f) => `<path d="M12 3c1.8 0 2.4 1.4 2.2 2.8C16.8 7 19 9.8 19 13.4A7 7 0 1 1 5 13.4C5 9.8 7.2 7 9.8 5.8 9.6 4.4 10.2 3 12 3Z" fill="${f}"/>`,
};
const seedIcon = (crop) => `<svg class="ic seed" viewBox="0 0 24 24">${(SEED_SHAPES[crop.shape] || SEED_SHAPES.bulb)(crop.fruit, crop.leaf)}</svg>`;

/** A customer's face for the order board: hair cap over a skin face, eyes, smile. */
const portraitSVG = (cu) => `<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="10.5" r="7.6" fill="${cu.hair}"/><circle cx="12" cy="13.4" r="5.4" fill="${cu.skin}"/><path d="M6.6 13.4a5.4 5.4 0 0 1 10.8 0c-1.3-2.4-3-3.4-5.4-3.4s-4.1 1-5.4 3.4z" fill="${cu.hair}"/><g fill="#3d2c16"><circle cx="10" cy="14" r=".9"/><circle cx="14" cy="14" r=".9"/></g><path d="M10.2 16.6a2.4 2.4 0 0 0 3.6 0" stroke="#3d2c16" stroke-width=".9" fill="none" stroke-linecap="round"/></svg>`;

/** Boot self-check: counts vs real data. */
function selfCheck() {
  const checks = [
    ['crops', CROPS.length, 27],
    ['ruled crops', RULED_CROPS, 21],
    ['growth stages', STAGE_NAMES.length, 5],
    ['plots', BED_COUNT * PLOTS_PER_BED, 48],
    ['season days', SEASON_DAYS, 56],
    ['calendar days', state.calendar.length, 56],
    ['weathers', Object.keys(WEATHERS).length, 7],
    ['upgrade lines', UPGRADE_LINES, 11],
    ['feats', FEATS.length, 21],
    ['rival growers', RIVALS.length, 6],
    ['fairs', FAIR_DAYS.length + 1, 7],
    ['named beds', BED_NAMES.length, 6],
    ['jar types', Object.keys(JAR_TYPES).length, 6],
    ['customers', CUSTOMERS.length, 5],
  ];
  const bad = checks.filter(([, got, want]) => got !== want);
  if (bad.length) {
    const text = `SELF-CHECK FAILED: ${bad.map(([name, got, want]) => `${name} ${got} ≠ ${want}`).join(', ')}`;
    console.error(text);
    say(`WARNING — ${text}`);
    return false;
  }
  console.info(`SUNWARD ACRE self-check OK — ${checks.map(([name, got]) => `${got} ${name}`).join(' · ')}`);
  return true;
}

let message = 'Welcome to Sunward Acre. Plant a seed to begin.';
function say(text) {
  message = text;
  $('msgBar').textContent = text;
}

/** The headline: most urgent true thing. */
function headlineFor() {
  for (let b = 0; b < BED_COUNT; b++) {
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      const cell = state.beds[b].plots[p];
      if (cell && cell.dryDays >= 2) return `A ${CROP_BY_ID[cell.cropId].name.toUpperCase()} IN BED ${b + 1} IS WILTING — WATER IT TODAY`;
    }
  }
  const fairTomorrow = [...FAIR_DAYS, SEASON_DAYS].includes(state.day + 1);
  if (fairTomorrow) {
    const fd = state.day + 1;
    return `FAIR TOMORROW — ${FAIR_NAMES[fd]} NEEDS ${FAIR_TARGETS[fd]} POINTS · ${state.weekPoints} IN THE BAG SO FAR`;
  }
  const tomorrow = state.calendar[state.day];
  if (tomorrow === 'CROWS') return state.birdGuard
    ? 'CROWS AT DAWN TOMORROW — THE FED BIRDS ARE ON WATCH'
    : `CROWS AT DAWN TOMORROW — ${unguardedBeds(state)} BED${unguardedBeds(state) === 1 ? '' : 'S'} UNGUARDED — SCATTER SEED (B) OR SET A SCARECROW`;
  if (tomorrow === 'STORM') return 'STORM TOMORROW — HARVEST EVERY RIPE CROP TODAY';
  if (tomorrow === 'DROUGHT') return 'DROUGHT TOMORROW — WATER DEEP TONIGHT';
  const left = SUNFEST_QUOTA - state.earned;
  if (left <= 0) return `QUOTA EARNED — ${state.earned} / ${SUNFEST_QUOTA} · ENJOY THE SUNFEST, DAY ${state.day} OF ${SEASON_DAYS}`;
  return `${state.earned} / ${SUNFEST_QUOTA} COINS — ${left} TO THE SUNFEST · DAY ${state.day} OF ${SEASON_DAYS}`;
}

/** Tomorrow's telegraph panel. */
function telegraphHTML() {
  if (state.day >= SEASON_DAYS) return '<b>THE SUNFEST IS TODAY.</b> Sell what you can — the cart rolls home at dusk.';
  const key = state.calendar[state.day];
  const w = WEATHERS[key];
  let advice = w.note;
  if (key === 'CROWS') advice = state.scarecrowBed < 0
    ? `CROWS AT DAWN — all ${BED_COUNT} beds unguarded, no scarecrow yet. Buy one at the market (M) before dawn.`
    : `CROWS AT DAWN — ${unguardedBeds(state)} bed${unguardedBeds(state) === 1 ? '' : 's'} unguarded. The scarecrow covers its bed and both neighbours (G moves it).`;
  if (key === 'RAIN' || key === 'STORM') advice = `${w.note} Save your can charges.`;
  if (key === 'DROUGHT') advice = 'DROUGHT — water deep tonight; thirsty crops wilt on the second dry day.';
  if (key === 'BEETLES') advice = 'BEETLES — leafing crops in beds without a sprinkler get chewed back half a stage. Sprinklers hold them off, and fed birds pick them clean — scatter a seed (B).';
  const market = isMarketDay(state.day + 1) ? '<br><b>MARKET DAY</b> — everything sells for +25%.' : '';
  return `TOMORROW: <b>${icon(WICON[key])} ${w.name.toUpperCase()}</b><br>${advice}${market}`;
}

/** One threat row: ANSWERED only when state answers it. */
function threatRow(key) {
  if (key === 'CROWS') {
    if (state.birdGuard) return '✔ ANSWERED — the fed birds are on watch tonight.';
    const n = unguardedBeds(state);
    if (n === 0) return '✔ ANSWERED — the scarecrow covers every bed.';
    return `✖ UNANSWERED — ${n} bed${n === 1 ? '' : 's'} open. <b>CHOICE:</b> [B] scatter 1 seed to the birds · or [M] a scarecrow, 35c`;
  }
  if (key === 'BEETLES') {
    if (state.birdGuard) return '✔ ANSWERED — the fed birds will pick the leaves clean.';
    let exposed = 0;
    state.beds.forEach((bed, b) => {
      if (bed.sprinkler) return;
      for (let p = 0; p < PLOTS_PER_BED; p++) if (stageAt(state, b, p) === 2) exposed++;
    });
    if (!exposed) return '✔ ANSWERED — no leafing crop stands in a sprinkler-less bed.';
    return `✖ UNANSWERED — ${exposed} leafing crops exposed. <b>CHOICE:</b> [B] scatter 1 seed to the birds · or [M] a sprinkler, 30c`;
  }
  if (key === 'STORM') {
    let ripe = 0;
    for (let b = 0; b < BED_COUNT; b++) for (let p = 0; p < PLOTS_PER_BED; p++) if (stageAt(state, b, p) >= 4) ripe++;
    return ripe === 0
      ? '✔ ANSWERED — nothing ripe stands to be bruised.'
      : `✖ UNANSWERED — ${ripe} ripe crops would bruise. <b>COUNTER:</b> harvest them today (E).`;
  }
  if (key === 'DROUGHT') {
    const m = Math.min(...state.beds.map((bed) => bed.moisture));
    return m >= 40
      ? `✔ ANSWERED — the driest bed still holds ${Math.round(m)}%.`
      : `✖ UNANSWERED — driest bed at ${Math.round(m)}%. <b>COUNTER:</b> water deep tonight (Q).`;
  }
  return '✔ A BOON — free water for every bed. <b>COUNTER-MOVE:</b> plant thirsty rows today.';
}

/** THE PLANNING BILL — front, counter, water + coin sums. */
function billHTML() {
  const FRONTS = ['STORM', 'DROUGHT', 'CROWS', 'BEETLES', 'RAIN'];
  const rows = [];
  let front = null;
  for (let d = state.day + 1; d <= Math.min(SEASON_DAYS, state.day + 3); d++) {
    if (FRONTS.includes(state.calendar[d - 1])) { front = { day: d, key: state.calendar[d - 1] }; break; }
  }
  if (!front) {
    rows.push('NO FRONT IN THE NEXT 3 DAYS — plant and pour freely.');
  } else {
    const w = WEATHERS[front.key];
    const when = front.day === state.day + 1 ? 'TOMORROW' : `IN ${front.day - state.day} DAYS (DAY ${front.day})`;
    rows.push(`FRONT ${when}: ${icon(WICON[front.key])} <b>${w.name.toUpperCase()}</b>`);
    rows.push(threatRow(front.key));
  }
  const fairIn = [...FAIR_DAYS, SEASON_DAYS].find((d) => d > state.day);
  if (fairIn && fairIn - state.day <= 3) {
    rows.push(`FAIR ${fairIn === state.day + 1 ? 'TOMORROW' : `IN ${fairIn - state.day} DAYS (DAY ${fairIn})`}: <b>${FAIR_NAMES[fairIn]}</b> — ${state.weekPoints} pts this week, target ${FAIR_TARGETS[fairIn]} · ${FAIR_DOUBLE_FAMILY[fairIn]} pays double`);
  }
  const dryBeds = state.beds.filter((bed) => bed.moisture < 40).length;
  let rainIn = -1;
  for (let d = state.day + 1; d <= SEASON_DAYS; d++) {
    const k = state.calendar[d - 1];
    if (k === 'RAIN' || k === 'STORM') { rainIn = d - state.day; break; }
  }
  rows.push(`WATER: ${state.canLeft}/${CAN_TIERS[state.canTier].charges} charges · ${dryBeds} bed${dryBeds === 1 ? '' : 's'} under 40% · sun tank ${Math.round(state.tank)}/${state.tankCap} (SUNFALL at dusk) · boiler ${state.boiler}/5 · ${rainIn > 0 ? `rain in ${rainIn} day${rainIn === 1 ? '' : 's'}` : 'no rain in sight'}`);
  const left = SUNFEST_QUOTA - state.earned;
  const daysLeft = Math.max(1, SEASON_DAYS - state.day);
  rows.push(left <= 0
    ? `COINS: quota earned (${state.earned}) — the grade is protected.`
    : `COINS: ${left} to quota · ${daysLeft} days left · ≈${Math.ceil(left / daysLeft)}/day needed · crate holds ${crateValue(state)}c`);
  return rows.join('<br>');
}

const SEED_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const SEED_PAGES = Math.ceil(CROPS.length / SEED_KEYS.length);

/** Rebuild every DOM panel. */
function refresh() {
  $('dayText').textContent = `${state.day} / ${SEASON_DAYS} · ${phaseOf(state.day).toUpperCase()}`;
  const w = WEATHERS[state.calendar[state.day - 1]];
  $('weatherText').innerHTML = `${icon(WICON[state.calendar[state.day - 1]])} ${w.name}${isMarketDay(state.day) ? ' · MARKET +25%' : ''}`;
  $('coinText').textContent = String(state.coins);
  $('quotaFill').style.width = `${Math.min(100, (state.earned / SUNFEST_QUOTA) * 100)}%`;
  $('quotaText').textContent = `${state.earned} / ${SUNFEST_QUOTA}`;
  $('canText').innerHTML = `${icon('drop')} ${state.canLeft} / ${CAN_TIERS[state.canTier].charges} · ${CAN_TIERS[state.canTier].name.toUpperCase()}`;
  $('headline').textContent = headlineFor();

  const pageRow = `<div class="seedRow" data-page="flip" style="background:#ffe9b8;font-weight:900">
      <span></span><span class="n">SEED PAGE ${state.seedPage + 1} / ${SEED_PAGES}</span><span class="d"></span>
      <span class="c">[TAB]</span></div>`;
  $('seedList').innerHTML = pageRow + CROPS.map((crop, i) => {
    const n = state.seeds[crop.id] || 0;
    const keyIdx = i - state.seedPage * 12;
    const key = keyIdx >= 0 && keyIdx < SEED_KEYS.length ? ` [${SEED_KEYS[keyIdx]}]` : '';
    return `<div class="seedRow ${state.selectedSeed === crop.id ? 'sel' : ''} ${n === 0 ? 'empty' : ''}" data-seed="${crop.id}">
      <span class="dot">${seedIcon(crop)}</span>
      <span class="n">${crop.name}</span><span class="d">${crop.days}d → ${crop.sell}c</span>
      <span class="c">×${n} <span style="color:#6d5a33">${key}</span></span></div>`;
  }).join('');
  for (const row of $('seedList').children) {
    row.addEventListener('click', () => {
      if (row.dataset.page) { state.seedPage = (state.seedPage + 1) % SEED_PAGES; refresh(); return; }
      state.selectedSeed = row.dataset.seed;
      state.seedPage = Math.floor(CROPS.findIndex((c) => c.id === row.dataset.seed) / 12);
      refresh();
    });
  }

  const sprinklerCount = state.beds.filter((bed) => bed.sprinkler).length;
  $('toolList').innerHTML = [
    ['Watering can', `${CAN_TIERS[state.canTier].name} · ${state.canLeft}`],
    ['Sun Tank', `${Math.round(state.tank)}/${state.tankCap} caught`],
    ['Brass Sluice', state.sluice ? 'owned (½ drying)' : 'not bought'],
    ['Scarecrow', state.scarecrowBed < 0 ? 'not bought' : `Bed ${state.scarecrowBed + 1} · guards ${state.beds.filter((_, b) => bedGuarded(state, b)).length}`],
    ['Sprinklers', `${sprinklerCount} / ${BED_COUNT} beds`],
    ['Fine Trowel', state.trowel ? 'owned (+½ stage)' : 'not bought'],
    ['Market Stall', state.stall ? 'owned (+15%)' : 'not bought'],
    ['Birds (B)', state.birdGuard ? 'fed — on watch' : 'scatter a seed'],
    ['Boiler (F)', `${state.boiler} / 5 kettles`],
    ['Pantry (P)', `${state.jars} jars · ${Object.keys(state.pantry).length}/6 kinds`],
    ['Plots planted', `${plantedCount(state)} / ${PLOT_COUNT}`],
  ].map(([k, v]) => `<div class="t"><span>${k}</span><span>${v}</span></div>`).join('');

  $('calGrid').innerHTML = state.calendar.map((key, i) => {
    const day = i + 1;
    return `<div class="calCell ${day === state.day ? 'today' : ''} ${day < state.day ? 'past' : ''} ${isMarketDay(day) ? 'market' : ''}">
      <div>${day}</div><div class="g">${icon(WICON[key])}</div></div>`;
  }).join('');
  $('bill').innerHTML = billHTML();

  const rows = [];
  for (const crop of CROPS) {
    const good = state.harvest[crop.id] || 0;
    const bruised = state.harvestBruised[crop.id] || 0;
    if (good) rows.push(`<div class="row"><span>${crop.name} ×${good}</span><span>${good * sellPrice(state, crop)}c</span></div>`);
    if (bruised) rows.push(`<div class="row"><span>${crop.name} ×${bruised} (bruised)</span><span>${bruised * Math.max(1, Math.floor(sellPrice(state, crop) / 2))}c</span></div>`);
  }
  $('crateList').innerHTML = rows.length ? rows.join('') : '<div class="row"><span>Empty — harvest ripe crops (gold fruit).</span><span></span></div>';
  $('sellBtn').textContent = `SELL THE CRATE (S) — ${crateValue(state)} COINS`;
  $('featCount').textContent = `${Object.keys(state.feats).length} / ${FEATS.length}`;
  $('msgBar').textContent = message;
}

/* ---------- actions ---------- */

/** The day's clock: actions walk the light to dusk. */
function tickTime() {
  view.dayPhase = Math.min(0.86, view.dayPhase + 0.055);
}

function tendFocused() {
  const { bed, plot } = state.focus;
  const before = state.beds[bed].plots[plot];
  const canBefore = state.canLeft;
  const result = tendPlot(state, bed, plot);
  say(result);
  tickTime();
  const c = plotCenter(bed, plot);
  // Floaters ride overhead.
  const floaterY = Math.max(30, c.y - 160);
  if (!before && state.beds[bed].plots[plot]) { addFloater(view, c.x, floaterY, `-1 SEED · ${CROP_BY_ID[state.beds[bed].plots[plot].cropId].name.toUpperCase()} PLANTED`, '#2e7d46'); sfxPlant(); }
  else if (before && !state.beds[bed].plots[plot]) {
    // The harvest: cancel any live pour; produce arcs to cart.
    view.wateringBed = -1;
    view.wateringUntil = 0;
    view.particles = view.particles.filter((p) => p.kind !== 'drop');
    view.bendUntil = performance.now() + 1100;
    const crop = CROP_BY_ID[before.cropId];
    addFloater(view, c.x, floaterY, `+1 ${crop.name.toUpperCase()}`, '#b8860b');
    const T = 0.75;
    view.particles.push({
      x: c.x, y: c.y - 12, life: 0, kind: 'fruit', color: crop.fruit,
      vx: (CART_POS.x - c.x) / T,
      vy: (CART_POS.y - 44 - (c.y - 12) - 130 * T * T) / T,
    });
    sfxHarvest();
  }
  else if (state.canLeft < canBefore) { pourFx(bed); }
  refresh();
}

function pourFx(bed) {
  view.wateringBed = bed;
  view.wateringUntil = performance.now() + 900;
  pourParticles(view, bed, state.focus.plot);
  const c = plotCenter(bed, 2);
  addFloater(view, c.x, Math.max(30, c.y - 160), `-1 WATER · BED ${bed + 1} AT ${Math.round(state.beds[bed].moisture)}%`, '#1c5fbf');
  sfxWater();
}

/** Scatter the selected seed to the birds (B). */
function doFeedBirds() {
  const line = feedBirds(state);
  say(line);
  if (line.startsWith('Scattered')) {
    const c = plotCenter(state.focus.bed, state.focus.plot);
    addFloater(view, c.x, Math.max(30, c.y - 160), '-1 SEED · BIRDS ON WATCH', '#7a4fa3');
    tickTime();
    sfxPlant();
  } else sfxNo();
  refresh();
}

/** Fill the Sunfest boiler (F). */
function doFillBoiler() {
  const before = state.boiler;
  const line = fillBoiler(state);
  say(line);
  if (state.boiler > before) {
    const c = plotCenter(state.focus.bed, state.focus.plot);
    addFloater(view, c.x, Math.max(30, c.y - 160), `-1 WATER · BOILER ${state.boiler}/5`, '#c26d1e');
    tickTime();
    sfxWater();
  } else sfxNo();
  refresh();
}

function doWater() {
  const bed = state.focus.bed;
  const before = state.canLeft;
  say(waterBed(state, bed));
  if (state.canLeft < before) { pourFx(bed); tickTime(); } else sfxNo();
  refresh();
}

function doSell() {
  // Read BEFORE the sale clears the crate.
  const bd = crateBreakdown(state);
  const value = sellCrate(state);
  if (value > 0) {
    say(`Sold the crate for ${value} coins (+${bd.points} fair points). Lifetime earned: ${state.earned} / ${SUNFEST_QUOTA}.`);
    const maths = bd.factor > 1 ? `${bd.base} × ${bd.factor.toFixed(2)} = ` : '';
    addFloater(view, CART_POS.x, CART_POS.y - 90, `${maths}+${value} COINS`, '#b8860b');
    addFloater(view, CART_POS.x, CART_POS.y - 58, `+${bd.points} FAIR PTS · ${bd.doubled.toUpperCase()} DOUBLED`, '#7a4fa3');
    tickTime();
    sfxSell();
  } else say('The crate is empty — harvest something ripe first.');
  refresh();
}

/** Preserve into a jar (P). */
function doPreserve() {
  const before = state.jars;
  const pointsBefore = state.weekPoints;
  const line = preserveCrate(state);
  say(line);
  if (state.jars > before) {
    const kind = Object.keys(state.pantry).length;
    addFloater(view, CART_POS.x, CART_POS.y - 90, `+1 JAR · +${state.weekPoints - pointsBefore} FAIR POINTS · ${kind}/6 KINDS`, '#c26d1e');
    sfxPlant();
  } else sfxNo();
  refresh();
}

function doEndDay() {
  closeSheets();
  advanceDay(state);
  view.dayPhase = 0.16; // the new day starts at dawn; the summary wears dusk via SUNFALL
  sfxDay();
  if (state.over) { renderEnd(); return; }
  renderSummary();
  refresh();
}

function moveScarecrow() {
  if (state.scarecrowBed < 0) { say('No scarecrow yet — buy one at the market (M).'); sfxNo(); return; }
  state.scarecrowBed = (state.scarecrowBed + 1) % BED_COUNT;
  const guarded = state.beds.map((_, b) => b).filter((b) => bedGuarded(state, b)).map((b) => b + 1).join(', ');
  say(`Scarecrow moved to Bed ${state.scarecrowBed + 1} (${BED_NAMES[state.scarecrowBed]}) — it guards Bed${guarded.includes(',') ? 's' : ''} ${guarded}.`);
  refresh();
}

/* ---------- sheets ---------- */

const SHEETS = ['summaryPanel', 'shopPanel', 'journalPanel', 'endPanel'];

function closeSheets() {
  for (const id of SHEETS) $(id).classList.remove('open');
  view.sunfall = false;
  view.sunfallFlows = null;
  if (view.pose === 'wave') view.pose = 'idle';
}

/** A rival's strip as printed dots. */
function stripHTML(strip) {
  if (!strip) return '';
  const dots = strip.map((cell) => cell
    ? `<span class="stripDot" style="background:${cell.crop.fruit};width:${7 + cell.stage * 2.4}px;height:${7 + cell.stage * 2.4}px" title="${cell.crop.name}"></span>`
    : '<span class="stripDot empty"></span>').join('');
  return `<span class="strip">${dots}</span>`;
}

/** One fair's results: board, grade, classes, nemesis. */
function fairHTML(fair) {
  const rows = fair.rows.map((row, i) => {
    const rank = i + 1;
    const move = row.prevRank == null ? '—' : row.prevRank > rank ? `▲${row.prevRank - rank}` : row.prevRank < rank ? `▼${rank - row.prevRank}` : '＝';
    return `<div class="fairRow ${row.you ? 'you' : ''}">
    <span>${rank}${rank === 1 ? 'ST' : rank === 2 ? 'ND' : rank === 3 ? 'RD' : 'TH'}</span>
    <span>${row.name}${row.nemesis ? ' <span class="nem">NEMESIS</span>' : ''} ${stripHTML(row.strip)}</span>
    <span class="move">${move}</span><span>${row.points}</span></div>`;
  }).join('');
  const classes = fair.classes.map((c) => `<div class="sumLine">${c.won ? '★ WON' : '·'} <b>${c.name.toUpperCase()}</b> — ${c.detail}</div>`).join('');
  return `
    <h1>${icon('sun')} ${fair.name} — DAY ${fair.day} RESULTS</h1>
    <p class="big">${fair.points} POINTS OF ${fair.target} NEEDED — GRADE ${fair.grade} ROSETTE</p>
    <p>${fair.doubleFamily.toUpperCase()} paid double this week · ${fair.jars} jar${fair.jars === 1 ? '' : 's'} from the pantry (+${fair.jarPoints} points)</p>
    ${fair.nemesisStruck ? `<p><b>MARA THISTLE CAME FOR YOUR ${fair.nemesisFamily.toUpperCase()}</b> — she grew your strongest family too, +8% to her score.</p>` : ''}
    <h3>THE TENT — 7 GROWERS (DOTS = THEIR TERRACES THIS WEEK)</h3>
    <div class="fairTable">${rows}</div>
    <h3>SHOW CLASSES</h3>
    ${classes}
    <p><i>${fair.banter}</i></p>
    <p><b>${nextFairTeaser(state)}</b></p>`;
}

/** The night, bed by bed. */
function nightReportHTML(night) {
  const beds = night.beds || night.moisture.map((m, i) => ({
    name: BED_NAMES[i], grew: 0, ripe: 0, lost: 0, wilted: 0, moisture: m,
  }));
  const totalGrew = beds.reduce((n, b) => n + b.grew, 0);
  const totalRipe = beds.reduce((n, b) => n + b.ripe, 0);
  const totalLost = beds.reduce((n, b) => n + b.lost, 0);
  const moistRow = (name, mid, pct, tail, gold = false) => `<div class="moistRow"><span style="width:110px">${name.toUpperCase()}</span>
    <span style="width:190px">${mid}</span>
    <div class="moistBar"><div class="moistFill" style="width:${pct}%${gold ? ';background:#e8a33d' : ''}"></div></div><span>${tail}</span></div>`;
  const rows = beds.map((b) => moistRow(b.name, `${b.grew} GREW · ${b.ripe} RIPE · ${b.lost} LOST`, b.moisture, `${b.moisture}%`)).join('');
  let sunfall = '';
  if (night.sunfall && night.sunfallTotal > 0) {
    const flows = night.sunfall.filter((s) => s.flow > 0)
      .map((s) => moistRow(s.name, `+${s.flow} WATER AT DUSK`, Math.min(100, s.flow * 2), `+${s.flow}`, true)).join('');
    sunfall = `
    <h3>${icon('dusk')} SUNFALL — THE SUN TANK RELEASED ${night.sunfallTotal} WATER DOWN THE TERRACES (${night.tank} LEFT IN THE TANK)</h3>
    ${flows}`;
  }
  return `
    ${sunfall}
    <h3>THE NIGHT, BED BY BED — ${totalGrew} GREW · ${totalRipe} RIPE · ${totalLost} LOST</h3>
    ${rows}`;
}

function renderSummary() {
  const night = state.lastNight || {
    lines: [], moisture: state.beds.map((b) => Math.round(b.moisture)), beds: null, fair: null,
  };
  $('summarySheet').innerHTML = `
    ${night.fair ? fairHTML(night.fair) : `<h1>${icon('moon')} DAY ${state.day - 1} → DAY ${state.day}</h1>
    <p class="big">${icon(WICON[state.calendar[state.day - 2]])} The night passes over Sunward Acre.</p>`}
    ${night.fair ? '' : night.lines.map((line) => `<div class="sumLine">· ${line}</div>`).join('')}
    ${nightReportHTML(night)}
    ${night.fair ? '' : `<h3>TOMORROW</h3><p>${telegraphHTML()}</p>`}
    <div class="rowBtns"><button id="summaryOk">START DAY ${state.day} ⏎</button></div>`;
  // Behind the sheet, the night plays.
  view.sunfall = !!(night.sunfallTotal > 0);
  view.sunfallFlows = night.sunfall || null;
  if (night.fair) view.pose = 'wave';
  $('summaryPanel').classList.add('open');
  $('summaryOk').addEventListener('click', () => { closeSheets(); refresh(); });
}

function renderShop() {
  const seedCards = CROPS.map((crop) => {
    const advice = plantAdvice(state, crop);
    return `<div class="card">
      <div class="nm" style="color:#7a4a12">${seedIcon(crop)} <span style="color:${crop.leaf}">${crop.name}</span></div>
      <div class="fam">${crop.family.toUpperCase()} · ${crop.days} DAYS · SELLS ${crop.sell} · JARS AS ${JAR_TYPES[crop.jar].name.toUpperCase()} (+${JAR_TYPES[crop.jar].points})</div>
      ${crop.rule ? `<div class="adv" style="color:#7a4fa3">${crop.rule}</div>` : ''}
      <div>Seed <span class="pr">${crop.seed} coins</span> · you hold ${state.seeds[crop.id] || 0}</div>
      <div class="adv ${advice.late ? 'late' : 'ok'}">${advice.text}</div>
      <button data-buy-seed="${crop.id}">BUY SEED — ${crop.seed}c</button></div>`;
  }).join('');
  const upRows = UPGRADES.map((up) => {
    if (up.perBed) {
      const buttons = state.beds.map((bed, i) => bed.sprinkler
        ? `<button disabled>BED ${i + 1} ✓</button>`
        : `<button data-buy-up="sprinkler" data-bed="${i}">BED ${i + 1} — ${up.price}c</button>`).join(' ');
      return `<div class="upRow"><div><b>${up.name}</b> — ${up.price}c per bed<br><span class="bl">${up.blurb}</span></div><div>${buttons}</div></div>`;
    }
    const owned = upgradeOwned(state, up);
    return `<div class="upRow"><div><b>${up.name}</b> — ${up.price}c<br><span class="bl">${up.blurb}</span></div>
      <button data-buy-up="${up.id}" ${owned ? 'disabled' : ''}>${owned ? 'OWNED ✓' : `BUY — ${up.price}c`}</button></div>`;
  }).join('');
  const board = `<h3>ORDER BOARD — FIVE CUSTOMERS · ${state.ordersFilled} FILLED · ${state.ordersLapsed} LAPSED · HARVEST, THEN DELIVER HERE</h3>
    <div class="cards">${state.orders.length ? state.orders.map((o, i) => {
      const crop = CROP_BY_ID[o.crop]; const cu = CUSTOMERS[o.cust];
      const held = state.harvest[o.crop] || 0;
      return `<div class="card"><div class="nm">${portraitSVG({ name: cu[0], skin: cu[2], hair: cu[3] })} ${cu[0]}</div>
      <div class="fam">${cu[1]} · ${state.custFills[cu[0]] || 0} FILLED HERE</div>
      <div><b>${o.qty} ${crop.name}</b> — ${o.unit}c EACH = ${o.qty * o.unit}c (MARKET ${crop.sell}c)</div>
      <div class="adv ${o.due - state.day <= 1 ? 'late' : 'ok'}">DUE DAY ${o.due} · ${o.due - state.day} DAY${o.due - state.day === 1 ? '' : 'S'} LEFT · YOU HOLD ${held}</div>
      <button data-deliver="${i}" ${held >= o.qty ? '' : 'disabled'}>DELIVER ${o.qty} ${crop.name.toUpperCase()}</button></div>`;
    }).join('') : '<div class="card">No open orders — the next one posts at the end of a day.</div>'}</div>`;
  $('shopSheet').innerHTML = `
    <h1>${icon('cart')} THE MARKET CART</h1>
    <p class="big">Coins: ${state.coins} · Day ${state.day} of ${SEASON_DAYS} · Quota earned: ${state.earned} / ${SUNFEST_QUOTA}${isMarketDay(state.day) ? ' · <b>MARKET DAY: selling pays +25%</b>' : ''}</p>
    ${board}
    <h3>SEEDS — ${CROPS.length} CROPS, 3 FAMILIES, 10 SCHEDULES, ${RULED_CROPS} WITH RULES OF THEIR OWN</h3>
    <div class="cards">${seedCards}</div>
    <h3>UPGRADES — 11 LINES</h3>
    ${upRows}
    <div class="rowBtns"><button id="shopClose">BACK TO THE GARDEN (M)</button></div>`;
  $('shopPanel').classList.add('open');
  $('shopClose').addEventListener('click', closeSheets);
  for (const btn of $('shopSheet').querySelectorAll('[data-buy-seed]')) {
    btn.addEventListener('click', () => { say(buySeed(state, CROP_BY_ID[btn.dataset.buySeed])); renderShop(); refresh(); });
  }
  for (const btn of $('shopSheet').querySelectorAll('[data-buy-up]')) {
    btn.addEventListener('click', () => {
      const up = UPGRADES.find((u) => u.id === btn.dataset.buyUp);
      say(buyUpgrade(state, up, Number(btn.dataset.bed || 0)));
      renderShop();
      refresh();
    });
  }
  for (const btn of $('shopSheet').querySelectorAll('[data-deliver]')) {
    btn.addEventListener('click', () => {
      const r = deliverOrder(state, Number(btn.dataset.deliver));
      say(r.line);
      if (r.ok) { addFloater(view, CART_POS.x, CART_POS.y - 130, `+${r.pay} ORDER`, '#c98a12'); sfxSell(); }
      renderShop();
      refresh();
    });
  }
}

/** Year grade from earnings. */
function gradeFor() {
  if (state.earned >= SUNFEST_QUOTA) return state.feats['early-quota'] ? 'S' : 'A';
  if (state.earned >= 4500) return 'B';
  if (state.earned >= 2400) return 'C';
  return 'D';
}

/** The counted manifest line. */
const MANIFEST_LINE = '27 CROPS · 21 RULES · 135 STAGES · 48 PLOTS · 6 NAMED BEDS · 2 ZONES · 5 CUSTOMERS · ORDER BOARD · 6 RIVALS · 6 FAIRS + SUNFEST · 6 JAR TYPES · SUNFALL TANK · 7 WEATHERS · 11 UPGRADES · 21 FEATS · 56 DAYS · QUOTA 6500';

function renderJournal() {
  const calCells = state.calendar.map((key, i) => {
    const day = i + 1;
    const w = WEATHERS[key];
    return `<div class="calCell ${day === state.day ? 'today' : ''} ${day < state.day ? 'past' : ''} ${isMarketDay(day) ? 'market' : ''}">
      <div>${day}</div><div class="g">${icon(WICON[key])}</div><div style="font-size:10px">${w.name}</div></div>`;
  }).join('');
  const feats = FEATS.map((feat) => {
    const day = state.feats[feat.id];
    return `<div class="feat ${day ? 'done' : ''}"><div class="fn">${day ? '✓' : '·'} ${feat.name}</div>
      <div>${feat.hint}</div>${day ? `<div class="fd">Day ${day}</div>` : ''}</div>`;
  }).join('');
  $('journalSheet').innerHTML = `
    <h1>${icon('sprout')} THE GARDEN JOURNAL — YEAR DASHBOARD</h1>
    <p class="big">Day ${state.day} of ${SEASON_DAYS} · Earned ${state.earned} / ${SUNFEST_QUOTA} · Coins in purse ${state.coins} · ${plantedCount(state)} of ${PLOT_COUNT} plots planted · Sun tank ${Math.round(state.tank)} / ${state.tankCap} · <b>GRADE SO FAR: ${gradeFor()}</b>${state.day < SEASON_DAYS ? ` · ${SUNFEST_QUOTA - state.earned > 0 ? `${SUNFEST_QUOTA - state.earned} coins in ${SEASON_DAYS - state.day} days` : 'quota already earned'}` : ''}</p>
    <h3>THE 56-DAY YEAR — TWO SEASONS OF WEATHER &amp; EVENTS (GOLD RING = MARKET DAY)</h3>
    <div id="calGrid" style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px">${calCells}</div>
    <h3>FEATS — ${Object.keys(state.feats).length} OF ${FEATS.length}</h3>
    <div class="featGrid">${feats}</div>
    <h3>FAIRS — ${state.rosettes.length} OF 7 · ROSETTES ${state.rosettes.join(' · ') || '—'}</h3>
    <div class="logList">${state.fairLog.length ? state.fairLog.map((f) => `<div>DAY ${f.day} ${f.name}: ${f.points} PTS · RANK ${f.rank}/7 · GRADE ${f.grade} · ${f.jars} JAR${f.jars === 1 ? '' : 'S'} FROM THE PANTRY</div>`).join('') : '<div>No fair held yet — the first is at the end of Day 7.</div>'}</div>
    <h3>ORDER BOOK — ${state.ordersFilled} FILLED · ${state.ordersLapsed} LAPSED · ${state.orders.length} OPEN</h3>
    <div class="logList">${state.ordersLog.length ? state.ordersLog.map((line) => `<div>${line}</div>`).join('') : '<div>No orders yet — the first posts on Day 3.</div>'}</div>
    <h3>HARVEST &amp; MARKET LOG</h3>
    <div class="logList">${state.log.length ? state.log.map((line) => `<div>${line}</div>`).join('') : '<div>Nothing harvested yet.</div>'}</div>
    <div class="sheetManifest">${MANIFEST_LINE}</div>
    <div class="rowBtns"><button id="journalClose">BACK TO THE GARDEN (J)</button></div>`;
  $('journalPanel').classList.add('open');
  $('journalClose').addEventListener('click', closeSheets);
}

function renderEnd() {
  const grade = gradeFor();
  $('endSheet').innerHTML = `
    <h1>${icon('sun')} THE SUNFEST — DAY 56</h1>
    <p class="big">${state.won
      ? `The quota is met: <b>${state.earned} coins</b> of harvest sold across two seasons. The Sunfest cart rolls home heavy, and Sunward Acre keeps its name in the valley.`
      : `The cart rolls home with <b>${state.earned} coins</b> earned — ${SUNFEST_QUOTA - state.earned} short of the ${SUNFEST_QUOTA} quota. The terraces remember every dry day.`}</p>
    <div class="grade">${grade}</div>
    <p>YEAR GRADE ${grade} · Earned ${state.earned} · Purse ${state.coins} · Feats ${Object.keys(state.feats).length} / ${FEATS.length} · ${state.log.length} log entries</p>
    <h3>THE FAIR CIRCUIT — ROSETTES ${state.rosettes.join(' · ') || 'NONE'}</h3>
    ${state.fairLog.slice(0, -1).map((f) => `<div class="sumLine">DAY ${f.day} ${f.name}: ${f.points} PTS · RANK ${f.rank}/7 · GRADE ${f.grade}</div>`).join('')}
    ${state.fairLog.length ? fairHTML(state.fairLog[state.fairLog.length - 1]) : ''}
    <h3>FEATS EARNED</h3>
    <div class="featGrid">${FEATS.filter((f) => state.feats[f.id]).map((f) => `<div class="feat done"><div class="fn">✓ ${f.name}</div><div class="fd">Day ${state.feats[f.id]}</div></div>`).join('') || '<p>None this season.</p>'}</div>
    <div class="rowBtns"><button id="againBtn">PLANT A NEW SEASON ⏎</button></div>`;
  $('endPanel').classList.add('open');
  $('againBtn').addEventListener('click', () => location.reload());
}

/* ---------- input ---------- */

function sheetOpen() {
  return SHEETS.some((id) => $(id).classList.contains('open'));
}

document.addEventListener('keydown', (event) => {
  unlockAudio();
  const key = event.key;
  if ($('titleScreen').classList.contains('open') && (key === 'Enter' || key === ' ')) {
    $('titleScreen').classList.remove('open');
    event.preventDefault();
    return;
  }
  if (state.over) return;
  if (sheetOpen()) {
    if (key === 'Escape' || key.toLowerCase() === 'm' || key.toLowerCase() === 'j') closeSheets();
    if (key === 'Enter' && $('summaryPanel').classList.contains('open')) { closeSheets(); refresh(); }
    return;
  }
  const f = state.focus;
  switch (key) {
    case 'ArrowLeft': case 'a':
      if (f.plot > 0) f.plot--;
      else if (f.bed > 0) { f.bed--; f.plot = PLOTS_PER_BED - 1; if (f.bed === SUN_BEDS - 1) say('Back through the gate — the sun terraces.'); }
      break;
    case 'ArrowRight': case 'd':
      if (f.plot < PLOTS_PER_BED - 1) f.plot++;
      else if (f.bed < BED_COUNT - 1) { f.bed++; f.plot = 0; if (f.bed === SUN_BEDS) say('Through the gate — the Moon Terrace: night crops grow here by moonlight.'); }
      break;
    case 'ArrowUp': case 'w': f.bed = Math.max(0, f.bed - 1); break;
    case 'ArrowDown': case 's': f.bed = Math.min(BED_COUNT - 1, f.bed + 1); break;
    case 'e': case 'E': case ' ': tendFocused(); event.preventDefault(); return;
    case 'q': case 'Q': doWater(); return;
    case 'S': doSell(); return;
    case 'n': case 'N': doEndDay(); return;
    case 'm': case 'M': renderShop(); return;
    case 'j': case 'J': renderJournal(); return;
    case 'g': case 'G': moveScarecrow(); return;
    case 'b': case 'B': doFeedBirds(); return;
    case 'f': case 'F': doFillBoiler(); return;
    case 'p': case 'P': doPreserve(); return;
    case 'Tab': state.seedPage = (state.seedPage + 1) % SEED_PAGES; say(`Seed page ${state.seedPage + 1} of ${SEED_PAGES} — the number keys point at this page's crops.`); break;
    default: {
      const idx = SEED_KEYS.indexOf(key);
      const crop = idx >= 0 ? CROPS[state.seedPage * 12 + idx] : null;
      if (crop) { state.selectedSeed = crop.id; say(`Selected ${crop.name} seed — ${crop.days} days to ripe, sells ${crop.sell}.${crop.rule ? ` Rule: ${crop.rule}.` : ''}`); }
      else return;
    }
  }
  event.preventDefault();
  refresh();
});

canvas.addEventListener('click', (event) => {
  unlockAudio();
  if (sheetOpen() || state.over) return;
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 1160 + (view.camX || 0);
  const y = ((event.clientY - rect.top) / rect.height) * 660;
  let best = null;
  let bestDist = 1e9;
  for (let b = 0; b < BED_COUNT; b++) for (let p = 0; p < PLOTS_PER_BED; p++) {
    const c = plotCenter(b, p);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestDist) { bestDist = d; best = { bed: b, plot: p }; }
  }
  if (best) { state.focus = best; tendFocused(); }
});

$('endDayBtn').addEventListener('click', () => { unlockAudio(); if (!state.over) doEndDay(); });
$('sellBtn').addEventListener('click', () => { unlockAudio(); doSell(); });
$('preserveBtn').addEventListener('click', () => { unlockAudio(); doPreserve(); });
$('shopBtn').addEventListener('click', () => { unlockAudio(); renderShop(); });
$('journalBtn').addEventListener('click', () => { unlockAudio(); renderJournal(); });
$('startBtn').addEventListener('click', () => { unlockAudio(); $('titleScreen').classList.remove('open'); });

/* ---------- loop ---------- */

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const floater of view.floaters) floater.age += dt;
  view.floaters = view.floaters.filter((f) => f.age < 1.8);
  for (const p of view.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  view.particles = view.particles.filter((p) => p.life < 0.8);
  drawGarden(ctx, state, view, now);
  requestAnimationFrame(frame);
}

/* ---------- boot ---------- */

/* Fill headings' icon marks. */
for (const el of document.querySelectorAll('[data-ic]')) el.innerHTML = icon(el.dataset.ic);

selfCheck();
if (shotMode) {
  // DIRECTOR mode: stage the run, draw ONE frame.
  const open = stageShot(params.get('shot'), state, view);
  view.floaters.forEach((f) => { f.age = 0.55; });
  if (open === 'summary') renderSummary();
  if (open === 'shop') renderShop();
  if (open === 'journal') renderJournal();
  if (open === 'end') renderEnd();
  refresh();
  drawGarden(ctx, state, view, 1400);
} else {
  $('titleScreen').classList.add('open');
  refresh();
  requestAnimationFrame(frame);
}

// Playtest handle.
window.__SUNWARD = { state, view };
