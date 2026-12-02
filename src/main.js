// main.js — SUNWARD ACRE's day loop and interface: the HUD rails, the market, journal,
// day-end summary and season-end sheets, keyboard + mouse input, floaters, and the
// render loop. The rules live in garden.js / market.js / season.js; this file only
// connects them to the player.

import { CROPS, CROP_BY_ID, RULED_CROPS, STAGE_NAMES } from './crops.js';
import {
  BED_COUNT, BED_NAMES, CAN_TIERS, FEATS, PLOTS_PER_BED, PLOT_COUNT, advanceDay, bedGuarded, createGarden,
  feedBirds, fillBoiler, harvest, plant, plantedCount, preserveCrate, stageAt, tendPlot,
  unguardedBeds, waterBed,
} from './garden.js';
import {
  FAIR_DAYS, FAIR_DOUBLE_FAMILY, FAIR_NAMES, FAIR_TARGETS, RIVALS,
  SEASON_DAYS, SUNFEST_QUOTA, WEATHERS, isMarketDay, phaseOf,
} from './season.js';
import { JAR_TYPES, nextFairTeaser } from './fairs.js';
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

/**
 * Boot self-check: every count the title, HUD and manifest footer promise is asserted
 * against the real data, so the printed manifest can never lie. A failure is loud —
 * console error plus a warning in the message bar — never silent.
 */
function selfCheck() {
  const checks = [
    ['crops', CROPS.length, 24],
    ['ruled crops', RULED_CROPS, 18],
    ['growth stages', STAGE_NAMES.length, 5],
    ['plots', BED_COUNT * PLOTS_PER_BED, 32],
    ['season days', SEASON_DAYS, 56],
    ['calendar days', state.calendar.length, 56],
    ['weathers', Object.keys(WEATHERS).length, 7],
    ['upgrade lines', UPGRADE_LINES, 11],
    ['feats', FEATS.length, 20],
    ['rival growers', RIVALS.length, 6],
    ['fairs', FAIR_DAYS.length + 1, 7],
    ['named beds', BED_NAMES.length, 4],
    ['jar types', Object.keys(JAR_TYPES).length, 6],
  ];
  const bad = checks.filter(([, got, want]) => got !== want);
  if (bad.length) {
    const text = `SELF-CHECK FAILED: ${bad.map(([name, got, want]) => `${name} ${got} ≠ ${want}`).join(', ')}`;
    console.error(text);
    say(`⚠ ${text}`);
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

/** The counted headline over the garden: the most urgent true thing, in order. */
function headlineFor() {
  for (let b = 0; b < BED_COUNT; b += 1) {
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const cell = state.beds[b].plots[p];
      if (cell && cell.dryDays >= 2) return `⚠ A ${CROP_BY_ID[cell.cropId].name.toUpperCase()} IN BED ${b + 1} IS WILTING — WATER IT TODAY`;
    }
  }
  const fairTomorrow = [...FAIR_DAYS, SEASON_DAYS].includes(state.day + 1);
  if (fairTomorrow) {
    const fd = state.day + 1;
    return `🌻 FAIR TOMORROW — ${FAIR_NAMES[fd]} NEEDS ${FAIR_TARGETS[fd]} POINTS · ${state.weekPoints} IN THE BAG SO FAR`;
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

/** Tomorrow's telegraph panel: the weather, and what to do about it. */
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
  return `TOMORROW: <b>${w.glyph} ${w.name.toUpperCase()}</b><br>${advice}${market}`;
}

/**
 * One threat row of the planning bill: the front, its live exposure count, and its
 * counter — marked ANSWERED only when the state really answers it. Pest rows carry
 * the CHOICE SLIP: the moment of scarcity offers both counters, priced.
 */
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
      for (let p = 0; p < PLOTS_PER_BED; p += 1) if (stageAt(state, b, p) === 2) exposed += 1;
    });
    if (!exposed) return '✔ ANSWERED — no leafing crop stands in a sprinkler-less bed.';
    return `✖ UNANSWERED — ${exposed} leafing crops exposed. <b>CHOICE:</b> [B] scatter 1 seed to the birds · or [M] a sprinkler, 30c`;
  }
  if (key === 'STORM') {
    let ripe = 0;
    for (let b = 0; b < BED_COUNT; b += 1) for (let p = 0; p < PLOTS_PER_BED; p += 1) if (stageAt(state, b, p) >= 4) ripe += 1;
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

/**
 * THE PLANNING BILL — the pre-day ledger under the calendar: the coming front as a
 * timeline entry with its counter marked ANSWERED or UNANSWERED, then the water
 * arithmetic and the coin arithmetic, all pre-computed from real state.
 */
function billHTML() {
  const FRONTS = ['STORM', 'DROUGHT', 'CROWS', 'BEETLES', 'RAIN'];
  const rows = [];
  let front = null;
  for (let d = state.day + 1; d <= Math.min(SEASON_DAYS, state.day + 3); d += 1) {
    if (FRONTS.includes(state.calendar[d - 1])) { front = { day: d, key: state.calendar[d - 1] }; break; }
  }
  if (!front) {
    rows.push('NO FRONT IN THE NEXT 3 DAYS — plant and pour freely.');
  } else {
    const w = WEATHERS[front.key];
    const when = front.day === state.day + 1 ? 'TOMORROW' : `IN ${front.day - state.day} DAYS (DAY ${front.day})`;
    rows.push(`FRONT ${when}: ${w.glyph} <b>${w.name.toUpperCase()}</b>`);
    rows.push(threatRow(front.key));
  }
  const fairIn = [...FAIR_DAYS, SEASON_DAYS].find((d) => d > state.day);
  if (fairIn && fairIn - state.day <= 3) {
    rows.push(`FAIR ${fairIn === state.day + 1 ? 'TOMORROW' : `IN ${fairIn - state.day} DAYS (DAY ${fairIn})`}: <b>${FAIR_NAMES[fairIn]}</b> — ${state.weekPoints} pts this week, target ${FAIR_TARGETS[fairIn]} · ${FAIR_DOUBLE_FAMILY[fairIn]} pays double`);
  }
  const dryBeds = state.beds.filter((bed) => bed.moisture < 40).length;
  let rainIn = -1;
  for (let d = state.day + 1; d <= SEASON_DAYS; d += 1) {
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

/** Rebuild every DOM panel from state. Called after any change. */
function refresh() {
  $('dayText').textContent = `${state.day} / ${SEASON_DAYS} · ${phaseOf(state.day).toUpperCase()}`;
  const w = WEATHERS[state.calendar[state.day - 1]];
  $('weatherText').textContent = `${w.glyph} ${w.name}${isMarketDay(state.day) ? ' · MARKET +25%' : ''}`;
  $('coinText').textContent = String(state.coins);
  $('quotaFill').style.width = `${Math.min(100, (state.earned / SUNFEST_QUOTA) * 100)}%`;
  $('quotaText').textContent = `${state.earned} / ${SUNFEST_QUOTA}`;
  $('canText').textContent = `💧 ${state.canLeft} / ${CAN_TIERS[state.canTier].charges} · ${CAN_TIERS[state.canTier].name.toUpperCase()}`;
  $('headline').textContent = headlineFor();

  const pageRow = `<div class="seedRow" data-page="flip" style="background:#ffe9b8;font-weight:900">
      <span></span><span class="n">SEED PAGE ${state.seedPage + 1} / 2</span><span class="d"></span>
      <span class="c">[TAB]</span></div>`;
  $('seedList').innerHTML = pageRow + CROPS.map((crop, i) => {
    const n = state.seeds[crop.id] || 0;
    const keyIdx = i - state.seedPage * 12;
    const key = keyIdx >= 0 && keyIdx < SEED_KEYS.length ? ` [${SEED_KEYS[keyIdx]}]` : '';
    return `<div class="seedRow ${state.selectedSeed === crop.id ? 'sel' : ''} ${n === 0 ? 'empty' : ''}" data-seed="${crop.id}">
      <span class="dot" style="background:${crop.fruit}"></span>
      <span class="n">${crop.name}</span><span class="d">${crop.days}d → ${crop.sell}c</span>
      <span class="c">×${n} <span style="color:#6d5a33">${key}</span></span></div>`;
  }).join('');
  for (const row of $('seedList').children) {
    row.addEventListener('click', () => {
      if (row.dataset.page) { state.seedPage = (state.seedPage + 1) % 2; refresh(); return; }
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
    ['Scarecrow', state.scarecrowBed < 0 ? 'not bought' : `Bed ${state.scarecrowBed + 1} · guards ${[0, 1, 2, 3].filter((b) => bedGuarded(state, b)).length}`],
    ['Sprinklers', `${sprinklerCount} / 4 beds`],
    ['Fine Trowel', state.trowel ? 'owned (+½ stage)' : 'not bought'],
    ['Market Stall', state.stall ? 'owned (+15%)' : 'not bought'],
    ['Birds (B)', state.birdGuard ? 'fed — on watch' : 'scatter a seed'],
    ['Boiler (F)', `${state.boiler} / 5 kettles`],
    ['Pantry (P)', `${state.jars} jars · ${Object.keys(state.pantry).length}/6 kinds`],
    ['Plots planted', `${plantedCount(state)} / ${PLOT_COUNT}`],
  ].map(([k, v]) => `<div class="t"><span>${k}</span><span>${v}</span></div>`).join('');

  $('calGrid').innerHTML = state.calendar.map((key, i) => {
    const day = i + 1;
    const cw = WEATHERS[key];
    return `<div class="calCell ${day === state.day ? 'today' : ''} ${day < state.day ? 'past' : ''} ${isMarketDay(day) ? 'market' : ''}">
      <div>${day}</div><div class="g">${cw.glyph}</div></div>`;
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

/* ---------------- actions ---------------- */

function tendFocused() {
  const { bed, plot } = state.focus;
  const before = state.beds[bed].plots[plot];
  const canBefore = state.canLeft;
  const result = tendPlot(state, bed, plot);
  say(result);
  const c = plotCenter(bed, plot);
  // Action floaters ride above the gardener's head (his 2x frame is tall),
  // never across his face.
  const floaterY = Math.max(30, c.y - 160);
  if (!before && state.beds[bed].plots[plot]) { addFloater(view, c.x, floaterY, `-1 SEED · ${CROP_BY_ID[state.beds[bed].plots[plot].cropId].name.toUpperCase()} PLANTED`, '#2e7d46'); sfxPlant(); }
  else if (before && !state.beds[bed].plots[plot]) {
    // The harvest bend: he stoops to the crop, then straightens with it in hand.
    addFloater(view, c.x, floaterY, `+1 ${CROP_BY_ID[before.cropId].name.toUpperCase()}`, '#b8860b');
    view.pose = 'bend';
    setTimeout(() => { if (view.pose === 'bend') view.pose = 'idle'; }, 1100);
    sfxHarvest();
  }
  else if (state.canLeft < canBefore) { pourFx(bed); }
  refresh();
}

function pourFx(bed) {
  view.wateringBed = bed;
  view.wateringUntil = performance.now() + 900;
  pourParticles(view, bed);
  const c = plotCenter(bed, 2);
  addFloater(view, c.x, Math.max(30, c.y - 160), `-1 WATER · BED ${bed + 1} AT ${Math.round(state.beds[bed].moisture)}%`, '#1c5fbf');
  sfxWater();
}

/** Scatter the selected seed to the birds (B): the seed's second use. */
function doFeedBirds() {
  const line = feedBirds(state);
  say(line);
  if (line.startsWith('Scattered')) {
    const c = plotCenter(state.focus.bed, state.focus.plot);
    addFloater(view, c.x, Math.max(30, c.y - 160), '-1 SEED · 🐦 BIRDS ON WATCH', '#7a4fa3');
    sfxPlant();
  } else sfxNo();
  refresh();
}

/** Fill the Sunfest boiler (F): the water charge's second use. */
function doFillBoiler() {
  const before = state.boiler;
  const line = fillBoiler(state);
  say(line);
  if (state.boiler > before) {
    const c = plotCenter(state.focus.bed, state.focus.plot);
    addFloater(view, c.x, Math.max(30, c.y - 160), `-1 WATER · BOILER ${state.boiler}/5`, '#c26d1e');
    sfxWater();
  } else sfxNo();
  refresh();
}

function doWater() {
  const bed = state.focus.bed;
  const before = state.canLeft;
  say(waterBed(state, bed));
  if (state.canLeft < before) pourFx(bed); else sfxNo();
  refresh();
}

function doSell() {
  // The breakdown is read BEFORE the sale clears the crate, so the floater
  // can print the sale's own arithmetic: base × market × stall = total.
  const bd = crateBreakdown(state);
  const value = sellCrate(state);
  if (value > 0) {
    say(`Sold the crate for ${value} coins (+${bd.points} fair points). Lifetime earned: ${state.earned} / ${SUNFEST_QUOTA}.`);
    const maths = bd.factor > 1 ? `${bd.base} × ${bd.factor.toFixed(2)} = ` : '';
    addFloater(view, CART_POS.x, CART_POS.y - 90, `${maths}+${value} COINS`, '#b8860b');
    addFloater(view, CART_POS.x, CART_POS.y - 58, `+${bd.points} FAIR PTS · ${bd.doubled.toUpperCase()} DOUBLED`, '#7a4fa3');
    sfxSell();
  } else say('The crate is empty — harvest something ripe first.');
  refresh();
}

/** Preserve one harvested crop into a pantry jar (P): the harvest's second use. */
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
  sfxDay();
  if (state.over) { renderEnd(); return; }
  renderSummary();
  refresh();
}

function moveScarecrow() {
  if (state.scarecrowBed < 0) { say('No scarecrow yet — buy one at the market (M).'); sfxNo(); return; }
  state.scarecrowBed = (state.scarecrowBed + 1) % BED_COUNT;
  say(`Scarecrow moved to Bed ${state.scarecrowBed + 1} — it guards Beds ${state.scarecrowBed}–${state.scarecrowBed + 2} (clamped to the terrace).`);
  refresh();
}

/* ---------------- sheets ---------------- */

function closeSheets() {
  for (const id of ['summaryPanel', 'shopPanel', 'journalPanel', 'endPanel']) $(id).classList.remove('open');
  view.sunfall = false;
  view.sunfallFlows = null;
  if (view.pose === 'wave') view.pose = 'idle';
}

/** A rival's terrace strip as printed dots: one per plot, sized by stage. */
function stripHTML(strip) {
  if (!strip) return '';
  const dots = strip.map((cell) => cell
    ? `<span class="stripDot" style="background:${cell.crop.fruit};width:${7 + cell.stage * 2.4}px;height:${7 + cell.stage * 2.4}px" title="${cell.crop.name}"></span>`
    : '<span class="stripDot empty"></span>').join('');
  return `<span class="strip">${dots}</span>`;
}

/** One fair's results document: leaderboard with terrace strips and movement,
 *  grade, show classes, the nemesis line, the pantry line, and the banter. */
function fairHTML(fair) {
  const rows = fair.rows.map((row, i) => {
    const rank = i + 1;
    const move = row.prevRank == null ? '—' : row.prevRank > rank ? `▲${row.prevRank - rank}` : row.prevRank < rank ? `▼${rank - row.prevRank}` : '＝';
    return `<div class="fairRow ${row.you ? 'you' : ''}">
    <span>${rank}${rank === 1 ? 'ST' : rank === 2 ? 'ND' : rank === 3 ? 'RD' : 'TH'}</span>
    <span>${row.name}${row.nemesis ? ' ⚔' : ''} ${stripHTML(row.strip)}</span>
    <span class="move">${move}</span><span>${row.points}</span></div>`;
  }).join('');
  const classes = fair.classes.map((c) => `<div class="sumLine">${c.won ? '🏵 WON' : '·'} <b>${c.name.toUpperCase()}</b> — ${c.detail}</div>`).join('');
  return `
    <h1>🌻 ${fair.name} — DAY ${fair.day} RESULTS</h1>
    <p class="big">${fair.points} POINTS OF ${fair.target} NEEDED — GRADE ${fair.grade} ROSETTE</p>
    <p>${fair.doubleFamily.toUpperCase()} paid double this week · ${fair.jars} jar${fair.jars === 1 ? '' : 's'} from the pantry (+${fair.jarPoints} points)</p>
    ${fair.nemesisStruck ? `<p>⚔ <b>MARA THISTLE CAME FOR YOUR ${fair.nemesisFamily.toUpperCase()}</b> — she grew your strongest family too, +8% to her score.</p>` : ''}
    <h3>THE TENT — 7 GROWERS (DOTS = THEIR TERRACES THIS WEEK)</h3>
    <div class="fairTable">${rows}</div>
    <h3>SHOW CLASSES</h3>
    ${classes}
    <p><i>${fair.banter}</i></p>
    <p><b>${nextFairTeaser(state)}</b></p>`;
}

/** The night, bed by bed: what each named bed grew, ripened and lost — and,
 *  first, SUNFALL: the sun tank's dusk release, bed by bed, when it flowed. */
function nightReportHTML(night) {
  const beds = night.beds || night.moisture.map((m, i) => ({
    name: BED_NAMES[i], grew: 0, ripe: 0, lost: 0, wilted: 0, moisture: m,
  }));
  const totalGrew = beds.reduce((n, b) => n + b.grew, 0);
  const totalRipe = beds.reduce((n, b) => n + b.ripe, 0);
  const totalLost = beds.reduce((n, b) => n + b.lost, 0);
  const rows = beds.map((b) => `<div class="moistRow"><span style="width:110px">${b.name.toUpperCase()}</span>
    <span style="width:190px">${b.grew} GREW · ${b.ripe} RIPE · ${b.lost} LOST</span>
    <div class="moistBar"><div class="moistFill" style="width:${b.moisture}%"></div></div><span>${b.moisture}%</span></div>`).join('');
  let sunfall = '';
  if (night.sunfall && night.sunfallTotal > 0) {
    const flows = night.sunfall.map((s) => `<div class="moistRow"><span style="width:110px">${s.name.toUpperCase()}</span>
      <span style="width:190px">+${s.flow} WATER AT DUSK</span>
      <div class="moistBar"><div class="moistFill" style="width:${Math.min(100, s.flow * 2)}%;background:#e8a33d"></div></div><span>+${s.flow}</span></div>`).join('');
    sunfall = `
    <h3>🌇 SUNFALL — THE SUN TANK RELEASED ${night.sunfallTotal} WATER DOWN THE TERRACES (${night.tank} LEFT IN THE TANK)</h3>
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
    ${night.fair ? fairHTML(night.fair) : `<h1>🌙 DAY ${state.day - 1} → DAY ${state.day}</h1>
    <p class="big">${WEATHERS[state.calendar[state.day - 2]].glyph} The night passes over Sunward Acre.</p>`}
    ${night.fair ? '' : night.lines.map((line) => `<div class="sumLine">· ${line}</div>`).join('')}
    ${nightReportHTML(night)}
    ${night.fair ? '' : `<h3>TOMORROW</h3><p>${telegraphHTML()}</p>`}
    <div class="rowBtns"><button id="summaryOk">START DAY ${state.day} ⏎</button></div>`;
  // The garden behind the sheet performs the night: the SUNFALL glow on a
  // release night, and the fair-day wave — rosette on his chest — after a fair.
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
      <div class="nm" style="color:#7a4a12">● <span style="color:${crop.leaf}">${crop.name}</span></div>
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
  $('shopSheet').innerHTML = `
    <h1>🛒 THE MARKET CART</h1>
    <p class="big">Coins: ${state.coins} · Day ${state.day} of ${SEASON_DAYS} · Quota earned: ${state.earned} / ${SUNFEST_QUOTA}${isMarketDay(state.day) ? ' · <b>MARKET DAY: selling pays +25%</b>' : ''}</p>
    <h3>SEEDS — 24 CROPS, 3 FAMILIES, 10 SCHEDULES, ${RULED_CROPS} WITH RULES OF THEIR OWN</h3>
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
}

/** Year grade from earnings: S for an early quota, A for the quota, then by reach. */
function gradeFor() {
  if (state.earned >= SUNFEST_QUOTA) return state.feats['early-quota'] ? 'S' : 'A';
  if (state.earned >= 4500) return 'B';
  if (state.earned >= 2400) return 'C';
  return 'D';
}

/** The counted manifest line printed at the foot of the dashboard sheets. */
const MANIFEST_LINE = '24 CROPS · 18 RULES · 120 STAGES · 32 PLOTS · 4 NAMED BEDS · 6 RIVALS · 6 FAIRS + SUNFEST · 6 JAR TYPES · SUNFALL TANK · 7 WEATHERS · 11 UPGRADES · 20 FEATS · 56 DAYS · QUOTA 6500';

function renderJournal() {
  const calCells = state.calendar.map((key, i) => {
    const day = i + 1;
    const w = WEATHERS[key];
    return `<div class="calCell ${day === state.day ? 'today' : ''} ${day < state.day ? 'past' : ''} ${isMarketDay(day) ? 'market' : ''}">
      <div>${day}</div><div class="g">${w.glyph}</div><div style="font-size:10px">${w.name}</div></div>`;
  }).join('');
  const feats = FEATS.map((feat) => {
    const day = state.feats[feat.id];
    return `<div class="feat ${day ? 'done' : ''}"><div class="fn">${day ? '✓' : '·'} ${feat.name}</div>
      <div>${feat.hint}</div>${day ? `<div class="fd">Day ${day}</div>` : ''}</div>`;
  }).join('');
  $('journalSheet').innerHTML = `
    <h1>📖 THE GARDEN JOURNAL — YEAR DASHBOARD</h1>
    <p class="big">Day ${state.day} of ${SEASON_DAYS} · Earned ${state.earned} / ${SUNFEST_QUOTA} · Coins in purse ${state.coins} · ${plantedCount(state)} of ${PLOT_COUNT} plots planted · Sun tank ${Math.round(state.tank)} / ${state.tankCap} · <b>GRADE SO FAR: ${gradeFor()}</b>${state.day < SEASON_DAYS ? ` · ${SUNFEST_QUOTA - state.earned > 0 ? `${SUNFEST_QUOTA - state.earned} coins in ${SEASON_DAYS - state.day} days` : 'quota already earned'}` : ''}</p>
    <h3>THE 56-DAY YEAR — TWO SEASONS OF WEATHER &amp; EVENTS (GOLD RING = MARKET DAY)</h3>
    <div id="calGrid" style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px">${calCells}</div>
    <h3>FEATS — ${Object.keys(state.feats).length} OF ${FEATS.length}</h3>
    <div class="featGrid">${feats}</div>
    <h3>FAIRS — ${state.rosettes.length} OF 7 · ROSETTES ${state.rosettes.join(' · ') || '—'}</h3>
    <div class="logList">${state.fairLog.length ? state.fairLog.map((f) => `<div>DAY ${f.day} ${f.name}: ${f.points} PTS · RANK ${f.rank}/7 · GRADE ${f.grade} · ${f.jars} JAR${f.jars === 1 ? '' : 'S'} FROM THE PANTRY</div>`).join('') : '<div>No fair held yet — the first is at the end of Day 7.</div>'}</div>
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
    <h1>🎉 THE SUNFEST — DAY 56</h1>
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

/* ---------------- input ---------------- */

function sheetOpen() {
  return ['summaryPanel', 'shopPanel', 'journalPanel', 'endPanel'].some((id) => $(id).classList.contains('open'));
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
    case 'ArrowLeft': case 'a': f.plot = Math.max(0, f.plot - 1); break;
    case 'ArrowRight': case 'd': f.plot = Math.min(PLOTS_PER_BED - 1, f.plot + 1); break;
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
    case 'Tab': state.seedPage = (state.seedPage + 1) % 2; say(`Seed page ${state.seedPage + 1} of 2 — the number keys point at ${state.seedPage === 0 ? 'the first' : 'the second'} twelve crops.`); break;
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
  const x = ((event.clientX - rect.left) / rect.width) * 1160;
  const y = ((event.clientY - rect.top) / rect.height) * 660;
  let best = null;
  let bestDist = 1e9;
  for (let b = 0; b < BED_COUNT; b += 1) for (let p = 0; p < PLOTS_PER_BED; p += 1) {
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

/* ---------------- loop ---------------- */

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

/* ---------------- boot ---------------- */

selfCheck();
if (shotMode) {
  // DIRECTOR mode: stage the canonical run, open the scene's sheet, freeze every
  // floater mid-flight, then draw ONE frame at a fixed instant — the loop never starts.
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

// A handle for the headless playtest: the same state the player sees.
window.__SUNWARD = { state, view };
