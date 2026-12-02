// audio.js — tiny WebAudio garden sounds, synthesised in code (no audio assets, so the
// game stays fully offline). One function per action the player takes; all calls are
// safe before the first user gesture because the context is created lazily on `unlock`.

let context = null;

/** Create/resume the context from a user gesture. Safe to call on every input. */
export function unlockAudio() {
  if (!context) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) context = new AC();
  }
  if (context && context.state === 'suspended') context.resume();
}

function tone(freq, seconds, type = 'sine', gain = 0.08, when = 0) {
  if (!context) return;
  const t0 = context.currentTime + when;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(context.destination);
  osc.start(t0);
  osc.stop(t0 + seconds);
}

/** Soft thud-pop as a seed goes in. */
export const sfxPlant = () => { tone(220, 0.09, 'triangle', 0.1); tone(330, 0.07, 'sine', 0.06, 0.04); };
/** Sprinkle ticks while the can pours. */
export const sfxWater = () => { for (let i = 0; i < 5; i += 1) tone(900 + Math.random() * 500, 0.05, 'sine', 0.03, i * 0.05); };
/** Bright pluck when a ripe crop comes up. */
export const sfxHarvest = () => { tone(660, 0.08, 'triangle', 0.09); tone(990, 0.1, 'triangle', 0.08, 0.06); };
/** Coin arpeggio at the cart. */
export const sfxSell = () => { tone(880, 0.07, 'square', 0.05); tone(1174, 0.07, 'square', 0.05, 0.06); tone(1568, 0.12, 'square', 0.05, 0.12); };
/** Low bell for the day turning over. */
export const sfxDay = () => { tone(392, 0.25, 'sine', 0.08); tone(523, 0.3, 'sine', 0.06, 0.1); };
/** Dull buzz when an action is refused. */
export const sfxNo = () => tone(160, 0.12, 'sawtooth', 0.05);
