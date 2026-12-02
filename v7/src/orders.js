// orders.js — the ORDER BOARD: five named customers post orders (crop,
// quantity, deadline, premium). Delivery is explicit, never automatic.

import { CROP_BY_ID } from './crops.js';

/** The five customers: [name, trade, skin, hair]. Berta (0) is the REGULAR. */
export const CUSTOMERS = [
  ['Berta Crumb', 'VALLEY BAKER', '#f2c79b', '#8a5a34'],
  ['Gran Odile', 'GRANDMOTHER', '#e8b48c', '#e8e2d4'],
  ['Chef Marlow', 'LANTERN INN COOK', '#c98d64', '#2e2418'],
  ['Teacher Wren', 'SCHOOL KITCHEN', '#a06a42', '#5a3a1a'],
  ['Faye', 'FLORIST · PETAL & STEM', '#f6d3a7', '#b3543f'],
];

/** Crops an order may name — either zone, quick to mid schedules. */
const ORDER_CROPS = ['sunradish', 'dewberry', 'cloudpea', 'moonlace', 'goldencob', 'honeyberry', 'gloambeet', 'emberpepper'];

/** Pure hash of (seed, n): an order never touches the season's RNG. */
function hash(seed, n) {
  let h = (seed * 2654435761 + n * 40503) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return (h * 1274126177) >>> 0;
}

/** Post one order: a crop that fits its span, priced at a premium. */
function postOrder(state, day) {
  const seq = state.orderSeq++;
  const span = 4 + (hash(state.seed, seq) % 3);
  const fits = ORDER_CROPS.filter((id) => CROP_BY_ID[id].days <= span);
  const crop = CROP_BY_ID[fits[hash(state.seed, seq + 50) % fits.length]];
  const cust = seq % 3 === 2 ? 0 : hash(state.seed, seq + 90) % CUSTOMERS.length;
  const loyal = cust === 0 ? state.custFills[CUSTOMERS[0][0]] || 0 : 0;
  const qty = 3 + (hash(state.seed, seq + 130) % 3) + Math.min(3, loyal);
  const unit = Math.round(crop.sell * 1.6);
  state.orders.push({ cust, crop: crop.id, qty, unit, due: day + span });
  return `ORDER POSTED — ${CUSTOMERS[cust][0].toUpperCase()} · ${qty} ${crop.name.toUpperCase()} · ${unit}C EACH (MARKET ${crop.sell}C) · DUE DAY ${day + span}`;
}

/** Night resolution: lapse the overdue; post on cadence (Day 3, 7, 11…). */
export function tickOrders(state, lines) {
  const day = state.day;
  for (const o of [...state.orders]) {
    if (o.due < day) {
      state.orders.splice(state.orders.indexOf(o), 1);
      state.ordersLapsed++;
      const line = `ORDER LAPSED — ${CUSTOMERS[o.cust][0].toUpperCase()} · ${CROP_BY_ID[o.crop].name.toUpperCase()} · TOO LATE`;
      lines.push(line);
      state.ordersLog.push(`DAY ${day} · ${line}`);
    }
  }
  if (day >= 3 && (day - 3) % 4 === 0 && state.orders.length < 3) lines.push(postOrder(state, day));
}

/** Deliver order `i` from the crate: unbruised produce only. */
export function deliverOrder(state, i) {
  const o = state.orders[i];
  if (!o) return null;
  const held = state.harvest[o.crop] || 0;
  if (held < o.qty) return { ok: false, line: `NOT ENOUGH — ${o.qty} ${CROP_BY_ID[o.crop].name.toUpperCase()} NEEDED, ${held} IN THE CRATE` };
  state.harvest[o.crop] -= o.qty;
  if (!state.harvest[o.crop]) delete state.harvest[o.crop];
  const pay = o.qty * o.unit;
  state.coins += pay;
  state.earned += pay;
  state.orders.splice(i, 1);
  state.ordersFilled++;
  const name = CUSTOMERS[o.cust][0];
  state.custFills[name] = (state.custFills[name] || 0) + 1;
  const early = o.due - state.day;
  const line = `ORDER FILLED — ${name.toUpperCase()} · ${o.qty} ${CROP_BY_ID[o.crop].name.toUpperCase()} · +${pay} COINS · ${early > 0 ? `${early} DAY${early === 1 ? '' : 'S'} EARLY` : 'ON THE DAY'}`;
  state.ordersLog.push(`DAY ${state.day} · ${line}`);
  return { ok: true, line, pay };
}
