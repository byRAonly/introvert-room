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

let rainOn = false;
let rainLevel = 1;
/** Hujan yang mereda di luar jendela ikut mengecil suaranya. */
export function setRainLevel(level) {
  if (Math.abs(level - rainLevel) < 0.01) return;
  rainLevel = level;
  if (rainOn && rainOut) fade(rainOut, 0.55 * (0.3 + 0.7 * rainLevel), 3);
}

export function setRain(on) {
  rainOn = on;
  context();
  if (!rainOut) buildRain();
  fade(rainOut, on ? 0.55 * (0.3 + 0.7 * rainLevel) : 0, 1.2);
}

/* ---------- Lo-fi: piringan hitam bersama ---------- */

// Urutannya sama dengan TRACKS di world.js
const SONGS = [
  { bpm: 72, melody: [72, 74, 76, 79, 81], chords: [
    { bass: 38, notes: [53, 57, 60, 64] }, { bass: 43, notes: [53, 57, 59, 64] },
    { bass: 36, notes: [52, 55, 59, 62] }, { bass: 33, notes: [52, 55, 60, 64] },
  ] },
  { bpm: 64, melody: [72, 76, 77, 79, 84], chords: [
    { bass: 41, notes: [57, 60, 64, 67] }, { bass: 40, notes: [55, 59, 62, 67] },
    { bass: 38, notes: [53, 57, 60, 64] }, { bass: 36, notes: [55, 59, 60, 64] },
  ] },
  { bpm: 80, melody: [69, 72, 74, 76, 79], chords: [
    { bass: 33, notes: [55, 59, 60, 64] }, { bass: 41, notes: [53, 57, 60, 64] },
    { bass: 36, notes: [52, 55, 59, 64] }, { bass: 43, notes: [50, 55, 59, 64] },
  ] },
];

let music = null; // { out, tone, wobble, song, startedAt, beat, timer }
let musicAudible = true;

function buildMusic(song, elapsed) {
  const out = gainNode(0, ctx.destination);
  const tone = filterNode('lowpass', 1900, out);
  // Goyangan pitch lambat ala pita kaset
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.45;
  const wobble = ctx.createGain();
  wobble.gain.value = 7;
  lfo.connect(wobble);
  lfo.start();
  return { out, tone, wobble, lfo, song, startedAt: performance.now() - elapsed, beat: 0 };
}

/** Acak yang sama untuk semua orang, supaya melodinya terdengar sama di tiap perangkat. */
function beatRandom(beat) {
  let s = beat * 7919 + 17;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

function note(midi, at, length, level, type = 'triangle') {
  const { wobble } = music;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq(midi);
  wobble.connect(osc.detune);
  const g = gainNode(0, music.tone);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0006, at + length);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + length + 0.05);
  osc.onended = () => {
    wobble.disconnect(osc.detune);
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
  const { song, beat } = music;
  const length = 60 / song.bpm;
  const random = beatRandom(beat);
  const inBar = beat % 4;
  const chord = song.chords[Math.floor(beat / 4) % song.chords.length];
  if (inBar === 0) {
    chord.notes.forEach((n, i) => note(n, at + i * 0.028, length * 3.8, 0.085));
    note(chord.bass, at, length * 2.4, 0.2, 'sine');
    kick(at);
  }
  if (inBar % 2) brush(at, 0.13, 0.045, 1700);
  if (inBar === 2) {
    chord.notes.slice(1).forEach((n) => note(n, at + length * 0.58, length * 1.3, 0.04));
    kick(at + length * 0.58);
  }
  brush(at + length * 0.58, 0.04, 0.02, 7000);
  if (random() < 0.42) {
    const n = song.melody[Math.floor(random() * song.melody.length)];
    note(n, at + (random() < 0.5 ? 0 : length * 0.58), length * 1.9, 0.045, 'sine');
  }
  if (random() < 0.7) brush(at + random() * length, 0.008, 0.05, 3200); // kresek vinyl
}

function tick() {
  if (ctx.state !== 'running') return;
  const length = 60 / music.song.bpm;
  const position = (performance.now() - music.startedAt) / 1000;
  music.beat = Math.max(music.beat, Math.ceil(position / length));
  // Tab yang tersembunyi men-throttle timer ke ±1 detik, jadi jadwalkan 2 detik ke depan.
  while (music.beat * length < position + 2) {
    scheduleBeat(ctx.currentTime + music.beat * length - position);
    music.beat++;
  }
}

/** info = { track, elapsed } dari server, atau null untuk berhenti. */
export function playTrack(info) {
  if (music) {
    const old = music;
    music = null;
    clearInterval(old.timer);
    fade(old.out, 0, 0.6);
    setTimeout(() => {
      old.lfo.stop();
      old.out.disconnect();
    }, 3000);
  }
  if (!info) return;
  context();
  music = buildMusic(SONGS[info.track], info.elapsed);
  fade(music.out, musicAudible ? 0.75 : 0, 1.5);
  tick();
  music.timer = setInterval(tick, 400);
}

/** Hanya untuk perangkat ini; piringannya tetap berputar untuk yang lain. */
export function setMusicAudible(on) {
  musicAudible = on;
  if (music) fade(music.out, on ? 0.75 : 0, 0.8);
}

/* ---------- Efek: gitar & bel timer ---------- */

let effectsOn = true;
export function setEffects(on) {
  effectsOn = on;
}

const CHORD_NOTES = {
  C: [48, 52, 55, 60, 64],
  G: [43, 47, 50, 55, 59, 67],
  Am: [45, 52, 57, 60, 64],
  F: [41, 48, 53, 57, 60, 65],
  Em: [40, 47, 52, 55, 59, 64],
};
const strings = new Map();

/** Suara senar petik (Karplus-Strong): derau pendek yang diputar ulang sambil dihaluskan. */
function stringBuffer(midi) {
  if (!strings.has(midi)) {
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2.2), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const period = Math.round(ctx.sampleRate / freq(midi));
    let prev = 0;
    for (let i = 0; i < data.length; i++) {
      if (i < period) prev = data[i] = (Math.random() * 2 - 1) * 0.45 + prev * 0.55;
      else data[i] = 0.4975 * (data[i - period] + data[Math.max(0, i - period - 1)]);
    }
    strings.set(midi, buffer);
  }
  return strings.get(midi);
}

export function playChord(name) {
  if (!effectsOn) return;
  context();
  const out = gainNode(0.2, ctx.destination);
  const tone = filterNode('lowpass', 2600, out);
  let last;
  CHORD_NOTES[name].forEach((midi, i) => {
    last = ctx.createBufferSource();
    last.buffer = stringBuffer(midi);
    last.connect(tone);
    last.start(ctx.currentTime + 0.01 + i * 0.026);
  });
  last.onended = () => out.disconnect();
}

export function chime() {
  if (!effectsOn) return;
  context();
  [76, 83].forEach((midi, i) => {
    const at = ctx.currentTime + 0.02 + i * 0.32;
    const osc = ctx.createOscillator();
    osc.frequency.value = freq(midi);
    const g = gainNode(0, ctx.destination);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.11, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 1.6);
    osc.connect(g);
    osc.start(at);
    osc.stop(at + 1.65);
    osc.onended = () => g.disconnect();
  });
}

/** Dipanggil dari ketukan tombol Masuk, supaya browser mengizinkan suara. */
export function unlockAudio() {
  context();
}

/* ---------- Dengkuran kucing ---------- */

export function purr(long) {
  if (!effectsOn) return;
  context();
  const now = ctx.currentTime;
  const length = long ? 3 : 1.3;
  const out = gainNode(0, ctx.destination);
  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(0.16, now + 0.15);
  out.gain.setValueAtTime(0.16, now + length - 0.4);
  out.gain.linearRampToValueAtTime(0, now + length);
  // Derau rendah yang bergetar 25x per detik
  const pulse = gainNode(0.5, out);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 25;
  lfo.connect(gainNode(0.5, pulse.gain));
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.connect(filterNode('lowpass', 260, pulse, 1));
  for (const node of [src, lfo]) {
    node.start(now);
    node.stop(now + length);
  }
  src.onended = () => out.disconnect();
}

/** Dipanggil saat tab aktif lagi / layar diketuk, supaya suara lanjut di iOS. */
export function wakeAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume();
}
