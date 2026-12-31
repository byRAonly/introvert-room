// Aturan & data fitur "Kita berdua" yang dipakai bersama oleh couple-server.js dan klien.
import { isBlocked } from './world.js';

export const US = {
  letter: 1500, letterTitle: 40, letters: 100, letterYears: 10,
  answer: 500, memory: 160, dayName: 30, days: 12, parcelNote: 120, parcels: 6, catName: 14,
};

/* ---------- Gestur berdua ---------- */

// `say` = kelanjutan "Ani mengajakmu ..."
export const GESTURES = {
  hold: { label: 'Gandengan', say: 'bergandengan tangan', end: 'Lepas gandengan' },
  hug: { label: 'Peluk', say: 'berpelukan', end: 'Lepas pelukan' },
  dance: { label: 'Dansa', say: 'berdansa pelan', end: 'Selesai berdansa' },
  lean: { label: 'Bersandar', say: 'bersandar di bahumu', end: 'Duduk tegak' },
};
export const TOUCH_RANGE = 90; // sedekat ini baru bisa mulai
export const HAND = 36; // jarak dua orang yang bergandengan
const GAP = { hold: HAND, hug: 25, dance: 34 };

/** Posisi berdua di sekitar `a`: [kiri, kanan], dan selalu di lantai yang kosong. */
export function besides(kind, a, b) {
  const gap = GAP[kind];
  const aLeft = a.x <= b.x;
  for (const left of [aLeft, !aLeft]) {
    for (const lift of [0, 14, -14, 30, -30]) {
      const other = { x: a.x + (left ? gap : -gap), y: a.y + lift };
      if (!isBlocked(other.x, other.y) && !isBlocked(a.x, a.y)) return { a: { x: a.x, y: a.y }, b: other, aLeft: left };
    }
  }
  return null;
}

/** Yang digandeng ikut tertarik kalau jaraknya melebihi panjang lengan. */
export function leash(lead, tail) {
  const dx = tail.x - lead.x;
  const dy = tail.y - lead.y;
  const d = Math.hypot(dx, dy);
  if (d <= HAND) return { x: tail.x, y: tail.y };
  for (let k = HAND; k > 0; k -= 6) {
    const p = { x: lead.x + (dx / d) * k, y: lead.y + (dy / d) * k };
    if (!isBlocked(p.x, p.y)) return p;
  }
  return { x: lead.x, y: lead.y };
}

/* ---------- Titipan ---------- */

export const PARCELS = {
  coffee: { label: 'Kopi hangat', got: 'kopi hangat' },
  flower: { label: 'Bunga', got: 'bunga' },
  hug: { label: 'Pelukan', got: 'pelukan' },
};
export const FLOWER_DAYS = 4; // lama bunganya segar di vas

/* ---------- Kucing ---------- */

export const CAT_LEVELS = [
  { meals: 0, label: 'Anak kucing', size: 0.68 },
  { meals: 3, label: 'Kucing kecil', size: 0.78 },
  { meals: 8, label: 'Kucing remaja', size: 0.89 },
  { meals: 16, label: 'Kucing dewasa', size: 1 },
  { meals: 30, label: 'Kucing gembul', size: 1.12 },
];
export const catLevel = (meals) => CAT_LEVELS.findLastIndex((l) => meals >= l.meals);
// `level` = tingkat tumbuh yang membukanya
export const WEARS = {
  bell: { label: 'Kalung lonceng', level: 1 },
  scarf: { label: 'Syal', level: 1 },
  flower: { label: 'Mahkota bunga', level: 2 },
  glasses: { label: 'Kacamata', level: 3 },
  hat: { label: 'Topi pesta', level: 3 },
  crown: { label: 'Mahkota raja', level: 4 },
};

/* ---------- Rasi bintang kenangan ---------- */

// Titik 0-100; tiap kenangan mengisi satu titik sesuai urutannya. `lines` = pasangan titik yang dihubungkan.
const ring = (n) => Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
export const SHAPES = [
  { name: 'Hati', points: [[50, 30], [62, 16], [78, 14], [90, 28], [86, 48], [70, 68], [50, 88], [30, 68], [14, 48], [10, 28], [22, 14], [38, 16]], lines: ring(12) },
  { name: 'Kucing', points: [[18, 12], [34, 32], [50, 29], [66, 32], [82, 12], [86, 44], [76, 72], [50, 88], [24, 72], [14, 44], [37, 52], [63, 52]], lines: ring(10) },
  { name: 'Cangkir', points: [[16, 36], [68, 36], [66, 64], [56, 84], [28, 84], [18, 64], [82, 42], [88, 56], [78, 68], [32, 22], [42, 10], [52, 22]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 7], [7, 8], [8, 2], [9, 10], [10, 11]] },
  { name: 'Payung', points: [[50, 8], [72, 16], [90, 40], [70, 34], [50, 40], [30, 34], [10, 40], [28, 16], [50, 62], [50, 82], [62, 90], [70, 80]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [4, 8], [8, 9], [9, 10], [10, 11]] },
  { name: 'Rumah', points: [[50, 8], [86, 40], [76, 40], [76, 88], [60, 88], [60, 62], [42, 62], [42, 88], [24, 88], [24, 40], [14, 40], [70, 12]], lines: [...ring(11), [0, 11]] },
  { name: 'Perahu', points: [[48, 8], [48, 64], [82, 58], [70, 34], [16, 56], [30, 32], [8, 70], [92, 70], [78, 88], [22, 88], [36, 80], [64, 80]], lines: [[0, 1], [0, 3], [3, 2], [2, 1], [0, 5], [5, 4], [4, 1], [6, 7], [7, 8], [8, 9], [9, 6], [10, 11]] },
  { name: 'Kupu-kupu', points: [[50, 28], [68, 10], [90, 18], [86, 44], [64, 52], [80, 74], [62, 88], [50, 66], [38, 88], [20, 74], [36, 52], [14, 44], [10, 18], [32, 10]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 0], [0, 7]] },
  { name: 'Selamanya', points: [[50, 50], [62, 32], [78, 28], [92, 42], [92, 58], [78, 72], [62, 68], [38, 32], [22, 28], [8, 42], [8, 58], [22, 72], [38, 68]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [0, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 0]] },
];
export const MAX_STARS = SHAPES.reduce((sum, s) => sum + s.points.length, 0);
/** Kenangan ke-n ada di rasi mana dan titik ke berapa. */
export function starPlace(n) {
  let shape = 0;
  while (shape < SHAPES.length - 1 && n >= SHAPES[shape].points.length) n -= SHAPES[shape++].points.length;
  return { shape, point: n };
}
export const shapeStart = (shape) => SHAPES.slice(0, shape).reduce((sum, s) => sum + s.points.length, 0);

/* ---------- Bioskop sofa ---------- */

/** ID video dari tautan YouTube apa pun, atau null. */
export function videoId(text) {
  const value = String(text ?? '').trim();
  if (/^[\w-]{11}$/.test(value)) return value;
  const found = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})(?![\w-])/i.exec(value);
  return found ? found[1] : null;
}
