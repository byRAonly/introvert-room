// Rakit balok: ukuran, warna, model, dan aturan tumpukan. Dipakai bersama oleh server.js dan klien.
// Balok = { x, y, z, w, d, c }: sudut kiri-belakang, lapisan, lebar, kedalaman, nomor warna.

export const BRICKS = {
  n: 12, // tonjolan per sisi alas
  layers: 14,
  max: 500, // balok dalam rakitan bebas
  colors: [
    ['Merah', '#d1493f'], ['Jingga', '#ee8c3a'], ['Kuning', '#f5c838'], ['Hijau', '#55a35f'], ['Toska', '#2f9f9d'],
    ['Biru', '#4373c9'], ['Ungu', '#9160bd'], ['Merah muda', '#f0a0bd'], ['Putih', '#f7f2e8'], ['Abu-abu', '#a2a8b3'],
    ['Hitam', '#3b3745'], ['Cokelat', '#8f5f3f'], ['Krem', '#f3caa2'], ['Biru muda', '#93d3ef'],
  ],
  sizes: [[2, 4], [2, 3], [2, 2], [1, 6], [1, 4], [1, 3], [1, 2], [1, 1]], // yang besar didahulukan
};
const { n: N, sizes: SIZES } = BRICKS;
const [RED, ORANGE, YELLOW, , TEAL, BLUE, PURPLE, PINK, WHITE, GREY, BLACK, BROWN, CREAM, SKY] = BRICKS.colors.keys();

/* ---------- Model: tokoh orisinal ruangan ini ---------- */
// Tiap baris mewarnai kotak [x, y, z, lebar, kedalaman, tinggi, warna]; baris berikutnya menimpa. y besar = depan.
// Nomor balok ikut tersimpan di rakitan orang, jadi jangan ubah model yang sudah dipakai; tambahkan yang baru.
const DESIGNS = {
  hujan: {
    title: 'Kapten Hujan',
    shape: [
      [3, 3, 0, 6, 1, 7, BLUE], // jubah
      [3, 4, 0, 2, 4, 1, BLACK], [7, 4, 0, 2, 4, 1, BLACK], [3, 4, 1, 2, 3, 2, BLUE], [7, 4, 1, 2, 3, 2, BLUE],
      [3, 4, 3, 6, 3, 4, YELLOW], [5, 6, 4, 2, 1, 1, SKY], [5, 6, 5, 1, 1, 1, SKY],
      [1, 5, 5, 2, 1, 1, YELLOW], [1, 5, 6, 1, 1, 2, CREAM],
      [10, 5, 0, 1, 1, 1, BLACK], [10, 5, 1, 1, 1, 4, RED], [10, 5, 5, 1, 1, 1, BROWN], [9, 5, 6, 2, 1, 1, YELLOW],
      [4, 4, 7, 4, 3, 3, CREAM], [4, 6, 8, 1, 1, 1, BLACK], [7, 6, 8, 1, 1, 1, BLACK],
      [3, 3, 10, 6, 5, 1, YELLOW], [4, 4, 11, 4, 3, 1, YELLOW], [5, 4, 12, 2, 2, 1, YELLOW],
    ],
  },
  lentera: {
    title: 'Nona Lentera',
    shape: [
      [3, 3, 0, 6, 5, 1, PINK], [3, 3, 1, 6, 5, 1, PURPLE], [4, 3, 2, 4, 4, 3, PURPLE], [5, 6, 2, 2, 1, 3, PINK],
      [4, 4, 5, 4, 3, 2, PURPLE], [2, 5, 6, 8, 1, 1, PURPLE],
      [2, 5, 7, 1, 1, 1, CREAM], [2, 5, 8, 1, 1, 1, BLACK], [2, 5, 9, 1, 1, 2, YELLOW], [2, 5, 11, 1, 1, 1, BLACK], [9, 5, 7, 1, 1, 1, CREAM],
      [4, 4, 7, 4, 3, 3, CREAM], [4, 4, 7, 4, 1, 3, BROWN], [4, 6, 8, 1, 1, 1, BLACK], [7, 6, 8, 1, 1, 1, BLACK],
      [4, 4, 10, 4, 3, 1, BROWN], [5, 4, 11, 2, 2, 1, BROWN], [5, 4, 12, 1, 1, 1, YELLOW],
    ],
  },
  oyen: {
    title: 'Oyen Super',
    shape: [
      [3, 2, 0, 6, 1, 5, TEAL], [3, 3, 0, 6, 5, 4, ORANGE], [3, 3, 2, 1, 4, 1, BROWN], [8, 3, 2, 1, 4, 1, BROWN],
      [5, 7, 0, 2, 1, 4, WHITE], [3, 8, 0, 2, 1, 1, WHITE], [7, 8, 0, 2, 1, 1, WHITE],
      [9, 3, 0, 2, 1, 1, ORANGE], [10, 3, 1, 1, 1, 3, ORANGE], [10, 3, 4, 1, 1, 1, WHITE],
      [3, 3, 4, 6, 5, 1, TEAL], [5, 7, 4, 2, 1, 1, YELLOW],
      [2, 3, 5, 8, 5, 4, ORANGE], [4, 7, 5, 4, 1, 1, WHITE], [5, 7, 6, 2, 1, 1, PINK],
      [2, 7, 7, 8, 1, 1, TEAL], [3, 7, 7, 1, 1, 1, BLACK], [8, 7, 7, 1, 1, 1, BLACK], [5, 4, 8, 2, 4, 1, BROWN],
      [2, 4, 9, 2, 2, 1, ORANGE], [8, 4, 9, 2, 2, 1, ORANGE], [2, 4, 10, 1, 1, 1, PINK], [9, 4, 10, 1, 1, 1, PINK],
    ],
  },
  kopi: {
    title: 'Robo Kopi',
    shape: [
      [3, 3, 0, 2, 5, 1, BLACK], [7, 3, 0, 2, 5, 1, BLACK], [3, 3, 1, 6, 5, 1, GREY], [2, 4, 1, 8, 2, 1, GREY],
      [3, 3, 2, 6, 5, 5, WHITE], [4, 7, 5, 4, 1, 1, TEAL], [4, 7, 3, 1, 1, 1, RED], [7, 7, 3, 1, 1, 1, YELLOW], [5, 7, 2, 2, 1, 2, BROWN],
      [2, 4, 2, 1, 2, 4, GREY], [9, 4, 2, 1, 2, 4, GREY], [2, 4, 6, 1, 2, 1, RED], [9, 4, 6, 1, 2, 1, RED],
      [4, 4, 7, 4, 3, 1, GREY], [3, 3, 8, 6, 5, 4, RED], [4, 7, 10, 1, 1, 1, WHITE], [7, 7, 10, 1, 1, 1, WHITE], [5, 7, 9, 2, 1, 1, BLACK],
      [9, 5, 9, 2, 1, 1, RED], [10, 5, 10, 1, 1, 1, RED], [9, 5, 11, 2, 1, 1, RED],
      [4, 4, 11, 4, 3, 1, BROWN], [5, 5, 12, 1, 1, 1, WHITE], [6, 4, 12, 1, 1, 2, WHITE],
    ],
  },
};

const cellsOf = ({ x, y, w, d }) => {
  const cells = [];
  for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) cells.push([i, j]);
  return cells;
};

/** Pecah bentuk menjadi balok, lapis demi lapis. Tiap balok menumpang di setidaknya satu tonjolan di bawahnya. */
function toBricks(shape) {
  const layers = Array.from({ length: BRICKS.layers }, () => new Map());
  for (const [x, y, z, w, d, h, c] of shape) {
    for (let k = z; k < z + h; k++) for (const [i, j] of cellsOf({ x, y, w, d })) layers[k].set(j * N + i, c);
  }
  const bricks = [];
  layers.forEach((layer, z) => {
    const left = new Map(layer);
    const stands = (key) => z === 0 || layers[z - 1].has(key);
    /** Balok-balok yang mungkin menutup satu petak. Arahnya berselang tiap lapisan, supaya saling mengunci. */
    const options = (key) => {
      const [cx, cy] = [key % N, Math.floor(key / N)];
      const found = [];
      for (const [a, b] of SIZES) {
        for (const [w, d] of z % 2 ? [[a, b], [b, a]] : [[b, a], [a, b]]) {
          for (let y = cy - d + 1; y <= cy; y++) {
            for (let x = cx - w + 1; x <= cx; x++) {
              if (x < 0 || y < 0 || x + w > N || y + d > N) continue;
              const keys = cellsOf({ x, y, w, d }).map(([i, j]) => j * N + i);
              if (keys.every((k) => left.get(k) === left.get(key)) && keys.some(stands)) found.push({ x, y, z, w, d, c: left.get(key), keys });
            }
          }
        }
      }
      return found;
    };
    while (left.size) {
      // Petak yang menjorok dipasang lebih dulu, mulai dari yang pilihannya paling sedikit
      const hanging = [...left.keys()].filter((k) => !stands(k)).map((k) => options(k)).sort((a, b) => a.length - b.length);
      const pool = hanging[0] ?? options(Math.min(...left.keys()));
      // Pilih yang terbesar, asalkan petak menjorok lainnya tetap punya tumpuan
      const best = pool.sort((a, b) => b.w * b.d - a.w * a.d).find(({ keys }) => {
        const color = left.get(keys[0]);
        keys.forEach((k) => left.delete(k));
        const safe = [...left.keys()].every((k) => stands(k) || options(k).length);
        keys.forEach((k) => left.set(k, color));
        return safe;
      });
      if (!best) throw new Error(`Ada balok melayang di lapisan ${z}`);
      const { keys, ...brick } = best;
      keys.forEach((k) => left.delete(k));
      bricks.push(brick);
    }
  });
  return bricks;
}

export const MODELS = Object.fromEntries(Object.entries(DESIGNS).map(([key, { title, shape }]) => [key, { title, bricks: toBricks(shape) }]));

/* ---------- Aturan ---------- */

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

/** Lapisan tempat balok mendarat kalau dijatuhkan dari atas. */
export const landing = (bricks, brick) => bricks.reduce((z, b) => (overlaps(b, brick) ? Math.max(z, b.z + 1) : z), 0);

/** Lapisan yang sedang dikerjakan pada model; null = selesai. `has(n)` = balok nomor n sudah terpasang. */
export function currentLayer(model, has) {
  const next = model.bricks.findIndex((_, n) => !has(n)); // sudah urut dari bawah
  return next < 0 ? null : model.bricks[next].z;
}

/** Balok bebas dari klien; null kalau ukuran, warna, atau posisinya tidak sah. */
export function cleanBrick(data) {
  const { x, y, w, d, c } = data ?? {};
  if (![x, y, w, d, c].every(Number.isInteger) || !BRICKS.colors[c]) return null;
  if (!SIZES.some(([a, b]) => (a === w && b === d) || (a === d && b === w))) return null;
  return x >= 0 && y >= 0 && x + w <= N && y + d <= N ? { x, y, w, d, c } : null;
}
