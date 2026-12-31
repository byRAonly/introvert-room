// "Rumah Pukul 11.11": mesin-mesin teka-teki. Dipakai bersama oleh server, klien, dan robot penguji.
// Tiap jenis: init (keadaan acak), pub (terlihat semua), secret (hanya di petunjuk), act, solved, next (langkah robot).

export const SETS = {
  simbol: ['bulan', 'bintang', 'tetes', 'daun', 'matahari', 'hati', 'kunci', 'awan'],
  musim: ['semi', 'panas', 'gugur', 'dingin'],
  romawi: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'],
  angka: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  warna: ['merah', 'kuning', 'hijau', 'biru', 'ungu', 'putih'],
  arah: ['utara', 'timur', 'selatan', 'barat'],
};
export const NAMES = { musim: { semi: 'musim semi', panas: 'musim panas', gugur: 'musim gugur', dingin: 'musim dingin' } };
export const valuesOf = (o) => o.letters ? [...o.letters] : SETS[o.set ?? 'simbol'].slice(0, o.size ?? 99);

const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const shuffle = (list, rnd) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const differ = (a, size, rnd) => {
  const v = a.map(() => rnd(size));
  if (same(v, a)) v[0] = (v[0] + 1) % size;
  return v;
};
const split = (list, part) => list.map((v, i) => (part === 'ganjil' ? i % 2 === 0 : part === 'genap' ? i % 2 === 1 : true) ? v : null);

/* ---------- Pipa ---------- */

const SHAPES = [10, 3, 11]; // lurus, siku, cabang tiga; bit U1 T2 S4 B8
const spin = (bits, r) => { let b = bits; for (let i = 0; i < r % 4; i++) b = ((b << 1) | (b >> 3)) & 15; return b; };
export const STEPS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
/** Petak pipa yang sudah teraliri dari kiri, dan apakah sampai ke kanan. */
export function flow({ shape, rot, from, to }, { cols, rows }) {
  const bits = shape.map((k, i) => spin(SHAPES[k], rot[i]));
  const wet = shape.map(() => false);
  const queue = bits[from * cols] & 8 ? [from * cols] : [];
  if (queue.length) wet[queue[0]] = true;
  for (const at of queue) {
    for (const [dx, dy, out, back] of STEPS) {
      const x = (at % cols) + dx;
      const y = Math.floor(at / cols) + dy;
      const n = y * cols + x;
      if (!(bits[at] & out) || x < 0 || y < 0 || x >= cols || y >= rows || wet[n] || !(bits[n] & back)) continue;
      wet[n] = true;
      queue.push(n);
    }
  }
  const end = to * cols + cols - 1;
  return { wet, done: wet[end] && Boolean(bits[end] & 2) };
}

/* ---------- Cahaya dan cermin ---------- */

const REFLECT = [{ e: 'n', w: 's', n: 'e', s: 'w' }, { e: 's', w: 'n', n: 'w', s: 'e' }]; // miring kanan, miring kiri
const WAY = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
export function trace(o, m) {
  let [c, r, way] = [-1, o.from, 'e'];
  const points = [[c, r]];
  for (let k = 0; k < 60; k++) {
    c += WAY[way][0];
    r += WAY[way][1];
    if (c < 0 || r < 0 || c >= o.cols || r >= o.rows) {
      points.push([c, r]);
      return { points, exit: `${way}${way === 'n' || way === 's' ? c : r}` };
    }
    const i = o.cells.findIndex(([x, y]) => x === c && y === r);
    if (i >= 0) {
      points.push([c, r]);
      way = REFLECT[m[i]][way];
    }
  }
  return { points, exit: null };
}
const beamStates = (o) => times(2 ** o.cells.length, (n) => o.cells.map((_, i) => (n >> i) & 1));

/* ---------- Susunan dengan petunjuk logika ---------- */

const perms = (n) => {
  const out = [];
  const walk = (rest, got) => { if (!rest.length) out.push(got); else rest.forEach((v, i) => walk(rest.filter((_, k) => k !== i), [...got, v])); };
  walk(times(n, (i) => i), []);
  return out;
};
function statements(answer, names) {
  const n = answer.length;
  const at = (p, k) => p.indexOf(k);
  const list = [];
  for (let a = 0; a < n; a++) {
    if (at(answer, a) === 0 || at(answer, a) === n - 1) list.push([`${names[a]} ada di salah satu ujung.`, (p) => at(p, a) === 0 || at(p, a) === n - 1]);
    else list.push([`${names[a]} tidak ada di ujung.`, (p) => at(p, a) > 0 && at(p, a) < n - 1]);
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      const d = at(answer, b) - at(answer, a);
      if (d === 1) list.push([`${names[a]} tepat di sebelah kiri ${names[b]}.`, (p) => at(p, b) - at(p, a) === 1]);
      if (d > 1) list.push([`${names[a]} ada di sebelah kiri ${names[b]}, tapi tidak bersebelahan.`, (p) => at(p, b) - at(p, a) > 1]);
      if (a < b && Math.abs(d) === 2) list.push([`Ada tepat satu benda di antara ${names[a]} dan ${names[b]}.`, (p) => Math.abs(at(p, b) - at(p, a)) === 2]);
      if (a < b && Math.abs(d) > 1) list.push([`${names[a]} dan ${names[b]} tidak bersebelahan.`, (p) => Math.abs(at(p, b) - at(p, a)) > 1]);
    }
  }
  return list;
}
/** Petunjuk secukupnya supaya jawabannya tepat satu, dibagi dua untuk dua orang. */
function riddle(answer, names, rnd) {
  let left = perms(answer.length);
  let used = [];
  for (const s of shuffle(statements(answer, names), rnd)) {
    const next = left.filter(s[1]);
    if (next.length < left.length) { left = next; used.push(s); }
    if (left.length === 1) break;
  }
  for (const s of [...used]) {
    const rest = used.filter((u) => u !== s);
    if (rest.length > 1 && perms(answer.length).filter((p) => rest.every((u) => u[1](p))).length === 1) used = rest;
  }
  return [0, 1].map((k) => used.filter((_, i) => i % 2 === k).map((s) => s[0]));
}

/* ---------- Bayangan benda ---------- */

const TURN = [
  ([x, y, z]) => [x, -z, y], // jungkir
  ([x, y, z]) => [z, y, -x], // putar
  ([x, y, z]) => [-y, x, z], // guling
];
const settle = (cubes) => {
  const min = [0, 1, 2].map((k) => Math.min(...cubes.map((c) => c[k])));
  return cubes.map((c) => c.map((v, k) => v - min[k])).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
};
export const turnCubes = (cubes, axis) => settle(cubes.map(TURN[axis]));
export const silhouette = (cubes) => [...new Set(cubes.map(([x, y]) => `${x},${y}`))].sort().join(' ');
const FORMS = [
  [[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 1, 0], [2, 1, 1]],
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [1, 2, 1], [1, 0, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1], [2, 1, 1]],
  [[0, 0, 0], [0, 1, 0], [1, 1, 0], [2, 1, 0], [2, 2, 0], [0, 0, 1]],
];
/** Putaran terpendek dari satu posisi ke bayangan tujuan. */
function turnsTo(cubes, goal) {
  const seen = new Set([JSON.stringify(cubes)]);
  const queue = [[cubes, []]];
  for (const [at, path] of queue) {
    if (silhouette(at) === goal) return path;
    for (let axis = 0; axis < 3; axis++) {
      const next = turnCubes(at, axis);
      const key = JSON.stringify(next);
      if (!seen.has(key)) { seen.add(key); queue.push([next, [...path, axis]]); }
    }
  }
  return [];
}

/* ---------- Sakelar menurut buku aturan ---------- */

export const WIRES = ['merah', 'kuning', 'hijau', 'biru'];
function fuseAnswer({ c, star, base, many }) {
  return c.map((color, i) => {
    let up = base[color];
    if (star[i]) up = 1 - up;
    if (many === color && c.filter((x) => x === color).length > 1 && c.lastIndexOf(color) === i) up = 1 - up;
    return up;
  });
}

const pad = (n) => String(n).padStart(2, '0');
export const clockText = (minutes) => { const t = ((minutes % 720) + 720) % 720; return `${pad(Math.floor(t / 60) || 12)}.${pad(t % 60)}`; };

const check = (s, good) => { if (good) s.ok = 1; else s.miss = (s.miss ?? 0) + 1; return { fx: good ? 'good' : 'bad' }; };

export const KINDS = {
  /** Beberapa gelang bernilai, lalu tuas untuk memeriksa. `word` = teka-teki sandi huruf. */
  dial: {
    init(o, rnd) {
      const values = valuesOf(o);
      const a = o.word ? [...o.word].map((l) => values.indexOf(l)) : o.answer ? [...o.answer] : times(o.n, () => rnd(values.length));
      return { a, v: differ(a, values.length, rnd), ...(o.word ? { map: shuffle(times(8, (i) => i), rnd) } : {}) };
    },
    pub: (s) => ({ v: s.v, miss: s.miss ?? 0 }),
    secret(s, o, part) {
      if (part === 'sandi') return { word: s.a.map((v) => s.map[v]) };
      if (part === 'kunci') return { key: s.map };
      if (part === 'rel0' || part === 'rel1') { // hubungan antar gelang, dibagi dua
        const values = valuesOf(o);
        const lines = s.a.map((v, i) => {
          if (!i) return `${o.slots[0]}: ${NAMES[o.set]?.[values[v]] ?? values[v]}.`;
          const k = (v - s.a[i - 1] + values.length) % values.length;
          return k ? `${o.slots[i]}: ${k} ${o.unit} setelah ${o.slots[i - 1]}.` : `${o.slots[i]}: sama dengan ${o.slots[i - 1]}.`;
        });
        return { lines: lines.filter((_, i) => i % 2 === (part === 'rel0' ? 0 : 1)) };
      }
      return { a: split(s.a, part) };
    },
    parts: (o) => (o.word?.length ?? o.answer?.length ?? o.n) + 1,
    act(s, i, o) {
      if (i === s.a.length) return check(s, same(s.a, s.v));
      s.v[i] = (s.v[i] + 1) % valuesOf(o).length;
      return { fx: 'turn' };
    },
    solved: (s) => Boolean(s.ok),
    next(s) { const i = s.v.findIndex((v, k) => v !== s.a[k]); return i < 0 ? s.a.length : i; },
  },
  /** Jam yang harus disetel. Jamnya dihitung dari dua potong cerita. */
  clock: {
    init(o, rnd) {
      const start = 60 + rnd(130) * 5;
      const spans = o.spans.map(([lo, hi]) => lo + rnd(Math.floor((hi - lo) / 5) + 1) * 5);
      const t = (((start + spans.reduce((sum, v, i) => sum + v * (o.minus?.includes(i) ? -1 : 1), 0)) % 720) + 720) % 720;
      const a = [Math.floor(t / 60), (t % 60) / 5];
      return { start, spans, a, v: differ(a, 12, rnd) };
    },
    pub: (s) => ({ v: s.v, miss: s.miss ?? 0 }),
    secret: (s, o, part) => ({ lines: o.lines[part].map((l) => l.replace('{mulai}', clockText(s.start)).replace(/\{(\d)\}/g, (_, i) => String(s.spans[i]))) }),
    parts: () => 3,
    act(s, i) {
      if (i === 2) return check(s, same(s.a, s.v));
      s.v[i] = (s.v[i] + 1) % 12;
      return { fx: 'turn' };
    },
    solved: (s) => Boolean(s.ok),
    next(s) { const i = s.v.findIndex((v, k) => v !== s.a[k]); return i < 0 ? 2 : i; },
  },
  /** Katup yang masing-masing menggerakkan beberapa jarum sekaligus. */
  gauge: {
    init(o, rnd) {
      const fx = times(o.n, (i) => times(o.m, (j) => (i % o.m === j ? 1 + rnd(2) : rnd(3) ? 0 : 1 + rnd(2))));
      const sol = times(o.n, () => rnd(3));
      if (!sol.some(Boolean)) sol[0] = 1;
      const s = { fx, sol, v: times(o.n, () => 0) };
      s.goal = KINDS.gauge.read(s, sol);
      return s;
    },
    read: (s, v) => s.fx[0].map((_, j) => v.reduce((sum, k, i) => sum + k * s.fx[i][j], 0)),
    pub: (s) => ({ v: s.v }),
    secret: (s) => ({ now: KINDS.gauge.read(s, s.v), goal: s.goal, max: Math.max(...s.fx[0].map((_, j) => s.fx.reduce((sum, r) => sum + r[j] * 2, 0))) }),
    parts: (o) => o.n,
    act(s, i) { s.v[i] = (s.v[i] + 1) % 3; return { fx: 'turn' }; },
    solved: (s) => same(KINDS.gauge.read(s, s.v), s.goal),
    next: (s) => s.v.findIndex((v, i) => v !== s.sol[i]),
  },
  /** Pipa tertutup: yang memutar tidak melihat isinya. */
  pipes: {
    init(o, rnd) {
      const { cols, rows } = o;
      const from = rnd(rows);
      let [x, y, came] = [0, from, 8];
      const shape = times(cols * rows, () => rnd(3));
      const sol = shape.map(() => rnd(4));
      const fit = (need) => { for (const k of [0, 1]) for (let r = 0; r < 4; r++) if (spin(SHAPES[k], r) === need) return [k, r]; return [2, 0]; };
      let lastY = 0;
      while (x < cols) {
        const ways = [[1, 0, 2, 8]];
        if (y > 0 && lastY <= 0) ways.push([0, -1, 1, 4]);
        if (y < rows - 1 && lastY >= 0) ways.push([0, 1, 4, 1]);
        const [dx, dy, out, back] = ways[rnd(ways.length)];
        const i = y * cols + x;
        [shape[i], sol[i]] = fit(came | out);
        x += dx;
        if (x < cols) y += dy;
        lastY = dy;
        came = back;
      }
      const s = { shape, sol, from, to: y, rot: sol.map((r) => (r + 1 + rnd(3)) % 4), turns: shape.map(() => 0) };
      if (flow(s, o).done) s.rot[from * cols] = (s.rot[from * cols] + 1) % 4;
      return s;
    },
    pub: (s) => ({ turns: s.turns }),
    secret: (s, o) => ({ shape: s.shape, rot: s.rot, from: s.from, to: s.to, wet: flow(s, o).wet }),
    parts: (o) => o.cols * o.rows,
    act(s, i) { s.rot[i] = (s.rot[i] + 1) % 4; s.turns[i] += 1; return { fx: 'turn' }; },
    solved: (s, o) => flow(s, o).done,
    next: (s) => s.rot.findIndex((r, i) => r !== s.sol[i]),
  },
  /** Urutan nada atau tombol. `split` = langkah ganjil dan genap ditekan orang yang berbeda. */
  seq: {
    init(o, rnd) {
      const song = [];
      while (song.length < o.long) {
        const k = rnd(o.n);
        if (song.at(-1) !== k) song.push(k);
      }
      return { song, at: 0 };
    },
    pub: (s) => ({ at: s.at, long: s.song.length, miss: s.miss ?? 0 }),
    secret: (s, o, part) => ({ song: part === 'terang' ? s.song.map((v, i) => (i % 2 ? v : null)) : part === 'gema' ? s.song.map((v, i) => (i % 2 ? null : v)) : s.song }),
    parts: (o) => o.n,
    act(s, i, o, role) {
      const turn = o.split ? ['terang', 'gema'][s.at % 2] : null;
      if (turn && turn !== role) return 'Sekarang giliran temanmu.';
      if (s.song[s.at] !== i) { s.at = 0; s.miss = (s.miss ?? 0) + 1; return { fx: 'bad', note: i }; }
      s.at += 1;
      return { fx: 'note', note: i };
    },
    solved: (s) => s.at >= s.song.length,
    next: (s, o) => (o.split ? { i: s.song[s.at], role: ['terang', 'gema'][s.at % 2] } : s.song[s.at]),
  },
  /** Menata benda menurut petunjuk yang terbagi dua. `answer` = urutan tetap dari cerita. */
  order: {
    init(o, rnd) {
      const n = o.names.length;
      const a = o.answer ?? shuffle(times(n, (i) => i), rnd);
      let p = shuffle(times(n, (i) => i), rnd);
      if (same(p, a)) p = [...p.slice(1), p[0]];
      return { a: [...a], p, sel: null, say: o.answer ? null : riddle(a, o.names, rnd) };
    },
    pub: (s) => ({ p: s.p, sel: s.sel, miss: s.miss ?? 0 }),
    secret: (s, o, part) => ({ lines: o.lines ? o.lines[part] : s.say[part] }),
    parts: (o) => o.names.length + 1,
    act(s, i) {
      if (i === s.p.length) return check(s, same(s.a, s.p));
      if (s.sel === null) s.sel = i;
      else {
        [s.p[s.sel], s.p[i]] = [s.p[i], s.p[s.sel]];
        s.sel = null;
      }
      return { fx: 'turn' };
    },
    solved: (s) => Boolean(s.ok),
    next(s) {
      const i = s.p.findIndex((v, k) => v !== s.a[k]);
      if (i < 0) return s.sel === null ? s.p.length : s.sel;
      if (s.sel === null) return i;
      const v = s.a.indexOf(s.p[s.sel]);
      return v === s.sel ? s.sel : v;
    },
  },
  /** Timbangan: pilih beban yang jumlahnya pas. */
  scale: {
    init(o, rnd) {
      const w = shuffle(times(12, (i) => i + 1), rnd).slice(0, o.n);
      const sol = shuffle(times(o.n, (i) => i), rnd).slice(0, o.pick ?? 3);
      return { w, sol, goal: sol.reduce((sum, i) => sum + w[i], 0), on: times(o.n, () => 0), tilt: null };
    },
    pub: (s) => ({ on: s.on, tilt: s.tilt, miss: s.miss ?? 0 }),
    secret: (s, o, part) => (part === 'tujuan' ? { goal: s.goal } : { w: split(s.w, part), ...(part === 'ganjil' ? {} : { goal: s.goal }) }),
    parts: (o) => o.n + 1,
    act(s, i) {
      if (i === s.on.length) {
        s.tilt = Math.sign(s.on.reduce((sum, on, k) => sum + on * s.w[k], 0) - s.goal);
        return check(s, s.tilt === 0);
      }
      s.on[i] = 1 - s.on[i];
      s.tilt = null;
      return { fx: 'turn' };
    },
    solved: (s) => Boolean(s.ok),
    next(s) { const i = s.on.findIndex((v, k) => v !== (s.sol.includes(k) ? 1 : 0)); return i < 0 ? s.on.length : i; },
  },
  /** Deretan sakelar berwarna; artinya ada di buku aturan yang dipegang temannya. */
  fuse: {
    init(o, rnd) {
      const base = Object.fromEntries(shuffle(WIRES, rnd).map((c, i) => [c, i < 2 ? 0 : 1]));
      const s = { c: times(o.n, () => WIRES[rnd(4)]), star: times(o.n, () => (rnd(3) ? 0 : 1)), base, many: WIRES[rnd(4)] };
      if (s.c.filter((c) => c === s.many).length < 2) { s.c[0] = s.many; s.c[o.n - 1] = s.many; }
      s.a = fuseAnswer(s);
      return { ...s, v: differ(s.a, 2, rnd) };
    },
    pub: (s) => ({ c: s.c, star: s.star, v: s.v, miss: s.miss ?? 0 }),
    secret: (s) => ({
      lines: [
        ...WIRES.map((c) => `Kabel ${c}: sakelar ke ${s.base[c] ? 'ATAS' : 'BAWAH'}.`),
        'Kabel berbintang: kebalikan dari aturan warnanya.',
        `Kalau kabel ${s.many} lebih dari satu, yang paling kanan dibalik sekali lagi.`,
      ],
    }),
    parts: (o) => o.n + 1,
    act(s, i) {
      if (i === s.v.length) return check(s, same(s.a, s.v));
      s.v[i] = 1 - s.v[i];
      return { fx: 'turn' };
    },
    solved: (s) => Boolean(s.ok),
    next(s) { const i = s.v.findIndex((v, k) => v !== s.a[k]); return i < 0 ? s.a.length : i; },
  },
  /** Kisi lampu. `plus` = satu tekanan juga membalik tetangganya. */
  grid: {
    init(o, rnd) {
      const n = o.cols * o.rows;
      const a = times(n, () => (rnd(5) < 2 ? 1 : 0));
      if (!a.some(Boolean)) a[rnd(n)] = 1;
      const s = { a, v: o.plus ? [...a] : times(n, () => 0), press: o.plus ? times(n, () => 0) : [...a] };
      if (o.plus) for (const i of shuffle(times(n, (k) => k), rnd).slice(0, o.plus)) { KINDS.grid.flip(s, i, o); s.press[i] = 1; }
      return s;
    },
    flip(s, i, o) {
      const [x, y] = [i % o.cols, Math.floor(i / o.cols)];
      for (const [dx, dy] of o.plus ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx >= 0 && ny >= 0 && nx < o.cols && ny < o.rows) s.v[ny * o.cols + nx] ^= 1;
      }
    },
    pub: (s) => ({ v: s.v }),
    secret: (s, o, part) => ({ a: part === 'kiri' ? s.a.map((v, i) => (i % o.cols < o.cols / 2 ? v : null)) : part === 'kanan' ? s.a.map((v, i) => (i % o.cols < o.cols / 2 ? null : v)) : s.a }),
    parts: (o) => o.cols * o.rows,
    act(s, i, o) { KINDS.grid.flip(s, i, o); s.press[i] ^= 1; return { fx: 'turn' }; },
    solved: (s) => same(s.a, s.v),
    next: (s) => s.press.indexOf(1),
  },
  /** Benda yang diputar sampai bayangannya cocok. */
  shadow: {
    init(o, rnd) {
      const form = settle(FORMS[o.form ?? rnd(FORMS.length)]);
      let goalAt = form;
      for (let i = 0; i < 9; i++) goalAt = turnCubes(goalAt, rnd(3));
      const goal = silhouette(goalAt);
      let cubes = form;
      for (let i = 0; i < 40 && (i < 3 || turnsTo(cubes, goal).length < 2); i++) cubes = turnCubes(cubes, rnd(3));
      return { cubes, goal };
    },
    pub: (s) => ({ cubes: s.cubes }),
    secret: (s) => ({ now: silhouette(s.cubes), goal: s.goal }),
    parts: () => 3,
    act(s, i) { s.cubes = turnCubes(s.cubes, i); return { fx: 'turn', note: i }; },
    solved: (s) => silhouette(s.cubes) === s.goal,
    next: (s) => turnsTo(s.cubes, s.goal)[0] ?? 0,
  },
  /** Gelombang yang disamakan: tinggi, rapat, dan geseran. */
  wave: {
    init(o, rnd) {
      const size = [5, 5, 4];
      const a = size.map((n) => rnd(n));
      const v = size.map((n, i) => (a[i] + 1 + rnd(n - 1)) % n);
      return { a, v };
    },
    pub: (s) => ({ v: s.v }),
    secret: (s) => ({ now: s.v, goal: s.a }),
    parts: () => 3,
    act(s, i) { s.v[i] = (s.v[i] + 1) % [5, 5, 4][i]; return { fx: 'turn' }; },
    solved: (s) => same(s.a, s.v),
    next: (s) => s.v.findIndex((v, i) => v !== s.a[i]),
  },
  /** Cermin besar di lantai ruangan. */
  beam: {
    init(o, rnd) {
      const all = beamStates(o);
      const m = all[rnd(all.length)];
      const far = new Map();
      for (const k of all) {
        const { exit } = trace(o, k);
        if (exit && exit !== `w${o.from}`) far.set(exit, Math.min(far.get(exit) ?? 99, k.filter((v, i) => v !== m[i]).length));
      }
      const most = Math.max(...far.values());
      const good = [...far].filter(([, d]) => d >= Math.min(2, most)).map(([e]) => e);
      return { m, goal: good[rnd(good.length)], exits: [...far.keys()].sort() };
    },
    pub: (s) => ({ m: s.m, exits: s.exits }),
    secret: (s, o, part) => (part === 'tujuan' ? { goal: s.goal, exits: s.exits } : { m: s.m, ...trace(o, s.m) }),
    parts: (o) => o.cells.length,
    act(s, i) { s.m[i] = 1 - s.m[i]; return { fx: 'turn' }; },
    solved: (s, o) => trace(o, s.m).exit === s.goal,
    next(s, o) {
      const good = beamStates(o).filter((k) => trace(o, k).exit === s.goal).sort((a, b) => a.filter((v, i) => v !== s.m[i]).length - b.filter((v, i) => v !== s.m[i]).length)[0];
      return good.findIndex((v, i) => v !== s.m[i]);
    },
  },
  /** Dua tuas berjauhan yang harus dipegang bersamaan, satu orang satu. */
  pair: {
    init: () => ({ on: [0, 0] }),
    pub: (s) => ({ on: s.on }),
    parts: () => 2,
    act(s, i, o, role) {
      if (i !== ['terang', 'gema'].indexOf(role)) return 'Yang ini untuk temanmu.';
      s.on[i] = 1 - s.on[i];
      return { fx: 'turn' };
    },
    solved: (s) => s.on.every(Boolean),
    next: (s) => (s.on[0] ? { i: 1, role: 'gema' } : { i: 0, role: 'terang' }),
  },
  /** Pilihan berdua: baru jadi kalau dua-duanya memilih yang sama. */
  choice: {
    init: () => ({ vote: { terang: null, gema: null } }),
    pub: (s) => ({ vote: s.vote }),
    parts: (o) => o.options.length,
    act(s, i, o, role) { s.vote[role] = i; return { fx: 'turn' }; },
    solved: (s) => s.vote.terang !== null && s.vote.terang === s.vote.gema,
    next: (s, o) => ({ i: o.pick ?? 0, role: s.vote.terang === (o.pick ?? 0) ? 'gema' : 'terang' }),
  },
  /** Tuas biasa, atau tempat memasang barang dari tas (`takes`). */
  lever: {
    init: () => ({ ok: 0 }),
    pub: (s) => ({ on: s.ok }),
    parts: () => 1,
    act(s) { s.ok = 1; return { fx: 'good' }; },
    solved: (s) => Boolean(s.ok),
    next: () => 0,
  },
  /** Ubin aman: diselesaikan dengan berjalan, bukan ditekan. */
  path: {
    init(o, rnd) {
      let c = rnd(o.cols);
      const safe = [];
      for (let r = 0; r < o.rows; r++) {
        safe.push([c, r]);
        if (r === o.rows - 1) break;
        let to = rnd(o.cols);
        if (r % 2 === 0 && to === c) to = (c + 1) % o.cols;
        while (c !== to) { c += Math.sign(to - c); safe.push([c, r]); }
      }
      return { safe: safe.map(([x, y]) => y * o.cols + x), step: 0 };
    },
    pub: (s) => ({ falls: s.falls ?? 0 }),
    secret: (s) => ({ safe: s.safe }),
    parts: () => 0,
    solved: (s) => Boolean(s.ok),
  },
  /** Labirin: yang di dalam tidak melihat jalan, yang di luar melihat petanya. */
  maze: {
    init(o, rnd) {
      const n = o.cols * o.rows;
      const open = times(n, () => 0); // 1 = tembus ke timur, 2 = tembus ke selatan
      const seen = new Set([0]);
      const stack = [0];
      while (stack.length) {
        const at = stack.at(-1);
        const [x, y] = [at % o.cols, Math.floor(at / o.cols)];
        const ways = STEPS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < o.cols && b < o.rows && !seen.has(b * o.cols + a));
        if (!ways.length) { stack.pop(); continue; }
        const [a, b] = ways[rnd(ways.length)];
        const to = b * o.cols + a;
        if (a !== x) open[Math.min(at, to)] |= 1; else open[Math.min(at, to)] |= 2;
        seen.add(to);
        stack.push(to);
      }
      return { open, goal: o.goal ?? rnd(o.cols) };
    },
    pub: (s) => ({ open: s.open, goal: s.goal }),
    secret: (s) => ({ open: s.open, goal: s.goal }),
    parts: () => 0,
    solved: (s) => Boolean(s.ok),
  },
};
