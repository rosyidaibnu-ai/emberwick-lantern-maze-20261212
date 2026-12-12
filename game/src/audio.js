// audio.js — tiny WebAudio synth: footsteps, gems, key chime, warden sting,
// portal sweep and a soft two-note lantern hum. No audio files needed.
let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 60, 0.05, 'triangle', 0.05); },
  gem(n) { tone(880 + n * 60, 0.16, 'sine', 0.3); tone(1320 + n * 60, 0.22, 'sine', 0.18, null, 0.05); },
  key() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.32, null, i * 0.09)); },
  locked() { tone(140, 0.2, 'square', 0.12, 110); },
  trap() { tone(300, 0.25, 'sawtooth', 0.2, 90); },
  portal() { tone(400, 0.45, 'sine', 0.3, 1400); tone(1400, 0.4, 'sine', 0.16, 500, 0.18); },
  compass() { tone(1568, 0.5, 'sine', 0.22); tone(2093, 0.6, 'sine', 0.12, null, 0.08); },
  chalk() { tone(2400, 0.06, 'triangle', 0.06); },
  caught() { tone(392, 0.4, 'sawtooth', 0.25, 98); },
  dash() { tone(500, 0.18, 'triangle', 0.1, 900); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', 0.3, null, i * 0.12)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'triangle', 0.28, null, i * 0.16)); },
};
