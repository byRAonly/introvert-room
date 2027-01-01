// Suasana suara sintetis (Web Audio API), tanpa file audio.

let ctx = null;
let noise = null;
let ambience = null; // jalur hujan & musik, dipelankan saat ada yang bicara

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ambience = gainNode(1, ctx.destination);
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

/* ---------- Voice chat ---------- */

let ducked = false;
/** Pelankan hujan & musik selama ada yang bicara. */
export function setDucked(on) {
  if (on === ducked || !ctx) return;
  ducked = on;
  fade(ambience, on ? 0.3 : 1, on ? 0.3 : 1.5);
}

/** Pengukur keras suara untuk tanda "sedang bicara"; tidak ikut memutar suaranya. */
/** Trek suara hening, untuk ikut voice tanpa mikrofon. */
export function silentStream() {
  context();
  return ctx.createMediaStreamDestination().stream;
}

export function createMeter(stream) {
  context();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return {
    level() {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      return Math.sqrt(sum / samples.length);
    },
    stop: () => source.disconnect(),
  };
}

/* ---------- Hujan ---------- */

let rainOut = null;

function buildRain() {
  rainOut = gainNode(0, ambience);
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

// Akor ditulis dalam kunci C; tiap lagu menggesernya dengan `key`. `out` = ada nada di luar tangga nada C.
const CHORD_SHAPES = {
  C: { bass: 36, notes: [52, 55, 59, 64] },
  Dm: { bass: 38, notes: [53, 57, 60, 64] },
  Em: { bass: 40, notes: [55, 59, 62, 67] },
  F: { bass: 41, notes: [53, 57, 60, 64] },
  G: { bass: 43, notes: [53, 57, 59, 64] },
  Am: { bass: 33, notes: [55, 60, 64, 67] },
  A7: { bass: 33, notes: [55, 61, 64, 67], out: true },
  E7: { bass: 40, notes: [56, 59, 62, 64], out: true },
  Fm: { bass: 41, notes: [56, 60, 62, 65], out: true },
};
const PENTATONIC = [72, 74, 76, 79, 81];

function song(feel, bpm, key, chords) {
  return {
    feel, bpm,
    melody: PENTATONIC.map((n) => n + key),
    chords: chords.split(' ').map((name) => {
      const { bass, notes, out } = CHORD_SHAPES[name];
      const shifted = notes.map((n) => n + key);
      const high = shifted.map((n) => n + 12);
      return { bass: bass + key, notes: shifted, melody: out ? high : [...high, ...PENTATONIC.map((n) => n + key)] };
    }),
  };
}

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
  song('box', 76, 2, 'C Em F G Am Em F G'),
  song('waltz', 100, 5, 'C Am Dm G C A7 Dm G'),
  song('guitar', 78, 0, 'C G Am F C G F F'),
  song('synth', 92, -3, 'Am F C G Am F Dm E7'),
  song('bossa', 112, 3, 'C A7 Dm G Em A7 Dm G'),
  song('ambient', 54, -2, 'F Em Dm C F Fm C C'),
  song('jazz', 98, -2, 'Dm G C A7 Dm G C C'),
  song('lofi', 66, 3, 'F Em Am C F Fm C A7'),
  song('guitar', 62, -3, 'Am F C G Am F Dm E7'),
];

let music = null; // { out, tone, wobble, song, startedAt, beat, timer }
let musicAudible = true;

function buildMusic(track, elapsed) {
  const song = SONGS[track];
  const out = gainNode(0, ambience);
  const tone = filterNode('lowpass', 1900, out);
  // Goyangan pitch lambat ala pita kaset
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.45;
  const wobble = ctx.createGain();
  wobble.gain.value = 7;
  lfo.connect(wobble);
  lfo.start();
  return { out, tone, wobble, lfo, song, track, startedAt: performance.now() - elapsed, beat: 0 };
}

/** Acak yang sama untuk semua orang, supaya melodinya terdengar sama di tiap perangkat. */
function beatRandom(beat, track) {
  let s = beat * 7919 + track * 104729 + 17;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

function note(midi, at, length, level, type = 'triangle', attack = 0.025) {
  const { wobble } = music;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq(midi);
  wobble.connect(osc.detune);
  const g = gainNode(0, music.tone);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + attack);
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

/** Senar gitar yang dipetik. */
function pluck(midi, at, level) {
  const src = ctx.createBufferSource();
  src.buffer = stringBuffer(midi);
  const g = gainNode(level, music.tone);
  src.connect(g);
  src.start(at);
  src.onended = () => g.disconnect();
}

/** Melodi jarang-jarang; `play(nada, waktu)`. `off` = letak ketukan "dan" (0,5 lurus; lebih = swing). */
function melody({ at, length, random, chord, song: { melody: scale } }, chance, off, play) {
  if (random() >= chance) return;
  const from = chord.melody ?? scale;
  const n = from[Math.floor(random() * from.length)];
  play(n, at + (random() < 0.5 ? 0 : length * off));
}

// Gaya main. Tiap fungsi menjadwalkan satu ketukan.
const FEELS = {
  lofi(b) {
    const { at, length, inBar, chord } = b;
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
    melody(b, 0.42, 0.58, (n, t) => note(n, t, length * 1.9, 0.045, 'sine'));
  },

  box(b) {
    const { at, length, inBar, chord } = b;
    if (inBar === 0) {
      chord.notes.forEach((n) => note(n, at, length * 4, 0.05, 'triangle', 0.3));
      note(chord.bass + 12, at, length * 3.5, 0.16, 'sine');
    }
    // Arpeggio naik-turun, dengan nada atas tipis supaya berdenting
    const order = [0, 1, 2, 3, 2, 3, 1, 2];
    [0, 1].forEach((half) => {
      const n = chord.notes[order[inBar * 2 + half]] + 12;
      const t = at + half * length * 0.5;
      note(n, t, length * 1.6, 0.075, 'sine', 0.004);
      note(n + 12, t, length * 0.7, 0.02, 'sine', 0.004);
    });
    melody(b, 0.3, 0.5, (n, t) => note(n + 12, t, length * 2.2, 0.035, 'sine', 0.004));
  },

  waltz(b) {
    const { at, length, inBar, chord } = b;
    if (inBar === 0) {
      note(chord.bass, at, length * 2.2, 0.22, 'sine');
      kick(at);
    } else {
      chord.notes.forEach((n, i) => note(n, at + i * 0.012, length * 1.1, 0.07));
      brush(at, 0.09, 0.03, 2400);
    }
    melody(b, inBar === 0 ? 0.8 : 0.4, 0.5, (n, t) => note(n, t, length * 1.8, 0.055, 'sine'));
  },

  guitar(b) {
    const { at, length, inBar, chord } = b;
    if (inBar === 0) pluck(chord.bass + 12, at, 0.42);
    if (inBar === 2) pluck(chord.bass + 12, at, 0.32);
    // Pola petikan jari: senar tengah dan atas bergantian
    const order = [null, 1, 2, 3, 0, 2, 3, 1];
    [0, 1].forEach((half) => {
      const string = order[inBar * 2 + half];
      if (string !== null) pluck(chord.notes[string], at + half * length * 0.52, half ? 0.2 : 0.26);
    });
    melody(b, 0.22, 0.52, (n, t) => note(n, t, length * 2.4, 0.04, 'sine', 0.05));
  },

  synth(b) {
    const { at, length, inBar, chord } = b;
    if (inBar === 0) chord.notes.forEach((n) => note(n, at, length * 4.2, 0.06, 'triangle', 0.18));
    note(chord.bass + 12, at, length * 0.45, 0.13);
    note(chord.bass + 12, at + length * 0.5, length * 0.45, 0.1);
    kick(at);
    if (inBar % 2) brush(at, 0.16, 0.05, 1500);
    brush(at + length * 0.5, 0.05, 0.022, 7500);
    melody(b, 0.45, 0.5, (n, t) => {
      note(n, t, length * 1.2, 0.045);
      note(n, t + length * 0.75, length, 0.016); // gema
    });
  },

  bossa(b) {
    const { at, length, inBar, chord } = b;
    if (inBar % 2 === 0) {
      note(chord.bass + (inBar ? 7 : 0), at, length * 1.3, 0.2, 'sine');
      kick(at);
    } else {
      note(chord.bass + (inBar === 1 ? 7 : 0), at + length * 0.5, length * 0.5, 0.13, 'sine');
    }
    // Irama petikan khas bossa: 1, 2, 3-dan, 4-dan
    const chop = { 0: 0, 1: 0, 2: 0.5, 3: 0.5 }[inBar] * length;
    chord.notes.forEach((n) => pluck(n, at + chop, 0.13));
    brush(at, 0.035, 0.02, 6800);
    brush(at + length * 0.5, 0.035, 0.014, 6800);
    if (inBar === 0 || inBar === 3) brush(at + (inBar ? length * 0.5 : 0), 0.03, 0.06, 2300);
    melody(b, 0.4, 0.5, (n, t) => note(n, t, length * 1.7, 0.05, 'sine'));
  },

  ambient(b) {
    const { at, length, inBar, chord } = b;
    if (inBar === 0) {
      chord.notes.forEach((n, i) => {
        note(n, at + i * 0.15, length * 5.5, 0.08, 'triangle', length * 1.3);
        note(n + 12, at + i * 0.15, length * 5, 0.018, 'sine', length * 1.8);
      });
      note(chord.bass + 12, at, length * 4.6, 0.15, 'sine', 0.5);
    }
    melody(b, 0.4, 0.5, (n, t) => {
      note(n, t, length * 2.5, 0.05, 'sine', 0.06);
      note(n, t + length * 0.75, length * 2, 0.02, 'sine', 0.06);
      note(n, t + length * 1.5, length * 2, 0.009, 'sine', 0.06);
    });
  },

  jazz(b) {
    const { at, length, inBar, chord, next } = b;
    // Bas berjalan: akar, kuint, oktaf, lalu setengah nada menuju akor berikutnya
    const walk = [chord.bass, chord.bass + 7, chord.bass + 12, next.bass + (next.bass > chord.bass ? -1 : 1)];
    note(walk[inBar], at, length * 0.95, 0.2, 'sine');
    if (inBar === 0 || inBar === 2) {
      const t = at + (inBar ? length * 0.64 : 0);
      chord.notes.forEach((n) => note(n, t, length * 1.5, 0.06));
    }
    brush(at, 0.09, 0.024, 6200);
    if (inBar % 2) {
      brush(at, 0.14, 0.03, 1900);
      brush(at + length * 0.64, 0.05, 0.018, 6200);
    }
    melody(b, 0.6, 0.64, (n, t) => note(n, t, length * 1.2, 0.05));
  },
};

function scheduleBeat(at) {
  const { song, track, beat } = music;
  const feel = song.feel ?? 'lofi';
  const meter = feel === 'waltz' ? 3 : 4;
  const bar = Math.floor(beat / meter);
  const length = 60 / song.bpm;
  const random = beatRandom(beat, track);
  FEELS[feel]({
    at, length, random, song,
    inBar: beat % meter,
    chord: song.chords[bar % song.chords.length],
    next: song.chords[(bar + 1) % song.chords.length],
  });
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
  music = buildMusic(info.track, info.elapsed);
  fade(music.out, musicAudible ? 0.75 : 0, 1.5);
  tick();
  music.timer = setInterval(tick, 400);
}

/** Hanya untuk perangkat ini; piringannya tetap berputar untuk yang lain. */
export function setMusicAudible(on) {
  musicAudible = on;
  if (music) fade(music.out, on ? 0.75 : 0, 0.8);
}

/* ---------- Efek: gitar & bunyi pesan ---------- */

let effectsOn = true;
export function setEffects(on) {
  effectsOn = on;
}

// Nada MIDI dari senar paling rendah, sesuai bentuk kunci gitar aslinya
const CHORD_NOTES = {
  C: [48, 52, 55, 60, 64],
  D: [50, 57, 62, 66],
  E: [40, 47, 52, 56, 59, 64],
  F: [41, 48, 53, 57, 60, 65],
  G: [43, 47, 50, 55, 59, 67],
  A: [45, 52, 57, 61, 64],
  B: [47, 54, 59, 63, 66],
  Cm: [48, 55, 60, 63, 67],
  Dm: [50, 57, 62, 65],
  Em: [40, 47, 52, 55, 59, 64],
  Fm: [41, 48, 53, 56, 60, 65],
  Gm: [43, 50, 55, 58, 62, 67],
  Am: [45, 52, 57, 60, 64],
  Bm: [47, 54, 59, 62, 66],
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

/** Bunyi pelan untuk pesan baru saat tab tidak sedang dilihat. */
/** Bunyi petualangan: 'good' langkah terbuka, 'bad' lonceng sumbang, 'light' jembatan menyala. */
export function questSound(kind) {
  if (!effectsOn) return;
  if (kind === 'turn') bell([64], 0.1, 0.03);
  else if (kind === 'bad') bell([61, 60], 0.12, 0.06);
  else bell(kind === 'good' ? [67, 71, 74, 79] : [83, 88], 0.11, kind === 'good' ? 0.06 : 0.03);
}

const KEY_NOTES = [60, 62, 64, 65, 67, 69, 71];
/** Bab kotak musik: 'key' tuts diinjak, 'step' dilewati, 'boing', 'horn', 'swap', 'song' lagunya utuh. */
export function boxSound(kind, i = 0, high = false) {
  if (!effectsOn) return;
  if (kind === 'key') bell([KEY_NOTES[i] + (high ? 12 : 0)], 0.1, 0.08);
  else if (kind === 'step') bell([KEY_NOTES[i] + (high ? 12 : 0)], 0.1, 0.022);
  else if (kind === 'giggle') bell([76, 79, 76, 81].map((n) => n + (i % 3)), 0.07, 0.04);
  else if (kind === 'purr') bell([48, 50], 0.12, 0.03);
  else if (kind === 'boing') bell([55, 62, 69], 0.05, 0.04);
  else if (kind === 'horn') bell([70, 74, 70, 74], 0.09, 0.05);
  else if (kind === 'swap') bell([72, 76, 79, 84, 88], 0.07, 0.04);
  else bell([60, 64, 67, 69, 67, 64, 62, 60, 72, 76, 79, 84], 0.24, 0.06);
}

/** Gulat Hewan: bunyi pukulan dan lompatan dibuat dari nada yang meluncur turun atau naik. */
export function brawlSound(kind) {
  if (!effectsOn) return;
  if (kind === 'tick') return bell([72], 0, 0.05);
  if (kind === 'go') return bell([72, 84], 0.05, 0.06);
  if (kind === 'win') return bell([72, 76, 79, 84], 0.09, 0.05);
  if (kind === 'score') return bell([79, 84, 88], 0.06, 0.05);
  if (kind === 'ko') return bell([76, 72, 67, 60], 0.08, 0.05);
  const slide = { hit: [210, 70, 0.13, 0.3], big: [170, 38, 0.3, 0.5], slam: [110, 30, 0.45, 0.6], out: [520, 90, 0.6, 0.12], jump: [260, 560, 0.14, 0.09], hop: [260, 560, 0.14, 0.03], throw: [330, 720, 0.2, 0.1], grab: [180, 260, 0.08, 0.12], free: [300, 620, 0.16, 0.12], swing: [420, 200, 0.09, 0.05] }[kind];
  if (!slide) return undefined;
  context();
  const [from, to, sec, level] = slide;
  const at = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = ['hit', 'big', 'slam'].includes(kind) ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + sec);
  const g = gainNode(level, ctx.destination);
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0005, at + sec);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + sec + 0.02);
  osc.onended = () => g.disconnect();
  return undefined;
}

/** Keping puzzle atau balok terpasang; `done` = semuanya selesai. */
export function snap(done) {
  if (!effectsOn) return;
  bell(done ? [72, 76, 79, 84] : [76], done ? 0.13 : 0, 0.05);
}

export function ping() {
  bell([79, 84], 0.09, 0.05);
}

function bell(notes, gap, level) {
  context();
  notes.forEach((midi, i) => {
    const at = ctx.currentTime + 0.02 + i * gap;
    const osc = ctx.createOscillator();
    osc.frequency.value = freq(midi);
    const g = gainNode(0, ctx.destination);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.01);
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
