// render.js — all canvas drawing, as layered vector illustration: the
// terraced hillside in late golden sun, structured crops, the well, the
// cart, the scarecrow, and the gardener as a proper vector character.
// Pure drawing: reads state + view, never changes the game.

import { CROP_BY_ID } from './crops.js';
import { BED_COUNT, BED_NAMES, PLOTS_PER_BED, stageAt } from './garden.js';

export const VIEW_W = 1160;
export const VIEW_H = 660;
const SKY_H = 84;
const TERRACE_TOP = 104;
const TERRACE_STEP = 126;

// Centre of a plot's soil mound. */
export function plotCenter(bed, plot) {
  return { x: 96 + plot * 122 + (bed % 2 ? 16 : 0), y: TERRACE_TOP + bed * TERRACE_STEP + 52 };
}
// Where the gardener stands to tend a plot: the path between plots. */
export function gardenerSpot(bed, plot) {
  const c = plotCenter(bed, plot);
  return { x: c.x + 64, y: TERRACE_TOP + bed * TERRACE_STEP + 108 };
}

// Gardener draw scale: ~2x the v1 figure — the main character. */
export const GARDENER_SCALE = 2.0;
/** The market cart's crate, where sale floaters rise from. */
export const CART_POS = { x: 1086, y: 150 };
/** The well, at the left of the top terrace. */
export const WELL_POS = { x: 56, y: 624 };
/** The sun tank, standing at the right end of the top terrace. */
export const TANK_POS = { x: 1100, y: 236 };

// Fresh view effects: floaters, particles, pose, SUNFALL glow. */
export function createView() {
  return {
    floaters: [], particles: [], wateringBed: -1, wateringUntil: 0, gardener: { x: 0, y: 0 },
    pose: 'idle', sunfall: false, sunfallFlows: null, rival: null,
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

/* ---------- colour + shape kit ---------- */

/** Scale a #rrggbb colour: f < 1 darkens toward black, f > 1 lightens toward white. */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255;
  if (f <= 1) { r *= f; g *= f; b *= f; } else {
    const t = Math.min(1, f - 1);
    r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Blend two #rrggbb colours, t of the way from a to b. */
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16); const pb = parseInt(b.slice(1), 16);
  const r = ((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t;
  const g = ((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t;
  const bl = (pa & 255) + ((pb & 255) - (pa & 255)) * t;
  return `rgb(${r | 0},${g | 0},${bl | 0})`;
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

const TAU = Math.PI * 2;

/** A plain filled circle (keeps the current fillStyle when no colour given). */
function dot(ctx, x, y, r, color) {
  if (color) ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

/** A linear gradient built from stop pairs [[offset, colour], ...]. */
function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** A radial gradient built from stop pairs [[offset, colour], ...]. */
function rgrad(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** A filled circle lit by a radial gradient centred slightly sunward. */
function puff(ctx, x, y, r, stops) {
  ctx.fillStyle = rgrad(ctx, x - r * 0.25, y - r * 0.3, r * 1.05, stops);
  dot(ctx, x, y, r);
}

/** A horizontal wood gradient (lit left, shaded right) for posts and stilts. */
function woodV(ctx, x, light = '#a9713a', dark = '#6e451c') {
  return grad(ctx, x, 0, x + 7, 0, [[0, light], [1, dark]]);
}

/** Set stroke colour + width in one call. */
function pen(ctx, color, w) { ctx.strokeStyle = color; ctx.lineWidth = w; }

/** A soft-edged cast shadow: a radial-gradient ellipse that fades to nothing. */
function castShadow(ctx, x, y, rx, ry, alpha) {
  ctx.fillStyle = rgrad(ctx, x, y, rx, [[0, `rgba(24,32,14,${alpha})`], [0.7, `rgba(24,32,14,${alpha * 0.45})`], [1, 'rgba(24,32,14,0)']]);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  dot(ctx, x, y, rx);
  ctx.restore();
}

// A veined leaf from the origin: gradient body, sun-side rim, veins. */
function leaf(ctx, x, y, ang, len, wid, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const g = grad(ctx, 0, 0, 0, -len, [[0, shade(color, 0.78)], [0.55, color], [1, shade(color, 1.3)]]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(wid, -len * 0.38, 0, -len);
  ctx.quadraticCurveTo(-wid, -len * 0.38, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  pen(ctx, shade(color, 1.5), 1.1);
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(wid * 0.9, -len * 0.38, 0, -len);
  ctx.stroke();
  pen(ctx, 'rgba(18,52,22,0.4)', 1);
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -len + 3);
  ctx.moveTo(0, -len * 0.45);
  ctx.lineTo(wid * 0.55, -len * 0.62);
  ctx.moveTo(0, -len * 0.45);
  ctx.lineTo(-wid * 0.55, -len * 0.62);
  ctx.stroke();
  ctx.restore();
}

// A lit fruit: gradient sphere, fleck, ripe-glow halo when asked. */
function fruitBall(ctx, x, y, r, color, glow = false) {
  if (glow) {
    const halo = ctx.createRadialGradient(x, y, 1, x, y, r * 2.1);
    halo.addColorStop(0, 'rgba(255,196,64,0.5)');
    halo.addColorStop(1, 'rgba(255,196,64,0)');
    ctx.fillStyle = halo;
    dot(ctx, x, y, r * 2.1);
  }
  puff(ctx, x, y, r, [[0, shade(color, 1.45)], [0.55, color], [1, shade(color, 0.72)]]);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  dot(ctx, x - r * 0.36, y - r * 0.4, r * 0.2);
  pen(ctx, shade(color, 1.35), 1);
  ctx.beginPath(); ctx.arc(x, y, r - 0.6, Math.PI * 1.05, Math.PI * 1.5); ctx.stroke();
}

// A tapered gradient stem to (bend, -h), with a lit edge. */
function stem(ctx, bend, h, w, color) {
  const g = grad(ctx, 0, 0, bend, -h, [[0, shade(color, 0.8)], [1, shade(color, 1.18)]]);
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.quadraticCurveTo(bend * 0.4 - w * 0.3, -h * 0.55, bend - w * 0.14, -h);
  ctx.lineTo(bend + w * 0.14, -h);
  ctx.quadraticCurveTo(bend * 0.4 + w * 0.3, -h * 0.55, w / 2, 0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  pen(ctx, shade(color, 1.45), 1);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 0.7, -1);
  ctx.quadraticCurveTo(bend * 0.4 - w * 0.3, -h * 0.55, bend - w * 0.14, -h + 1);
  ctx.stroke();
}

/** A four-point sparkle, for water glints and SUNFALL droplets. */
function sparkle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/** One water droplet: a teardrop path with a lit belly and a white fleck. */
function droplet(ctx, x, y, r) {
  const g = grad(ctx, x, y - r * 1.5, x, y + r, [[0, 'rgba(168,216,255,0.95)'], [1, 'rgba(46,116,214,0.95)']]);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.6);
  ctx.quadraticCurveTo(x + r * 0.95, y - r * 0.1, x + r * 0.72, y + r * 0.45);
  ctx.quadraticCurveTo(x + r * 0.4, y + r, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.4, y + r, x - r * 0.72, y + r * 0.45);
  ctx.quadraticCurveTo(x - r * 0.95, y - r * 0.1, x, y - r * 1.6);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  dot(ctx, x - r * 0.28, y + r * 0.1, r * 0.22);
}

/* ---------- the crops ---------- */

// One crop at one growth stage, local space at the mound's centre. */
function drawPlant(ctx, crop, stage, cx, soilY, wilted, t) {
  const leafCol = wilted ? mix(crop.leaf, '#8a7a3a', 0.55) : crop.leaf;
  const fruit = crop.fruit;
  const ripe = stage >= 4;
  ctx.save();
  ctx.translate(cx, soilY);
  castShadow(ctx, 0, 3, 20, 4.5, 0.3);
  // Ripe crops stand taller, so a ripe bed reads from across the frame.
  const scale = ripe ? 1.8 : 1.55;
  ctx.scale(scale, scale);
  if (stage === 0) { // Seed: three plump seeds resting in the soil.
    for (const dx of [-12, 0, 12]) {
      ellipse(ctx, dx, -2, 4.4, 3.4, rgrad(ctx, dx, -2, 5, [[0, '#fdf6dd'], [1, '#cbb98d']]));
      ctx.fillStyle = 'rgba(122,84,20,0.5)';
      dot(ctx, dx + 1.4, -2.6, 0.9);
    }
    ctx.restore();
    return;
  }
  const sway = Math.sin(t / 700 + cx) * (stage >= 2 ? 1.6 : 0.6);
  const droop = wilted ? 0.5 : 0; // wilted leaves tip toward the ground
  if (stage === 1) { // Sprout: a young stem and two first leaves.
    stem(ctx, sway, 20, 3.4, leafCol);
    leaf(ctx, sway * 0.8, -14, -0.95 + droop, 13, 5.5, leafCol);
    leaf(ctx, sway * 0.8, -14, 0.95 - droop, 13, 5.5, leafCol);
    ctx.restore();
    return;
  }
  switch (crop.shape) {
    case 'bulb': { // Leafy crown over a swelling root that shoulders out of the soil.
      const h = 26 + stage * 5;
      for (const [ang, len] of [[-0.85, 20], [-0.4, 25], [0, 27], [0.4, 25], [0.85, 20]]) {
        leaf(ctx, sway, -6, ang + droop * Math.sign(ang || 1), len + stage * 2, 6.5, leafCol);
      }
      if (stage >= 3) {
        fruitBall(ctx, sway, -3, 13 + stage * 2, fruit, ripe);
        ctx.strokeStyle = shade(fruit, 1.3); // a lit ring around the shoulder
        ctx.beginPath(); ctx.ellipse(sway, -8, 10 + stage * 1.6, 4.5, 0, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
      }
      break;
    }
    case 'rosette': { // Two rings of leaves, outer darker, inner lit; a heart at the centre.
      const r = 12 + stage * 6;
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * TAU + 0.3;
        leaf(ctx, Math.cos(a) * r * 0.45 + sway, -3 - Math.abs(Math.sin(a)) * 2, a + Math.PI / 2, r * 0.95, r * 0.34, shade(leafCol, 0.88));
      }
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU + 0.8;
        leaf(ctx, Math.cos(a) * r * 0.2 + sway, -6, a + Math.PI / 2, r * 0.62, r * 0.26, shade(leafCol, 1.12));
      }
      if (stage >= 3) fruitBall(ctx, sway, -10, 8 + stage * 2.2, fruit, ripe);
      break;
    }
    case 'vine': { // A climbing stem with a curling tendril and hanging fruit.
      const h = 26 + stage * 9;
      stem(ctx, sway, h, 3.6, leafCol);
      pen(ctx, shade(leafCol, 1.1), 1.6);
      ctx.beginPath(); // the tendril: a true spiral at the stem's top
      for (let a = 0; a < Math.PI * 3.4; a += 0.35) {
        const rr = 7 - a * 0.55;
        const px = 12 + sway + Math.cos(a) * rr;
        const py = -h + 2 + Math.sin(a) * rr;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      leaf(ctx, sway * 0.5, -h * 0.45, -1.15 + droop, 14 + stage, 6, leafCol);
      leaf(ctx, sway * 0.7, -h * 0.7, 1.05 - droop, 13 + stage, 5.6, leafCol);
      leaf(ctx, sway, -h + 2, -0.5, 11, 5, shade(leafCol, 1.1));
      if (stage >= 3) for (const [dx, dy] of [[-11, -h * 0.52], [3, -h * 0.66], [13, -h * 0.4]]) {
        fruitBall(ctx, dx + sway, dy, 5.6, fruit, ripe);
      }
      break;
    }
    case 'stalk': { // A tall ribbed stalk, leaf pairs climbing it, a lit capsule on top.
      const h = 38 + stage * 12;
      stem(ctx, sway * 1.4, h, 6.5, leafCol);
      pen(ctx, 'rgba(18,52,22,0.3)', 1); // ribs
      ctx.beginPath();
      for (const f of [0.3, 0.55, 0.8]) {
        ctx.moveTo(-2.2 + sway * 1.4 * f, -h * f);
        ctx.lineTo(2.2 + sway * 1.4 * f, -h * f);
      }
      ctx.stroke();
      for (const f of [0.35, 0.62]) {
        leaf(ctx, sway * 1.4 * f, -h * f, -1.25 + droop, 17, 6.5, leafCol);
        leaf(ctx, sway * 1.4 * f, -h * f, 1.25 - droop, 17, 6.5, leafCol);
      }
      if (stage >= 3) { // the capsule: a tapered, vertically lit pod
        const fx = sway * 1.6 + 7;
        const fy = -h + 4;
        const fh = 17 + stage * 2.4;
        const g = grad(ctx, fx - 7, fy, fx + 7, fy, [[0, shade(fruit, 1.4)], [0.5, fruit], [1, shade(fruit, 0.7)]]);
        if (ripe) { ctx.save(); ctx.shadowColor = 'rgba(255,196,64,0.8)'; ctx.shadowBlur = 13; }
        ctx.beginPath();
        ctx.moveTo(fx, fy - fh);
        ctx.quadraticCurveTo(fx + 7.5, fy - fh * 0.55, fx + 5.5, fy);
        ctx.quadraticCurveTo(fx, fy + 4, fx - 5.5, fy);
        ctx.quadraticCurveTo(fx - 7.5, fy - fh * 0.55, fx, fy - fh);
        ctx.fillStyle = g;
        ctx.fill();
        if (ripe) ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ellipse(ctx, fx - 2.6, fy - fh * 0.55, 1.5, fh * 0.3);
        ctx.fillStyle = 'rgba(90,50,10,0.35)'; // kernel rows
        for (let ky = fy - fh + 5; ky < fy - 2; ky += 4.4) { dot(ctx, fx + 1.5, ky, 1); }
      }
      break;
    }
    case 'bush': { // Leaf canopy in three lit layers, with berries.
      const r = 14 + stage * 6;
      ellipse(ctx, sway, -r * 0.62, r, r * 0.78, shade(leafCol, 0.72));
      for (const [dx, dy, s] of [[-r * 0.55, -r * 0.35, 0.62], [r * 0.5, -r * 0.42, 0.66], [0, -r * 0.8, 0.7]]) {
        puff(ctx, dx + sway, dy, r * s, [[0, shade(leafCol, 1.18)], [1, shade(leafCol, 0.85)]]);
      }
      leaf(ctx, -r * 0.4 + sway, -r * 0.95, -0.6, 12, 5, shade(leafCol, 1.15));
      leaf(ctx, r * 0.35 + sway, -r * 1.0, 0.5, 12, 5, shade(leafCol, 1.2));
      leaf(ctx, sway, -r * 1.12, 0, 11, 4.6, shade(leafCol, 1.25));
      if (stage >= 3) for (const [dx, dy] of [[-11, -r * 0.6], [3, -r * 0.95], [12, -r * 0.45], [-2, -r * 0.3], [8, -r * 0.78]]) {
        fruitBall(ctx, dx + sway, dy, 4.4, fruit, ripe);
      }
      break;
    }
    case 'flower': { // Three stems, each crowned with a petalled head.
      for (const dx of [-13, 0, 13]) {
        const topX = dx + sway * 1.5;
        const topY = -32 - stage * 7;
        stem(ctx, sway * 0.6, -topY - 4, 3.2, leafCol);
        leaf(ctx, dx * 0.7, -10, dx < 0 ? -1.1 : 1.1, 12, 5, leafCol);
        const fx = dx * 0.4 + topX * 0.6;
        const fy = topY;
        const petalCol = stage >= 4 ? fruit : (stage >= 3 ? mix(fruit, '#ffffff', 0.45) : '#d9e79b');
        const pr = stage >= 3 ? 7.6 : 5.4;
        if (ripe) { ctx.save(); ctx.shadowColor = 'rgba(255,196,64,0.75)'; ctx.shadowBlur = 12; }
        petalRing(ctx, fx, fy, pr, 7, petalCol, 0.55, 1, 0.42, dx); // petals around the heart
        if (ripe) ctx.restore();
        ctx.fillStyle = rgrad(ctx, fx, fy, 4.6, [[0, '#a06a28'], [1, '#6e4510']]);
        dot(ctx, fx, fy, 4.2);
        ctx.fillStyle = 'rgba(46,29,6,0.8)'; // seeds
        for (const [sx, sy] of [[-1.8, -1], [1.6, -0.6], [0, 1.8], [-0.6, 0.2]]) { dot(ctx, fx + sx, fy + sy, 0.75); }
      }
      break;
    }
    case 'gourd': { // A ground vine with broad leaves and one great ribbed gourd.
      pen(ctx, shade(leafCol, 0.95), 3);
      ctx.beginPath();
      ctx.moveTo(-26, -1);
      ctx.quadraticCurveTo(0, -13 - stage * 2, 27, -2);
      ctx.stroke();
      pen(ctx, shade(leafCol, 1.4), 1);
      ctx.beginPath();
      ctx.moveTo(-26, -2.4);
      ctx.quadraticCurveTo(0, -14 - stage * 2, 27, -3.4);
      ctx.stroke();
      leaf(ctx, -14, -6, -0.7 + droop, 14 + stage, 7, leafCol);
      leaf(ctx, 2, -10, 0.25, 15 + stage, 7.4, shade(leafCol, 1.08));
      leaf(ctx, 18, -5, 0.85 - droop, 12 + stage, 6, leafCol);
      if (stage >= 3) { // the gourd: two lobes, ribbed, lit from the sun side
        const gx = 9 + sway * 0.5;
        const gr = 12 + stage * 3.2;
        if (ripe) { ctx.save(); ctx.shadowColor = 'rgba(255,196,64,0.8)'; ctx.shadowBlur = 14; }
        const g = rgrad(ctx, gx, -gr * 0.35, gr * 1.25, [[0, shade(fruit, 1.42)], [0.55, fruit], [1, shade(fruit, 0.7)]]);
        ctx.beginPath();
        ctx.moveTo(gx, -gr * 1.28);
        ctx.quadraticCurveTo(gx + gr * 0.52, -gr * 1.2, gx + gr * 0.6, -gr * 0.72);
        ctx.quadraticCurveTo(gx + gr * 1.02, -gr * 0.3, gx + gr * 0.8, 0);
        ctx.quadraticCurveTo(gx, gr * 0.14, gx - gr * 0.8, 0);
        ctx.quadraticCurveTo(gx - gr * 1.02, -gr * 0.3, gx - gr * 0.6, -gr * 0.72);
        ctx.quadraticCurveTo(gx - gr * 0.52, -gr * 1.2, gx, -gr * 1.28);
        ctx.fillStyle = g;
        ctx.fill();
        if (ripe) ctx.restore();
        pen(ctx, shade(fruit, 0.78), 1.1); // ribs
        for (const f of [-0.45, 0, 0.45]) {
          ctx.beginPath();
          ctx.moveTo(gx + f * gr * 0.5, -gr * 1.18);
          ctx.quadraticCurveTo(gx + f * gr * 1.05, -gr * 0.5, gx + f * gr * 0.72, -1);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ellipse(ctx, gx - gr * 0.34, -gr * 0.72, 2, gr * 0.26);
      }
      break;
    }
    default:
      stem(ctx, sway, 28, 4, leafCol);
  }
  if (wilted) { // Drooping stress lines over a thirsty crop.
    pen(ctx, 'rgba(122,84,20,0.65)', 2);
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(dx, -28);
      ctx.quadraticCurveTo(dx + 5, -15, dx + 9, -6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---------- the gardener ---------- */

/** A ring of lit-leaf petals around (x, y): off/len/wid are fractions of r. */
function petalRing(ctx, x, y, r, n, col, off, len, wid, phase = 0) {
  for (let p = 0; p < n; p += 1) {
    const a = (p / n) * TAU + phase;
    leaf(ctx, x + Math.cos(a) * r * off, y + Math.sin(a) * r * off, a + Math.PI / 2, r * len, r * wid, col);
  }
}

// A sunflower: lit-leaf petals, seeded heart (hat pin, terrace ends). */
function sunflowerHead(ctx, x, y, r) {
  petalRing(ctx, x, y, r, 10, '#f6c945', 0.55, 0.95, 0.4);
  ctx.fillStyle = rgrad(ctx, x, y, r * 0.52, [[0, '#9a6c2a'], [1, '#5f3d10']]);
  dot(ctx, x, y, r * 0.5);
  ctx.fillStyle = 'rgba(40,24,4,0.85)';
  for (const [sx, sy] of [[-0.2, -0.12], [0.18, -0.05], [0, 0.2], [-0.05, -0.3]]) dot(ctx, x + sx * r, y + sy * r, r * 0.07);
}

// The watering can at the origin, mouth left: body, spout, pierced rose. */
function drawCan(ctx, tilt) {
  ctx.save();
  ctx.rotate(tilt);
  castShadow(ctx, 4, 15, 20, 3.6, 0.22);
  pen(ctx, '#2c5d8f', 3.4);
  ctx.beginPath(); ctx.arc(16, -2, 10, Math.PI * 0.9, Math.PI * 1.95); ctx.stroke();
  const g = grad(ctx, 0, -13, 0, 13, [[0, '#8fc0ee'], [0.45, '#4a8fd0'], [1, '#2c5d8f']]);
  roundRect(ctx, -8, -13, 30, 25, 5, g);
  ctx.fillStyle = 'rgba(23,52,86,0.55)';
  ctx.fillRect(-8, -4, 30, 2.6);
  ctx.fillRect(-8, 5, 30, 2.6);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(-3, -11, 3.4, 21);
  ellipse(ctx, 7, -13, 15, 3.6, '#a8cdf2');
  ellipse(ctx, 7, -13.6, 10, 2.2, '#5e97cc');
  ctx.save();
  ctx.translate(-8, 2);
  ctx.rotate(0.5);
  const sg = grad(ctx, 0, -3, 0, 3, [[0, '#7db3e8'], [1, '#2c5d8f']]);
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(-13, 1.6);
  ctx.lineTo(-13, 4.6);
  ctx.lineTo(0, 3.4);
  ctx.closePath();
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.translate(-14.5, 3.4);
  ctx.rotate(-0.5);
  ellipse(ctx, 0, 0, 5.6, 4, '#356da3');
  ctx.fillStyle = '#173a5c';
  for (const [hx, hy] of [[-2.6, -1], [0, -1.8], [2.6, -1], [-1.4, 1.2], [1.4, 1.2]]) dot(ctx, hx, hy, 0.8);
  ctx.restore();
  ctx.restore();
}

// A ribbon rosette: two petal rings, a gold heart, folded tails. */
function drawRosette(ctx, x, y, r) {
  petalRing(ctx, x, y, r, 10, '#d93a2b', 0.55, 0.95, 0.42);
  petalRing(ctx, x, y, r, 6, '#ef6a5a', 0.3, 0.55, 0.3, 0.4);
  fruitBall(ctx, x, y, r * 0.34, '#f2c14e', false);
  ctx.fillStyle = '#b02a1e';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * r * 0.5, y + r * 0.7);
    ctx.lineTo(x + s * r * 0.75, y + r * 1.7);
    ctx.lineTo(x + s * r * 0.18, y + r * 1.45);
    ctx.lineTo(x - s * r * 0.05, y + r * 0.8);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x - r * 0.52, y + r * 0.78, 2.4, r * 0.8);
}

/** A jointed arm: sleeved upper arm, skin forearm, round hand. */
function arm(ctx, sx, sy, ex, ey, hx, hy, shirtCol) {
  ctx.lineCap = 'round';
  pen(ctx, shirtCol, 8.6);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
  pen(ctx, '#f2b98a', 6.8);
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
  dot(ctx, hx, hy, 4.4, '#f2b98a');
  ctx.lineCap = 'butt';
}

// The gardener: jointed limbs, hat + sunflower pin, featured face,
// flowing scarf, the big can. Local space ~104 tall; caller scales ~2x.
// Poses: 'idle', 'pour', 'bend' (harvest), 'wave' (fair day). */
function drawGardener(ctx, x, y, pose, t) {
  const pouring = pose === 'pour';
  const bob = (pouring || pose === 'bend') ? 0 : Math.sin(t / 320) * 1.4;
  const top = y - 104 + bob;
  castShadow(ctx, x, y + 2, 34, 6, 0.32);
  for (const s of [-1, 1]) { // legs: tapered trousers into shaded boots
    const lx = x + s * 8;
    const pg = grad(ctx, lx - 6, 0, lx + 6, 0, [[0, '#68788c'], [1, '#46536a']]);
    ctx.beginPath();
    ctx.moveTo(lx - 6.5, y - 38);
    ctx.lineTo(lx + 6.5, y - 38);
    ctx.lineTo(lx + 5.2, y - 8);
    ctx.lineTo(lx - 5.2, y - 8);
    ctx.closePath();
    ctx.fillStyle = pg;
    ctx.fill();
    const bg = grad(ctx, lx, y - 10, lx, y, [[0, '#6e4f30'], [1, '#43301d']]);
    roundRect(ctx, lx - 6.4, y - 9, 14.5, 8.6, 3, bg);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(lx - 5, y - 8.4, 8, 1.8);
  }
  if (pose === 'bend' || pose === 'wave') { // the can rests on the ground beside him
    ctx.save();
    ctx.translate(x + 48, y - 13);
    drawCan(ctx, 0);
    ctx.restore();
  }
  ctx.save();
  if (pose === 'bend') { // pitch the upper body forward around the hips
    ctx.translate(x, y - 36);
    ctx.rotate(0.48);
    ctx.translate(-x, -(y - 36));
  }
  // Torso: rounded-shoulder shirt, belted, buttoned.
  const tg = grad(ctx, x - 19, 0, x + 19, 0, [[0, '#d96f3a'], [0.6, '#c65a2e'], [1, '#9c4520']]);
  ctx.beginPath();
  ctx.moveTo(x - 19, top + 66);
  ctx.lineTo(x - 19, top + 36);
  ctx.quadraticCurveTo(x - 18, top + 26, x - 8, top + 25);
  ctx.lineTo(x + 8, top + 25);
  ctx.quadraticCurveTo(x + 18, top + 26, x + 19, top + 36);
  ctx.lineTo(x + 19, top + 66);
  ctx.closePath();
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.fillStyle = 'rgba(70,30,8,0.85)';
  ctx.fillRect(x - 19, top + 58, 38, 8);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(x - 3.4, top + 59.6, 6.8, 4.8);
  ctx.fillStyle = 'rgba(70,30,8,0.7)';
  dot(ctx, x, top + 40, 1.7);
  dot(ctx, x, top + 49, 1.7);
  arm(ctx, x - 15, top + 34, x - 21, top + 48, x - 18, pose === 'bend' ? top + 66 : top + 62, '#b3501f'); // far arm
  if (pose === 'wave') {
    arm(ctx, x + 15, top + 34, x + 27, top + 16, x + 31 + Math.sin(t / 180) * 5, top - 2, '#c65a2e');
  } else if (pose === 'bend') {
    arm(ctx, x + 15, top + 34, x + 26, top + 50, x + 31, top + 66, '#c65a2e');
  } else if (pouring) {
    arm(ctx, x + 15, top + 34, x + 27, top + 44, x + 34, top + 52, '#c65a2e');
  } else {
    arm(ctx, x + 15, top + 34, x + 25, top + 46, x + 33, top + 48, '#c65a2e');
  }
  if (pose === 'bend') { // the picked crop in his hand
    fruitBall(ctx, x + 34, top + 71, 6.8, '#f6c945', true);
    leaf(ctx, x + 31, top + 65, -0.7, 8, 3.6, '#3f9e4d');
    leaf(ctx, x + 36, top + 65, 0.6, 7, 3.2, '#57b25e');
  }
  // The scarf: throat knot, tail flowing behind, sun-yellow.
  const sg2 = grad(ctx, x - 22, top + 20, x + 6, top + 34, [[0, '#ffd968'], [1, '#eda71f']]);
  ctx.beginPath();
  ctx.moveTo(x - 6, top + 23);
  ctx.quadraticCurveTo(x - 20 - Math.sin(t / 300) * 2, top + 28, x - 24, top + 40);
  ctx.quadraticCurveTo(x - 15, top + 40, x - 9, top + 31);
  ctx.closePath();
  ctx.fillStyle = sg2;
  ctx.fill();
  roundRect(ctx, x - 14, top + 21, 28, 7.5, 3.5, '#f2c14e');
  ctx.fillStyle = 'rgba(160,100,10,0.5)';
  ctx.fillRect(x - 14, top + 26.4, 28, 1.6);
  if (pose === 'wave') drawRosette(ctx, x - 2, top + 44, 7.5);
  // Head: lit face, ears, side hair, simple true features.
  ctx.fillStyle = '#e8a878';
  ctx.fillRect(x - 4.5, top + 20, 9, 7);
  ellipse(ctx, x - 13.4, top + 14, 3.2, 4.4, '#f2b98a');
  ellipse(ctx, x + 13.4, top + 14, 3.2, 4.4, '#f2b98a');
  puff(ctx, x, top + 14, 13, [[0, '#fbd9ae'], [0.7, '#f2b98a'], [1, '#e09a5f']]);
  ctx.fillStyle = '#7a4a26';
  dot(ctx, x - 12.2, top + 7, 3.6);
  dot(ctx, x + 12.2, top + 7, 3.6);
  for (const s of [-1, 1]) { // eyes: white, iris, catchlight; brows above
    ellipse(ctx, x + s * 5, top + 12.4, 2.7, 3.1, '#ffffff');
    dot(ctx, x + s * 5, top + 12.8, 1.65, '#2e2418');
    dot(ctx, x + s * 5 - 0.6, top + 12, 0.6, '#ffffff');
    pen(ctx, '#7a4a26', 1.5);
    ctx.beginPath();
    ctx.moveTo(x + s * 7.6, top + 7.6);
    ctx.quadraticCurveTo(x + s * 5, top + 6.2, x + s * 2.4, top + 7.6);
    ctx.stroke();
    ellipse(ctx, x + s * 9.4, top + 17.5, 3, 1.9, 'rgba(232,110,80,0.4)');
  }
  pen(ctx, '#c97e46', 1.4);
  ctx.beginPath(); ctx.moveTo(x + 0.8, top + 13.5); ctx.quadraticCurveTo(x + 2.2, top + 16.5, x + 0.4, top + 17.6); ctx.stroke();
  pen(ctx, '#8a4a22', 1.7);
  ctx.beginPath(); ctx.arc(x, top + 15.5, 5.2, 0.35, Math.PI - 0.35); ctx.stroke();
  // The straw hat: domed crown with a band, over a wide lit brim.
  const hg = rgrad(ctx, x, top + 2, 26, [[0, '#f7dc7d'], [0.75, '#eec95c'], [1, '#d9ab34']]);
  ellipse(ctx, x, top + 4, 24.5, 7.4, '#c99b2a');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.ellipse(x, top + 2.6, 24.5, 7.4, 0, Math.PI, TAU); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 12.5, top + 2);
  ctx.quadraticCurveTo(x - 12, top - 9, x, top - 9.5);
  ctx.quadraticCurveTo(x + 12, top - 9, x + 12.5, top + 2);
  ctx.closePath();
  const cg2 = grad(ctx, x - 12, 0, x + 12, 0, [[0, '#f4d269'], [1, '#dfae35']]);
  ctx.fillStyle = cg2;
  ctx.fill();
  ctx.fillStyle = '#8a4a22';
  ctx.fillRect(x - 12.6, top - 0.5, 25.2, 3.4);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(x - 12.6, top + 0.7, 25.2, 1);
  sunflowerHead(ctx, x + 18.5, top - 3.5, 5.2);
  ctx.restore();
  if (pouring || pose === 'idle') {
    ctx.save();
    ctx.translate(x + 42, top + (pouring ? 58 : 52));
    drawCan(ctx, pouring ? -0.55 : -0.08);
    ctx.restore();
  }
}


/* ---------- the scene ---------- */

/** A cloud: overlapping lit circles over a shaded belly. `dark` = storm slate. */
function cloudCluster(ctx, x, y, s, dark = false) {
  ellipse(ctx, x, y + 5 * s, 40 * s, 12 * s, dark ? '#5d6a80' : '#d9e6f2');
  for (const [dx, dy, r] of [[-26, 2, 15], [-8, -6, 20], [14, -8, 22], [32, 0, 16], [4, 3, 19]]) {
    puff(ctx, x + dx * s, y + dy * s, r * s, [[0, dark ? '#93a5bb' : '#ffffff'], [1, dark ? '#77879c' : '#ffffff']]);
  }
  if (!dark) ellipse(ctx, x + 6 * s, y + 8 * s, 30 * s, 7 * s, 'rgba(240,190,120,0.35)'); // sunset underlight
}

/** A glowing SUNFALL ribbon along a quadratic route: a tapered filled path
 *  with a bright core and droplet sparkles along its length. */
function sunfallRibbon(ctx, x0, y0, cx, cy, x1, y1, w0, w1) {
  const pts = [];
  for (let i = 0; i <= 12; i += 1) {
    const u = i / 12;
    pts.push({
      x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1,
      y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1,
      w: (w0 + (w1 - w0) * u) / 2,
    });
  }
  ctx.save();
  ctx.shadowColor = 'rgba(90,180,255,0.9)';
  ctx.shadowBlur = 14;
  const g = grad(ctx, 0, y0, 0, y1, [[0, 'rgba(170,226,255,0.9)'], [1, 'rgba(64,138,255,0.6)']]);
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x - p.w, p.y); else ctx.lineTo(p.x - p.w, p.y); });
  for (let i = pts.length - 1; i >= 0; i -= 1) ctx.lineTo(pts[i].x + pts[i].w, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  pen(ctx, 'rgba(255,255,255,0.85)', 1.8);
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.stroke();
  for (const u of [0.3, 0.55, 0.8]) {
    const p = pts[Math.round(u * 12)];
    sparkle(ctx, p.x + 7, p.y - 3, 4.6, 'rgba(220,244,255,0.95)');
    droplet(ctx, p.x - 8, p.y + 5, 2.6);
  }
  ctx.restore();
}

/** The whole garden frame. `now` is milliseconds, for sway and floater ageing. */
export function drawGarden(ctx, state, view, now) {
  const t = now || 0;
  const W = VIEW_W;
  const CP = CART_POS; const WP = WELL_POS; const TP = TANK_POS; // short hands for the three props
  const weatherKey = state.calendar[state.day - 1];
  const stormy = weatherKey === 'STORM';
  const raining = weatherKey === 'RAIN' || stormy;
  // Sky: late golden gradient, blue melting to honey.
  const sky = grad(ctx, 0, 0, 0, SKY_H + 40, [[0, '#6fb6ec'], [0.55, '#a8d4f2'], [0.85, '#f6d9a0'], [1, '#ffe9bb']]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, SKY_H + 30);
  // The low sun: halo, tapered rays, lit disc — veiled in storms.
  ctx.fillStyle = rgrad(ctx, 84, 44, 92, [[0, stormy ? 'rgba(255,214,90,0.5)' : 'rgba(255,220,110,0.85)'], [1, 'rgba(255,220,110,0)']]);
  ctx.fillRect(0, 0, 190, 140);
  ctx.fillStyle = stormy ? 'rgba(255,205,80,0.35)' : 'rgba(255,205,80,0.55)';
  ctx.beginPath();
  for (let r = 0; r < 12; r += 1) {
    const a = (r / 12) * TAU + Math.sin(t / 4000) * 0.03;
    const c = Math.cos(a); const s = Math.sin(a);
    const len = 52 + (r % 2) * 9;
    ctx.moveTo(84 + 30 * c + 3.4 * s, 44 + 30 * s - 3.4 * c);
    ctx.lineTo(84 + len * c, 44 + len * s);
    ctx.lineTo(84 + 30 * c - 3.4 * s, 44 + 30 * s + 3.4 * c);
    ctx.closePath();
  }
  ctx.fill();
  ctx.fillStyle = rgrad(ctx, 84, 44, 27, [[0, '#fff3b0'], [0.7, '#ffd83d'], [1, '#f5b81e']]);
  dot(ctx, 84, 44, 25);
  // Clouds: fair clusters drift; a storm stacks a dark layered front.
  if (stormy) {
    for (const [cx, cy, s] of [[120, 16, 1.5], [330, 6, 1.8], [580, 14, 1.6], [830, 4, 1.9], [1060, 16, 1.5]]) cloudCluster(ctx, cx, cy, s, true);
  } else {
    for (const [cx, cy, s] of [[330, 34, 1], [760, 26, 1.3], [1020, 44, 0.8]]) cloudCluster(ctx, cx + Math.sin(t / 9000 + cx) * 6, cy, s, false);
  }
  if (raining) { // two depths of angled streaks, splash rings on the soil
    for (const [n, alpha, len] of [[46, 0.5, 13], [26, 0.3, 19]]) {
      pen(ctx, `rgba(70,110,180,${alpha})`, 1.8);
      ctx.beginPath();
      for (let i = 0; i < n; i += 1) {
        const x = ((i * 67 + Math.floor(t / 9)) % W);
        const y = ((i * 41 + Math.floor(t / 5)) % 320);
        ctx.moveTo(x, y); ctx.lineTo(x - 4, y + len);
      }
      ctx.stroke();
    }
    pen(ctx, 'rgba(255,255,255,0.4)', 1.2);
    for (let i = 0; i < 14; i += 1) {
      ctx.beginPath();
      ctx.ellipse(50 + (i * 173) % 950, TERRACE_TOP + (i % 4) * TERRACE_STEP + 68, 5 + (i % 3) * 2.2, 1.8, 0, 0, TAU);
      ctx.stroke();
    }
  }
  if (weatherKey === 'CROWS') { // crows: filled bodies with flapping wing strokes
    ctx.fillStyle = '#2b2b33';
    for (const [bx, by] of [[420, 30], [470, 44], [900, 28]]) {
      const flap = Math.sin(t / 160 + bx) * 3.4;
      const drift = Math.sin(t / 500 + bx) * 8;
      ctx.beginPath();
      ctx.ellipse(bx + drift, by, 11, 4.5, 0, 0, TAU);
      ctx.fill();
      pen(ctx, '#2b2b33', 2.6);
      ctx.beginPath();
      ctx.moveTo(bx + drift - 3, by - 2); ctx.quadraticCurveTo(bx + drift - 12, by - 7 - flap, bx + drift - 17, by - 1);
      ctx.moveTo(bx + drift + 3, by - 2); ctx.quadraticCurveTo(bx + drift + 12, by - 7 - flap, bx + drift + 17, by - 1);
      ctx.stroke();
    }
  }
  // Distant hills, tree blobs, tall sunflowers at the terrace ends.
  const ridge = (stops, quads, yBase) => {
    ctx.fillStyle = grad(ctx, 0, 60, 0, 120, stops);
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (const [cx, cy, x, y] of quads) ctx.quadraticCurveTo(cx, cy, x, y);
    ctx.lineTo(W, yBase);
    ctx.closePath();
    ctx.fill();
  };
  ridge([[0, '#b9d69c'], [1, '#9cc184']], [[240, 66, 520, 92], [820, 116, W, 78]], 118);
  ridge([[0, '#8fbc72'], [1, '#6f9f52']], [[360, 88, 700, 108], [950, 122, W, 100]], 120);
  // Terraces: cast shadow, gradient grass, and one edged soil cell per plot.
  for (let b = 0; b < BED_COUNT; b += 1) {
    const top = TERRACE_TOP + b * TERRACE_STEP;
    const bed = state.beds[b];
    roundRect(ctx, 12, top + 12, W - 20, 112, 14, 'rgba(30,50,20,0.28)');
    roundRect(ctx, 8, top, W - 16, 118, 14, grad(ctx, 0, top, 0, top + 118, [[0, b % 2 ? '#8ac465' : '#95cd6c'], [0.75, b % 2 ? '#74b354' : '#7db85a'], [1, b % 2 ? '#5d9440' : '#679e46']]));
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const c = plotCenter(b, p);
      const cell = bed.plots[p];
      // The plot's own cell: edged soil, paler when the bed runs dry.
      roundRect(ctx, c.x - 57, top + 26, 114, 56, 8, grad(ctx, 0, top + 26, 0, top + 82, bed.moisture < 30 ? [[0, '#c09a68'], [1, '#96703f']] : [[0, '#a87c48'], [1, '#7a5230']]));
      pen(ctx, 'rgba(60,36,14,0.6)', 2);
      ctx.beginPath(); ctx.roundRect(c.x - 57, top + 26, 114, 56, 8); ctx.stroke();
      pen(ctx, 'rgba(66,38,14,0.4)', 1.4); // raked ring in the soil
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 13, 40, 10, 0, 0, TAU); ctx.stroke();
      const st = cell ? stageAt(state, b, p) : 0;
      if (cell) drawPlant(ctx, CROP_BY_ID[cell.cropId], st, c.x, c.y + 12, cell.dryDays >= 2, t);
      if (state.focus.bed === b && state.focus.plot === p) { // the focus ring, glowing
        ctx.save();
        ctx.shadowColor = 'rgba(255,240,150,0.9)';
        ctx.shadowBlur = 9;
        pen(ctx, '#fff7ae', 3);
        ctx.beginPath(); ctx.ellipse(c.x, c.y + 14, 56, 17, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (st >= 3) { // stage chip pinned on the cell's rim — real state, small caps
        const label = st >= 4 ? 'RIPE' : 'BUDDING';
        const w = label.length * 5.8 + 12;
        roundRect(ctx, c.x - w / 2, top + 20, w, 14, 5, st >= 4 ? '#f6c945' : '#e4efc8');
        ctx.fillStyle = '#4a3410';
        ctx.font = '800 9.5px system-ui, sans-serif';
        ctx.fillText(label, c.x - w / 2 + 6, top + 30.5);
      }
    }
    ctx.fillStyle = grad(ctx, 0, top + 70, 0, top + 84, [[0, '#b0824c'], [1, '#7c4f24']]); // the front plank
    ctx.fillRect(28, top + 70, W - 186, 14);
    pen(ctx, 'rgba(70,40,12,0.5)', 1.1);
    ctx.beginPath();
    ctx.moveTo(34, top + 76); ctx.quadraticCurveTo(500, top + 73, W - 164, top + 76);
    ctx.moveTo(34, top + 80.5); ctx.quadraticCurveTo(500, top + 83, W - 164, top + 80.5);
    ctx.stroke();
    for (const px of [30, W - 166]) { // corner posts + nails
      ctx.fillStyle = woodV(ctx, px);
      ctx.fillRect(px, top + 24, 11, 62);
      ctx.fillStyle = '#3d2c16';
      dot(ctx, px + 5.5, top + 34, 1.7);
      dot(ctx, px + 5.5, top + 76, 1.7);
    }
    // Bed name + moisture bar, after the plants so no crop hides them.
    ctx.save();
    ctx.shadowColor = 'rgba(18,40,14,0.65)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(`BED ${b + 1} · ${BED_NAMES[b].toUpperCase()}`, 40, top + 20);
    ctx.restore();
    roundRect(ctx, 250, top + 10, 110, 9, 4, 'rgba(0,0,0,0.3)');
    roundRect(ctx, 250, top + 10, Math.max(6, bed.moisture * 1.1), 9, 4, grad(ctx, 250, 0, 360, 0, bed.moisture < 15 ? [[0, '#e8704a'], [1, '#c23c1e']] : [[0, '#63b6ec'], [1, '#2f74c4']]));
    pen(ctx, 'rgba(255,255,255,0.55)', 1);
    ctx.beginPath(); ctx.roundRect(250, top + 10, 110, 9, 4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(`${Math.round(bed.moisture)}%`, 366, top + 20);
    if (bed.sprinkler) { // sprinkler at the bed's right end, droplets glinting
      ctx.fillStyle = woodV(ctx, W - 176, '#7db3e8', '#2c5d8f');
      ctx.fillRect(W - 176, top + 58, 8, 16);
      pen(ctx, 'rgba(90,160,230,0.75)', 2);
      for (const a of [0.6, 1.1]) {
        ctx.beginPath();
        ctx.arc(W - 172, top + 58, 16 + a * 8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      sparkle(ctx, W - 196, top + 40, 4, 'rgba(220,244,255,0.9)');
    }
    if (state.scarecrowBed === b) { // the scarecrow: stitched, patched, straw-tufted
      const sx = 66;
      const sy = top + 76;
      castShadow(ctx, sx, sy + 2, 15, 3.4, 0.3);
      ctx.fillStyle = woodV(ctx, sx - 3);
      ctx.fillRect(sx - 2.6, sy - 52, 5.2, 52);
      ctx.fillRect(sx - 19, sy - 42, 38, 5);
      const sg4 = grad(ctx, sx - 11, 0, sx + 11, 0, [[0, '#c46a52'], [1, '#9c4520']]);
      roundRect(ctx, sx - 11, sy - 52, 22, 27, 5, sg4);
      ctx.fillStyle = '#7a9cc4';
      ctx.fillRect(sx + 1, sy - 40, 8, 8);
      pen(ctx, 'rgba(40,24,8,0.6)', 0.9);
      ctx.strokeRect(sx + 1, sy - 40, 8, 8);
      ctx.fillStyle = rgrad(ctx, sx, sy - 60, 10, [[0, '#e8cd94'], [1, '#c2a061']]);
      dot(ctx, sx, sy - 60, 9);
      ctx.fillStyle = '#3d2c16';
      dot(ctx, sx - 3.2, sy - 62, 1.3);
      dot(ctx, sx + 3.2, sy - 62, 1.3);
      pen(ctx, '#3d2c16', 1.1);
      ctx.beginPath(); ctx.arc(sx, sy - 58.5, 3.6, 0.3, Math.PI - 0.3); ctx.stroke();
      ctx.beginPath();
      for (let st2 = -2; st2 <= 2; st2 += 2) { ctx.moveTo(sx + st2, sy - 56.4); ctx.lineTo(sx + st2, sy - 55.2); }
      ctx.stroke();
      ellipse(ctx, sx, sy - 66.5, 15.5, 4.6, '#d9ab34');
      ellipse(ctx, sx, sy - 68, 8, 4.6, '#eec95c');
      ctx.fillStyle = '#8a4a22';
      ctx.fillRect(sx - 8.2, sy - 67.4, 16.4, 2.4);
    }
  }

  // The well: stone ring, grained posts, slab roof, rope, bucket.
  castShadow(ctx, WP.x, WP.y + 4, 34, 6, 0.3);
  for (const s of [-1, 1]) {
    ctx.fillStyle = woodV(ctx, WP.x + s * 22 - 3);
    ctx.fillRect(WP.x + s * 22 - 3, WP.y - 42, 6.4, 38);
    const rg = grad(ctx, WP.x, WP.y - 62, WP.x + s * 30, WP.y - 36, [[0, s < 0 ? '#c46a52' : '#a34a2e'], [1, s < 0 ? '#a34a2e' : '#7e3a20']]);
    ctx.beginPath();
    ctx.moveTo(WP.x + s * 36, WP.y - 38);
    ctx.lineTo(WP.x, WP.y - 61);
    ctx.lineTo(WP.x, WP.y - 55);
    ctx.lineTo(WP.x + s * 36, WP.y - 33);
    ctx.closePath();
    ctx.fillStyle = rg;
    ctx.fill();
  }
  pen(ctx, '#4a3418', 1.8);
  ctx.beginPath(); ctx.moveTo(WP.x, WP.y - 50); ctx.lineTo(WP.x, WP.y - 26); ctx.stroke();
  const bk = grad(ctx, WP.x - 7, 0, WP.x + 7, 0, [[0, '#8fc0ee'], [1, '#2c5d8f']]);
  ctx.beginPath();
  ctx.moveTo(WP.x - 7, WP.y - 26);
  ctx.lineTo(WP.x + 7, WP.y - 26);
  ctx.lineTo(WP.x + 5.4, WP.y - 15);
  ctx.lineTo(WP.x - 5.4, WP.y - 15);
  ctx.closePath();
  ctx.fillStyle = bk;
  ctx.fill();
  for (let sx = -24; sx <= 24; sx += 12) {
    ellipse(ctx, WP.x + sx, WP.y - 4, 11, 8, rgrad(ctx, WP.x + sx, WP.y - 4, 11, [[0, '#c9d2dd'], [1, '#7c8798']]));
  }
  ellipse(ctx, WP.x, WP.y - 5, 18, 6.4, rgrad(ctx, WP.x, WP.y - 5, 19, [[0, '#7cc0f2'], [1, '#2f74c4']]));
  sparkle(ctx, WP.x - 6, WP.y - 7, 3.6, 'rgba(255,255,255,0.95)');

  // The market cart: scalloped awning, spoked wheels, crate, pantry jars.
  castShadow(ctx, CP.x, CP.y + 12, 58, 7, 0.3);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(CP.x - 54, CP.y - 68, 108, 15, 6); ctx.clip();
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 ? '#c0392b' : '#fdf3d8';
    ctx.fillRect(CP.x - 54 + i * 13.5, CP.y - 68, 13.5, 15);
  }
  ctx.fillStyle = grad(ctx, 0, CP.y - 68, 0, CP.y - 53, [[0, 'rgba(255,255,255,0.25)'], [1, 'rgba(90,20,10,0.28)']]);
  ctx.fillRect(CP.x - 54, CP.y - 68, 108, 15);
  ctx.restore();
  ctx.fillStyle = '#8e2f23';
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) { ctx.moveTo(CP.x - 40.3 + i * 13.5, CP.y - 53); ctx.arc(CP.x - 47 + i * 13.5, CP.y - 53, 6.7, 0, Math.PI); }
  ctx.fill();
  roundRect(ctx, CP.x - 44, CP.y - 54, 88, 52, 6, grad(ctx, 0, CP.y - 54, 0, CP.y, [[0, '#bb8547'], [1, '#8a5a2b']]));
  pen(ctx, 'rgba(70,40,12,0.55)', 1.2);
  ctx.beginPath();
  for (const ly of [-38, -22]) { ctx.moveTo(CP.x - 42, CP.y + ly); ctx.lineTo(CP.x + 42, CP.y + ly); }
  ctx.moveTo(CP.x - 38, CP.y - 30);
  ctx.quadraticCurveTo(CP.x, CP.y - 33, CP.x + 38, CP.y - 30);
  ctx.stroke();
  for (const s of [-1, 1]) { // wheels: rim, spokes, hub
    const wx = CP.x + s * 28;
    const wy = CP.y + 3;
    dot(ctx, wx, wy, 11.5, '#5d3d1e');
    pen(ctx, '#c9a15e', 2);
    ctx.beginPath();
    for (let sp = 0; sp < 4; sp += 1) {
      const a = (sp / 4) * Math.PI;
      ctx.moveTo(wx - Math.cos(a) * 9, wy - Math.sin(a) * 9);
      ctx.lineTo(wx + Math.cos(a) * 9, wy + Math.sin(a) * 9);
    }
    ctx.stroke();
    dot(ctx, wx, wy, 4, '#8a5a2b');
  }
  ctx.fillStyle = '#6e451c';
  ctx.fillRect(CP.x - 21, CP.y - 45, 42, 19);
  ctx.fillStyle = '#a9713a';
  for (const ly of [-43, -37, -31]) ctx.fillRect(CP.x - 21, CP.y + ly, 42, 3.6);
  fruitBall(ctx, CP.x - 11, CP.y - 47, 7, '#e5484d', false);
  fruitBall(ctx, CP.x + 2, CP.y - 49, 7.6, '#f6c945', false);
  fruitBall(ctx, CP.x + 14, CP.y - 46, 6.6, '#8e44ad', false);
  ctx.fillStyle = '#7c4f24'; // the side shelf and its two drawn pantry jars
  ctx.fillRect(CP.x - 76, CP.y - 30, 34, 4);
  for (const [jx, contents] of [[CP.x - 68, '#d94f30'], [CP.x - 54, '#f2b134']]) {
    const jg = grad(ctx, jx - 6, 0, jx + 6, 0, [[0, 'rgba(220,240,255,0.95)'], [0.5, 'rgba(170,205,235,0.75)'], [1, 'rgba(120,160,200,0.9)']]);
    roundRect(ctx, jx - 6.5, CP.y - 46, 13, 16, 3, jg);
    roundRect(ctx, jx - 5, CP.y - 38, 10, 7, 2, contents);
    ctx.fillStyle = '#8a4a22';
    ctx.fillRect(jx - 7, CP.y - 48.5, 14, 3.4);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(jx - 4.4, CP.y - 44, 2.2, 11);
  }

  // The sun tank on stilts: staved barrel, live water window, sun emblem.
  castShadow(ctx, TP.x, TP.y + 12, 36, 5, 0.3);
  for (const s of [-1, 1]) {
    ctx.fillStyle = woodV(ctx, TP.x + s * 20 - 3);
    ctx.fillRect(TP.x + s * 20 - 3.4, TP.y - 6, 6.8, 17);
  }
  roundRect(ctx, TP.x - 29, TP.y - 72, 58, 66, 9, grad(ctx, TP.x - 29, 0, TP.x + 29, 0, [[0, '#a9713a'], [0.5, '#8a5a33'], [1, '#654321']]));
  pen(ctx, 'rgba(60,35,12,0.5)', 1.2);
  ctx.beginPath();
  for (const fx of [-17, -6, 6, 17]) {
    ctx.moveTo(TP.x + fx, TP.y - 70);
    ctx.lineTo(TP.x + fx, TP.y - 8);
  }
  ctx.stroke();
  for (const by of [-64, -14]) { // iron bands with a top light-line
    ctx.fillStyle = '#3d4450';
    ctx.fillRect(TP.x - 29, TP.y + by, 58, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(TP.x - 29, TP.y + by, 58, 1.4);
  }
  const tankFill = Math.max(0, Math.min(1, state.tank / state.tankCap));
  roundRect(ctx, TP.x - 22, TP.y - 56, 44, 42, 5, '#402a12');
  if (tankFill > 0) {
    const fh = Math.max(4, 42 * tankFill);
    ctx.fillStyle = grad(ctx, 0, TP.y - 14 - fh, 0, TP.y - 14, [[0, '#7cc0f2'], [1, '#2f74c4']]);
    ctx.beginPath(); ctx.roundRect(TP.x - 22, TP.y - 14 - fh, 44, fh, 5); ctx.fill();
    pen(ctx, 'rgba(255,255,255,0.75)', 1.4);
    ctx.beginPath();
    ctx.moveTo(TP.x - 20, TP.y - 14 - fh);
    ctx.quadraticCurveTo(TP.x, TP.y - 17 - fh, TP.x + 20, TP.y - 14 - fh);
    ctx.stroke();
  }
  pen(ctx, 'rgba(255,240,200,0.5)', 1.4);
  ctx.beginPath(); ctx.roundRect(TP.x - 22, TP.y - 56, 44, 42, 5); ctx.stroke();
  ctx.fillStyle = '#f5b81e';
  ctx.beginPath();
  for (let r = 0; r < 8; r += 1) {
    const a = (r / 8) * TAU;
    const c = Math.cos(a); const s = Math.sin(a);
    const ex = TP.x; const ey = TP.y - 84;
    ctx.moveTo(ex + 11 * c + 2.6 * s, ey + 11 * s - 2.6 * c);
    ctx.lineTo(ex + 17 * c, ey + 17 * s);
    ctx.lineTo(ex + 11 * c - 2.6 * s, ey + 11 * s + 2.6 * c);
    ctx.closePath();
  }
  ctx.fill();
  ctx.fillStyle = rgrad(ctx, TP.x, TP.y - 84, 10.5, [[0, '#fff3b0'], [1, '#f5b81e']]);
  dot(ctx, TP.x, TP.y - 84, 10);
  ctx.save();
  ctx.shadowColor = 'rgba(60,35,10,0.7)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#fff7dd';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(`TANK ${Math.round(state.tank)}/${state.tankCap}`, TP.x - 27, TP.y + 26);
  ctx.restore();

  // The golden-hour grade over all.
  ctx.fillStyle = grad(ctx, 0, 0, 0, VIEW_H, [[0, 'rgba(255,170,66,0.10)'], [0.6, 'rgba(255,150,50,0.05)'], [1, 'rgba(120,60,120,0.05)']]);
  ctx.fillRect(0, 0, W, VIEW_H);

  // SUNFALL: graded dusk falls; released water runs
  // as glowing tapered ribbons down the terrace steps, bed by bed.
  if (view.sunfall) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, VIEW_H, [[0, 'rgba(14,16,56,0.46)'], [0.55, 'rgba(36,24,84,0.34)'], [1, 'rgba(88,40,84,0.26)']]);
    ctx.fillRect(0, 0, W, VIEW_H);
    const flows = view.sunfallFlows || [];
    ctx.font = '900 17px "Arial Black", "DejaVu Sans", system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(16,20,44,0.9)';
    ctx.fillStyle = '#bfe6ff';
    for (let b = 0; b < BED_COUNT; b += 1) {
      const flow = flows[b] ? flows[b].flow : 0;
      if (flow <= 0) continue;
      const top = TERRACE_TOP + b * TERRACE_STEP;
      sunfallRibbon(ctx, TP.x - 10, TP.y - 20, 1120, top + 40, 1080, top + 62, 7, 3);
      sunfallRibbon(ctx, 70, top + 92, 50, top + 112, 70, top + 128, 6, 2.6);
      ctx.strokeText(`+${flow} SUNFALL`, 84, top + 118);
      ctx.fillText(`+${flow} SUNFALL`, 84, top + 118);
    }
  }

  // The gardener, on the focused bed's path; pours when the view says.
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

  // Water particles: true droplets now, not dots.
  for (const p of view.particles) droplet(ctx, p.x, p.y, 3.1);

  if (view.rival) { // the nemesis pinned on the cover's lower edge: portrait + standing
    const rv = view.rival;
    const ry = VIEW_H - 66;
    roundRect(ctx, W - 296, ry, 288, 58, 10, '#fdf3d8');
    pen(ctx, '#8a4a12', 2.5);
    ctx.beginPath(); ctx.roundRect(W - 296, ry, 288, 58, 10); ctx.stroke();
    dot(ctx, W - 262, ry + 34, 16, '#f2b98a'); // her face, under a red hat
    ellipse(ctx, W - 262, ry + 23, 21, 6, '#c94f38');
    ellipse(ctx, W - 262, ry + 19, 11, 6, '#d95f47');
    ctx.fillStyle = '#3d2c16';
    dot(ctx, W - 267, ry + 33, 1.7);
    dot(ctx, W - 257, ry + 33, 1.7);
    pen(ctx, '#3d2c16', 1.4);
    ctx.beginPath(); ctx.arc(W - 262, ry + 38, 5, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = '#2e2418';
    ctx.font = '900 14px "Arial Black", "DejaVu Sans", sans-serif';
    ctx.fillText(`${rv.name.toUpperCase()} — NEMESIS`, W - 236, ry + 26);
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillStyle = '#7a4a12';
    ctx.fillText(`DAY ${rv.day} FAIR · ${rv.rank} OF 7 · ${rv.points} PTS`, W - 236, ry + 46);
  }

  // Floaters: printed type — heavy weight, thick ink outline, hard
  // shadow — house colours (yellow reward, teal info, red danger).
  ctx.textAlign = 'center';
  for (const f of view.floaters) {
    const rise = f.age * 34;
    const alpha = Math.max(0, 1 - f.age / 1.6);
    ctx.save();
    ctx.font = '900 25px "Arial Black", "DejaVu Sans", system-ui, sans-serif';
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(24,18,8,0.5)';
    ctx.shadowOffsetY = 3;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(26,22,16,0.92)';
    ctx.strokeText(f.text, f.x, f.y - rise);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - rise);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}
