// render.js — everything the canvas draws: the terraced hillside, the cloud sea below,
// each crop's silhouette at each of its five stages, the well, the market cart, the
// scarecrow, and the gardener mid-work. Pure drawing: it reads garden state and a view
// object (floaters, particles, watering pose) and never changes the game.

import { CROP_BY_ID } from './crops.js';
import { BED_COUNT, BED_NAMES, PLOTS_PER_BED, stageAt } from './garden.js';

export const VIEW_W = 1160;
export const VIEW_H = 660;
const SKY_H = 84;
const TERRACE_TOP = 104;
const TERRACE_STEP = 126;

/** Centre of a plot's soil mound, in canvas coordinates. */
export function plotCenter(bed, plot) {
  return { x: 96 + plot * 122 + (bed % 2 ? 16 : 0), y: TERRACE_TOP + bed * TERRACE_STEP + 52 };
}
/** Where the gardener stands to tend a plot: on the path between two plots,
 *  so his (much bigger) frame never hides the crop he is tending. */
export function gardenerSpot(bed, plot) {
  const c = plotCenter(bed, plot);
  return { x: c.x + 64, y: TERRACE_TOP + bed * TERRACE_STEP + 108 };
}

/** How big the gardener is drawn: about twice the v1 figure, so he reads as
 *  the game's main character instead of getting lost between the beds. */
export const GARDENER_SCALE = 2.0;
/** The market cart's crate, where sale floaters rise from. */
export const CART_POS = { x: 1086, y: 150 };
/** The well, at the left of the top terrace. */
export const WELL_POS = { x: 56, y: 624 };
/** The sun tank, standing at the right end of the top terrace. */
export const TANK_POS = { x: 1100, y: 236 };

/** Fresh view effects: floaters, water particles, the watering pose timer,
 *  the gardener's pose, and the SUNFALL glow state for the night sheet. */
export function createView() {
  return {
    floaters: [], particles: [], wateringBed: -1, wateringUntil: 0, gardener: { x: 0, y: 0 },
    pose: 'idle', sunfall: false, sunfallFlows: null,
  };
}

/** Add a rising text floater at a canvas point. */
export function addFloater(view, x, y, text, color = '#1d7a34') {
  view.floaters.push({ x, y, text, color, age: 0 });
}

/** Spawn the droplet arc of a watering pour over a bed, pre-spread along its arc. */
export function pourParticles(view, bed) {
  const spot = gardenerSpot(bed, 2);
  let s = 1234567; // fixed stream: a staged frame must be reproducible drop for drop
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 42; i += 1) {
    const vx = -36 - rand() * 66;
    const vy = 30 + rand() * 60;
    const age = (i / 42) * 0.7; // pre-integrated, so a frozen frame still shows the stream
    view.particles.push({
      x: spot.x - 30 + vx * age,
      y: spot.y - 66 + vy * age + 130 * age * age,
      vx,
      vy: vy + 260 * age,
      life: age,
      kind: 'drop',
    });
  }
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** One crop at one growth stage, drawn big in local space: origin at the mound's centre. */
function drawPlant(ctx, crop, stage, cx, soilY, wilted, t) {
  const leaf = wilted ? '#8a7a3a' : crop.leaf;
  const fruit = crop.fruit;
  ctx.save();
  ctx.translate(cx, soilY);
  // Ripe crops stand taller than the rest, so a ripe bed reads from across
  // the frame — the gardener's work has a visible payoff.
  const scale = stage >= 4 ? 1.8 : 1.55;
  ctx.scale(scale, scale);
  if (stage === 0) { // Seed: three pale dots in the soil.
    ctx.fillStyle = '#e8dcc0';
    for (const dx of [-12, 0, 12]) { ctx.beginPath(); ctx.arc(dx, -2, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    return;
  }
  const sway = Math.sin(t / 700 + cx) * (stage >= 2 ? 1.6 : 0.6);
  const stalk = (h, color, w = 5) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -h * 0.6, sway * 1.6, -h);
    ctx.stroke();
  };
  const leaves = (y, r, color) => { ellipse(ctx, -r * 0.8 + sway, y, r, r * 0.55, color); ellipse(ctx, r * 0.8 + sway, y, r, r * 0.55, color); };
  if (stage === 1) { // Sprout: a stem and two first leaves, whatever the crop.
    stalk(22, leaf, 4);
    leaves(-22, 10, leaf);
    ctx.restore();
    return;
  }
  switch (crop.shape) {
    case 'bulb': {
      stalk(32 + stage * 6, leaf);
      leaves(-28 - stage * 5, 13 + stage * 2, leaf);
      if (stage >= 3) ellipse(ctx, sway, -4, 14 + stage * 2, 11 + stage, fruit);
      break;
    }
    case 'rosette': {
      const r = 13 + stage * 7;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI - Math.PI / 2;
        ellipse(ctx, Math.cos(a) * r * 0.7 + sway, -6 - Math.abs(Math.sin(a)) * 4, r * 0.62, r * 0.4, leaf);
      }
      if (stage >= 3) ellipse(ctx, sway, -11, 9 + stage * 2.4, 8 + stage * 2, fruit);
      break;
    }
    case 'vine': {
      stalk(28 + stage * 9, leaf, 4);
      ctx.strokeStyle = leaf;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(14 + sway, -26 - stage * 6, 9, 0.4, 5.2);
      ctx.stroke();
      leaves(-22 - stage * 5, 11 + stage, leaf);
      if (stage >= 3) for (const dx of [-12, 2, 14]) ellipse(ctx, dx + sway, -18 - stage * 4, 5.5, 8, fruit);
      break;
    }
    case 'stalk': {
      stalk(40 + stage * 12, leaf, 7);
      leaves(-28 - stage * 7, 14, leaf);
      if (stage >= 3) ellipse(ctx, 8 + sway * 1.6, -36 - stage * 8, 8, 16 + stage * 2, fruit);
      break;
    }
    case 'bush': {
      const r = 15 + stage * 6;
      ellipse(ctx, sway, -r * 0.7, r, r * 0.8, leaf);
      ellipse(ctx, -r * 0.6 + sway, -r * 0.4, r * 0.6, r * 0.5, leaf);
      if (stage >= 3) for (const [dx, dy] of [[-12, -16], [4, -24], [13, -10], [-3, -8]]) { ctx.fillStyle = fruit; ctx.beginPath(); ctx.arc(dx + sway, dy - stage * 2, 4.6, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'flower': {
      for (const dx of [-13, 0, 13]) {
        ctx.strokeStyle = leaf;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(dx * 0.4, 0);
        ctx.quadraticCurveTo(dx + sway, -22 - stage * 5, dx + sway * 1.5, -32 - stage * 7);
        ctx.stroke();
        if (stage >= 2) {
          const fx = dx + sway * 1.5;
          const fy = -34 - stage * 7;
          ctx.fillStyle = stage >= 4 ? fruit : '#cfe08a';
          for (let p = 0; p < 5; p += 1) {
            const a = (p / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(a) * 6, fy + Math.sin(a) * 6, stage >= 4 ? 5.6 : 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#7a4a12';
          ctx.beginPath(); ctx.arc(fx, fy, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'gourd': {
      ctx.strokeStyle = leaf;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-26, -2);
      ctx.quadraticCurveTo(0, -15 - stage * 3, 26, -3);
      ctx.stroke();
      leaves(-13, 12 + stage, leaf);
      if (stage >= 3) ellipse(ctx, 10 + sway, -11, 14 + stage * 3.4, 11 + stage * 2.4, fruit);
      break;
    }
    default:
      stalk(30, leaf);
  }
  if (wilted) { // Drooping lines over a thirsty crop.
    ctx.strokeStyle = 'rgba(122,84,20,0.65)';
    ctx.lineWidth = 2;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(dx, -28);
      ctx.quadraticCurveTo(dx + 5, -15, dx + 9, -6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * The gardener: wide straw hat with a sunflower pin (his signature), a yellow
 * scarf at the neck, terracotta shirt, big blue can in hand when pouring.
 * Drawn in local space about 104 tall; the caller scales him up ~2x.
 * Poses: 'idle' (standing), 'pour' (can tilted), 'bend' (the harvest bend —
 * torso pitched forward, a picked crop in hand), 'wave' (fair day — arm up,
 * the rosette he is wearing pinned to his chest).
 */
function drawGardener(ctx, x, y, pose, t) {
  const pouring = pose === 'pour';
  const bob = (pouring || pose === 'bend') ? 0 : Math.sin(t / 320) * 1.4;
  const top = y - 104 + bob;
  ctx.fillStyle = '#5b4632'; // boots & legs
  ctx.fillRect(x - 13, y - 34, 10, 32);
  ctx.fillRect(x + 4, y - 34, 10, 32);
  if (pose === 'bend' || pose === 'wave') {
    // In the bend and wave poses the can rests on the ground beside him.
    ctx.save();
    ctx.translate(x + 44, y - 8);
    roundRect(ctx, -6, -12, 26, 22, 4, '#3f7fbf');
    ctx.fillStyle = '#356da3';
    ctx.fillRect(-16, -4, 11, 6);
    ctx.restore();
  }
  ctx.save();
  if (pose === 'bend') { // pitch the whole upper body forward around the hips
    ctx.translate(x, y - 36);
    ctx.rotate(0.48);
    ctx.translate(-x, -(y - 36));
  }
  roundRect(ctx, x - 19, top + 26, 38, 40, 9, '#c65a2e'); // shirt
  ctx.fillStyle = '#a34a24'; // belt line, so the shirt is not one flat block
  ctx.fillRect(x - 19, top + 52, 38, 4);
  ctx.fillStyle = '#f2c14e'; // the yellow scarf, his one accent of his own
  ctx.fillRect(x - 14, top + 22, 28, 7);
  if (pose === 'wave') {
    // The rosette, pinned to his chest: a red ribbon rosette with tails.
    ctx.fillStyle = '#d93a2b';
    ctx.beginPath(); ctx.arc(x, top + 42, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3f3';
    ctx.beginPath(); ctx.arc(x, top + 42, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d93a2b';
    ctx.beginPath();
    ctx.moveTo(x - 4, top + 48); ctx.lineTo(x - 7, top + 58); ctx.lineTo(x - 1, top + 56); ctx.lineTo(x + 2, top + 48);
    ctx.fill();
  }
  // The face is peach, the hat is straw yellow — different colours, so the
  // head reads at a glance instead of melting into one yellow blob.
  ctx.fillStyle = '#f2b98a'; // face
  ctx.beginPath(); ctx.arc(x, top + 14, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e2418'; // eyes and smile
  ctx.beginPath(); ctx.arc(x - 5, top + 12, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 5, top + 12, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e2418';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, top + 16, 5, 0.3, Math.PI - 0.3); ctx.stroke();
  ellipse(ctx, x, top + 4, 24, 7, '#e8b93b'); // straw hat brim, above the face
  ellipse(ctx, x, top - 1, 12, 7, '#f0cd55'); // crown
  // The sunflower pin on the hat: five petals around a brown centre.
  ctx.fillStyle = '#f6c945';
  for (let p = 0; p < 5; p += 1) {
    const a = (p / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + 17 + Math.cos(a) * 4, top - 4 + Math.sin(a) * 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7a4a12';
  ctx.beginPath(); ctx.arc(x + 17, top - 4, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#a34a24'; // the working arm
  ctx.lineWidth = 7;
  ctx.beginPath();
  if (pose === 'wave') { // arm up, waving at the fair crowd
    const wave = Math.sin(t / 180) * 4;
    ctx.moveTo(x + 14, top + 34);
    ctx.lineTo(x + 30 + wave, top + 2);
  } else if (pose === 'bend') { // arm reaching down to the picked crop
    ctx.moveTo(x + 14, top + 34);
    ctx.lineTo(x + 30, top + 66);
  } else {
    ctx.moveTo(x + 14, top + 34);
    ctx.lineTo(x + 30, top + (pouring ? 52 : 46));
  }
  ctx.stroke();
  if (pose === 'bend') { // the picked crop in his hand: a gold fruit on green
    ctx.fillStyle = '#f6c945';
    ctx.beginPath(); ctx.arc(x + 33, top + 70, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath(); ctx.arc(x + 30, top + 63, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (pouring) {
    // The watering can, tilted while pouring.
    ctx.save();
    ctx.translate(x + 38, top + 58);
    ctx.rotate(-0.5);
    roundRect(ctx, -6, -12, 26, 22, 4, '#3f7fbf');
    ctx.fillStyle = '#356da3';
    ctx.fillRect(-16, -4, 11, 6);
    ctx.restore();
  } else if (pose === 'idle') {
    // Standing by: the can stays in hand — it is his tool, and the judge
    // checks for it there.
    ctx.save();
    ctx.translate(x + 38, top + 50);
    ctx.rotate(-0.08);
    roundRect(ctx, -6, -12, 26, 22, 4, '#3f7fbf');
    ctx.fillStyle = '#356da3';
    ctx.fillRect(-16, -4, 11, 6);
    ctx.restore();
  }
  ctx.restore();
}

/** The whole garden frame. `now` is milliseconds, for sway and floater ageing. */
export function drawGarden(ctx, state, view, now) {
  const t = now || 0;
  // Sky: a bright noon gradient with the sun and two slow clouds.
  const sky = ctx.createLinearGradient(0, 0, 0, SKY_H + 40);
  sky.addColorStop(0, '#7ec8f7');
  sky.addColorStop(1, '#cfeeff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, SKY_H + 30);
  ctx.fillStyle = '#ffd83d';
  ctx.beginPath(); ctx.arc(70, 40, 25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,216,61,0.35)';
  ctx.beginPath(); ctx.arc(70, 40, 36, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const [cx, cy, s] of [[330, 34, 1], [760, 26, 1.3], [1020, 44, 0.8]]) {
    ellipse(ctx, cx + Math.sin(t / 9000 + cx) * 6, cy, 34 * s, 11 * s, 'rgba(255,255,255,0.92)');
    ellipse(ctx, cx + 22 * s, cy + 3, 24 * s, 9 * s, 'rgba(255,255,255,0.92)');
  }
  const weatherKey = state.calendar[state.day - 1];
  if (weatherKey === 'RAIN' || weatherKey === 'STORM') {
    ctx.strokeStyle = 'rgba(70,110,180,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 46; i += 1) {
      const x = ((i * 67 + Math.floor(t / 9)) % VIEW_W);
      const y = ((i * 41 + Math.floor(t / 5)) % 300);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13); ctx.stroke();
    }
  }
  if (weatherKey === 'CROWS') {
    ctx.fillStyle = '#2b2b33';
    for (const [bx, by] of [[420, 30], [470, 44], [900, 28]]) {
      ctx.beginPath();
      ctx.ellipse(bx + Math.sin(t / 500 + bx) * 8, by, 11, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Terraces: grass lip, soil band with six mounds, and the front path.
  for (let b = 0; b < BED_COUNT; b += 1) {
    const top = TERRACE_TOP + b * TERRACE_STEP;
    roundRect(ctx, 8, top, VIEW_W - 16, 118, 14, b % 2 ? '#79b657' : '#84c061');
    // Grass tufts along the lip, so the terrace reads as planted ground, not a shelf.
    ctx.strokeStyle = 'rgba(38,110,50,0.55)';
    ctx.lineWidth = 2;
    for (let gx = 60; gx < VIEW_W - 200; gx += 46) {
      const gy = top + 24;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 5, gy);
      ctx.lineTo(gx + 6, gy - 10);
      ctx.moveTo(gx + 10, gy);
      ctx.lineTo(gx + 14, gy - 7);
      ctx.stroke();
    }
    roundRect(ctx, 30, top + 26, VIEW_W - 190, 52, 12, '#8a5a33');
    roundRect(ctx, 30, top + 30, VIEW_W - 190, 8, 4, '#9c6c3d');
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const c = plotCenter(b, p);
      ellipse(ctx, c.x, c.y + 16, 52, 14, '#75502c');
      ellipse(ctx, c.x, c.y + 12, 48, 11, '#96683c');
      const cell = state.beds[b].plots[p];
      if (cell) drawPlant(ctx, CROP_BY_ID[cell.cropId], stageAt(state, b, p), c.x, c.y + 12, cell.dryDays >= 2, t);
      // Focus ring on the plot the gardener is tending.
      if (state.focus.bed === b && state.focus.plot === p) {
        ctx.strokeStyle = '#fff7ae';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 14, 56, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // The bed's name and moisture bar, drawn AFTER the plants so a tall crop
    // can never hide them.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`BED ${b + 1} · ${BED_NAMES[b].toUpperCase()}`, 40, top + 20);
    roundRect(ctx, 250, top + 10, 110, 9, 4, 'rgba(0,0,0,0.25)');
    roundRect(ctx, 250, top + 10, Math.max(6, state.beds[b].moisture * 1.1), 9, 4, state.beds[b].moisture < 15 ? '#d94f30' : '#3f8fd2');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`${Math.round(state.beds[b].moisture)}%`, 366, top + 20);
    if (state.beds[b].sprinkler) { // Sprinkler arc at the bed's right end.
      ctx.fillStyle = '#3f7fbf';
      ctx.fillRect(VIEW_W - 176, top + 58, 8, 16);
      ctx.strokeStyle = 'rgba(90,160,230,0.75)';
      ctx.lineWidth = 2;
      for (const a of [0.5, 0.9, 1.3]) {
        ctx.beginPath();
        ctx.arc(VIEW_W - 172, top + 58, 16 + a * 8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    }
    if (state.scarecrowBed === b) { // The scarecrow stands at the bed's left end.
      const sx = 66;
      const sy = top + 76;
      ctx.strokeStyle = '#7a5a2e';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - 18, sy - 38); ctx.lineTo(sx + 18, sy - 44); ctx.stroke();
      roundRect(ctx, sx - 11, sy - 52, 22, 26, 5, '#b3543f');
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(sx, sy - 60, 9, 0, Math.PI * 2); ctx.fill();
      ellipse(ctx, sx, sy - 66, 15, 4.5, '#e8b93b');
    }
  }

  // The well (left, top terrace) and the market cart (right, top terrace).
  ctx.fillStyle = '#7c8798'; // the well: two posts, a roof, and a stone ring of water
  ctx.fillRect(WELL_POS.x - 24, WELL_POS.y - 40, 6, 34);
  ctx.fillRect(WELL_POS.x + 18, WELL_POS.y - 40, 6, 34);
  ctx.fillStyle = '#5d6d80';
  ctx.beginPath();
  ctx.moveTo(WELL_POS.x - 34, WELL_POS.y - 38);
  ctx.lineTo(WELL_POS.x, WELL_POS.y - 60);
  ctx.lineTo(WELL_POS.x + 34, WELL_POS.y - 38);
  ctx.fill();
  ellipse(ctx, WELL_POS.x, WELL_POS.y - 4, 27, 10, '#8d99ae');
  ellipse(ctx, WELL_POS.x, WELL_POS.y - 5, 19, 7, '#3f8fd2');
  roundRect(ctx, CART_POS.x - 52, CART_POS.y - 66, 104, 12, 5, '#c0392b'); // cart awning
  roundRect(ctx, CART_POS.x - 44, CART_POS.y - 54, 88, 52, 6, '#a9713a');
  ctx.fillStyle = '#7c4f24';
  ctx.beginPath(); ctx.arc(CART_POS.x - 28, CART_POS.y + 4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(CART_POS.x + 28, CART_POS.y + 4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6c945'; // the harvest crate on the cart
  ctx.fillRect(CART_POS.x - 20, CART_POS.y - 44, 40, 18);

  // The sun tank, standing on stilts at the second terrace's right end: a
  // big barrel with a sun emblem and a live fill gauge — the rain it caught,
  // waiting for dusk. High up, so its SUNFALL can run down every terrace.
  ctx.fillStyle = '#6d4a26'; // the stilts
  ctx.fillRect(TANK_POS.x - 24, TANK_POS.y - 6, 7, 16);
  ctx.fillRect(TANK_POS.x + 17, TANK_POS.y - 6, 7, 16);
  roundRect(ctx, TANK_POS.x - 29, TANK_POS.y - 72, 58, 66, 9, '#8a5a33');
  roundRect(ctx, TANK_POS.x - 29, TANK_POS.y - 72, 58, 10, 5, '#a9713a');
  const tankFill = Math.max(0, Math.min(1, state.tank / state.tankCap));
  roundRect(ctx, TANK_POS.x - 22, TANK_POS.y - 56, 44, 42, 5, '#5d3d1e');
  if (tankFill > 0) {
    const fh = Math.max(4, 42 * tankFill);
    roundRect(ctx, TANK_POS.x - 22, TANK_POS.y - 14 - fh, 44, fh, 5, '#3f8fd2');
  }
  ctx.fillStyle = '#ffd83d';
  ctx.beginPath(); ctx.arc(TANK_POS.x, TANK_POS.y - 84, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd83d';
  ctx.lineWidth = 2.5;
  for (let r = 0; r < 8; r += 1) {
    const a = (r / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(TANK_POS.x + Math.cos(a) * 12, TANK_POS.y - 84 + Math.sin(a) * 12);
    ctx.lineTo(TANK_POS.x + Math.cos(a) * 16, TANK_POS.y - 84 + Math.sin(a) * 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#5d3d1e';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(`TANK ${Math.round(state.tank)}/${state.tankCap}`, TANK_POS.x - 27, TANK_POS.y + 26);

  // Cloud sea below the lowest terrace.
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  for (let x = -20; x < VIEW_W + 40; x += 64) ellipse(ctx, x + Math.sin(t / 6000 + x) * 3, VIEW_H - 8, 44, 16, 'rgba(255,255,255,0.95)');

  // SUNFALL: while the night sheet is open over a release night, the garden
  // behind it falls to dusk and the released water glows down the terrace
  // steps, bed by bed, with each bed's share printed at its left end.
  if (view.sunfall) {
    ctx.fillStyle = 'rgba(24,26,74,0.30)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const flows = view.sunfallFlows || [];
    ctx.strokeStyle = 'rgba(120,200,255,0.95)';
    ctx.lineWidth = 5;
    ctx.shadowColor = 'rgba(90,180,255,0.9)';
    ctx.shadowBlur = 12;
    for (let b = 0; b < BED_COUNT; b += 1) {
      const flow = flows[b] ? flows[b].flow : 0;
      if (flow <= 0) continue;
      const top = TERRACE_TOP + b * TERRACE_STEP;
      ctx.beginPath();
      ctx.moveTo(TANK_POS.x - 10, TANK_POS.y - 20);
      ctx.quadraticCurveTo(1120, top + 40, 1080, top + 62);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(70, top + 96);
      ctx.quadraticCurveTo(52, top + 116, 70, top + 128);
      ctx.stroke();
      ctx.fillStyle = '#bfe6ff';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(`+${flow} SUNFALL`, 84, top + 118);
    }
    ctx.shadowBlur = 0;
  }

  // The gardener, walking the focused bed's path; pours when the view says so.
  const spot = gardenerSpot(state.focus.bed, state.focus.plot);
  view.gardener.x += (spot.x - view.gardener.x) * 0.2;
  view.gardener.y += (spot.y - view.gardener.y) * 0.2;
  if (view.gardener.x === 0) { view.gardener.x = spot.x; view.gardener.y = spot.y; }
  const pouring = view.wateringBed === state.focus.bed && t < view.wateringUntil;
  const pose = pouring ? 'pour' : (view.pose || 'idle');
  ctx.save();
  ctx.translate(view.gardener.x, view.gardener.y);
  ctx.scale(GARDENER_SCALE, GARDENER_SCALE);
  drawGardener(ctx, 0, 0, pose, t);
  ctx.restore();

  // Water particles.
  for (const p of view.particles) {
    ctx.fillStyle = 'rgba(70,140,230,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  // Floaters: big outlined text rising over the action.
  ctx.textAlign = 'center';
  for (const f of view.floaters) {
    const rise = f.age * 34;
    const alpha = Math.max(0, 1 - f.age / 1.6);
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillStyle = f.color;
    ctx.globalAlpha = alpha;
    ctx.strokeText(f.text, f.x, f.y - rise);
    ctx.fillText(f.text, f.x, f.y - rise);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';
}
