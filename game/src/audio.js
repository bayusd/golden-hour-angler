// Procedural WebAudio sounds for Golden Hour Angler: every sound is
// synthesized (no audio files, no network). Ambience is filtered noise
// shaped like lapping water, started on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let volume = 0.8;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
    startAmbience();
  } catch { ctx = null; }
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : volume; }
export function isMuted() { return muted; }
export function setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master && !muted) master.gain.value = volume; }
export function getVolume() { return volume; }

function env(gain, t0, peak, dur) {
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function tone(freq, freqEnd, dur, type = 'sine', peak = 0.18, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t0 + dur);
  env(g, t0, peak, dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, filterFreq, peak = 0.2, delay = 0, type = 'lowpass') {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = filterFreq;
  const g = ctx.createGain(); env(g, t0, peak, dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

function startAmbience() {
  // Slow lapping water: looped noise through a wandering lowpass + LFO gain.
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.055;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.03;
  lfo.connect(lfoGain).connect(g.gain);
  const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.07;
  const lfo2Gain = ctx.createGain(); lfo2Gain.gain.value = 160;
  lfo2.connect(lfo2Gain).connect(filter.frequency);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start(); lfo2.start();
}

export const sfx = {
  castWhoosh() { noiseBurst(0.35, 1800, 0.12, 0, 'bandpass'); },
  splash(big = false) { noiseBurst(big ? 0.55 : 0.3, big ? 900 : 1300, big ? 0.3 : 0.18); tone(320, 90, 0.25, 'sine', 0.08); },
  bitePlip() { tone(880, 1320, 0.12, 'sine', 0.22); tone(1320, 1760, 0.14, 'sine', 0.18, 0.09); },
  hookSet() { tone(220, 440, 0.16, 'triangle', 0.25); noiseBurst(0.18, 1000, 0.16); },
  reelClick() { noiseBurst(0.03, 3200, 0.05, 0, 'highpass'); },
  surgeWarn() { tone(196, 196, 0.14, 'square', 0.07); tone(196, 196, 0.14, 'square', 0.07, 0.18); },
  lineSnap() { tone(1400, 180, 0.22, 'sawtooth', 0.2); noiseBurst(0.2, 2400, 0.18, 0, 'highpass'); },
  escape() { tone(520, 240, 0.35, 'sine', 0.16); },
  catchJingle(rare = false) {
    const notes = rare ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((f, i) => tone(f, f, 0.34, 'triangle', 0.2, i * 0.11));
  },
  coin() { tone(1568, 1568, 0.09, 'square', 0.08); tone(2093, 2093, 0.22, 'square', 0.08, 0.08); },
  buy() { sfx.coin(); tone(784, 1175, 0.25, 'triangle', 0.16, 0.12); },
  denied() { tone(180, 140, 0.2, 'square', 0.1); },
  winFanfare() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.22, i * 0.16)); },
  loseSting() { [392, 370, 349, 311].forEach((f, i) => tone(f, f * 0.98, 0.45, 'sine', 0.18, i * 0.22)); },
  uiClick() { tone(740, 990, 0.07, 'sine', 0.1); },
};
