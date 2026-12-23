// Data dunia & aturan yang dipakai bersama oleh server.js dan klien.
// Ubah posisi perabot di sini, lalu sesuaikan gambarnya di scene.js.

export const W = 1400;
export const H = 800;

export const FLOOR = { left: 40, right: 1360, top: 345, bottom: 775 };

// x,y = posisi avatar saat duduk; exitX,exitY = titik di lantai untuk duduk/berdiri.
export const SEATS = {
  left: { x: 588, y: 560, exitX: 580, exitY: 615, dir: 'right' },
  right: { x: 812, y: 560, exitX: 820, exitY: 615, dir: 'left' },
};
export const SIT_RANGE = 90;

export const SPAWNS = [
  { x: 640, y: 720 },
  { x: 760, y: 720 },
];

// Area yang tidak bisa diinjak (dihitung dari titik kaki avatar).
export const OBSTACLES = [
  { x: 530, y: 490, w: 340, h: 98 }, // meja berdua + kursi
  { x: 1050, y: 300, w: 350, h: 108 }, // konter kopi
  { x: 208, y: 622, w: 164, h: 62 }, // bantal kucing
  { x: 98, y: 425, w: 64, h: 32 }, // lampu lantai
  { x: 1245, y: 700, w: 90, h: 50 }, // tanaman kanan
  { x: 0, y: 720, w: 125, h: 80 }, // tanaman kiri
];

export const STATUSES = {
  fokus: 'Lagi fokus',
  sapa: 'Boleh disapa',
  rebahan: 'Rebahan',
};

export const EMOTES = ['wave', 'coffee', 'heart', 'nod', 'sleepy'];

export const COLORS = {
  '#c8553d': 'Bata',
  '#e0a03b': 'Madu',
  '#6f9a6a': 'Lumut',
  '#3f8f95': 'Toska',
  '#5b74c4': 'Denim',
  '#9a6bb5': 'Lavender',
  '#d7819b': 'Mawar',
  '#d9d2c5': 'Gandum',
};

export const NOTE_COLORS = ['#f6d978', '#f2a9a0', '#a9d6b8', '#a8c8ec'];

export const LIMITS = { name: 16, chat: 240, note: 120, notes: 20 };

export const CODE_PATTERN = /^[A-Z0-9]{4,10}$/;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function clampToFloor(x, y) {
  return { x: clamp(x, FLOOR.left, FLOOR.right), y: clamp(y, FLOOR.top, FLOOR.bottom) };
}

export function isBlocked(x, y) {
  if (x < FLOOR.left || x > FLOOR.right || y < FLOOR.top || y > FLOOR.bottom) return true;
  return OBSTACLES.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h);
}

/* ---------- Pencarian jalur (BFS di grid + pelurusan garis) ---------- */

const CELL = 20;
const COLS = W / CELL;
const ROWS = H / CELL;
const center = (i) => ({ x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL });
const FREE = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = center(i);
  return !isBlocked(c.x, c.y);
});

function nearestFreeCell(x, y) {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < FREE.length; i++) {
    if (!FREE[i]) continue;
    const c = center(i);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function lineIsClear(a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

/** Mengembalikan daftar titik yang harus dilalui dari `from` ke dekat `to`. */
export function findPath(from, to) {
  let goal = clampToFloor(to.x, to.y);
  const goalCell = nearestFreeCell(goal.x, goal.y);
  if (isBlocked(goal.x, goal.y)) goal = center(goalCell);
  if (lineIsClear(from, goal)) return [goal];

  const startCell = nearestFreeCell(from.x, from.y);
  const prev = new Int32Array(FREE.length).fill(-1);
  prev[startCell] = startCell;
  const queue = [startCell];
  for (let q = 0; q < queue.length && prev[goalCell] === -1; q++) {
    const cur = queue[q];
    const cx = cur % COLS;
    const cy = Math.floor(cur / COLS);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const next = ny * COLS + nx;
      if (!FREE[next] || prev[next] !== -1) continue;
      if (dx && dy && (!FREE[cy * COLS + nx] || !FREE[ny * COLS + cx])) continue; // jangan potong sudut
      prev[next] = cur;
      queue.push(next);
    }
  }
  if (prev[goalCell] === -1) return [];

  const cells = [];
  for (let c = goalCell; c !== startCell; c = prev[c]) cells.push(center(c));
  const points = [from, center(startCell), ...cells.reverse(), goal];

  const path = [];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !lineIsClear(points[i], points[j])) j--;
    path.push(points[j]);
    i = j;
  }
  return path;
}
