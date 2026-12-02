// render.js — all canvas drawing: terraced hillside in the day's light,
// crops, well, cart, scarecrow, gardener. Pure drawing; context is `c`.

import { CROP_BY_ID } from './crops.js';
import { BED_COUNT, BED_NAMES, PLOTS_PER_BED, SUN_BEDS, stageAt, zoneOf } from './garden.js';

export const VIEW_W = 1160;
export const VIEW_H = 660;
const SKY_H = 84;
const TTOP = 104;
const TSTEP = 126;
/** World x where the Moon Terrace begins (zone 1 spans 0..1160). */
export const ZONE2_X = 1280;
const bedX = (bed) => (zoneOf(bed) ? ZONE2_X : 0);
const bedRow = (bed) => (zoneOf(bed) ? bed - SUN_BEDS : bed);

// A plot's soil-mound centre.
export function plotCenter(bed, plot) {
  const row = bedRow(bed);
  return { x: bedX(bed) + 96 + plot * 122 + (row % 2 ? 16 : 0), y: TTOP + row * TSTEP + 52 };
}
// Where the gardener stands to tend a plot.
export function gardenerSpot(bed, plot) {
  const c = plotCenter(bed, plot);
  return { x: c.x + 64, y: TTOP + bedRow(bed) * TSTEP + 108 };
}

// Gardener draw scale (~2x the v1 figure).
export const GARDENER_SCALE = 2.0;
/** The cart's crate: sale floaters rise from here. */
export const CART_POS = { x: 1086, y: 150 };
/** The well, left of the top terrace. */
export const WELL_POS = { x: 56, y: 624 };
/** The sun tank, right end of the top terrace. */
export const TANK_POS = { x: 1100, y: 236 };

// Fresh view effects: floaters, particles, pose, SUNFALL glow, day
// phase (0 dawn → 1 dusk), the bend's claim on the pose, last wet cell.
export function createView() {
  return {
    floaters: [], particles: [], wateringBed: -1, wateringUntil: 0, gardener: { x: 0, y: 0 },
    pose: 'idle', sunfall: false, sunfallFlows: null, rival: null,
    dayPhase: 0.16, bendUntil: 0, pourMark: null, camX: 0,
  };
}

/** A rising text floater at a canvas point. */
export function addFloater(view, x, y, text, color = '#1d7a34') {
  view.floaters.push({ x, y, text, color, age: 0 });
}

/** The can's rose tip in world space, from the can's own draw constants. */
export function roseTip(gx, gy, tilt) {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const rx = -22.4 * c + 2 * s;
  const ry = -22.4 * s - 2 * c;
  return { x: gx + (42 + rx) * GARDENER_SCALE, y: gy + (-46 + ry) * GARDENER_SCALE };
}

/** Spawn a pour as a solved ballistic stream: rose tip → target
 *  plot's soil centre, on the loop's gravity (260). */
export function pourParticles(view, bed, plot = 2) {
  const spot = gardenerSpot(bed, plot);
  const gx = view.gardener.x || spot.x;
  const gy = view.gardener.y || spot.y;
  const o = roseTip(gx, gy, -0.55);
  const target = plotCenter(bed, plot);
  const T = 0.52; // flight time, seconds
  const vx = (target.x - o.x) / T;
  const vy = (target.y + 12 - o.y - 130 * T * T) / T;
  let s = 1234567; // fixed stream — staged frames are reproducible
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 42; i++) {
    const age = (i / 42) * 0.5; // pre-integrated along the solved arc
    view.particles.push({
      x: o.x + vx * age + (rand() - 0.5) * 3,
      y: o.y + vy * age + 130 * age * age,
      vx: vx + (rand() - 0.5) * 7,
      vy: vy + 260 * age,
      life: age,
      kind: 'drop',
    });
  }
  view.pourMark = { bed, plot, stamp: view.wateringUntil };
}

/* ---------- colour + shape kit ---------- */

/** Scale a #rrggbb colour (f<1 darkens, f>1 lightens). */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255;
  if (f <= 1) { r *= f; g *= f; b *= f; } else {
    const t = Math.min(1, f - 1);
    r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Blend two #rrggbb colours, t from a to b. */
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16); const pb = parseInt(b.slice(1), 16);
  const r = ((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t;
  const g = ((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t;
  const bl = (pa & 255) + ((pb & 255) - (pa & 255)) * t;
  return `rgb(${r | 0},${g | 0},${bl | 0})`;
}

function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function roundRect(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

const TAU = Math.PI * 2;
const PI = Math.PI;
/** The house display face for canvas headlines. */
const DISP = '"Arial Black", "DejaVu Sans", system-ui, sans-serif';

/** Filled circle (keeps the current fillStyle). */
function dot(c, x, y, r, color) {
  if (color) c.fillStyle = color;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

/** Linear gradient from stop pairs [[offset, colour], ...]. */
function grad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Radial gradient from stop pairs. */
function rgrad(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Circle lit by a radial gradient centred slightly sunward. */
function puff(c, x, y, r, stops) {
  c.fillStyle = rgrad(c, x - r * 0.25, y - r * 0.3, r * 1.05, stops);
  dot(c, x, y, r);
}

/** Horizontal wood gradient, for posts and stilts. */
function woodV(c, x, light = '#a9713a', dark = '#6e451c') {
  return grad(c, x, 0, x + 7, 0, [[0, light], [1, dark]]);
}

/** Stroke colour + width in one call. */
function pen(c, color, w) { c.strokeStyle = color; c.lineWidth = w; }

/** Light direction from the sun's arc: shadows fall away, longer when low. */
const LIGHT = { dx: 7, dy: 3, len: 1 };

/** Soft cast shadow: a fading radial ellipse along the light vector. */
function castSh(c, x, y, rx, ry, alpha) {
  const sx = x + LIGHT.dx * LIGHT.len;
  const sy = y + LIGHT.dy * LIGHT.len;
  c.fillStyle = rgrad(c, sx, sy, rx, [[0, `rgba(24,32,14,${alpha})`], [0.7, `rgba(24,32,14,${alpha * 0.45})`], [1, 'rgba(24,32,14,0)']]);
  c.save();
  c.translate(sx, sy);
  c.scale(1, ry / rx);
  c.translate(-sx, -sy);
  dot(c, sx, sy, rx);
  c.restore();
}

// A veined leaf from the origin.
function leaf(c, x, y, ang, len, wid, color) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const g = grad(c, 0, 0, 0, -len, [[0, shade(color, 0.78)], [0.55, color], [1, shade(color, 1.3)]]);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(wid, -len * 0.38, 0, -len);
  c.quadraticCurveTo(-wid, -len * 0.38, 0, 0);
  c.fillStyle = g;
  c.fill();
  pen(c, shade(color, 1.5), 1.1);
  c.beginPath();
  c.moveTo(0, -1);
  c.quadraticCurveTo(wid * 0.9, -len * 0.38, 0, -len);
  c.stroke();
  pen(c, 'rgba(18,52,22,0.4)', 1);
  c.beginPath();
  c.moveTo(0, -2);
  c.lineTo(0, -len + 3);
  c.moveTo(0, -len * 0.45);
  c.lineTo(wid * 0.55, -len * 0.62);
  c.moveTo(0, -len * 0.45);
  c.lineTo(-wid * 0.55, -len * 0.62);
  c.stroke();
  c.restore();
}

// A lit fruit: gradient sphere, fleck, ripe halo when asked.
function fruitB(c, x, y, r, color, glow = false) {
  if (glow) {
    const halo = c.createRadialGradient(x, y, 1, x, y, r * 2.1);
    halo.addColorStop(0, 'rgba(255,196,64,0.5)');
    halo.addColorStop(1, 'rgba(255,196,64,0)');
    c.fillStyle = halo;
    dot(c, x, y, r * 2.1);
  }
  puff(c, x, y, r, [[0, shade(color, 1.45)], [0.55, color], [1, shade(color, 0.72)]]);
  c.fillStyle = 'rgba(255,255,255,0.75)';
  dot(c, x - r * 0.36, y - r * 0.4, r * 0.2);
  pen(c, shade(color, 1.35), 1);
  c.beginPath(); c.arc(x, y, r - 0.6, PI * 1.05, PI * 1.5); c.stroke();
}

// A tapered gradient stem to (bend, -h).
function stem(c, bend, h, w, color) {
  const g = grad(c, 0, 0, bend, -h, [[0, shade(color, 0.8)], [1, shade(color, 1.18)]]);
  c.beginPath();
  c.moveTo(-w / 2, 0);
  c.quadraticCurveTo(bend * 0.4 - w * 0.3, -h * 0.55, bend - w * 0.14, -h);
  c.lineTo(bend + w * 0.14, -h);
  c.quadraticCurveTo(bend * 0.4 + w * 0.3, -h * 0.55, w / 2, 0);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  pen(c, shade(color, 1.45), 1);
  c.beginPath();
  c.moveTo(-w / 2 + 0.7, -1);
  c.quadraticCurveTo(bend * 0.4 - w * 0.3, -h * 0.55, bend - w * 0.14, -h + 1);
  c.stroke();
}

/** Four-point sparkle: water glints, SUNFALL droplets. */
function sparkle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}

/** Tapered sun-ray fan around (x, y), r0→r1, alternating lengths. */
function rayFan(c, x, y, r0, r1, alt, w, n, phase = 0) {
  c.beginPath();
  for (let r = 0; r < n; r++) {
    const a = (r / n) * TAU + phase;
    const co = Math.cos(a); const si = Math.sin(a);
    const len = r1 + (r % 2) * alt;
    c.moveTo(x + r0 * co + w * si, y + r0 * si - w * co);
    c.lineTo(x + len * co, y + len * si);
    c.lineTo(x + r0 * co - w * si, y + r0 * si + w * co);
    c.closePath();
  }
  c.fill();
}

/** Begin the ripe glow: a halo sourced from the produce itself. */
function glow(c, on, blur) {
  if (on) { c.save(); c.shadowColor = 'rgba(255,196,64,0.8)'; c.shadowBlur = blur; }
}

/** One water droplet: teardrop, lit belly, white fleck. */
function droplet(c, x, y, r) {
  const g = grad(c, x, y - r * 1.5, x, y + r, [[0, 'rgba(168,216,255,0.95)'], [1, 'rgba(46,116,214,0.95)']]);
  c.beginPath();
  c.moveTo(x, y - r * 1.6);
  c.quadraticCurveTo(x + r * 0.95, y - r * 0.1, x + r * 0.72, y + r * 0.45);
  c.quadraticCurveTo(x + r * 0.4, y + r, x, y + r);
  c.quadraticCurveTo(x - r * 0.4, y + r, x - r * 0.72, y + r * 0.45);
  c.quadraticCurveTo(x - r * 0.95, y - r * 0.1, x, y - r * 1.6);
  c.fillStyle = g;
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  dot(c, x - r * 0.28, y + r * 0.1, r * 0.22);
}

/* ---------- the crops ---------- */

// One crop at one growth stage, local space at the mound's centre.
function drawPlant(c, crop, stage, cx, soilY, wilted, t) {
  const leafCol = wilted ? mix(crop.leaf, '#8a7a3a', 0.55) : crop.leaf;
  // Budding fruit is pale green (unripe at a glance); ripe is saturated + halo.
  const fruit = stage === 3 ? mix(crop.fruit, '#b7cc8a', 0.55) : crop.fruit;
  const ripe = stage >= 4;
  c.save();
  c.translate(cx, soilY);
  castSh(c, 0, 3, 20, 4.5, 0.3);
  // Ripe crops stand taller: a ripe bed reads across the frame.
  const scale = ripe ? 1.8 : 1.55;
  c.scale(scale, scale);
  if (stage === 0) { // Seed: three plump seeds resting in the soil.
    for (const dx of [-12, 0, 12]) {
      ellipse(c, dx, -2, 4.4, 3.4, rgrad(c, dx, -2, 5, [[0, '#fdf6dd'], [1, '#cbb98d']]));
      c.fillStyle = 'rgba(122,84,20,0.5)';
      dot(c, dx + 1.4, -2.6, 0.9);
    }
    c.restore();
    return;
  }
  const sway = Math.sin(t / 700 + cx) * (stage >= 2 ? 1.6 : 0.6);
  const droop = wilted ? 0.5 : 0; // wilted leaves tip toward the ground
  if (stage === 1) { // Sprout: a young stem and two first leaves.
    stem(c, sway, 20, 3.4, leafCol);
    leaf(c, sway * 0.8, -14, -0.95 + droop, 13, 5.5, leafCol);
    leaf(c, sway * 0.8, -14, 0.95 - droop, 13, 5.5, leafCol);
    c.restore();
    return;
  }
  switch (crop.shape) {
    case 'bulb': { // Leafy crown over a swelling root.
      const h = 26 + stage * 5;
      for (const [ang, len] of [[-0.85, 20], [-0.4, 25], [0, 27], [0.4, 25], [0.85, 20]]) {
        leaf(c, sway, -6, ang + droop * Math.sign(ang || 1), len + stage * 2, 6.5, leafCol);
      }
      if (stage >= 3) {
        fruitB(c, sway, -3, 13 + stage * 2, fruit, ripe);
        c.strokeStyle = shade(fruit, 1.3); // a lit ring around the shoulder
        c.beginPath(); c.ellipse(sway, -8, 10 + stage * 1.6, 4.5, 0, PI * 1.1, PI * 1.6); c.stroke();
      }
      break;
    }
    case 'rosette': { // Two rings of leaves, a heart at the centre.
      const r = 12 + stage * 6;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3;
        leaf(c, Math.cos(a) * r * 0.45 + sway, -3 - Math.abs(Math.sin(a)) * 2, a + PI / 2, r * 0.95, r * 0.34, shade(leafCol, 0.88));
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.8;
        leaf(c, Math.cos(a) * r * 0.2 + sway, -6, a + PI / 2, r * 0.62, r * 0.26, shade(leafCol, 1.12));
      }
      if (stage >= 3) fruitB(c, sway, -10, 8 + stage * 2.2, fruit, ripe);
      break;
    }
    case 'vine': { // Climbing stem, tendril, hanging fruit.
      const h = 26 + stage * 9;
      stem(c, sway, h, 3.6, leafCol);
      pen(c, shade(leafCol, 1.1), 1.6);
      c.beginPath(); // the tendril: a true spiral
      for (let a = 0; a < PI * 3.4; a += 0.35) {
        const rr = 7 - a * 0.55;
        const px = 12 + sway + Math.cos(a) * rr;
        const py = -h + 2 + Math.sin(a) * rr;
        if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      leaf(c, sway * 0.5, -h * 0.45, -1.15 + droop, 14 + stage, 6, leafCol);
      leaf(c, sway * 0.7, -h * 0.7, 1.05 - droop, 13 + stage, 5.6, leafCol);
      leaf(c, sway, -h + 2, -0.5, 11, 5, shade(leafCol, 1.1));
      if (stage >= 3) for (const [dx, dy] of [[-11, -h * 0.52], [3, -h * 0.66], [13, -h * 0.4]]) {
        fruitB(c, dx + sway, dy, 5.6, fruit, ripe);
      }
      break;
    }
    case 'stalk': { // Tall ribbed stalk, leaf pairs, lit capsule.
      const h = 38 + stage * 12;
      stem(c, sway * 1.4, h, 6.5, leafCol);
      pen(c, 'rgba(18,52,22,0.3)', 1); // ribs
      c.beginPath();
      for (const f of [0.3, 0.55, 0.8]) {
        c.moveTo(-2.2 + sway * 1.4 * f, -h * f);
        c.lineTo(2.2 + sway * 1.4 * f, -h * f);
      }
      c.stroke();
      for (const f of [0.35, 0.62]) {
        leaf(c, sway * 1.4 * f, -h * f, -1.25 + droop, 17, 6.5, leafCol);
        leaf(c, sway * 1.4 * f, -h * f, 1.25 - droop, 17, 6.5, leafCol);
      }
      if (stage >= 3) { // the capsule: a tapered lit pod
        const fx = sway * 1.6 + 7;
        const fy = -h + 4;
        const fh = 17 + stage * 2.4;
        const g = grad(c, fx - 7, fy, fx + 7, fy, [[0, shade(fruit, 1.4)], [0.5, fruit], [1, shade(fruit, 0.7)]]);
        glow(c, ripe, 13);
        c.beginPath();
        c.moveTo(fx, fy - fh);
        c.quadraticCurveTo(fx + 7.5, fy - fh * 0.55, fx + 5.5, fy);
        c.quadraticCurveTo(fx, fy + 4, fx - 5.5, fy);
        c.quadraticCurveTo(fx - 7.5, fy - fh * 0.55, fx, fy - fh);
        c.fillStyle = g;
        c.fill();
        if (ripe) c.restore();
        c.fillStyle = 'rgba(255,255,255,0.5)';
        ellipse(c, fx - 2.6, fy - fh * 0.55, 1.5, fh * 0.3);
        c.fillStyle = 'rgba(90,50,10,0.35)'; // kernel rows
        for (let ky = fy - fh + 5; ky < fy - 2; ky += 4.4) { dot(c, fx + 1.5, ky, 1); }
      }
      break;
    }
    case 'bush': { // Leaf canopy in three lit layers, with berries.
      const r = 14 + stage * 6;
      ellipse(c, sway, -r * 0.62, r, r * 0.78, shade(leafCol, 0.72));
      for (const [dx, dy, s] of [[-r * 0.55, -r * 0.35, 0.62], [r * 0.5, -r * 0.42, 0.66], [0, -r * 0.8, 0.7]]) {
        puff(c, dx + sway, dy, r * s, [[0, shade(leafCol, 1.18)], [1, shade(leafCol, 0.85)]]);
      }
      leaf(c, -r * 0.4 + sway, -r * 0.95, -0.6, 12, 5, shade(leafCol, 1.15));
      leaf(c, r * 0.35 + sway, -r * 1.0, 0.5, 12, 5, shade(leafCol, 1.2));
      leaf(c, sway, -r * 1.12, 0, 11, 4.6, shade(leafCol, 1.25));
      if (stage >= 3) for (const [dx, dy] of [[-11, -r * 0.6], [3, -r * 0.95], [12, -r * 0.45], [-2, -r * 0.3], [8, -r * 0.78]]) {
        fruitB(c, dx + sway, dy, 4.4, fruit, ripe);
      }
      break;
    }
    case 'flower': { // Three stems, each crowned with a petalled head.
      for (const dx of [-13, 0, 13]) {
        const topX = dx + sway * 1.5;
        const topY = -32 - stage * 7;
        stem(c, sway * 0.6, -topY - 4, 3.2, leafCol);
        leaf(c, dx * 0.7, -10, dx < 0 ? -1.1 : 1.1, 12, 5, leafCol);
        const fx = dx * 0.4 + topX * 0.6;
        const fy = topY;
        const petalCol = stage >= 4 ? fruit : (stage >= 3 ? mix(fruit, '#ffffff', 0.45) : '#d9e79b');
        const pr = stage >= 3 ? 7.6 : 5.4;
        glow(c, ripe, 12);
        petals(c, fx, fy, pr, 7, petalCol, 0.55, 1, 0.42, dx); // petals around the heart
        if (ripe) c.restore();
        c.fillStyle = rgrad(c, fx, fy, 4.6, [[0, '#a06a28'], [1, '#6e4510']]);
        dot(c, fx, fy, 4.2);
        c.fillStyle = 'rgba(46,29,6,0.8)'; // seeds
        for (const [sx, sy] of [[-1.8, -1], [1.6, -0.6], [0, 1.8], [-0.6, 0.2]]) { dot(c, fx + sx, fy + sy, 0.75); }
      }
      break;
    }
    case 'gourd': { // Ground vine, broad leaves, one great gourd.
      pen(c, shade(leafCol, 0.95), 3);
      c.beginPath();
      c.moveTo(-26, -1);
      c.quadraticCurveTo(0, -13 - stage * 2, 27, -2);
      c.stroke();
      pen(c, shade(leafCol, 1.4), 1);
      c.beginPath();
      c.moveTo(-26, -2.4);
      c.quadraticCurveTo(0, -14 - stage * 2, 27, -3.4);
      c.stroke();
      leaf(c, -14, -6, -0.7 + droop, 14 + stage, 7, leafCol);
      leaf(c, 2, -10, 0.25, 15 + stage, 7.4, shade(leafCol, 1.08));
      leaf(c, 18, -5, 0.85 - droop, 12 + stage, 6, leafCol);
      if (stage >= 3) { // the gourd: two lobes, ribbed, sun-lit
        const gx = 9 + sway * 0.5;
        const gr = 12 + stage * 3.2;
        glow(c, ripe, 14);
        const g = rgrad(c, gx, -gr * 0.35, gr * 1.25, [[0, shade(fruit, 1.42)], [0.55, fruit], [1, shade(fruit, 0.7)]]);
        c.beginPath();
        c.moveTo(gx, -gr * 1.28);
        c.quadraticCurveTo(gx + gr * 0.52, -gr * 1.2, gx + gr * 0.6, -gr * 0.72);
        c.quadraticCurveTo(gx + gr * 1.02, -gr * 0.3, gx + gr * 0.8, 0);
        c.quadraticCurveTo(gx, gr * 0.14, gx - gr * 0.8, 0);
        c.quadraticCurveTo(gx - gr * 1.02, -gr * 0.3, gx - gr * 0.6, -gr * 0.72);
        c.quadraticCurveTo(gx - gr * 0.52, -gr * 1.2, gx, -gr * 1.28);
        c.fillStyle = g;
        c.fill();
        if (ripe) c.restore();
        pen(c, shade(fruit, 0.78), 1.1); // ribs
        for (const f of [-0.45, 0, 0.45]) {
          c.beginPath();
          c.moveTo(gx + f * gr * 0.5, -gr * 1.18);
          c.quadraticCurveTo(gx + f * gr * 1.05, -gr * 0.5, gx + f * gr * 0.72, -1);
          c.stroke();
        }
        c.fillStyle = 'rgba(255,255,255,0.55)';
        ellipse(c, gx - gr * 0.34, -gr * 0.72, 2, gr * 0.26);
      }
      break;
    }
    default:
      stem(c, sway, 28, 4, leafCol);
  }
  if (wilted) { // Drooping stress lines over a thirsty crop.
    pen(c, 'rgba(122,84,20,0.65)', 2);
    for (const dx of [-14, 0, 14]) {
      c.beginPath();
      c.moveTo(dx, -28);
      c.quadraticCurveTo(dx + 5, -15, dx + 9, -6);
      c.stroke();
    }
  }
  c.restore();
}

/* ---------- the gardener ---------- */

/** A ring of lit-leaf petals around (x, y). */
function petals(c, x, y, r, n, col, off, len, wid, phase = 0) {
  for (let p = 0; p < n; p++) {
    const a = (p / n) * TAU + phase;
    leaf(c, x + Math.cos(a) * r * off, y + Math.sin(a) * r * off, a + PI / 2, r * len, r * wid, col);
  }
}

// A sunflower: lit-leaf petals, seeded heart.
function sunflowerHead(c, x, y, r) {
  petals(c, x, y, r, 10, '#f6c945', 0.55, 0.95, 0.4);
  c.fillStyle = rgrad(c, x, y, r * 0.52, [[0, '#9a6c2a'], [1, '#5f3d10']]);
  dot(c, x, y, r * 0.5);
  c.fillStyle = 'rgba(40,24,4,0.85)';
  for (const [sx, sy] of [[-0.2, -0.12], [0.18, -0.05], [0, 0.2], [-0.05, -0.3]]) dot(c, x + sx * r, y + sy * r, r * 0.07);
}

// The watering can at the origin, mouth left.
function drawCan(c, tilt) {
  c.save();
  c.rotate(tilt);
  castSh(c, 4, 15, 20, 3.6, 0.22);
  pen(c, '#2c5d8f', 3.4);
  c.beginPath(); c.arc(16, -2, 10, PI * 0.9, PI * 1.95); c.stroke();
  const g = grad(c, 0, -13, 0, 13, [[0, '#8fc0ee'], [0.45, '#4a8fd0'], [1, '#2c5d8f']]);
  roundRect(c, -8, -13, 30, 25, 5, g);
  c.fillStyle = 'rgba(23,52,86,0.55)';
  c.fillRect(-8, -4, 30, 2.6);
  c.fillRect(-8, 5, 30, 2.6);
  c.fillStyle = 'rgba(255,255,255,0.4)';
  c.fillRect(-3, -11, 3.4, 21);
  ellipse(c, 7, -13, 15, 3.6, '#a8cdf2');
  ellipse(c, 7, -13.6, 10, 2.2, '#5e97cc');
  c.save();
  c.translate(-8, 2);
  c.rotate(0.5);
  const sg = grad(c, 0, -3, 0, 3, [[0, '#7db3e8'], [1, '#2c5d8f']]);
  c.beginPath();
  c.moveTo(0, -3);
  c.lineTo(-13, 1.6);
  c.lineTo(-13, 4.6);
  c.lineTo(0, 3.4);
  c.closePath();
  c.fillStyle = sg;
  c.fill();
  c.translate(-14.5, 3.4);
  c.rotate(-0.5);
  ellipse(c, 0, 0, 5.6, 4, '#356da3');
  c.fillStyle = '#173a5c';
  for (const [hx, hy] of [[-2.6, -1], [0, -1.8], [2.6, -1], [-1.4, 1.2], [1.4, 1.2]]) dot(c, hx, hy, 0.8);
  c.restore();
  c.restore();
}

// A ribbon rosette: petal rings, gold heart, folded tails.
function drawRosette(c, x, y, r) {
  petals(c, x, y, r, 10, '#d93a2b', 0.55, 0.95, 0.42);
  petals(c, x, y, r, 6, '#ef6a5a', 0.3, 0.55, 0.3, 0.4);
  fruitB(c, x, y, r * 0.34, '#f2c14e', false);
  c.fillStyle = '#b02a1e';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + s * r * 0.5, y + r * 0.7);
    c.lineTo(x + s * r * 0.75, y + r * 1.7);
    c.lineTo(x + s * r * 0.18, y + r * 1.45);
    c.lineTo(x - s * r * 0.05, y + r * 0.8);
    c.closePath(); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.3)';
  c.fillRect(x - r * 0.52, y + r * 0.78, 2.4, r * 0.8);
}

/** A jointed arm: sleeved upper, skin forearm, round hand. */
function arm(c, sx, sy, ex, ey, hx, hy, shirtCol) {
  c.lineCap = 'round';
  pen(c, shirtCol, 8.6);
  c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
  pen(c, '#f2b98a', 6.8);
  c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx, hy); c.stroke();
  dot(c, hx, hy, 4.4, '#f2b98a');
  c.lineCap = 'butt';
}

// The gardener: jointed limbs, hat + sunflower pin, face, scarf, big
// can. Local ~104 tall; caller scales ~2x. Poses: idle/pour/bend/wave.
function drawGardener(c, x, y, pose, t, tilt = -0.55, moving = false) {
  const pouring = pose === 'pour';
  const bob = (pouring || pose === 'bend') ? 0
    : Math.sin(t / 320) * 1.4 + (moving ? Math.abs(Math.sin(t / 85)) * 2.2 : 0);
  const top = y - 104 + bob;
  castSh(c, x, y + 2, 34, 6, 0.32);
  for (const s of [-1, 1]) { // legs
    const lx = x + s * 8;
    const step = moving ? Math.sin(t / 85 + (s > 0 ? PI : 0)) * 2.6 : 0;
    const pg = grad(c, lx - 6, 0, lx + 6, 0, [[0, '#68788c'], [1, '#46536a']]);
    c.beginPath();
    c.moveTo(lx - 6.5, y - 38);
    c.lineTo(lx + 6.5, y - 38);
    c.lineTo(lx + 5.2, y - 8 + step);
    c.lineTo(lx - 5.2, y - 8 + step);
    c.closePath();
    c.fillStyle = pg;
    c.fill();
    const bg = grad(c, lx, y - 10 + step, lx, y + step, [[0, '#6e4f30'], [1, '#43301d']]);
    roundRect(c, lx - 6.4, y - 9 + step, 14.5, 8.6, 3, bg);
    c.fillStyle = 'rgba(255,255,255,0.28)';
    c.fillRect(lx - 5, y - 8.4 + step, 8, 1.8);
  }
  if (pose === 'bend' || pose === 'wave') { // the can rests on the ground beside him
    c.save();
    c.translate(x + 48, y - 13);
    drawCan(c, 0);
    c.restore();
  }
  c.save();
  if (pose === 'bend') { // pitch the body forward
    c.translate(x, y - 36);
    c.rotate(0.48);
    c.translate(-x, -(y - 36));
  }
  // Torso: shirt, belted, buttoned.
  const tg = grad(c, x - 19, 0, x + 19, 0, [[0, '#d96f3a'], [0.6, '#c65a2e'], [1, '#9c4520']]);
  c.beginPath();
  c.moveTo(x - 19, top + 66);
  c.lineTo(x - 19, top + 36);
  c.quadraticCurveTo(x - 18, top + 26, x - 8, top + 25);
  c.lineTo(x + 8, top + 25);
  c.quadraticCurveTo(x + 18, top + 26, x + 19, top + 36);
  c.lineTo(x + 19, top + 66);
  c.closePath();
  c.fillStyle = tg;
  c.fill();
  c.fillStyle = 'rgba(70,30,8,0.85)';
  c.fillRect(x - 19, top + 58, 38, 8);
  c.fillStyle = '#f2c14e';
  c.fillRect(x - 3.4, top + 59.6, 6.8, 4.8);
  c.fillStyle = 'rgba(70,30,8,0.7)';
  dot(c, x, top + 40, 1.7);
  dot(c, x, top + 49, 1.7);
  arm(c, x - 15, top + 34, x - 21, top + 48, x - 18, pose === 'bend' ? top + 66 : top + 62, '#b3501f'); // far arm
  if (pose === 'wave') {
    arm(c, x + 15, top + 34, x + 27, top + 16, x + 31 + Math.sin(t / 180) * 5, top - 2, '#c65a2e');
  } else if (pose === 'bend') {
    arm(c, x + 15, top + 34, x + 26, top + 50, x + 31, top + 66, '#c65a2e');
  } else if (pouring) {
    arm(c, x + 15, top + 34, x + 27, top + 44, x + 34, top + 52, '#c65a2e');
  } else {
    arm(c, x + 15, top + 34, x + 25, top + 46, x + 33, top + 48, '#c65a2e');
  }
  if (pose === 'bend') { // the picked crop in his hand
    fruitB(c, x + 34, top + 71, 6.8, '#f6c945', true);
    leaf(c, x + 31, top + 65, -0.7, 8, 3.6, '#3f9e4d');
    leaf(c, x + 36, top + 65, 0.6, 7, 3.2, '#57b25e');
  }
  // The scarf: throat knot, tail flowing behind.
  const sg2 = grad(c, x - 22, top + 20, x + 6, top + 34, [[0, '#ffd968'], [1, '#eda71f']]);
  c.beginPath();
  c.moveTo(x - 6, top + 23);
  c.quadraticCurveTo(x - 20 - Math.sin(t / 300) * 2, top + 28, x - 24, top + 40);
  c.quadraticCurveTo(x - 15, top + 40, x - 9, top + 31);
  c.closePath();
  c.fillStyle = sg2;
  c.fill();
  roundRect(c, x - 14, top + 21, 28, 7.5, 3.5, '#f2c14e');
  c.fillStyle = 'rgba(160,100,10,0.5)';
  c.fillRect(x - 14, top + 26.4, 28, 1.6);
  if (pose === 'wave') drawRosette(c, x - 2, top + 44, 7.5);
  // Head: lit face, ears, side hair, features.
  c.fillStyle = '#e8a878';
  c.fillRect(x - 4.5, top + 20, 9, 7);
  ellipse(c, x - 13.4, top + 14, 3.2, 4.4, '#f2b98a');
  ellipse(c, x + 13.4, top + 14, 3.2, 4.4, '#f2b98a');
  puff(c, x, top + 14, 13, [[0, '#fbd9ae'], [0.7, '#f2b98a'], [1, '#e09a5f']]);
  c.fillStyle = '#7a4a26';
  dot(c, x - 12.2, top + 7, 3.6);
  dot(c, x + 12.2, top + 7, 3.6);
  for (const s of [-1, 1]) { // eyes and brows
    ellipse(c, x + s * 5, top + 12.4, 2.7, 3.1, '#ffffff');
    dot(c, x + s * 5, top + 12.8, 1.65, '#2e2418');
    dot(c, x + s * 5 - 0.6, top + 12, 0.6, '#ffffff');
    pen(c, '#7a4a26', 1.5);
    c.beginPath();
    c.moveTo(x + s * 7.6, top + 7.6);
    c.quadraticCurveTo(x + s * 5, top + 6.2, x + s * 2.4, top + 7.6);
    c.stroke();
    ellipse(c, x + s * 9.4, top + 17.5, 3, 1.9, 'rgba(232,110,80,0.4)');
  }
  pen(c, '#c97e46', 1.4);
  c.beginPath(); c.moveTo(x + 0.8, top + 13.5); c.quadraticCurveTo(x + 2.2, top + 16.5, x + 0.4, top + 17.6); c.stroke();
  pen(c, '#8a4a22', 1.7);
  c.beginPath(); c.arc(x, top + 15.5, 5.2, 0.35, PI - 0.35); c.stroke();
  // The straw hat: domed crown, band, wide lit brim.
  const hg = rgrad(c, x, top + 2, 26, [[0, '#f7dc7d'], [0.75, '#eec95c'], [1, '#d9ab34']]);
  ellipse(c, x, top + 4, 24.5, 7.4, '#c99b2a');
  c.fillStyle = hg;
  c.beginPath(); c.ellipse(x, top + 2.6, 24.5, 7.4, 0, PI, TAU); c.fill();
  c.beginPath();
  c.moveTo(x - 12.5, top + 2);
  c.quadraticCurveTo(x - 12, top - 9, x, top - 9.5);
  c.quadraticCurveTo(x + 12, top - 9, x + 12.5, top + 2);
  c.closePath();
  const cg2 = grad(c, x - 12, 0, x + 12, 0, [[0, '#f4d269'], [1, '#dfae35']]);
  c.fillStyle = cg2;
  c.fill();
  c.fillStyle = '#8a4a22';
  c.fillRect(x - 12.6, top - 0.5, 25.2, 3.4);
  c.fillStyle = '#f2c14e';
  c.fillRect(x - 12.6, top + 0.7, 25.2, 1);
  sunflowerHead(c, x + 18.5, top - 3.5, 5.2);
  c.restore();
  if (pouring || pose === 'idle') {
    c.save();
    c.translate(x + 42, top + (pouring ? 58 : 52));
    drawCan(c, pouring ? tilt : -0.08 + Math.sin(t / 300) * 0.02);
    c.restore();
  }
}


/* ---------- the scene ---------- */

/** A cloud: lit circles over a shaded belly. */
function clouds(c, x, y, s, dark = false) {
  ellipse(c, x, y + 5 * s, 40 * s, 12 * s, dark ? '#5d6a80' : '#d9e6f2');
  for (const [dx, dy, r] of [[-26, 2, 15], [-8, -6, 20], [14, -8, 22], [32, 0, 16], [4, 3, 19]]) {
    puff(c, x + dx * s, y + dy * s, r * s, [[0, dark ? '#93a5bb' : '#ffffff'], [1, dark ? '#77879c' : '#ffffff']]);
  }
  if (!dark) ellipse(c, x + 6 * s, y + 8 * s, 30 * s, 7 * s, 'rgba(240,190,120,0.35)'); // sunset underlight
}

/** Deterministic hash to [0, 1): rain, tufts, dew sit still. */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** One rain depth layer: hashed drops, wind-slanted. 0 far, 1 near. */
function rainLayer(c, t, depth, x0 = 0) {
  const n = depth ? 30 : 52;
  const len = depth ? 19 : 11;
  const speed = depth ? 0.62 : 0.38; // px per ms
  pen(c, depth ? 'rgba(190,215,245,0.55)' : 'rgba(120,155,200,0.34)', depth ? 2 : 1.4);
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const h = hash(i * 3 + depth * 977);
    const y = ((h * 1491 + t * speed) % (VIEW_H + 40)) - 20;
    const x = x0 + ((h * VIEW_W + y * 0.16) % VIEW_W);
    c.moveTo(x, y);
    c.lineTo(x - len * 0.22, y + len);
  }
  c.stroke();
}

/** Splash rings where rain lands, each on its own hashed phase. */
function splashRings(c, t) {
  pen(c, 'rgba(230,242,255,0.9)', 1.3);
  for (let i = 0; i < 22; i++) {
    const h = hash(i * 57 + 13);
    const top = TTOP + (i % BED_COUNT) * TSTEP;
    const u = (t / 420 + h * 7) % 1;
    c.globalAlpha = (1 - u) * 0.5;
    c.beginPath();
    c.ellipse(60 + h * (VIEW_W - 140), top + 62 + hash(i * 31) * 34, 2.5 + u * 8, (2.5 + u * 8) * 0.32, 0, 0, TAU);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Drips off the cart awning and tank rim, while it rains. */
function awningDrips(c, t, CP, TP) {
  pen(c, 'rgba(200,225,250,0.65)', 1.6);
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const u = (t / 640 + hash(i * 91) * 5) % 1;
    const y = CP.y - 50 + u * 30;
    c.moveTo(CP.x - 44 + i * 22, y);
    c.lineTo(CP.x - 44 + i * 22, y + 5);
  }
  c.stroke();
}

/** A glowing SUNFALL ribbon along a quadratic route. */
function sfRibbon(c, x0, y0, cx, cy, x1, y1, w0, w1) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    pts.push({
      x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1,
      y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1,
      w: (w0 + (w1 - w0) * u) / 2,
    });
  }
  c.save();
  c.shadowColor = 'rgba(90,180,255,0.9)';
  c.shadowBlur = 14;
  const g = grad(c, 0, y0, 0, y1, [[0, 'rgba(170,226,255,0.9)'], [1, 'rgba(64,138,255,0.6)']]);
  c.beginPath();
  pts.forEach((p, i) => { if (i === 0) c.moveTo(p.x - p.w, p.y); else c.lineTo(p.x - p.w, p.y); });
  for (let i = pts.length - 1; i >= 0; i -= 1) c.lineTo(pts[i].x + pts[i].w, pts[i].y);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.shadowBlur = 0;
  pen(c, 'rgba(255,255,255,0.85)', 1.8);
  c.beginPath();
  pts.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
  c.stroke();
  for (const u of [0.3, 0.55, 0.8]) {
    const p = pts[Math.round(u * 12)];
    sparkle(c, p.x + 7, p.y - 3, 4.6, 'rgba(220,244,255,0.95)');
    droplet(c, p.x - 8, p.y + 5, 2.6);
  }
  c.restore();
}

/** The whole garden frame (`now` in ms). */
export function drawGarden(c, state, view, now) {
  const t = now || 0;
  const W = VIEW_W;
  const CP = CART_POS; const WP = WELL_POS; const TP = TANK_POS; // short hands for the three props
  // The camera pans between the sun terraces and the Moon Terrace,
  // following the focused bed's zone. All drawing is world space.
  const camT = zoneOf(state.focus.bed) ? ZONE2_X : 0;
  view.camX += (camT - view.camX) * 0.16;
  const camX = Math.round(view.camX);
  c.clearRect(0, 0, W, VIEW_H); // the panning camera must not smear
  c.save();
  c.translate(-camX, 0);
  const weatherKey = state.calendar[state.day - 1];
  const stormy = weatherKey === 'STORM';
  const raining = weatherKey === 'RAIN' || stormy;
  /* The light model: phase = the day's hour (dawn → dusk, advanced
   * by actions; SUNFALL pins dusk); dim = light the weather lets
   * through. They place the sun, shadows, sky and temperature. */
  const phase = view.sunfall ? 0.97 : (view.dayPhase ?? 0.3);
  const sunH = Math.sin(phase * PI); // the sun's height: 0 at dawn/dusk, 1 at noon
  const sunX = 92 + phase * (W - 184);
  const sunY = 64 - sunH * 34;
  const DIM = { SUN: 1, DROUGHT: 1.05, CLOUD: 0.78, CROWS: 0.92, BEETLES: 0.95, RAIN: 0.45, STORM: 0.3 };
  const dim = DIM[weatherKey] ?? 1;
  LIGHT.dx = (0.5 - phase) * 34 * dim;
  LIGHT.dy = 2.5 + (1 - sunH) * 2.5;
  LIGHT.len = (1.25 - sunH * 0.55) * dim;
  // Sky: golden at the ends, bright at noon — grey in rain, slate in storm.
  const skyStops = raining
    ? (stormy ? [[0, '#39424f'], [0.6, '#57637a'], [1, '#7d8896']] : [[0, '#5d7185'], [0.6, '#8b9cae'], [1, '#b4bfc2']])
    : [[0, mix('#5ea9e8', '#7ec3f2', sunH)], [0.55, mix('#a8d4f2', '#bfe0f7', sunH)], [0.85, mix('#f6c87e', '#f6d9a0', sunH)], [1, mix('#ffdf9e', '#ffe9bb', sunH)]];
  c.fillStyle = grad(c, 0, 0, 0, SKY_H + 40, skyStops);
  c.fillRect(camX, 0, W, SKY_H + 30);
  // The sun rides its arc — unless weather took it: rain/storm show
  // no disc, no rays, only cloud where it would be.
  if (!raining) {
    c.fillStyle = rgrad(c, sunX, sunY, 92, [[0, `rgba(255,220,110,${0.85 * dim})`], [1, 'rgba(255,220,110,0)']]);
    c.fillRect(sunX - 95, 0, 190, 140);
    c.fillStyle = `rgba(255,205,80,${0.55 * dim})`;
    rayFan(c, sunX, sunY, 30, 52, 9, 3.4, 12, Math.sin(t / 4000) * 0.03);
    c.fillStyle = rgrad(c, sunX, sunY, 27, [[0, '#fff3b0'], [0.7, '#ffd83d'], [1, '#f5b81e']]);
    dot(c, sunX, sunY, 25);
  }
  // The moon rides the same arc over the Moon Terrace.
  if (!raining) {
    const mx = ZONE2_X + sunX;
    c.fillStyle = rgrad(c, mx, sunY, 70, [[0, 'rgba(210,225,255,0.5)'], [1, 'rgba(210,225,255,0)']]);
    c.fillRect(mx - 72, 0, 144, 130);
    c.fillStyle = rgrad(c, mx, sunY, 21, [[0, '#f4f7ff'], [1, '#c3d2ea']]);
    dot(c, mx, sunY, 20);
    c.fillStyle = 'rgba(140,160,195,0.5)';
    dot(c, mx - 6, sunY - 4, 3.4);
    dot(c, mx + 5, sunY + 6, 2.6);
    for (let i = 0; i < 14; i++) sparkle(c, ZONE2_X + 40 + hash(i * 47) * (W - 80), 14 + hash(i * 91) * 90, 1.8, 'rgba(230,238,255,0.8)');
  }
  // Clouds: fair clusters drift; rain stacks a grey bank; storm darker, lower.
  if (stormy) {
    for (const zo of [0, ZONE2_X]) for (const [cx, cy, s] of [[120, 16, 1.5], [330, 6, 1.8], [580, 14, 1.6], [830, 4, 1.9], [1060, 16, 1.5]]) clouds(c, zo + cx, cy, s, true);
  } else if (raining) {
    for (const zo of [0, ZONE2_X]) for (const [cx, cy, s] of [[140, 20, 1.4], [420, 10, 1.7], [720, 18, 1.5], [1010, 8, 1.6]]) {
      c.save();
      c.globalAlpha = 0.92;
      clouds(c, zo + cx, cy, s, true);
      c.restore();
    }
  } else {
    for (const zo of [0, ZONE2_X]) for (const [cx, cy, s] of [[330, 34, 1], [760, 26, 1.3], [1020, 44, 0.8]]) clouds(c, zo + cx + Math.sin(t / 9000 + cx) * 6, cy, s, false);
  }
  if (raining) { // two depths of streaks, splash rings where they land, drips off the props
    rainLayer(c, t, 0, camX);
    rainLayer(c, t, 1, camX);
    splashRings(c, t);
    awningDrips(c, t, CP, TP);
  }
  if (weatherKey === 'CROWS') { // crows
    c.fillStyle = '#2b2b33';
    for (const [bx, by] of [[420, 30], [470, 44], [900, 28]]) {
      const flap = Math.sin(t / 160 + bx) * 3.4;
      const drift = Math.sin(t / 500 + bx) * 8;
      c.beginPath();
      c.ellipse(bx + drift, by, 11, 4.5, 0, 0, TAU);
      c.fill();
      pen(c, '#2b2b33', 2.6);
      c.beginPath();
      c.moveTo(bx + drift - 3, by - 2); c.quadraticCurveTo(bx + drift - 12, by - 7 - flap, bx + drift - 17, by - 1);
      c.moveTo(bx + drift + 3, by - 2); c.quadraticCurveTo(bx + drift + 12, by - 7 - flap, bx + drift + 17, by - 1);
      c.stroke();
    }
  }
  // Distant hills, tree blobs, tall sunflowers.
  const ridge = (stops, quads, yBase) => {
    c.fillStyle = grad(c, 0, 60, 0, 120, stops);
    c.beginPath();
    c.moveTo(0, yBase);
    for (const [cx, cy, x, y] of quads) c.quadraticCurveTo(cx, cy, x, y);
    c.lineTo(W, yBase);
    c.closePath();
    c.fill();
  };
  const hills = () => {
    ridge([[0, '#b9d69c'], [1, '#9cc184']], [[240, 66, 520, 92], [820, 116, W, 78]], 118);
    ridge([[0, '#8fbc72'], [1, '#6f9f52']], [[360, 88, 700, 108], [950, 122, W, 100]], 120);
  };
  hills();
  c.save();
  c.translate(ZONE2_X, 0);
  hills();
  c.restore();
  // Moonlight veil over the far zone: same sky, cooler light.
  c.fillStyle = 'rgba(38,44,102,0.18)';
  c.fillRect(ZONE2_X, 0, W, VIEW_H);
  // Terraces: shadow, gradient grass, one edged soil cell per plot.
  for (let b = 0; b < BED_COUNT; b++) {
    const top = TTOP + bedRow(b) * TSTEP;
    const bed = state.beds[b];
    const moon = zoneOf(b) === 1;
    c.save();
    c.translate(bedX(b), 0);
    roundRect(c, 12, top + 12, W - 20, 112, 14, 'rgba(30,50,20,0.28)');
    roundRect(c, 8, top, W - 16, 118, 14, grad(c, 0, top, 0, top + 118, moon
      ? [[0, '#6f9a8c'], [0.75, '#587f74'], [1, '#44665e']]
      : [[0, b % 2 ? '#8ac465' : '#95cd6c'], [0.75, b % 2 ? '#74b354' : '#7db85a'], [1, b % 2 ? '#5d9440' : '#679e46']]));
    // Grass life: colour patches, tufts, morning dew.
    for (const gx of [180 + b * 90, 620 - b * 60, 980]) ellipse(c, gx, top + 14, 130, 10, 'rgba(255,255,210,0.10)');
    pen(c, 'rgba(38,84,30,0.5)', 1.6);
    c.beginPath();
    for (let i = 0; i < 22; i++) {
      const hx = 30 + hash(b * 131 + i * 17) * (W - 70);
      const hy = top + 9 + hash(b * 57 + i * 29) * 13;
      c.moveTo(hx, hy); c.lineTo(hx - 2.5, hy - 6 - hash(i + b) * 4);
      c.moveTo(hx + 3, hy); c.lineTo(hx + 4.5, hy - 5 - hash(i * 7 + b) * 4);
    }
    c.stroke();
    if (phase < 0.42 && !raining) {
      for (let i = 0; i < 6; i++) {
        sparkle(c, 60 + hash(b * 211 + i * 37) * (W - 140), top + 10 + hash(b * 71 + i * 13) * 12, 2.6, `rgba(255,255,235,${(0.42 - phase) * 1.6})`);
      }
    }
    for (let p = 0; p < PLOTS_PER_BED; p++) {
      const ctr = plotCenter(b, p);
      ctr.x -= bedX(b); // the terrace block draws in local space
      const cell = bed.plots[p];
      // The plot's cell: tilled soil on a moisture gradient (bone-dry
      // pale to soaked dark), darkened on the cell a pour hit.
      const mark = view.pourMark;
      const wetF = mark && mark.bed === b && mark.plot === p
        ? Math.max(0, Math.min(1, (mark.stamp + 1700 - t) / 1700)) : 0;
      const wet = Math.max(bed.moisture / 100, wetF);
      roundRect(c, ctr.x - 57, top + 26, 114, 56, 8, grad(c, 0, top + 26, 0, top + 82, [[0, mix('#c09a68', '#8a5f36', wet)], [1, mix('#96703f', '#5d3d20', wet)]]));
      pen(c, 'rgba(60,36,14,0.6)', 2);
      c.beginPath(); c.roundRect(ctr.x - 57, top + 26, 114, 56, 8); c.stroke();
      c.fillStyle = 'rgba(50,30,10,0.30)'; // inner shade under the top edge
      c.fillRect(ctr.x - 52, top + 28.5, 104, 3);
      c.fillStyle = 'rgba(255,230,180,0.22)'; // lit bottom edge
      c.fillRect(ctr.x - 52, top + 77, 104, 2.5);
      pen(c, 'rgba(66,38,14,0.35)', 1.3); // tilled furrows across the cell
      c.beginPath();
      for (let r = 0; r < 3; r++) c.ellipse(ctr.x, top + 36 + r * 15, 44, 7.5, 0, PI * 0.12, PI * 0.88);
      c.stroke();
      pen(c, 'rgba(66,38,14,0.4)', 1.4); // raked ring in the soil
      c.beginPath(); c.ellipse(ctr.x, ctr.y + 13, 40, 10, 0, 0, TAU); c.stroke();
      if (wetF > 0.05) { // the wet patch glistens, and the live pour splashes here
        if (view.wateringBed === b && t < view.wateringUntil) {
          pen(c, 'rgba(235,246,255,0.85)', 1.6);
          for (let r = 0; r < 3; r++) {
            const u = (t / 150 + r / 3) % 1;
            c.globalAlpha = (1 - u) * 0.8;
            c.beginPath();
            c.ellipse(ctr.x, ctr.y + 13, 3 + u * 13, (3 + u * 13) * 0.3, 0, 0, TAU);
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        sparkle(c, ctr.x - 18, top + 40, 3.2, `rgba(255,255,255,${0.5 * wetF})`);
        sparkle(c, ctr.x + 22, top + 58, 2.6, `rgba(255,255,255,${0.4 * wetF})`);
      }
      const st = cell ? stageAt(state, b, p) : 0;
      if (cell) drawPlant(c, CROP_BY_ID[cell.cropId], st, ctr.x, ctr.y + 12, cell.dryDays >= 2, t);
      if (state.focus.bed === b && state.focus.plot === p) { // the focus ring, glowing
        c.save();
        c.shadowColor = 'rgba(255,240,150,0.9)';
        c.shadowBlur = 9;
        pen(c, '#fff7ae', 3);
        c.beginPath(); c.ellipse(ctr.x, ctr.y + 14, 56, 17, 0, 0, TAU); c.stroke();
        c.restore();
      }
      if (st >= 3) { // stage chip on the cell's rim — real state
        const label = st >= 4 ? 'RIPE' : 'BUDDING';
        const w = label.length * 5.8 + 12;
        roundRect(c, ctr.x - w / 2, top + 20, w, 14, 5, st >= 4 ? '#f6c945' : '#e4efc8');
        c.fillStyle = '#4a3410';
        c.font = '800 9.5px system-ui, sans-serif';
        c.fillText(label, ctr.x - w / 2 + 6, top + 30.5);
      }
    }
    c.fillStyle = grad(c, 0, top + 70, 0, top + 84, [[0, '#b0824c'], [1, '#7c4f24']]); // the front plank
    c.fillRect(28, top + 70, W - 186, 14);
    pen(c, 'rgba(70,40,12,0.5)', 1.1);
    c.beginPath();
    c.moveTo(34, top + 76); c.quadraticCurveTo(500, top + 73, W - 164, top + 76);
    c.moveTo(34, top + 80.5); c.quadraticCurveTo(500, top + 83, W - 164, top + 80.5);
    c.stroke();
    for (const px of [30, W - 166]) { // corner posts + nails
      c.fillStyle = woodV(c, px);
      c.fillRect(px, top + 24, 11, 62);
      c.fillStyle = '#3d2c16';
      dot(c, px + 5.5, top + 34, 1.7);
      dot(c, px + 5.5, top + 76, 1.7);
    }
    // Bed name + moisture bar, after the plants.
    c.save();
    c.shadowColor = 'rgba(18,40,14,0.65)';
    c.shadowBlur = 3;
    c.shadowOffsetY = 1;
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.font = `900 13px ${DISP}`;
    c.fillText(`BED ${b + 1} · ${BED_NAMES[b].toUpperCase()}`, 40, top + 20);
    c.restore();
    roundRect(c, 250, top + 10, 110, 9, 4, 'rgba(0,0,0,0.3)');
    roundRect(c, 250, top + 10, Math.max(6, bed.moisture * 1.1), 9, 4, grad(c, 250, 0, 360, 0, bed.moisture < 15 ? [[0, '#e8704a'], [1, '#c23c1e']] : [[0, '#63b6ec'], [1, '#2f74c4']]));
    pen(c, 'rgba(255,255,255,0.55)', 1);
    c.beginPath(); c.roundRect(250, top + 10, 110, 9, 4); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.font = '800 13px system-ui, sans-serif';
    c.fillText(`${Math.round(bed.moisture)}%`, 366, top + 20);
    if (bed.sprinkler) { // sprinkler at the bed's right end
      c.fillStyle = woodV(c, W - 176, '#7db3e8', '#2c5d8f');
      c.fillRect(W - 176, top + 58, 8, 16);
      pen(c, 'rgba(90,160,230,0.75)', 2);
      for (const a of [0.6, 1.1]) {
        c.beginPath();
        c.arc(W - 172, top + 58, 16 + a * 8, PI * 1.15, PI * 1.85);
        c.stroke();
      }
      sparkle(c, W - 196, top + 40, 4, 'rgba(220,244,255,0.9)');
    }
    if (state.scarecrowBed === b) { // the scarecrow
      const sx = 66;
      const sy = top + 76;
      castSh(c, sx, sy + 2, 15, 3.4, 0.3);
      c.fillStyle = woodV(c, sx - 3);
      c.fillRect(sx - 2.6, sy - 52, 5.2, 52);
      c.fillRect(sx - 19, sy - 42, 38, 5);
      const sg4 = grad(c, sx - 11, 0, sx + 11, 0, [[0, '#c46a52'], [1, '#9c4520']]);
      roundRect(c, sx - 11, sy - 52, 22, 27, 5, sg4);
      c.fillStyle = '#7a9cc4';
      c.fillRect(sx + 1, sy - 40, 8, 8);
      pen(c, 'rgba(40,24,8,0.6)', 0.9);
      c.strokeRect(sx + 1, sy - 40, 8, 8);
      c.fillStyle = rgrad(c, sx, sy - 60, 10, [[0, '#e8cd94'], [1, '#c2a061']]);
      dot(c, sx, sy - 60, 9);
      c.fillStyle = '#3d2c16';
      dot(c, sx - 3.2, sy - 62, 1.3);
      dot(c, sx + 3.2, sy - 62, 1.3);
      pen(c, '#3d2c16', 1.1);
      c.beginPath(); c.arc(sx, sy - 58.5, 3.6, 0.3, PI - 0.3); c.stroke();
      c.beginPath();
      for (let st2 = -2; st2 <= 2; st2 += 2) { c.moveTo(sx + st2, sy - 56.4); c.lineTo(sx + st2, sy - 55.2); }
      c.stroke();
      ellipse(c, sx, sy - 66.5, 15.5, 4.6, '#d9ab34');
      ellipse(c, sx, sy - 68, 8, 4.6, '#eec95c');
      c.fillStyle = '#8a4a22';
      c.fillRect(sx - 8.2, sy - 67.4, 16.4, 2.4);
    }
    c.restore();
  }

  // The gate between the gardens.
  const gateX = 1196;
  castSh(c, gateX + 30, 644, 40, 6, 0.25);
  for (const s of [0, 1]) {
    c.fillStyle = woodV(c, gateX + s * 52);
    c.fillRect(gateX + s * 52, 560, 9, 84);
  }
  c.fillStyle = woodV(c, gateX);
  c.fillRect(gateX - 6, 552, 76, 9);
  dot(c, gateX + 30, 546, 5, '#ffe9a8'); // the gate lamp
  roundRect(c, gateX - 14, 566, 92, 30, 5, '#fdf3d8');
  pen(c, '#8a4a12', 2);
  c.beginPath(); c.roundRect(gateX - 14, 566, 92, 30, 5); c.stroke();
  c.fillStyle = '#4a3410';
  c.font = `900 10.5px ${DISP}`;
  c.fillText('MOON', gateX + 2, 579);
  c.fillText('TERRACE →', gateX + 2, 592);
  // Fireflies drift in the Moon Terrace's lower dark at dusk.
  if (phase > 0.55) for (let i = 0; i < 10; i++) sparkle(c, ZONE2_X + 60 + hash(i * 131) * (W - 120), 420 + hash(i * 57) * 190 + Math.sin(t / 900 + i) * 5, 2.2, 'rgba(190,240,170,0.75)');

  // The well: stone ring, posts, slab roof, bucket.
  castSh(c, WP.x, WP.y + 4, 34, 6, 0.3);
  for (const s of [-1, 1]) {
    c.fillStyle = woodV(c, WP.x + s * 22 - 3);
    c.fillRect(WP.x + s * 22 - 3, WP.y - 42, 6.4, 38);
    const rg = grad(c, WP.x, WP.y - 62, WP.x + s * 30, WP.y - 36, [[0, s < 0 ? '#c46a52' : '#a34a2e'], [1, s < 0 ? '#a34a2e' : '#7e3a20']]);
    c.beginPath();
    c.moveTo(WP.x + s * 36, WP.y - 38);
    c.lineTo(WP.x, WP.y - 61);
    c.lineTo(WP.x, WP.y - 55);
    c.lineTo(WP.x + s * 36, WP.y - 33);
    c.closePath();
    c.fillStyle = rg;
    c.fill();
  }
  pen(c, '#4a3418', 1.8);
  c.beginPath(); c.moveTo(WP.x, WP.y - 50); c.lineTo(WP.x, WP.y - 26); c.stroke();
  const bk = grad(c, WP.x - 7, 0, WP.x + 7, 0, [[0, '#8fc0ee'], [1, '#2c5d8f']]);
  c.beginPath();
  c.moveTo(WP.x - 7, WP.y - 26);
  c.lineTo(WP.x + 7, WP.y - 26);
  c.lineTo(WP.x + 5.4, WP.y - 15);
  c.lineTo(WP.x - 5.4, WP.y - 15);
  c.closePath();
  c.fillStyle = bk;
  c.fill();
  for (let sx = -24; sx <= 24; sx += 12) {
    ellipse(c, WP.x + sx, WP.y - 4, 11, 8, rgrad(c, WP.x + sx, WP.y - 4, 11, [[0, '#c9d2dd'], [1, '#7c8798']]));
  }
  ellipse(c, WP.x, WP.y - 5, 18, 6.4, rgrad(c, WP.x, WP.y - 5, 19, [[0, '#7cc0f2'], [1, '#2f74c4']]));
  sparkle(c, WP.x - 6, WP.y - 7, 3.6, 'rgba(255,255,255,0.95)');

  // The market cart: awning, wheels, crate, jars.
  castSh(c, CP.x, CP.y + 12, 58, 7, 0.3);
  c.save();
  c.beginPath(); c.roundRect(CP.x - 54, CP.y - 68, 108, 15, 6); c.clip();
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? '#c0392b' : '#fdf3d8';
    c.fillRect(CP.x - 54 + i * 13.5, CP.y - 68, 13.5, 15);
  }
  c.fillStyle = grad(c, 0, CP.y - 68, 0, CP.y - 53, [[0, 'rgba(255,255,255,0.25)'], [1, 'rgba(90,20,10,0.28)']]);
  c.fillRect(CP.x - 54, CP.y - 68, 108, 15);
  c.restore();
  c.fillStyle = '#8e2f23';
  c.beginPath();
  for (let i = 0; i < 8; i++) { c.moveTo(CP.x - 40.3 + i * 13.5, CP.y - 53); c.arc(CP.x - 47 + i * 13.5, CP.y - 53, 6.7, 0, PI); }
  c.fill();
  roundRect(c, CP.x - 44, CP.y - 54, 88, 52, 6, grad(c, 0, CP.y - 54, 0, CP.y, [[0, '#bb8547'], [1, '#8a5a2b']]));
  pen(c, 'rgba(70,40,12,0.55)', 1.2);
  c.beginPath();
  for (const ly of [-38, -22]) { c.moveTo(CP.x - 42, CP.y + ly); c.lineTo(CP.x + 42, CP.y + ly); }
  c.moveTo(CP.x - 38, CP.y - 30);
  c.quadraticCurveTo(CP.x, CP.y - 33, CP.x + 38, CP.y - 30);
  c.stroke();
  for (const s of [-1, 1]) { // wheels: rim, spokes, hub
    const wx = CP.x + s * 28;
    const wy = CP.y + 3;
    dot(c, wx, wy, 11.5, '#5d3d1e');
    pen(c, '#c9a15e', 2);
    c.beginPath();
    for (let sp = 0; sp < 4; sp++) {
      const a = (sp / 4) * PI;
      c.moveTo(wx - Math.cos(a) * 9, wy - Math.sin(a) * 9);
      c.lineTo(wx + Math.cos(a) * 9, wy + Math.sin(a) * 9);
    }
    c.stroke();
    dot(c, wx, wy, 4, '#8a5a2b');
  }
  c.fillStyle = '#6e451c';
  c.fillRect(CP.x - 21, CP.y - 45, 42, 19);
  c.fillStyle = '#a9713a';
  for (const ly of [-43, -37, -31]) c.fillRect(CP.x - 21, CP.y + ly, 42, 3.6);
  fruitB(c, CP.x - 11, CP.y - 47, 7, '#e5484d', false);
  fruitB(c, CP.x + 2, CP.y - 49, 7.6, '#f6c945', false);
  fruitB(c, CP.x + 14, CP.y - 46, 6.6, '#8e44ad', false);
  c.fillStyle = '#7c4f24'; // the side shelf and its two drawn pantry jars
  c.fillRect(CP.x - 76, CP.y - 30, 34, 4);
  for (const [jx, contents] of [[CP.x - 68, '#d94f30'], [CP.x - 54, '#f2b134']]) {
    const jg = grad(c, jx - 6, 0, jx + 6, 0, [[0, 'rgba(220,240,255,0.95)'], [0.5, 'rgba(170,205,235,0.75)'], [1, 'rgba(120,160,200,0.9)']]);
    roundRect(c, jx - 6.5, CP.y - 46, 13, 16, 3, jg);
    roundRect(c, jx - 5, CP.y - 38, 10, 7, 2, contents);
    c.fillStyle = '#8a4a22';
    c.fillRect(jx - 7, CP.y - 48.5, 14, 3.4);
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.fillRect(jx - 4.4, CP.y - 44, 2.2, 11);
  }

  // The sun tank: barrel, live water window, emblem.
  castSh(c, TP.x, TP.y + 12, 36, 5, 0.3);
  for (const s of [-1, 1]) {
    c.fillStyle = woodV(c, TP.x + s * 20 - 3);
    c.fillRect(TP.x + s * 20 - 3.4, TP.y - 6, 6.8, 17);
  }
  roundRect(c, TP.x - 29, TP.y - 72, 58, 66, 9, grad(c, TP.x - 29, 0, TP.x + 29, 0, [[0, '#a9713a'], [0.5, '#8a5a33'], [1, '#654321']]));
  pen(c, 'rgba(60,35,12,0.5)', 1.2);
  c.beginPath();
  for (const fx of [-17, -6, 6, 17]) {
    c.moveTo(TP.x + fx, TP.y - 70);
    c.lineTo(TP.x + fx, TP.y - 8);
  }
  c.stroke();
  for (const by of [-64, -14]) { // iron bands with a top light-line
    c.fillStyle = '#3d4450';
    c.fillRect(TP.x - 29, TP.y + by, 58, 5);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(TP.x - 29, TP.y + by, 58, 1.4);
  }
  const tankFill = Math.max(0, Math.min(1, state.tank / state.tankCap));
  roundRect(c, TP.x - 22, TP.y - 56, 44, 42, 5, '#402a12');
  if (tankFill > 0) {
    const fh = Math.max(4, 42 * tankFill);
    c.fillStyle = grad(c, 0, TP.y - 14 - fh, 0, TP.y - 14, [[0, '#7cc0f2'], [1, '#2f74c4']]);
    c.beginPath(); c.roundRect(TP.x - 22, TP.y - 14 - fh, 44, fh, 5); c.fill();
    pen(c, 'rgba(255,255,255,0.75)', 1.4);
    c.beginPath();
    c.moveTo(TP.x - 20, TP.y - 14 - fh);
    c.quadraticCurveTo(TP.x, TP.y - 17 - fh, TP.x + 20, TP.y - 14 - fh);
    c.stroke();
    sparkle(c, TP.x - 8 + Math.sin(t / 340) * 7, TP.y - 15 - fh, 3.4, 'rgba(255,255,255,0.8)'); // the waterline shimmers
  }
  pen(c, 'rgba(255,240,200,0.5)', 1.4);
  c.beginPath(); c.roundRect(TP.x - 22, TP.y - 56, 44, 42, 5); c.stroke();
  c.fillStyle = '#f5b81e';
  rayFan(c, TP.x, TP.y - 84, 11, 17, 0, 2.6, 8);
  c.fillStyle = rgrad(c, TP.x, TP.y - 84, 10.5, [[0, '#fff3b0'], [1, '#f5b81e']]);
  dot(c, TP.x, TP.y - 84, 10);
  c.save();
  c.shadowColor = 'rgba(60,35,10,0.7)';
  c.shadowBlur = 3;
  c.shadowOffsetY = 1;
  c.fillStyle = '#fff7dd';
  c.font = `900 13px ${DISP}`;
  c.fillText(`TANK ${Math.round(state.tank)}/${state.tankCap}`, TP.x - 27, TP.y + 26);
  c.restore();

  // The grade: gold at the ends, clear at noon, grey in rain.
  const warm = raining ? 0 : (1 - sunH) * 0.7 + 0.3;
  c.fillStyle = grad(c, 0, 0, 0, VIEW_H, [[0, `rgba(255,170,66,${0.11 * warm * dim})`], [0.6, `rgba(255,150,50,${0.05 * warm * dim})`], [1, raining ? 'rgba(50,70,110,0.13)' : 'rgba(120,60,120,0.05)']]);
  c.fillRect(camX, 0, W, VIEW_H);

  // SUNFALL: dusk falls; released water runs as glowing ribbons
  // down the terrace steps, bed by bed.
  if (view.sunfall) {
    c.fillStyle = grad(c, 0, 0, 0, VIEW_H, [[0, 'rgba(14,16,56,0.46)'], [0.55, 'rgba(36,24,84,0.34)'], [1, 'rgba(88,40,84,0.26)']]);
    c.fillRect(camX, 0, W, VIEW_H);
    const flows = view.sunfallFlows || [];
    c.font = `900 17px ${DISP}`;
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(16,20,44,0.9)';
    c.fillStyle = '#bfe6ff';
    for (let b = 0; b < BED_COUNT; b++) {
      const flow = flows[b] ? flows[b].flow : 0;
      if (flow <= 0) continue;
      const top = TTOP + b * TSTEP;
      sfRibbon(c, TP.x - 10, TP.y - 20, 1120, top + 40, 1080, top + 62, 7, 3);
      sfRibbon(c, 70, top + 92, 50, top + 112, 70, top + 128, 6, 2.6);
      c.strokeText(`+${flow} SUNFALL`, 84, top + 118);
      c.fillText(`+${flow} SUNFALL`, 84, top + 118);
    }
  }

  // The gardener, on the focused bed's path.
  const spot = gardenerSpot(state.focus.bed, state.focus.plot);
  view.gardener.x += (spot.x - view.gardener.x) * 0.2;
  view.gardener.y += (spot.y - view.gardener.y) * 0.2;
  if (view.gardener.x === 0) { view.gardener.x = spot.x; view.gardener.y = spot.y; }
  const pouring = view.wateringBed === state.focus.bed && t < view.wateringUntil;
  // The bend outranks the pour: a pick never plays as a watering.
  const pose = t < (view.bendUntil || 0) ? 'bend' : pouring ? 'pour' : (view.pose || 'idle');
  // The can's tilt eases in early in the pour; the stream was
  // solved from the full tilt it settles at.
  const pourAge = Number.isFinite(view.wateringUntil)
    ? Math.min(1, Math.max(0, (t - (view.wateringUntil - 900)) / 260)) : 1;
  const tilt = -0.08 - 0.47 * pourAge;
  const moving = Math.abs(spot.x - view.gardener.x) + Math.abs(spot.y - view.gardener.y) > 7;
  c.save();
  c.translate(view.gardener.x, view.gardener.y);
  c.scale(GARDENER_SCALE, GARDENER_SCALE);
  drawGardener(c, 0, 0, pose, t, tilt, moving);
  c.restore();

  // Particles: pour droplets, produce flying to the cart.
  for (const p of view.particles) {
    if (p.kind === 'fruit') fruitB(c, p.x, p.y, 4.6, p.color, true);
    else droplet(c, p.x, p.y, 3.1);
  }

  // The rival panel is screen furniture: counter-translate it home.
  c.save();
  c.translate(camX, 0);
  if (view.rival) { // the nemesis pinned on the cover's lower edge: portrait + standing
    const rv = view.rival;
    const ry = VIEW_H - 66;
    roundRect(c, W - 296, ry, 288, 58, 10, '#fdf3d8');
    pen(c, '#8a4a12', 2.5);
    c.beginPath(); c.roundRect(W - 296, ry, 288, 58, 10); c.stroke();
    dot(c, W - 262, ry + 34, 16, '#f2b98a'); // her face, under a red hat
    ellipse(c, W - 262, ry + 23, 21, 6, '#c94f38');
    ellipse(c, W - 262, ry + 19, 11, 6, '#d95f47');
    c.fillStyle = '#3d2c16';
    dot(c, W - 267, ry + 33, 1.7);
    dot(c, W - 257, ry + 33, 1.7);
    pen(c, '#3d2c16', 1.4);
    c.beginPath(); c.arc(W - 262, ry + 38, 5, 0.25, PI - 0.25); c.stroke();
    c.fillStyle = '#2e2418';
    c.font = `900 14px ${DISP}`;
    c.fillText(`${rv.name.toUpperCase()} — NEMESIS`, W - 236, ry + 26);
    c.font = '800 11px system-ui, sans-serif';
    c.fillStyle = '#7a4a12';
    c.fillText(`DAY ${rv.day} FAIR · ${rv.rank} OF 7 · ${rv.points} PTS`, W - 236, ry + 46);
  }
  c.restore();

  // Floaters: heavy type, thick ink outline, hard shadow — house
  // colours (gold reward, teal info, red danger).
  c.textAlign = 'center';
  for (const f of view.floaters) {
    const rise = f.age * 34;
    const alpha = Math.max(0, 1 - f.age / 1.6);
    c.save();
    c.font = `900 25px ${DISP}`;
    c.globalAlpha = alpha;
    c.shadowColor = 'rgba(24,18,8,0.5)';
    c.shadowOffsetY = 3;
    c.lineWidth = 7;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(26,22,16,0.92)';
    c.strokeText(f.text, f.x, f.y - rise);
    c.shadowColor = 'transparent';
    c.fillStyle = f.color;
    c.fillText(f.text, f.x, f.y - rise);
    c.restore();
  }
  c.textAlign = 'left';
  c.restore();
}
