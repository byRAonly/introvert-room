// Suasana suara sintetis (Web Audio API), tanpa file audio.

let ctx = null;
let noise = null;

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  // iOS bisa men-suspend context; selalu coba bangunkan saat ada ketukan.
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function gainNode(value, dest) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(dest);
  return g;
}

function filterNode(type, frequency, dest, q = 0.5) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(dest);
  return f;
}

function fade(gain, to, seconds) {
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(to, ctx.currentTime, seconds / 3);
}

/* ---------- Hujan ---------- */

let rainOut = null;

function buildRain() {
  rainOut = gainNode(0, ctx.destination);
  const layer = (type, frequency, level, offset) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.connect(filterNode(type, frequency, gainNode(level, rainOut)));
    src.start(0, offset);
  };
  layer('lowpass', 420, 0.3, 0); // gemuruh jauh
  layer('bandpass', 1500, 0.13, 1.3); // rintik di atap
  layer('highpass', 5200, 0.018, 2.4); // desis halus
}

export function setRain(on) {
  context();
  if (!rainOut) buildRain();
  fade(rainOut, on ? 0.55 : 0, 1.2);
}

/* ---------- Lo-fi ---------- */

const BEAT = 60 / 72;
const CHORDS = [
  { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
  { bass: 43, notes: [53, 57, 59, 64] }, // G13
  { bass: 36, notes: [52, 55, 59, 62] }, // Cmaj9
  { bass: 33, notes: [52, 55, 60, 64] }, // Am7
];
const MELODY = [72, 74, 76, 79, 81];

let music = null;
let timer = null;
let nextBeat = 0;
let beat = 0;

function buildMusic() {
  const out = gainNode(0, ctx.destination);
  const tone = filterNode('lowpass', 1900, out);
  // Goyangan pitch lambat ala pita kaset
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.45;
  const wobble = ctx.createGain();
  wobble.gain.value = 7;
  lfo.connect(wobble);
  lfo.start();
  music = { out, tone, wobble };
}

function note(midi, at, length, level, type = 'triangle') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq(midi);
  music.wobble.connect(osc.detune);
  const g = gainNode(0, music.tone);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0006, at + length);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + length + 0.05);
  osc.onended = () => {
    music.wobble.disconnect(osc.detune);
    g.disconnect();
  };
}

function kick(at) {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(105, at);
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.13);
  const g = gainNode(0, music.out);
  g.gain.setValueAtTime(0.3, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + 0.26);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + 0.3);
  osc.onended = () => g.disconnect();
}

function brush(at, length, level, frequency) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const g = gainNode(0, music.out);
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0004, at + length);
  src.connect(filterNode('bandpass', frequency, g));
  src.start(at, Math.random() * 3, length + 0.02);
  src.onended = () => g.disconnect();
}

function scheduleBeat(at) {
  const inBar = beat % 4;
  const chord = CHORDS[Math.floor(beat / 4) % CHORDS.length];
  if (inBar === 0) {
    chord.notes.forEach((n, i) => note(n, at + i * 0.028, BEAT * 3.8, 0.085));
    note(chord.bass, at, BEAT * 2.4, 0.2, 'sine');
    kick(at);
  }
  if (inBar === 1) brush(at, 0.13, 0.045, 1700);
  if (inBar === 2) {
    chord.notes.slice(1).forEach((n) => note(n, at + BEAT * 0.58, BEAT * 1.3, 0.04));
    kick(at + BEAT * 0.58);
  }
  if (inBar === 3) brush(at, 0.13, 0.045, 1700);
  brush(at + BEAT * 0.58, 0.04, 0.02, 7000);
  if (Math.random() < 0.42) {
    const n = MELODY[Math.floor(Math.random() * MELODY.length)];
    note(n, at + (Math.random() < 0.5 ? 0 : BEAT * 0.58), BEAT * 1.9, 0.045, 'sine');
  }
  if (Math.random() < 0.7) brush(at + Math.random() * BEAT, 0.008, 0.05, 3200); // kresek vinyl
  beat++;
}

function tick() {
  // Tab yang tersembunyi men-throttle timer ke ±1 detik, jadi jadwalkan 2 detik ke depan.
  if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.1;
  while (nextBeat < ctx.currentTime + 2) {
    scheduleBeat(nextBeat);
    nextBeat += BEAT;
  }
}

export function setMusic(on) {
  context();
  if (!music) buildMusic();
  fade(music.out, on ? 0.75 : 0, on ? 1.5 : 0.6);
  clearInterval(timer);
  if (on) {
    tick();
    timer = setInterval(tick, 400);
  }
}

/** Dipanggil saat tab aktif lagi / layar diketuk, supaya suara lanjut di iOS. */
export function wakeAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume();
}
