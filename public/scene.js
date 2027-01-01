// Semua gambar ruangan: murni Canvas 2D, tanpa aset eksternal.
import { CAT_SPOTS, PAINT, W, H, ITEM_MS, SEATS, SIP_MS, VR_MS } from './world.js';
import { ICONS } from './icons.js';
import {
  CALENDAR, DESK, drawBowl, drawCalendar, drawConfetti, drawDesk, drawHungry, drawPartyWall, drawWearBehind, drawWearFront, partyItems,
} from './scene-us.js';
import { BOWL, BOWL_AT } from './world.js';
import { CAT_LEVELS } from './us-data.js';

const TAU = Math.PI * 2;
// Lantai digambar lebih panjang dari dunia supaya area di balik tombol bawah tidak kosong.
const DRAW_H = H + 180;
const FONT = 'ui-rounded, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

const WINDOW = { x: 370, y: 40, w: 660, h: 200 };
const BOARD = { x: 1085, y: 46, w: 190, h: 136 };
const HOME = CAT_SPOTS[0];
const VINYL = { x: 945, y: 358 };
const EASEL = { x: 458, y: 370 };
const TABLE = { x: 700, y: 566, top: 518 };
const FLOOR_LAMP = { x: 130, y: 442 };

const CLOCK = { x: 311, y: 132, r: 25 };
const LANTERN = { x: 1085, y: 670 };
const GUITAR = { x: 1290, y: 608 };
const BEAN_COLORS = { bean1: '#b5654a', bean2: '#4f7f7c', bean3: '#c9973f', bean4: '#7d6a9c' };

// Ukuran area klik per jenis tempat duduk: [setengah lebar, ke atas, ke bawah]
const SEAT_AREA = { chair: [45, 105, 30], sofa: [44, 88, 14], stool: [30, 44, 12], bean: [46, 58, 16] };
const SEAT_LABEL = { chair: 'Duduk di meja', sofa: 'Duduk di sofa', stool: 'Duduk di konter', bean: 'Rebahan di bean bag' };

/** Area yang bisa diklik (koordinat dunia); yang lebih atas didahulukan. */
/** Hadiah petualangan yang sudah didapat ruangan ini: 'music' (kotak musik), 'ribbon' (pita kucing), dan 'clock' (lukisan menara). */
const gifts = new Set();
export const setGifts = (list) => {
  gifts.clear();
  for (const gift of list) gifts.add(gift);
};
const MUSIC_BOX = { x: 1238, y: 270 };

export const HOTSPOTS = [
  { type: 'cat', label: 'Elus kucing', x: 0, y: 0, w: 150, h: 95 }, // posisinya mengikuti kucing; harus tetap yang pertama
  { type: 'clock', label: 'Masuk ke balik jam', x: CLOCK.x - 34, y: CLOCK.y - 34, w: 68, h: 68 },
  { type: 'musicbox', gift: 'music', label: 'Putar kotak musik', x: MUSIC_BOX.x - 22, y: MUSIC_BOX.y - 46, w: 44, h: 54 },
  { type: 'vinyl', label: 'Pilih lagu', x: VINYL.x - 72, y: VINYL.y - 86, w: 144, h: 92 },
  { type: 'easel', label: 'Papan gambar bersama', x: EASEL.x - 50, y: EASEL.y - 122, w: 100, h: 126 },
  { type: 'board', label: 'Papan catatan', x: BOARD.x - 8, y: BOARD.y - 8, w: BOARD.w + 16, h: BOARD.h + 16 },
  { type: 'item', item: 'guitar', label: 'Main gitar', x: GUITAR.x - 32, y: GUITAR.y - 105, w: 64, h: 115 },
  { type: 'item', item: 'water', label: 'Ambil air', x: 1082, y: 175, w: 104, h: 125 },
  { type: 'item', item: 'coffee', label: 'Buat kopi', x: 1188, y: 198, w: 190, h: 102 },
  { type: 'item', item: 'book', label: 'Ambil buku', x: 60, y: 66, w: 215, h: 268 },
  ...Object.entries(SEATS).map(([seat, s]) => {
    const [half, up, down] = SEAT_AREA[s.kind];
    return { type: 'seat', seat, label: SEAT_LABEL[s.kind], x: s.x - half, y: s.y - up, w: half * 2, h: up + down };
  }),
  { type: 'table', label: 'Main di meja', x: 625, y: 440, w: 150, h: 145 },
  { type: 'letters', label: 'Rak surat', x: DESK.x - 124, y: DESK.top - 32, w: 108, h: 84 },
  { type: 'parcels', label: 'Titip sesuatu', x: DESK.x - 14, y: DESK.top - 36, w: 138, h: 88 },
  { type: 'calendar', label: 'Hari spesial', x: CALENDAR.x - 6, y: CALENDAR.y - 8, w: CALENDAR.w + 12, h: CALENDAR.h + 14 },
  { type: 'bowl', label: 'Beri makan kucing', x: BOWL_AT.x - 26, y: BOWL_AT.y - 22, w: 52, h: 36 },
  { type: 'window', label: 'Lihat bintang dari atap', x: WINDOW.x, y: WINDOW.y, w: WINDOW.w, h: WINDOW.h },
];

/** Benda yang diberi label saat tombol bantuan ditekan; tempat duduk sejenis cukup satu label. */
export const GUIDE = HOTSPOTS.filter((h) => !h.gift).filter((h) => !h.seat || ['sofa1', 'stool1', 'bean2'].includes(h.seat));

/** Avatar di titik itu (badannya, bukan lantai di kakinya). */
export const personAt = (list, x, y) => [...list].sort((a, b) => b.y - a.y).find((p) => {
  const feet = p.y - (SEATS[p.seat] ? 14 : 0);
  return Math.abs(x - p.x) < 21 && y < feet - 12 && y > feet - 84;
}) ?? null;

export const hotspotAt = (x, y) =>
  HOTSPOTS.find((h) => (!h.gift || gifts.has(h.gift)) && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) ?? null;

/** Benda di sekitar pemain untuk stick controller, yang paling pas lebih dulu. */
export function spotsNear({ x, y, dir }) {
  const [fx, fy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir] ?? [0, 0];
  const list = [];
  for (const h of HOTSPOTS) {
    if (h.gift && !gifts.has(h.gift)) continue;
    const [cx, cy] = [h.x + h.w / 2 - x, h.y + h.h / 2 - y];
    const side = Math.max(h.x - x, 0, x - h.x - h.w);
    const tall = Math.max(h.y - y, 0, y - h.y - h.h);
    const far = side * 2 + tall * 0.5;
    if (far > 110) continue;
    // Yang di belakang punggung belakangan. Jam dan kotak musik kecil di antara benda besar, jadi didahulukan
    const behind = cx * fx + cy * fy < 0 ? 30 : 0;
    list.push({ h, s: far + Math.abs(cx) * 0.15 + behind - (h.type === 'clock' ? 90 : h.gift ? 25 : 0) + (h.type === 'window' ? 70 : 0) });
  }
  return list.sort((a, b) => a.s - b.s).map(({ h }) => h);
}

/* ---------- Alat bantu ---------- */

export function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const shadeCache = new Map();
/** amt < 0 menggelapkan, amt > 0 menerangkan. */
function shade(hex, amt) {
  const key = hex + amt;
  if (!shadeCache.has(key)) {
    const n = parseInt(hex.slice(1), 16);
    const to = amt < 0 ? 0 : 255;
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (to - c) * Math.abs(amt)));
    shadeCache.set(key, `rgb(${ch})`);
  }
  return shadeCache.get(key);
}

export function box(c, x, y, w, h, r, fill) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

export function oval(c, x, y, rx, ry, fill) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

export function glow(c, x, y, r, rgb, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.38})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

const iconPaths = new Map();
function drawIcon(c, name, x, y, size, color) {
  if (!iconPaths.has(name)) iconPaths.set(name, new Path2D(ICONS[name]));
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = color;
  c.lineWidth = 2.2;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(iconPaths.get(name));
  c.restore();
}

/* ---------- Lapisan statis (dirender sekali per ukuran layar) ---------- */

export const SKIES = {
  night: { sky: ['#141a38', '#2c3160', '#5a4770'], far: '#2b2f58', near: '#1c2044', lit: 1 },
  dawn: { sky: ['#4a5a8c', '#c98f98', '#f3c08e'], far: '#7d7396', near: '#4c4a70', lit: 0.45 },
  day: { sky: ['#7ea6c8', '#a9c6d8', '#d5e0e0'], far: '#8ea5b8', near: '#64809a', lit: 0 },
  dusk: { sky: ['#3d3a72', '#b0607c', '#f09a63'], far: '#5d4776', near: '#33284f', lit: 0.75 },
};

export function drawCity(c, { sky, far, near, lit }) {
  const { x, y, w, h } = WINDOW;
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  sky.forEach((color, i) => gradient.addColorStop([0, 0.6, 1][i], color));
  c.fillStyle = gradient;
  c.fillRect(x, y, w, h);

  const rand = rng(77);
  const layers = [
    { color: far, min: 60, max: 135, lit: 0.12, light: 'rgba(255,214,150,.45)' },
    { color: near, min: 35, max: 105, lit: 0.26, light: 'rgba(255,203,128,.85)' },
  ];
  for (const layer of layers) {
    let bx = x - 10;
    while (bx < x + w) {
      const bw = 34 + rand() * 46;
      const bh = layer.min + rand() * (layer.max - layer.min);
      const top = y + h - bh;
      c.fillStyle = layer.color;
      c.fillRect(bx, top, bw, bh);
      if (rand() > 0.6) c.fillRect(bx + bw / 2 - 1, top - 16, 2, 16);
      for (let wy = top + 8; wy < y + h - 6; wy += 11) {
        for (let wx = bx + 6; wx < bx + bw - 7; wx += 10) {
          if (rand() > layer.lit) continue;
          const cool = rand() > 0.85;
          c.fillStyle = lit === 0 ? 'rgba(235,245,250,.4)' : cool ? 'rgba(150,200,255,.7)' : layer.light;
          c.globalAlpha = lit || 1;
          c.fillRect(wx, wy, 4, 5);
          c.globalAlpha = 1;
        }
      }
      bx += bw + 2 + rand() * 9;
    }
  }
  // Bokeh lampu jalan yang kabur di balik kaca basah
  for (let i = 0; i < 24; i++) {
    const rgb = ['255,176,92', '255,120,110', '140,190,255'][Math.floor(rand() * 3)];
    oval(c, x + rand() * w, y + h - 6 - rand() * 44, 4 + rand() * 9, 4 + rand() * 9, `rgba(${rgb},${(0.1 + rand() * 0.2) * lit})`);
  }
}

function drawShelf(c) {
  const x = 60, y = 66, w = 215, h = 268;
  box(c, x - 6, y + h - 6, w + 12, 14, 6, 'rgba(0,0,0,.3)');
  box(c, x, y, w, h, 6, '#5a3826');
  box(c, x + 10, y + 10, w - 20, h - 20, 3, '#2c1b17');
  const rand = rng(41);
  const covers = ['#a8493a', '#c98d3c', '#54785a', '#3f6f7c', '#7d5b8c', '#c9b79a', '#8a4f5e', '#405080'];
  for (let row = 0; row < 4; row++) {
    const base = y + 10 + (row + 1) * 62;
    let bx = x + 15;
    const stop = x + w - 24 - (row === 0 ? 28 : row % 2 ? 46 : 0);
    while (bx < stop) {
      const bw = 8 + rand() * 9;
      const bh = 34 + rand() * 16;
      box(c, bx, base - bh, bw, bh, 1.5, covers[Math.floor(rand() * covers.length)]);
      c.fillStyle = 'rgba(255,240,210,.35)';
      c.fillRect(bx + 2, base - bh + 6, bw - 4, 2);
      bx += bw + 1.5;
      if (rand() > 0.88) bx += 9;
    }
    if (row === 0) {
      // Air freshener menggantikan 1 buku di pojok kanan rak paling atas
      const ax = x + w - 34;
      box(c, ax - 7, base - 28, 14, 28, 4, '#eef7f4');
      box(c, ax - 5, base - 33, 10, 6, 2, '#78c2ad');
      oval(c, ax + 3, base - 30, 2, 2, '#3a5a52');
    }
    if (row === 1) {
      box(c, stop + 16, base - 18, 20, 18, 4, '#c17a52');
      for (const a of [-0.7, 0, 0.7]) {
        c.save();
        c.translate(stop + 26, base - 18);
        c.rotate(a);
        oval(c, 0, -10, 5, 11, '#6d9a66');
        c.restore();
      }
    }
    if (row === 3) {
      box(c, stop + 10, base - 27, 32, 27, 4, '#d8c4a0');
      oval(c, stop + 26, base - 14, 9, 9, '#4a3a38');
      oval(c, stop + 26, base - 14, 3, 3, '#c98d3c');
    }
    c.fillStyle = '#6d4630';
    c.fillRect(x + 8, base, w - 16, 6);
  }
}

function drawCounter(c) {
  const x = 1080, w = 300, top = 268;
  oval(c, x + w / 2, 398, w / 2 + 10, 12, 'rgba(0,0,0,.32)');
  box(c, x, 296, w, 100, 5, '#4d3230');
  for (let i = 0; i < 5; i++) box(c, x + 10 + i * 57, 310, 50, 76, 4, '#5f403a');
  box(c, x - 8, top, w + 16, 34, 6, '#a06b45');
  c.fillStyle = '#bb8157';
  c.fillRect(x - 2, top + 3, w + 4, 5);

  // Mesin espresso
  const m = 1296;
  box(c, m - 40, 206, 84, 78, 8, '#8f9aa3');
  box(c, m - 40, 206, 84, 20, 8, '#c0c8cc');
  box(c, m - 30, 238, 64, 34, 4, '#343a44');
  box(c, m - 14, 236, 10, 14, 2, '#c0c8cc');
  box(c, m + 12, 236, 10, 14, 2, '#c0c8cc');
  box(c, m - 17, 258, 16, 12, 3, '#f0e4d0');
  oval(c, m - 27, 216, 4, 4, '#ff9a5a');
  oval(c, m - 15, 216, 4, 4, '#8bd08a');
  // Dispenser & galon air
  const gx = 1132;
  box(c, gx - 22, 232, 44, 50, 6, '#e6edf2');
  box(c, gx - 16, 246, 32, 26, 4, '#343a44');
  box(c, gx - 9, 250, 5, 9, 2, '#5ba4cf');
  box(c, gx + 4, 250, 5, 9, 2, '#d96b5a');
  box(c, gx - 10, 264, 20, 4, 2, '#c0c8cc');
  box(c, gx - 8, 224, 16, 10, 3, '#4c99c4');
  box(c, gx - 19, 178, 38, 48, 9, 'rgba(130, 205, 238, 0.55)');
  box(c, gx - 15, 194, 30, 30, 6, 'rgba(110, 195, 235, 0.45)');
  strokePath(c, 'rgba(255,255,255,.45)', 2.5, () => {
    c.moveTo(gx - 12, 188);
    c.lineTo(gx - 12, 218);
  });
  for (let i = 0; i < 3; i++) box(c, 1194, 271 - i * 11, 26, 11, 3, i % 2 ? '#d7819b' : '#f0e4d0');
}

function drawMusicBox(c, t, playing) {
  const { x, y } = MUSIC_BOX;
  box(c, x - 16, y - 16, 32, 20, 4, '#7a3f4e');
  box(c, x - 13, y - 13, 26, 14, 3, '#a9596a');
  oval(c, x, y - 17, 15, 4, '#e9c07a');
  // Burung kukuk kecil di atasnya, berputar saat lagunya main
  const turn = playing ? Math.cos(t * 3) : 1;
  oval(c, x, y - 26, 7 * Math.max(0.35, Math.abs(turn)), 7, '#5f9fd0');
  oval(c, x, y - 35, 5, 5, '#5f9fd0');
  oval(c, x + 5 * turn, y - 34, 2.6, 1.6, '#f0a13c');
  if (!playing) return;
  glow(c, x, y - 24, 46, '255,220,140', 0.4);
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.5 + i / 3) % 1;
    c.globalAlpha = 1 - p;
    c.fillStyle = ['#f08a7c', '#f3d272', '#7cc7c4'][i];
    c.font = `700 16px ${FONT}`;
    c.textAlign = 'center';
    c.fillText('\u266a', x + Math.sin(p * 6 + i * 2) * 16, y - 44 - p * 40);
  }
  c.globalAlpha = 1;
}

function drawSill(c) {
  const { x, y, w, h } = WINDOW;
  // Pot & buku di ambang jendela
  box(c, x + 24, y + h - 10, 26, 20, 4, '#c17a52');
  for (const a of [-0.9, -0.3, 0.3, 0.9]) {
    c.save();
    c.translate(x + 37, y + h - 10);
    c.rotate(a);
    oval(c, 0, -13, 5, 14, '#5f8f63');
    c.restore();
  }
  box(c, x + w - 84, y + h, 56, 9, 2, '#3f6f7c');
  box(c, x + w - 78, y + h - 8, 46, 8, 2, '#c9b79a');
}

function drawStatic(c) {
  // Dinding
  const wall = c.createLinearGradient(0, 0, 0, 330);
  wall.addColorStop(0, '#4d3e58');
  wall.addColorStop(1, '#725363');
  c.fillStyle = wall;
  c.fillRect(0, 0, W, 330);
  c.fillStyle = 'rgba(255,235,220,.035)';
  for (let x = 0; x < W; x += 56) c.fillRect(x, 0, 28, 330);

  // Lantai kayu gelap
  c.fillStyle = '#5c3d31';
  c.fillRect(0, 322, W, DRAW_H - 322);
  const rand = rng(9);
  const tones = ['#613f32', '#583a2f', '#66443a', '#533529'];
  for (let y = 322, row = 0; y < DRAW_H; row++) {
    const rowH = 26 + row * 2.2;
    for (let x = -rand() * 200; x < W; ) {
      const len = 150 + rand() * 170;
      c.fillStyle = tones[Math.floor(rand() * tones.length)];
      c.fillRect(x, y, len - 2, rowH - 2);
      c.fillStyle = 'rgba(30,14,12,.2)';
      c.fillRect(x + 12, y + rowH * (0.25 + rand() * 0.5), len * (0.3 + rand() * 0.45), 1.2);
      x += len;
    }
    y += rowH;
  }
  box(c, 0, 312, W, 16, 0, '#3f2a2b');
  c.fillStyle = 'rgba(0,0,0,.22)';
  c.fillRect(0, 328, W, 9);

  // Karpet
  oval(c, 700, 580, 338, 150, 'rgba(20,8,14,.3)');
  oval(c, 700, 574, 334, 147, '#8c4a44');
  oval(c, 700, 574, 314, 136, '#d3a873');
  oval(c, 700, 574, 304, 131, '#7a3d42');
  oval(c, 700, 574, 226, 96, '#8f4f49');
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    oval(c, 700 + Math.cos(a) * 265, 574 + Math.sin(a) * 113, 7, 4.5, i % 2 ? '#d3a873' : '#4f7f7c');
  }

  // Karpet kecil pojok bean bag
  oval(c, 1085, 676, 196, 92, 'rgba(20,8,14,.28)');
  oval(c, 1085, 671, 192, 89, '#3f5a66');
  oval(c, 1085, 671, 178, 80, '#c9b48a');
  oval(c, 1085, 671, 171, 76, '#4a6874');

  drawShelf(c);

  // Kusen jendela + pemandangan
  const { x, y, w, h } = WINDOW;
  box(c, x - 16, y - 14, w + 32, h + 30, 6, '#54342a');
  box(c, x - 26, y + h + 8, w + 52, 16, 4, '#7a4e38');
  // Papan gabus (kertasnya digambar dinamis)
  box(c, BOARD.x - 9, BOARD.y - 5, BOARD.w + 18, BOARD.h + 18, 6, 'rgba(0,0,0,.25)');
  box(c, BOARD.x - 9, BOARD.y - 9, BOARD.w + 18, BOARD.h + 18, 6, '#6d4630');
  box(c, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 2, '#b98a5a');
  for (let i = 0; i < 220; i++) {
    c.fillStyle = rand() > 0.5 ? 'rgba(90,55,30,.28)' : 'rgba(255,225,180,.2)';
    c.fillRect(BOARD.x + rand() * (BOARD.w - 3), BOARD.y + rand() * (BOARD.h - 3), 2, 2);
  }

  drawCounter(c);
}

/* ---------- Perabot dinamis ---------- */

export function drawPlant(c, x, y, size, t, phase) {
  oval(c, x, y, 32 * size, 9 * size, 'rgba(0,0,0,.3)');
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const leaves = [[-1.15, 50], [-0.7, 66], [-0.28, 80], [0.12, 86], [0.5, 74], [0.9, 60], [1.25, 46]];
  leaves.forEach(([angle, len], i) => {
    c.save();
    c.translate(0, -36);
    c.rotate(angle + Math.sin(t * 0.8 + phase + i) * 0.025);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-15, -len * 0.55, 0, -len);
    c.quadraticCurveTo(15, -len * 0.55, 0, 0);
    c.fillStyle = i % 2 ? '#5d8f60' : '#4b7a55';
    c.fill();
    c.strokeStyle = 'rgba(220,240,200,.25)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(0, -len * 0.86);
    c.stroke();
    c.restore();
  });
  c.beginPath();
  c.moveTo(-25, -38);
  c.lineTo(25, -38);
  c.lineTo(18, 0);
  c.quadraticCurveTo(0, 6, -18, 0);
  c.closePath();
  c.fillStyle = '#b7704b';
  c.fill();
  box(c, -28, -44, 56, 11, 4, '#cc8259');
  c.restore();
}

function drawFloorLamp(c, level) {
  const { x, y } = FLOOR_LAMP;
  oval(c, x, y, 28, 9, 'rgba(0,0,0,.32)');
  oval(c, x, y - 3, 20, 7, '#2d2430');
  c.fillStyle = '#3b303c';
  c.fillRect(x - 2.5, y - 168, 5, 166);
  c.beginPath();
  c.moveTo(x - 20, y - 212);
  c.lineTo(x + 20, y - 212);
  c.lineTo(x + 36, y - 160);
  c.quadraticCurveTo(x, y - 151, x - 36, y - 160);
  c.closePath();
  c.fillStyle = level > 0.5 ? '#ffcf9c' : '#e3b378';
  c.fill();
}

const FUR = { main: '#d9914f', face: '#e5a261', dark: '#b9713a', tail: '#c98144', cream: '#f7e0c0', line: '#5a3324' };
const ROLL_MS = 3800;
const HOP_MS = 360;

function strokePath(c, color, width, draw) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  draw();
  c.stroke();
}

let bigBow = false; // pita kucing raksasa di petualangan
function drawBow(c) {
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 17);
    c.quadraticCurveTo(s * 9, 8, s * 14, 12);
    c.quadraticCurveTo(s * 16, 19, s * 13, 25);
    c.quadraticCurveTo(s * 7, 25, 0, 17);
    c.fillStyle = '#e8606a';
    c.fill();
  }
  oval(c, 0, 17.5, 3.6, 3.4, '#b83f50');
}
let catWear = null; // aksesori kucing ruangan; hanya terisi selama drawCat
/** Kucing ruangan untuk halaman kucing; (0,0) = lantai di bawahnya. */
export function drawRoomCat(c, { level, wear }, t) {
  const { size } = CAT_LEVELS[level];
  oval(c, 0, 2, 50 * size, 9 * size, 'rgba(0,0,0,.28)');
  c.save();
  c.scale(size, size);
  catWear = wear;
  drawCatCurled(c, t, 1, 0);
  catWear = null;
  c.restore();
}
export const setCatName = (name) => {
  HOTSPOTS[0].label = name ? `Elus ${name}` : 'Elus kucing';
  HOTSPOTS.find((h) => h.type === 'bowl').label = name ? `Beri makan ${name}` : 'Beri makan kucing';
};
/** Kucing ruangan versi raksasa: 'curled', 'walking', atau 'sitting'. */
export function drawBigCat(c, kind, t, happy, bow) {
  bigBow = bow;
  if (kind === 'curled') drawCatCurled(c, t, happy, 0);
  else drawCatWalking(c, kind === 'walking' ? t : 0);
  bigBow = false;
}

/** Kepala kucing di titik (0,0). happy: 0 = tidur, 1 = senang. */
function drawCatHead(c, t, happy, angry = false) {
  const necklace = catWear === 'bell' || catWear === 'scarf'; // menggantikan pitanya
  if ((gifts.has('ribbon') && !necklace) || bigBow) drawBow(c);
  const twitch = angry ? Math.sin(t * 24) * 3 : Math.sin(t * 13) * 2.5 * happy;
  for (const s of [-1, 1]) {
    for (const [k, fill] of [[1, FUR.main], [0.55, '#eab3a0']]) {
      c.beginPath();
      c.moveTo(s * (10 + 7 * k), -6 - (1 - k) * 6);
      c.lineTo(s * (angry ? 19 : 15) + twitch * s * k, (angry ? -8 : -13) - (angry ? 10 : 14) * k);
      c.lineTo(s * (10 - 7 * k), -13 - (1 - k) * 2);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
  }
  drawWearBehind(c, catWear);
  oval(c, 0, 0, 20, 16, FUR.face);
  for (const x of [-5, 0, 5]) strokePath(c, FUR.dark, 2.4, () => { c.moveTo(x, -14); c.lineTo(x * 0.8, -9); });
  oval(c, 0, 6, 9, 6, FUR.cream);
  oval(c, 0, 2.5, 2.4, 1.8, '#a5524a');
  for (const s of [-1, 1]) {
    if (angry) {
      strokePath(c, FUR.line, 2, () => {
        c.moveTo(s * 5, -2);
        c.lineTo(s * 13, -5);
      });
      oval(c, s * 9, 1.5, 2.3, 2.6, '#d9534f');
    } else {
      if (happy > 0.05) oval(c, s * 13, 5.5, 4, 2.4, `rgba(235,95,95,${happy * 0.5})`);
      const open = happy > 0.45; // tidur: merem ke bawah, senang: mata melengkung ke atas
      strokePath(c, FUR.line, 1.9, () => c.arc(s * 9, open ? 1 : -3, 4, open ? Math.PI : 0, open ? TAU : Math.PI));
    }
    strokePath(c, 'rgba(255,245,230,.6)', 1, () => {
      c.moveTo(s * 11, 6);
      c.lineTo(s * 25, 4);
      c.moveTo(s * 11, 8);
      c.lineTo(s * 24, 10);
    });
  }
  strokePath(c, FUR.line, 1.5, () => {
    c.moveTo(-4, 6);
    c.quadraticCurveTo(-2, 9, 0, 6);
    c.quadraticCurveTo(2, 9, 4, 6);
  });
  drawWearFront(c, catWear);
}

function drawCatCurled(c, t, lift, press) {
  const breathe = Math.sin(t * 1.7) * 1.4;
  // Badan menggepeng saat ditekan tangan
  const ry = 23 + breathe - press * 3;
  const rx = 40 + press * 3;
  // Ekor: melingkar saat tidur, tegak berayun saat senang
  const sway = Math.sin(t * 3.4) * 9 * lift;
  const mix = (a, b) => a + (b - a) * lift;
  const tail = () => strokePath(c, FUR.tail, 11, () => {
    c.moveTo(38, -12);
    c.bezierCurveTo(mix(32, 60), mix(-2, -18), mix(18, 50 + sway), mix(8, -44), mix(-8 + Math.sin(t * 0.9) * 4, 60 + sway * 1.6), mix(-1, -62));
  });
  if (lift > 0.5) tail();
  oval(c, 6, 2 - ry, rx, ry, FUR.main);
  for (let i = 0; i < 3; i++) {
    strokePath(c, FUR.dark, 4, () => {
      c.moveTo(6 + i * 12, -41 - breathe + i * 3 + press * 5);
      c.lineTo(9 + i * 12, -30 + i * 2 + press * 3);
    });
  }
  if (lift <= 0.5) tail();
  // Kaki depan muncul dan memijat bantal bergantian
  for (const s of [-1, 1]) {
    oval(c, -27 + s * 9, -2 - Math.max(0, Math.sin(t * 7) * s) * 5 * lift, 7 * lift, 5 * lift, FUR.cream);
  }
  c.save();
  c.translate(-27 + press * 3, -19 - lift * 13 + press * 3);
  c.rotate(Math.sin(t * 3) * 0.09 * lift + press * 0.12);
  drawCatHead(c, t, lift);
  c.restore();
}

function drawCatRolled(c, t) {
  const wiggle = Math.sin(t * 8);
  c.rotate(wiggle * 0.035);
  strokePath(c, FUR.tail, 11, () => {
    c.moveTo(38, -14);
    c.quadraticCurveTo(62, -8, 66, -24 + wiggle * 8);
  });
  oval(c, 8, -20, 42, 21, FUR.main);
  oval(c, 8, -25, 30, 14, FUR.cream);
  [-16, 0, 20, 34].forEach((x, i) => {
    const kick = Math.sin(t * 8 + i * 1.7) * 5;
    strokePath(c, FUR.main, 10, () => {
      c.moveTo(x, -32);
      c.lineTo(x + kick * 0.6, -48 + kick);
    });
    oval(c, x + kick * 0.6, -50 + kick, 6, 5.4, FUR.cream);
    oval(c, x + kick * 0.6, -51 + kick, 2.6, 2.2, '#e79a94');
  });
  c.save();
  c.translate(-36, -19);
  c.rotate(-0.75 + wiggle * 0.07);
  drawCatHead(c, t, 1);
  c.restore();
}

function drawCushion(c) {
  const { x, y } = HOME;
  oval(c, x, y + 10, 74, 25, 'rgba(0,0,0,.3)');
  oval(c, x, y + 3, 70, 25, '#46686e');
  oval(c, x, y - 4, 62, 20, '#5d868a');
}

/** Kucing berjalan menghadap kiri; dibalik lewat scale untuk ke kanan. */
function drawCatWalking(c, t, angry = false) {
  const step = t * (angry ? 16 : 11);
  strokePath(c, FUR.tail, angry ? 10 : 8, () => {
    c.moveTo(27, -27);
    c.quadraticCurveTo(44, -34, 40 + Math.sin(t * (angry ? 14 : 4)) * 5, angry ? -64 : -58);
  });
  [[-19, 0], [-11, Math.PI], [15, Math.PI], [23, 0]].forEach(([x, phase], i) => {
    const swing = Math.sin(step + phase) * 6;
    strokePath(c, i % 2 ? FUR.dark : FUR.main, 7, () => { c.moveTo(x, -16); c.lineTo(x + swing, -3 - Math.max(0, Math.cos(step + phase)) * 4); });
  });
  const bob = Math.sin(step * 2) * 1.2;
  oval(c, 3, -25 + bob, 31, 13, FUR.main);
  for (const x of [-4, 7, 18]) strokePath(c, FUR.dark, 3.5, () => { c.moveTo(x, -37 + bob); c.lineTo(x + 2, -29 + bob); });
  c.save();
  c.translate(-29, -37 + bob);
  c.scale(0.86, 0.86);
  drawCatHead(c, t, 1, angry);
  c.restore();
}

/** `cat` = { x, y, moving, dir, edge, lift, press, rollAt, angryUntil, size, wear, hungry } */
function drawCat(c, t, now, cat) {
  // Tumbuh dari titik kakinya, jadi tetap menapak di lantai
  c.save();
  c.translate(cat.x, cat.y);
  c.scale(cat.size, cat.size);
  c.translate(-cat.x, -cat.y);
  catWear = cat.wear;
  drawCatPose(c, t, now, cat);
  catWear = null;
  if (now < (cat.angryUntil ?? 0)) {
    const pulse = 1 + Math.sin(t * 16) * 0.12;
    c.save();
    c.translate(cat.x + (cat.dir < 0 ? -24 : 24), cat.y - 62);
    c.scale(pulse, pulse);
    strokePath(c, '#ff6b6b', 2.4, () => {
      c.moveTo(-6, -2); c.lineTo(-2, -6); c.lineTo(2, -2);
      c.moveTo(2, 2); c.lineTo(6, -2);
      c.moveTo(-6, 4); c.lineTo(-2, 8);
    });
    c.restore();
  }
  c.restore();
}
function drawCatPose(c, t, now, cat) {
  const angry = now < (cat.angryUntil ?? 0);
  const { x, y } = cat;
  const home = !cat.moving && x === HOME.x && y === HOME.y;
  if (!home) oval(c, x, y + 1, cat.moving ? 34 : 48, cat.moving ? 8 : 12, 'rgba(0,0,0,.28)');
  if (cat.moving) {
    c.save();
    c.translate(x, y);
    const rise = 0.7 + 0.3 * cat.edge; // bangkit & merebah pelan
    c.scale(cat.dir < 0 ? 1 : -1, rise);
    drawCatWalking(c, t, angry);
    c.restore();
    return;
  }

  if (x === BOWL.x && y === BOWL.y && now >= cat.awakeUntil) { // makan: kepalanya mengangguk ke mangkuk
    c.save();
    c.translate(x + 6, y);
    c.rotate(-0.13 - Math.max(0, Math.sin(t * 5)) * 0.05);
    drawCatWalking(c, 0);
    c.restore();
    return;
  }

  // Berguling: lompat kecil di awal & akhir menyamarkan pergantian pose
  const age = now - cat.rollAt;
  const hopAge = age < HOP_MS ? age : age - (ROLL_MS - HOP_MS);
  const hop = hopAge > 0 && hopAge < HOP_MS ? Math.sin((hopAge / HOP_MS) * Math.PI) : 0;
  const rolled = age > HOP_MS / 2 && age < ROLL_MS - HOP_MS / 2;

  c.save();
  c.translate(x + Math.sin(t * 75) * 0.6 * cat.lift, y - hop * 20); // getaran dengkur
  c.scale(1 - hop * 0.08, 1 + hop * 0.1);
  if (rolled) drawCatRolled(c, t);
  else drawCatCurled(c, t, cat.lift, cat.press);
  c.restore();

  if (cat.lift < 0.15) {
    c.fillStyle = 'rgba(255,240,220,.7)';
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.35 + i * 0.5) % 1;
      c.globalAlpha = Math.sin(p * Math.PI) * 0.8;
      c.font = `700 ${11 + p * 7}px ${FONT}`;
      c.fillText('z', x - 41 - p * 13, y - 43 - p * 32);
    }
    c.globalAlpha = 1;
  }
}

/** Meja kecil dengan piringan hitam; piringan ditaruh saat lagu dipilih & diangkat saat musik mati. */
function drawVinyl(c, t, playing, vinylAnim, now) {
  const { x, y } = VINYL;
  oval(c, x, y + 4, 82, 10, 'rgba(0,0,0,.3)');
  for (const s of [-1, 1]) box(c, x + s * 60 - 4, y - 10, 8, 14, 2, '#3a2420');
  box(c, x - 72, y - 46, 144, 40, 5, '#6b4230');
  for (const s of [-1, 1]) {
    box(c, x + s * 35 - 31, y - 41, 62, 30, 3, '#7d5039');
    oval(c, x + s * 9, y - 26, 2.4, 2.4, '#d3a873');
  }
  box(c, x - 76, y - 53, 152, 10, 4, '#91603f');
  // Pemutar
  box(c, x - 44, y - 66, 74, 17, 4, '#c8553d');
  // Alas piringan (terlihat saat piringan diangkat)
  oval(c, x - 12, y - 66, 29, 10, '#3a3140');
  oval(c, x - 12, y - 66, 3, 1.4, '#d8d2c8');

  const animAge = vinylAnim ? (now - vinylAnim.at) / 550 : 1;
  const animActive = vinylAnim && animAge >= 0 && animAge < 1;
  const eased = animActive ? animAge * animAge * (3 - 2 * animAge) : 1;
  const discProgress = animActive ? (vinylAnim.put ? eased : 1 - eased) : (playing ? 1 : 0);

  if (discProgress > 0.02) {
    const dx = (x + 48) + ((x - 12) - (x + 48)) * discProgress;
    const dy = (y - 76) + ((y - 66) - (y - 76)) * discProgress - Math.sin(discProgress * Math.PI) * 18;
    c.save();
    c.globalAlpha = Math.min(1, discProgress * 1.4);
    oval(c, dx, dy, 29, 10, '#1d1822');
    oval(c, dx, dy, 21, 7, '#2b2431');
    oval(c, dx, dy, 9, 3.4, '#e0a03b');
    if (playing && !animActive) {
      const a = t * 3.5;
      strokePath(c, 'rgba(255,240,220,.45)', 1.5, () => { c.ellipse(dx, dy, 25, 8.4, 0, a, a + 0.7); });
      strokePath(c, 'rgba(255,240,220,.45)', 1.5, () => { c.ellipse(dx, dy, 16, 5.4, 0, a + 3, a + 3.7); });
    }
    c.restore();
  }

  const armDown = playing && !animActive ? 1 : animActive && vinylAnim.put ? Math.max(0, (eased - 0.55) / 0.45) : 0;
  const armX = (x + 22) + ((x + 2) - (x + 22)) * armDown;
  const armY = (y - 58) + ((y - 68) - (y - 58)) * armDown;
  strokePath(c, '#d8d2c8', 2.4, () => { c.moveTo(x + 24, y - 72); c.lineTo(armX, armY); });
  oval(c, x + 24, y - 72, 3.4, 3.4, '#f4eadb');
  // Sampul piringan
  box(c, x + 42, y - 80, 24, 28, 2, '#3f8f95');
  oval(c, x + 54, y - 66, 7, 7, '#f0c27a');
}

/** Kabut semprotan air freshener di rak paling atas. */
function drawFreshenerMist(c, t, now, freshenerUntil) {
  if (now >= freshenerUntil) return;
  const ax = 244;
  const ay = 108;
  for (let i = 0; i < 8; i++) {
    const p = ((t * 1.8 + i * 0.125) % 1);
    const spread = (i % 3 - 1) * 8 * p;
    c.globalAlpha = Math.sin(p * Math.PI) * 0.7;
    oval(c, ax + p * 34 + spread, ay - p * 22 + spread * 0.5, 3 + p * 5, 2.5 + p * 4, '#dff7f0');
  }
  c.globalAlpha = 1;
}

/** Gelembung udara naik di dalam galon saat efek bubble berbunyi. */
function drawGallonBubbles(c, t, now, bubbleUntil) {
  if (now >= bubbleUntil) return;
  const gx = 1132;
  for (let i = 0; i < 4; i++) {
    const p = (t * 1.4 + i * 0.25) % 1;
    c.globalAlpha = Math.sin(p * Math.PI) * 0.75;
    oval(c, gx + Math.sin(p * 8 + i * 2) * 7, 222 - p * 36, 3.2 - i * 0.4, 3.2 - i * 0.4, '#e6f8ff');
  }
  c.globalAlpha = 1;
}

/** Animasi menuang air dari dispenser galon + loading bar kecil. */
function drawPouringWater(c, now, waterStart, waterUntil) {
  if (now >= waterUntil) return;
  const gx = 1132;
  strokePath(c, '#7ec8e3', 2.4, () => {
    c.moveTo(gx - 6, 258);
    c.lineTo(gx - 6, 266);
  });
  drawCup(c, gx - 6, 268, true, true);
  const progress = Math.min(1, Math.max(0, (now - waterStart) / Math.max(1, waterUntil - waterStart)));
  const bx = gx - 24;
  const by = 164;
  const bw = 48;
  const bh = 7;
  box(c, bx, by, bw, bh, 3.5, '#24182a');
  if (progress > 0.02) box(c, bx + 1.5, by + 1.5, Math.max(3, (bw - 3) * progress), bh - 3, 2, '#7ec8e3');
}

/** Efek lampu mesin espresso menyala + aliran kopi, uap, & loading bar saat menyeduh. */
function drawBrewing(c, t, now, brewStart, brewUntil) {
  if (now >= brewUntil) return;
  const m = 1296;
  const pulse = 0.75 + Math.sin(t * 14) * 0.25;
  glow(c, m - 21, 216, 26, '255,195,95', 0.85 * pulse);
  oval(c, m - 27, 216, 4.5, 4.5, '#ffe082');
  oval(c, m - 15, 216, 4.5, 4.5, '#7dff9b');
  // Aliran kopi menetes ke cangkir di mesin
  strokePath(c, '#4a2a1d', 2.4, () => {
    c.moveTo(m - 9, 250);
    c.lineTo(m - 9, 259);
  });
  drawCup(c, m - 9, 266, true);
  // Uap hangat naik dari cangkir
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.9 + i / 3) % 1;
    c.globalAlpha = Math.sin(p * Math.PI) * 0.55;
    strokePath(c, '#fff3df', 1.8, () => {
      const sx = m - 9 + Math.sin(p * 6 + i * 2) * 4;
      const sy = 254 - p * 26;
      c.moveTo(sx, sy);
      c.lineTo(sx - 2, sy - 6);
    });
  }
  c.globalAlpha = 1;
  // Loading bar kecil di atas mesin kopi
  const progress = Math.min(1, Math.max(0, (now - brewStart) / Math.max(1, brewUntil - brewStart)));
  const bx = m - 32;
  const by = 188;
  const bw = 64;
  const bh = 8;
  box(c, bx, by, bw, bh, 4, '#24182a');
  if (progress > 0.02) box(c, bx + 1.5, by + 1.5, Math.max(4, (bw - 3) * progress), bh - 3, 2.5, '#ffc877');
}

function drawEasel(c, paint) {
  const { x, y } = EASEL;
  oval(c, x, y, 42, 8, 'rgba(0,0,0,.28)');
  strokePath(c, '#7a4d36', 5, () => {
    c.moveTo(x - 30, y); c.lineTo(x - 8, y - 118);
    c.moveTo(x + 30, y); c.lineTo(x + 8, y - 118);
  });
  box(c, x - 48, y - 100, 96, 61, 3, '#91603f');
  box(c, x - 44, y - 96, 88, 53, 1, '#fff8ea');
  c.drawImage(paint, 0, 0, PAINT.w, PAINT.h, x - 44, y - 96, 88, 52.8);
  box(c, x - 50, y - 40, 100, 7, 2, '#7a4d36');
}

/** Lengan avatar yang menjangkau kucing; digambar di atas kucing. */
function drawPetArm(c, p, t, cat) {
  const { dir } = p.pet.spot;
  const handX = cat.x + (p.pet.spot.handX - cat.x) * cat.size;
  const handY = cat.y + (p.pet.spot.handY - cat.y) * cat.size;
  const s = dir === 'left' ? -1 : dir === 'right' ? 1 : Math.sign(handX - p.x);
  const sx = p.x + s * 13;
  const sy = p.y - 36;
  const hx = handX + Math.sin(t * 7) * 7;
  const hy = handY + Math.cos(t * 7) * 1.5;
  // Lengan baju berhenti sedikit sebelum telapak
  strokePath(c, shade(p.color, -0.22), 10, () => {
    c.moveTo(sx, sy);
    c.quadraticCurveTo((sx + hx) / 2 + s * 3, sy + 1, sx + (hx - sx) * 0.86, sy + (hy - sy) * 0.8);
  });
  oval(c, hx, hy, 6, 5, '#efc6a2');
}

function drawSofa(c) {
  const x = 290;
  oval(c, x, 478, 112, 13, 'rgba(0,0,0,.3)');
  for (const s of [-1, 1]) box(c, x + s * 88 - 5, 466, 10, 13, 3, '#3a2420');
  box(c, x - 98, 384, 196, 78, 18, '#5f4a78');
  for (const s of [-1, 1]) box(c, x + s * 45 - 42, 392, 84, 50, 13, '#6f588a');
  box(c, x - 92, 436, 184, 34, 9, '#54406b');
  for (const s of [-1, 1]) box(c, x + s * 44 - 43, 432, 86, 22, 10, '#8069a0');
  for (const s of [-1, 1]) box(c, x + s * 97 - 13, 414, 26, 58, 12, '#66507f');
  // Bantal kecil
  c.save();
  c.translate(x, 428);
  c.rotate(0.12);
  box(c, -15, -15, 30, 28, 8, '#e0a95a');
  c.restore();
}

function drawBean(c, seat, color, dent) {
  const { x, y, dir } = seat;
  const lean = dir === 'left' ? 1 : dir === 'right' ? -1 : 0;
  const top = 50 - 10 * dent; // penyok saat diduduki, 0-1
  oval(c, x, y + 6, 52, 14, 'rgba(0,0,0,.32)');
  c.beginPath();
  c.moveTo(x - 48, y - 4);
  c.bezierCurveTo(x - 52, y - 30, x - 26 + lean * 16, y - top - 8, x + lean * 18, y - top);
  c.bezierCurveTo(x + 26 + lean * 16, y - top - 8, x + 52, y - 30, x + 48, y - 4);
  c.bezierCurveTo(x + 40, y + 13, x - 40, y + 13, x - 48, y - 4);
  c.fillStyle = color;
  c.fill();
  oval(c, x - lean * 10, y - 15, 32, 9 + 2 * dent, shade(color, -0.2));
  strokePath(c, shade(color, 0.22), 1.6, () => {
    c.moveTo(x + lean * 18, y - top + 2);
    c.quadraticCurveTo(x + 34 + lean * 8, y - 30, x + 37, y + 1);
  });
}

function drawStool(c, x, y) {
  oval(c, x, y + 4, 25, 8, 'rgba(0,0,0,.32)');
  for (const s of [-1, 1]) strokePath(c, '#3f2a25', 5, () => { c.moveTo(x + s * 11, y - 30); c.lineTo(x + s * 18, y + 3); });
  strokePath(c, '#5a3d33', 3.5, () => { c.moveTo(x - 15, y - 10); c.lineTo(x + 15, y - 10); });
  oval(c, x, y - 30, 24, 9, '#7a4d36');
  oval(c, x, y - 34, 23, 8, '#c07a4e');
}

/** Gitar di titik (0,0) = tengah badan gitar, leher mengarah ke kanan. */
function drawGuitar(c) {
  box(c, 10, -2.6, 38, 5.2, 1, '#4a2d24');
  box(c, 46, -4, 10, 8, 2, '#2f1d1a');
  oval(c, -7, 0, 14, 12.5, '#b87439');
  oval(c, 8, 0, 10.5, 9.5, '#b87439');
  oval(c, -7, 0, 12, 10.5, '#d79a55');
  oval(c, 8, 0, 8.5, 7.5, '#d79a55');
  oval(c, 3, 0, 4, 4, '#3b2119');
  c.fillStyle = 'rgba(255,245,225,.6)';
  c.fillRect(-12, -0.8, 58, 1.6);
}

const STAND_POSE = { x: GUITAR.x, y: GUITAR.y - 27, turn: -Math.PI / 2 + 0.06, size: 1.35 };
// Tempat kopi muncul di mesin, air di galon, dan buku di rak
const ITEM_HOME = { coffee: { x: 1290, y: 266 }, water: { x: 1132, y: 256 }, book: { x: 175, y: 252 } };

function drawGuitarAt(c, { x, y, turn, size }) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size, size);
  drawGuitar(c);
  c.restore();
}

function drawGuitarStand(c, alpha) {
  const { x, y } = GUITAR;
  oval(c, x, y, 27, 8, 'rgba(0,0,0,.3)');
  strokePath(c, '#2d2430', 4, () => {
    c.moveTo(x - 18, y); c.lineTo(x, y - 40); c.lineTo(x + 18, y);
    c.moveTo(x, y - 40); c.lineTo(x, y - 62);
  });
  if (alpha <= 0) return;
  c.globalAlpha = alpha;
  drawGuitarAt(c, STAND_POSE);
  c.globalAlpha = 1;
}

function drawCup(c, x, y, showLiquid, water = false) {
  if (water) {
    box(c, x - 6, y - 8, 12, 13, 3, 'rgba(215, 242, 255, 0.78)');
    if (showLiquid) {
      c.fillStyle = '#7ec8e3';
      c.fillRect(x - 5, y - 4, 10, 8);
      oval(c, x, y - 4, 5, 1.8, '#a6dff5');
    }
    return;
  }
  box(c, x - 6, y - 8, 12, 13, 3, '#fffaf0');
  c.fillStyle = '#c8453d';
  c.fillRect(x - 6, y - 4, 12, 5);
  // Saat diminum cangkirnya miring, jadi permukaan kopinya tidak terlihat
  if (showLiquid) oval(c, x, y - 8, 6, 2.1, '#4a2a1d');
}

/** Seberapa jauh barang dari tangan: 0 = di tangan, 1 = di tempatnya. */
function itemDistance({ taking, at }, now) {
  const f = Math.min(1, Math.max(0, (now - at) / ITEM_MS));
  const eased = f * f * (3 - 2 * f);
  return taking ? 1 - eased : eased;
}

/** Kopi / buku yang berpindah. Gitar digambar di drawAvatar supaya lapisannya tidak berubah. */
function drawMovingItem(c, p, now) {
  const { item } = p.itemMove;
  if (item === 'guitar') return;
  const k = itemDistance(p.itemMove, now);
  const mix = (a, b) => a + (b - a) * k;
  const arc = Math.sin(k * Math.PI) * 12;
  const home = ITEM_HOME[item];
  const x = mix(p.x + 14, home.x);
  const y = mix(p.y - 34, home.y) - arc;
  c.globalAlpha = Math.min(1, (1 - k) * 5); // menyatu dengan rak / mesin di ujungnya
  if (item === 'coffee' || item === 'water') {
    drawCup(c, x, y, true, item === 'water');
  } else {
    c.save();
    c.translate(x, y);
    c.rotate((1 - k) * 0.4);
    box(c, -8, -10, 16, 20, 2, '#c05a48');
    c.fillStyle = '#f4e6cd';
    c.fillRect(5, -8, 2, 16);
    c.restore();
  }
  c.globalAlpha = 1;
}

function drawLantern(c, t) {
  const { x, y } = LANTERN;
  const flick = Math.sin(t * 9) * 0.7 + Math.sin(t * 5.3) * 0.7;
  oval(c, x, y, 19, 6, 'rgba(0,0,0,.35)');
  strokePath(c, '#2d2430', 2.5, () => c.arc(x, y - 32, 9, Math.PI, TAU));
  box(c, x - 13, y - 34, 26, 5, 2, '#3b303c');
  box(c, x - 11, y - 29, 22, 24, 3, '#ffd9a0');
  oval(c, x, y - 14 - flick * 0.5, 4, 7 + flick, '#fff6dc');
  c.fillStyle = '#3b303c';
  c.fillRect(x - 1, y - 29, 2, 7);
  box(c, x - 14, y - 6, 28, 7, 2, '#3b303c');
}

/** Jam dinding: waktu lokal. */
/** Hadiah tamat "Rumah Pukul 11.11": Nala dan Bayu di puncak menara, tergantung di bawah jam dinding. */
function drawTowerPainting(c) {
  const [x, y] = [CLOCK.x - 22, CLOCK.y + 35];
  box(c, x + 2, y + 4, 44, 50, 3, 'rgba(0,0,0,.25)');
  box(c, x, y, 44, 50, 3, '#c8963f');
  box(c, x + 4, y + 4, 36, 42, 1, '#27325f');
  oval(c, x + 32, y + 12, 4, 4, '#fdf0c4');
  for (const [sx, sy] of [[9, 10], [14, 18], [36, 22], [8, 28], [24, 8]]) oval(c, x + sx, y + sy, 0.8, 0.8, '#fdf0c4');
  box(c, x + 13, y + 24, 18, 22, 1, '#8f6a86');
  box(c, x + 11, y + 22, 22, 4, 1, '#b58aa6');
  oval(c, x + 22, y + 34, 6, 6, '#f7e3b0');
  strokePath(c, '#3a2630', 1.2, () => { c.moveTo(x + 22, y + 34); c.lineTo(x + 20.4, y + 30.6); c.moveTo(x + 22, y + 34); c.lineTo(x + 25.8, y + 32); });
  for (const [px, coat, hair] of [[18.5, '#e0913f', '#4a2b22'], [25.5, '#4f8fc0', '#2f2024']]) {
    box(c, x + px - 2.2, y + 16.5, 4.4, 6, 1.6, coat);
    oval(c, x + px, y + 14.6, 2.3, 2.3, '#f0c8a4');
    oval(c, x + px, y + 13.6, 2.4, 1.5, hair);
  }
}

function drawClock(c) {
  const { x, y, r } = CLOCK;
  oval(c, x + 2, y + 4, r + 4, r + 4, 'rgba(0,0,0,.25)');
  oval(c, x, y, r + 4, r + 4, '#6d4630');
  oval(c, x, y, r, r, '#f4e6cd');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    oval(c, x + Math.sin(a) * (r - 9), y - Math.cos(a) * (r - 9), 1.1, 1.1, '#6d4630');
  }
  const d = new Date();
  const m = d.getMinutes() + d.getSeconds() / 60;
  for (const [turn, len, width] of [[((d.getHours() % 12) + m / 60) / 12, 9, 3], [m / 60, 14, 2]]) {
    strokePath(c, '#3a2630', width, () => { c.moveTo(x, y); c.lineTo(x + Math.sin(turn * TAU) * len, y - Math.cos(turn * TAU) * len); });
  }
  oval(c, x, y, 2.2, 2.2, '#3a2630');
}

function drawChair(c, side) {
  const s = side === 'left' ? -1 : 1;
  const x = 700 + s * 120;
  oval(c, x, 572, 36, 11, 'rgba(0,0,0,.28)');
  c.fillStyle = '#4a2d24';
  c.fillRect(x - 25, 542, 6, 30);
  c.fillRect(x + 19, 542, 6, 30);
  // Sandaran di sisi luar
  box(c, x + s * 25 - 6, 462, 12, 88, 5, '#6b4230');
  oval(c, x, 542, 32, 13, '#6b4230');
  oval(c, x, 537, 29, 11, '#4f7f7c');
}

/** Papan tic-tac-toe mini di atas meja, supaya yang lain bisa ikut melihat. */
function drawMiniGame(c, game) {
  const { x, top } = TABLE;
  c.save();
  c.translate(x, top + 15);
  c.transform(1, 0, 0, 0.52, 0, 0);
  box(c, -17, -17, 34, 34, 2, '#fff3df');
  strokePath(c, '#a98d78', 1.4, () => {
    for (const d of [-5, 5]) { c.moveTo(d, -14); c.lineTo(d, 14); c.moveTo(-14, d); c.lineTo(14, d); }
  });
  game.board.forEach((mark, i) => {
    if (!mark) return;
    const mx = ((i % 3) - 1) * 10;
    const my = (Math.floor(i / 3) - 1) * 10;
    if (mark === 'o') strokePath(c, '#2f7d84', 2.4, () => c.arc(mx, my, 3, 0, TAU));
    else strokePath(c, '#c8453d', 2.4, () => { c.moveTo(mx - 3, my - 3); c.lineTo(mx + 3, my + 3); c.moveTo(mx + 3, my - 3); c.lineTo(mx - 3, my + 3); });
  });
  c.restore();
}

/** Balok dan keping puzzle di atas meja: tanda bahwa di sini tempat bermain. */
function drawToys(c) {
  const { x, top } = TABLE;
  const brick = (bx, by, w, color) => {
    for (let i = 0; i < w; i++) {
      box(c, bx + 2 + i * 7, by - 3, 5, 4, 1, shade(color, 0.15));
    }
    box(c, bx, by, w * 7 + 2, 8, 1.5, color);
  };
  brick(x - 26, top + 13, 3, '#4373c9');
  brick(x - 22, top + 5, 2, '#f5c838');
  brick(x - 1, top + 17, 2, '#d1493f');
  box(c, x + 17, top + 8, 11, 9, 1.5, '#9160bd');
  oval(c, x + 22.5, top + 7.5, 2.6, 2.4, '#9160bd');
  oval(c, x + 28.5, top + 12.5, 2.6, 2.4, '#9160bd');
}

function drawTable(c, lamp, t, game) {
  const { x, y, top } = TABLE;
  oval(c, x, y + 4, 60, 15, 'rgba(0,0,0,.32)');
  c.fillStyle = '#4a2d24';
  c.fillRect(x - 8, top, 16, y - top);
  oval(c, x, y, 34, 10, '#4a2d24');
  oval(c, x, top + 7, 84, 34, '#5a3626');
  oval(c, x, top, 84, 33, '#9a6542');
  oval(c, x, top - 1, 75, 28, '#a87049');
  // Dua cangkir hangat
  for (const s of [-1, 1]) {
    const cx = x + s * 46;
    oval(c, cx, top + 7, 13, 5, '#d9cbb4');
    box(c, cx - 8, top - 7, 16, 13, 4, s < 0 ? '#c8553d' : '#3f8f95');
    oval(c, cx, top - 7, 8, 3, '#3b2119');
    c.strokeStyle = 'rgba(255,245,230,.4)';
    c.lineWidth = 1.8;
    c.beginPath();
    for (let i = 0; i <= 8; i++) {
      const px = cx + Math.sin(t * 1.6 + i * 0.75 + s) * 2.6;
      if (i) c.lineTo(px, top - 11 - i * 2.4);
      else c.moveTo(px, top - 11);
    }
    c.stroke();
  }
  if (game) drawMiniGame(c, game);
  else drawToys(c);
  // Lampu meja
  oval(c, x, top - 2, 15, 6, '#2d2430');
  c.fillStyle = '#3b303c';
  c.fillRect(x - 2, top - 42, 4, 40);
  c.beginPath();
  c.moveTo(x - 13, top - 68);
  c.lineTo(x + 13, top - 68);
  c.lineTo(x + 25, top - 38);
  c.quadraticCurveTo(x, top - 32, x - 25, top - 38);
  c.closePath();
  c.fillStyle = `rgb(${200 + lamp * 55},${142 + lamp * 88},${88 + lamp * 82})`;
  c.fill();
}

/* ---------- Rambut ---------- */

const HAIR = '#46302e';
const HAIR_LIGHT = '#6b4a42';
const SKIN = '#f3cfae';
const SHORT_HAIR = ['pendek', 'jabrik', 'keriting', 'belah']; // telinga dan tengkuk terlihat

/** Rambut yang jatuh lurus di sekitar kepala sampai `end`. */
function hairFall(c, hy, half, end) {
  c.beginPath();
  c.moveTo(-half + 2, hy - 4);
  c.lineTo(half - 2, hy - 4);
  c.quadraticCurveTo(half + 2, hy + end * 0.6, half - 1, hy + end - 4);
  c.quadraticCurveTo(0, hy + end + 5, -half + 1, hy + end - 4);
  c.quadraticCurveTo(-half - 2, hy + end * 0.6, -half + 2, hy - 4);
  c.fillStyle = HAIR;
  c.fill();
}

/** Seikat rambut dari (x, y), menjuntai ke arah `out`, dengan ikat sewarna baju. */
function hairTail(c, x, y, out, len, sway, tie) {
  c.beginPath();
  c.moveTo(x, y - 5);
  c.bezierCurveTo(x + out * 15, y - 4, x + out * 15 + sway, y + len * 0.6, x + out * 5 + sway, y + len);
  c.bezierCurveTo(x - out * 2 + sway, y + len * 0.7, x + out * 1, y + len * 0.4, x, y + 5);
  c.closePath();
  c.fillStyle = HAIR;
  c.fill();
  oval(c, x + out * 1.5, y, 3.4, 5, tie);
}

/** Bagian rambut di belakang badan (atau di atas badan saat avatar membelakangi layar). */
function drawHairBehind(c, p, hy, side, back, sway) {
  if (p.hair === 'panjang') hairFall(c, hy, 21, back ? 37 : 33);
  else if (p.hair === 'bob') hairFall(c, hy, 22, 17);
  else if (p.hair === 'kuncir' && !back) hairTail(c, side ? -side * 16 : 13, hy - 10, -side || 1, 36, sway, p.color);
  else if (p.hair === 'kuncir2' && !back) {
    for (const s of [-1, 1]) if (s !== side) hairTail(c, s * 17, hy + 3, s, 27, sway, p.color);
  }
}

/** Bagian yang menempel di kepala: batok rambut, lalu wajah menyembul dari depannya. */
function drawHead(c, p, hy, side, back, sway) {
  const short = SHORT_HAIR.includes(p.hair);
  const fx = side * 5;
  oval(c, side * 2, hy + 1, 18.5, 17, SKIN);
  if (p.hair === 'cepol') {
    oval(c, -side * 6, hy - 20, 9, 8, HAIR);
    strokePath(c, HAIR_LIGHT, 1.6, () => c.arc(-side * 6, hy - 20, 4.5, 3.5, 5.6));
  }
  if (p.hair === 'keriting') {
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.93 + (i / 8) * 1.14);
      oval(c, Math.cos(a) * 18, hy - 3 + Math.sin(a) * 17, 7.5, 7.5, HAIR);
    }
  }
  if (p.hair === 'jabrik') {
    c.beginPath();
    c.moveTo(-20, hy);
    for (const [x, y] of [[-24, -11], [-17, -12], [-18, -23], [-9, -18], [-5, -28], [2, -19], [10, -27], [12, -17], [21, -20], [18, -10], [24, -7], [20, 0]]) c.lineTo(x, hy + y);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 2;
    c.strokeStyle = c.fillStyle = HAIR;
    c.fill();
    c.stroke();
  }

  // Batok rambut; yang pendek berhenti di atas telinga atau tengkuk
  c.save();
  if (short) {
    c.beginPath();
    c.rect(-30, hy - 40, 60, back ? 52 : 43);
    c.clip();
  }
  oval(c, 0, hy - 2, 20.5, 20, HAIR);
  c.restore();
  if (short || p.hair === 'kuncir' || p.hair === 'cepol') {
    for (const s of [-1, 1]) if (!side || back) oval(c, s * 19, hy + 4, 3.2, 4.2, SKIN);
  }

  if (back) {
    strokePath(c, HAIR_LIGHT, 2, () => c.arc(0, hy - 2, 14.5, -2.5, -1.3));
    if (p.hair === 'kuncir') {
      c.beginPath();
      c.moveTo(-6, hy - 9);
      c.bezierCurveTo(-13, hy + 8, -8 + sway, hy + 24, sway, hy + 32);
      c.bezierCurveTo(8 + sway, hy + 24, 13, hy + 8, 6, hy - 9);
      c.fillStyle = HAIR;
      c.fill();
      strokePath(c, HAIR_LIGHT, 1.6, () => { c.moveTo(-3, hy + 1); c.quadraticCurveTo(-5, hy + 12, -2 + sway, hy + 22); });
      oval(c, 0, hy - 8, 7, 3.6, p.color);
    } else if (p.hair === 'kuncir2') {
      strokePath(c, HAIR_LIGHT, 1.4, () => { c.moveTo(0, hy - 18); c.lineTo(0, hy + 14); });
      for (const s of [-1, 1]) hairTail(c, s * 17, hy + 5, s, 27, sway, p.color);
    }
    return;
  }

  oval(c, fx, hy + 2.5, 16, 14.5, SKIN);
  if (side && (short || p.hair === 'kuncir' || p.hair === 'cepol')) oval(c, -side * 9, hy + 5, 3.2, 4.2, '#e8bb96');
  if (p.hair === 'panjang') {
    // Sebagian jatuh di depan bahu
    for (const s of [-1, 1]) {
      if (s === side) continue;
      c.beginPath();
      c.moveTo(s * 20, hy + 2);
      c.quadraticCurveTo(s * 21, hy + 20, s * 15, hy + 36);
      c.quadraticCurveTo(s * 9, hy + 32, s * 11, hy + 20);
      c.quadraticCurveTo(s * 15, hy + 13, s * 16, hy + 4);
      c.fillStyle = HAIR;
      c.fill();
    }
  }
  drawFringe(c, p.hair, fx, hy, side || 1);
  strokePath(c, HAIR_LIGHT, 2, () => c.arc(0, hy - 2, 15.5, -2.4, -1.5));
}

function drawFringe(c, hair, fx, hy, lean) {
  const at = (x, y) => [fx + x * lean, hy + y];
  c.fillStyle = HAIR;
  if (hair === 'keriting') {
    for (const [x, y, r] of [[-13, -5, 5.5], [-6, -8.5, 6], [2, -9, 6], [9, -7.5, 5.5], [14, -4, 4.5]]) oval(c, ...at(x, y), r, r, HAIR);
    return;
  }
  c.beginPath();
  c.moveTo(...at(-16.5, 2));
  c.quadraticCurveTo(...at(-15, -14), ...at(0, -14.5));
  c.quadraticCurveTo(...at(15, -14), ...at(16.5, 2));
  if (hair === 'jabrik') {
    for (const [x, y] of [[13, -6], [10, -1.5], [6, -7.5], [2, -2.5], [-2, -8], [-7, -2], [-11, -7]]) c.lineTo(...at(x, y));
  } else if (hair === 'bob' || hair === 'kuncir2') {
    // Poni rata
    c.quadraticCurveTo(...at(14.5, -2), ...at(13, -4));
    c.quadraticCurveTo(...at(0, -1.5), ...at(-13, -4));
  } else if (hair === 'panjang' || hair === 'cepol' || hair === 'belah') {
    // Belah tengah
    c.quadraticCurveTo(...at(12, -7), ...at(1, -12));
    c.quadraticCurveTo(...at(-11, -8), ...at(-16.5, 2));
  } else {
    // Menyamping
    c.quadraticCurveTo(...at(12, -8), ...at(7, -10));
    c.quadraticCurveTo(...at(-2, -2), ...at(-13, -3.5));
  }
  c.closePath();
  c.fill();
}

const smooth = (v) => {
  const f = Math.max(0, Math.min(1, v));
  return f * f * (3 - 2 * f);
};

/** Tahap memasang kacamata VR, 0 = belum dipakai, 1 = terpasang; melepas adalah gerakan yang sama dibalik. */
function vrStage(p, now) {
  const on = p.channel === 'meeting';
  const f = p.vrMove ? Math.max(0, Math.min(1, (now - p.vrMove.at) / VR_MS)) : 1;
  return on ? f : 1 - f;
}

/**
 * Kacamata VR, tanda bahwa orangnya sedang di ruang meeting, berpusat di (x, y).
 * strap: 0-1, tali di kepala; layarnya ikut menyala saat talinya terpasang.
 */
function drawVrGoggles(c, { x, y, hy, back, alpha, strap, t }) {
  c.save();
  c.globalAlpha = strap;
  strokePath(c, '#2b2733', 4.5, () => { c.moveTo(-19.5, hy - 2.5); c.quadraticCurveTo(0, hy + (back ? 1 : -4), 19.5, hy - 2.5); });
  if (back) {
    box(c, -5, hy - 4.5, 10, 7.5, 2.5, '#e9e4ee');
    c.restore();
    return;
  }
  c.globalAlpha = alpha;
  c.translate(x, y);
  box(c, -14, -6, 28, 14.5, 6, '#b9b2c4');
  box(c, -14, -7, 28, 14, 6, '#f1edf5');
  box(c, -11, -4, 22, 8.5, 4, '#2b2733');
  const pulse = (0.55 + 0.35 * Math.sin(t * 2.4)) * strap;
  strokePath(c, `rgba(120,220,255,${pulse})`, 1.8, () => { c.moveTo(-7, 1.6); c.lineTo(7, 1.6); });
  strokePath(c, 'rgba(255,255,255,.35)', 1.5, () => { c.moveTo(-8, -1.6); c.lineTo(-3, -1.6); });
  c.restore();
}

/* ---------- Avatar ---------- */

const SEAT_LIFT = { chair: 14, stool: 27, sofa: 19, bean: 6 }; // tinggi dudukan

/** Digambar relatif ke titik kaki (0,0). `p` = { gender, hair, color, channel, dir, seat, walk, moving, emote, speaking, talk } */
export function drawAvatar(c, p, t) {
  const main = p.color;
  const dark = shade(main, -0.22);
  const light = shade(main, 0.3);
  const seated = Boolean(p.seat);
  const side = p.dir === 'left' ? -1 : p.dir === 'right' ? 1 : 0;
  const back = p.dir === 'up' && !seated;
  const dancing = p.emote?.type === 'dance' && !p.moving;
  // Langkah dan emote membesar lalu mereda, supaya tidak mulai atau berhenti mendadak
  const stride = p.stride ?? (p.moving ? 1 : 0);
  const mood = p.emote ? smooth(Math.min(t * 1000 - p.emote.at, p.emote.until - t * 1000) / 250) : 0;
  const swing = Math.sin(p.walk) * stride + (dancing && !p.seat ? Math.sin(t * 7) * mood : 0);
  const bob = Math.abs(Math.cos(p.walk)) * 3 * stride + Math.sin(t * 2 + p.color.charCodeAt(2)) * 0.8 * (1 - stride);
  const emote = p.emote?.type;
  const idle = !emote && !p.moving && p.idle && t * 1000 < p.idle.until ? p.idle : null;
  const idleKind = idle?.kind ?? null;
  const idleAge = idle ? (t * 1000 - idle.at) / 1000 : 0;
  const kind = SEATS[p.seat]?.kind;
  // Gestur berdua; `reach` = arah ke pasangannya, diisi oleh createScene
  const touch = p.reach && (p.touch.kind === 'hold' || !p.moving) ? p.touch.kind : null;
  const cozy = touch && touch !== 'hold';
  const toward = Math.sign(p.reach?.dx ?? 0) || 1;
  const busy = p.petting || p.itemMoving || ['wave', 'clap', 'shock', 'dance'].includes(emote) || Boolean(idle) || back;
  const item = busy ? null : p.item;
  const front = side || 1; // tangan yang memegang
  // Seruput: cangkir naik ke mulut, ditahan sebentar, lalu turun
  const sipF = (item === 'coffee' || item === 'water') && p.sipAt ? (t * 1000 - p.sipAt) / SIP_MS : 1;
  const sipRaw = sipF > 0 && sipF < 1 ? Math.min(1, sipF * 3.5, (1 - sipF) * 3.5) : 0;
  const sip = sipRaw * sipRaw * (3 - 2 * sipRaw);
  // Tujuan cangkir = mulut, yang ikut bergeser saat wajah menghadap samping
  const cupX = front * 17 + (side * 9 + 2 - front * 17) * sip;
  const cupY = -33 - sip * 13;
  const strum = p.strumUntil > t * 1000 ? Math.sin(t * 34) * 5 : 0;
  const talk = p.talk > 0.02 ? p.talk : 0; // 0-1, keras suara di voice chat
  const nod = emote === 'nod' ? Math.abs(Math.sin(t * 7)) * 5 * mood
    : idleKind === 'sleep_stand' || idleKind === 'sleep_sit' ? 4 + Math.sin(t * 1.8) * 2
      : -talk * 1.8;

  c.save();
  if (seated) {
    c.translate(0, -SEAT_LIFT[kind]);
    if (kind === 'bean') {
      // Rebahan: badan bersandar ke belakang, kaki selonjor
      c.rotate(-side * 0.26);
      if (side) box(c, side > 0 ? -6 : -36, -17, 42, 13, 6, '#39344a');
    } else if (side) {
      box(c, side > 0 ? -8 : -20, -16, 28, 13, 6, '#39344a');
      box(c, side > 0 ? 9 : -20, -10, 11, 22, 4, '#39344a');
    }
    if (!side) for (const s of [-1, 1]) box(c, s * 8.5 - 6, -15, 12, kind === 'bean' ? 22 : 29, 5, '#39344a');
  } else if (idleKind === 'sleep_sit') {
    // Duduk bersila / bersandar di lantai saat ketiduran
    oval(c, 0, 0, 24, 7, 'rgba(0,0,0,.32)');
    c.translate(0, 10);
    for (const s of [-1, 1]) box(c, s > 0 ? 2 : -18, -14, 16, 10, 5, '#39344a');
  } else {
    if (p.petting) c.rotate(side * 0.1); // condong ke kucing
    oval(c, 0, 0, 21, 7, 'rgba(0,0,0,.32)');
    const legStretch = idleKind === 'stretch' ? Math.max(0, Math.sin(idleAge * 1.8)) * 5 : 0;
    box(c, -12 - legStretch * 0.6, -18 - Math.max(0, swing) * 5, 10, 18 + legStretch * 0.4, 4, '#39344a');
    box(c, 2 + legStretch * 0.6, -18 - Math.max(0, -swing) * 5, 10, 18 + legStretch * 0.4, 4, '#39344a');
  }
  if (idleKind === 'stretch') {
    const up = Math.max(0, Math.sin(idleAge * 1.8));
    c.translate(0, -up * 5);
    c.scale(1 - up * 0.04, 1 + up * 0.06);
  }
  c.translate(0, -bob);
  if (touch === 'lean') c.rotate(toward * (p.touch.lead ? 0.2 : 0.06));
  else if (touch === 'hug') c.rotate(toward * (0.07 + Math.sin(t * 1.6) * 0.015));
  else if (touch === 'dance') c.rotate(Math.sin(t * 1.9) * 0.05 * (p.touch.lead ? 1 : -1));
  if (dancing) {
    c.rotate(Math.sin(t * 7) * 0.12 * mood);
    c.translate(0, -Math.abs(Math.sin(t * 7)) * 5 * mood);
  } else if (emote === 'laugh') c.translate(0, Math.sin(t * 28) * 1.3);
  else if (emote === 'shock') {
    const f = (t * 1000 - p.emote.at) / 280;
    if (f > 0 && f < 1) c.translate(0, -Math.sin(f * Math.PI) * 15);
  }

  const hy = -62 + nod;
  const sway = Math.sin(t * 1.8) * 1.2 - side * (p.moving ? 4 : 0) + (side ? 0 : swing * 2);
  if (!back) drawHairBehind(c, p, hy, side, back, sway);

  // Sweter
  c.beginPath();
  c.moveTo(-15, -47);
  c.quadraticCurveTo(-23, -30, -20, -13);
  c.quadraticCurveTo(0, -7, 20, -13);
  c.quadraticCurveTo(23, -30, 15, -47);
  c.closePath();
  c.fillStyle = main;
  c.fill();
  c.save();
  c.clip();
  for (const y of [-33, -27]) strokePath(c, light, 2.6, () => { c.moveTo(-24, y); c.quadraticCurveTo(side * 6, y + 5, 24, y); });
  strokePath(c, dark, 5, () => { c.moveTo(-22, -13.5); c.quadraticCurveTo(0, -7.5, 22, -13.5); }); // karet bawah
  c.restore();

  // Gitar di tangan dan yang sedang berpindah memakai jalur gambar yang sama, jadi tidak ada lompatan
  const guitarMoving = p.itemMoving && p.itemMove.item === 'guitar';
  const away = guitarMoving ? itemDistance(p.itemMove, t * 1000) : 0;
  if (item === 'guitar' || guitarMoving) {
    const mix = (a, b) => a + (b - a) * away;
    c.save();
    c.scale(guitarMoving ? 1 : front, 1);
    drawGuitarAt(c, {
      x: mix(-3, STAND_POSE.x - p.x),
      y: mix(-25, STAND_POSE.y - p.y + bob) - Math.sin(away * Math.PI) * 12,
      turn: mix(-0.42, STAND_POSE.turn),
      size: mix(1, STAND_POSE.size),
    });
    c.restore();
  }

  // Kacamata VR: dipegang di depan dada, diangkat ke mata, lalu tangannya turun lagi
  const vr = vrStage(p, t * 1000);
  const vrLift = smooth((vr - 0.2) / 0.5);
  const vrGrip = smooth(vr / 0.2) * (1 - smooth((vr - 0.74) / 0.26));
  const vrX = side * (11 - 3 * vrLift);
  const vrY = -31 + (hy - 2 + 31) * vrLift - Math.sin(vrLift * Math.PI) * 2;

  // Lengan
  const armDt = t - (p.arms?.t ?? -1);
  const armK = armDt < 0 || armDt > 0.15 ? 1 : 1 - Math.exp(-26 * armDt);
  if (p.arms) p.arms.t = t;
  const raised = []; // tangan yang sedang di depan wajah, digambar setelah kepala
  const drawArm = (s, hand) => {
    strokePath(c, dark, 10, () => { c.moveTo(s * 16, -40); c.lineTo(...hand); });
    oval(c, hand[0], hand[1], 4.6, 4.6, '#efc6a2');
  };
  const petSide = p.petting ? side || Math.sign(p.pet.spot.handX - p.x) : 0;
  for (const s of [-1, 1]) {
    if (s === petSide) continue; // digambar oleh drawPetArm
    let hand = [s * 21, -20 + s * swing * 3];
    if (touch === 'hold' && s === toward) hand = [Math.max(-30, Math.min(30, p.reach.dx / 2)), Math.max(-34, Math.min(-12, -22 + p.reach.dy / 2))];
    else if (touch === 'hug') hand = side ? [side * (s > 0 ? 24 : 21), s > 0 ? -37 : -28] : [s * 14, -34];
    else if (touch === 'dance') hand = side ? [side * (s > 0 ? 22 : 17), s > 0 ? -43 : -30] : [s * 17, back ? -40 : -34];
    else if (touch === 'lean' && s === toward) hand = [toward * 21, -22];
    else if (emote === 'wave' && s === (side || 1)) hand = [s * 30 + Math.sin(t * 12) * 5, -66];
    else if (dancing) hand = [s * 27, -52 - Math.sin(t * 7) * s * 14];
    else if (emote === 'clap') hand = [side * 6 + s * (4 + Math.abs(Math.sin(t * 11)) * 11), -38];
    else if (emote === 'shock') hand = [s * 19, -49];
    else if (idleKind === 'stretch') {
      const up = Math.max(0, Math.sin(idleAge * 1.8));
      hand = [s * (14 + up * 10), -44 - up * 26];
    } else if (idleKind === 'phone') {
      hand = [side * 8 + s * 6, -34 + Math.sin(t * 4) * 0.8];
    } else if (idleKind === 'snack') {
      if (idleAge < 1.3) hand = s > 0 ? [18, -18] : [-15, -21];
      else if (idleAge < 3.6) hand = [side * 4 + s * 9, -31 + (s > 0 ? Math.sin(t * 8) * 3 : 0)];
      else hand = s > 0 ? [side * 7 + 4, hy + 10 + Math.sin(t * 9) * 2] : [-15, -21];
    } else if (item === 'book') hand = [side * 7 + s * 11, -27];
    else if (item === 'guitar' || guitarMoving) {
      const hold = s === front ? [front * 25, -38] : [-front * 1, -26 + strum];
      hand = hold.map((v, i) => v + (hand[i] - v) * away); // tangan ikut melepas / meraih
    }
    else if ((item === 'coffee' || item === 'water') && s === front) hand = [cupX, cupY + 3];
    else if (kind === 'chair') hand = [side * 21 + s * 4, -27];
    else if (seated) hand = [s * 13, -19];
    if (vrGrip) {
      const hold = back ? [s * 20, vrY + 2] : [vrX + s * 15, vrY + 1.5];
      hand = hand.map((v, i) => v + (hold[i] - v) * vrGrip);
    }
    if (p.arms) {
      const last = p.arms[s] ?? hand; // tangan menyusul posisinya, tidak berpindah seketika
      hand = p.arms[s] = hand.map((v, i) => last[i] + (v - last[i]) * armK);
    }
    if (vrGrip && !back && hand[1] < -38) raised.push([s, hand]);
    else drawArm(s, hand);
  }

  if (item === 'book') {
    const bx = side * 7;
    const flip = Math.max(0, Math.sin(t * 0.7 + p.color.charCodeAt(2)) - 0.93) * 60; // sesekali membalik halaman
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(bx, -26);
      c.lineTo(bx + s * 14, -30);
      c.lineTo(bx + s * 14, -43);
      c.lineTo(bx, -39);
      c.closePath();
      c.fillStyle = s < 0 ? '#a8493a' : '#c05a48';
      c.fill();
    }
    strokePath(c, '#f4e6cd', 2, () => { c.moveTo(bx - 13, -44); c.lineTo(bx, -40 - flip); c.lineTo(bx + 13, -44); });
  }

  // Dari belakang, gitar tersandang di punggung (bukan menghilang)
  if (back && p.item === 'guitar' && !p.itemMoving) drawGuitarAt(c, { x: -5, y: -24, turn: -0.95, size: 1 });

  // Leher & kerah, lalu kepala
  box(c, side * 2 - 6, hy + 12, 12, 8, 3, '#e3b48e');
  strokePath(c, dark, 4.5, () => { c.moveTo(side * 2 - 9, -46); c.quadraticCurveTo(side * 3, -40, side * 2 + 9, -46); });
  if (back) drawHairBehind(c, p, hy, side, back, sway);
  drawHead(c, p, hy, side, back, sway);
  if (!back) {
    const ex = side * 8;
    const phoneMood = idleKind === 'phone' ? idle.variant : null;
    const sleepingIdle = idleKind === 'sleep_stand' || idleKind === 'sleep_sit';
    const closed = cozy || sip > 0.6 || emote === 'sleepy' || sleepingIdle || (t + p.color.charCodeAt(3)) % 4.2 < 0.13;
    c.strokeStyle = c.fillStyle = '#33232a';
    c.lineWidth = 1.8;
    for (const s of [-1, 1]) {
      if (emote === 'laugh' || dancing || phoneMood === 'laugh') {
        c.beginPath();
        c.arc(ex + s * 5.5, hy + 3.5, 2.8, Math.PI + 0.2, TAU - 0.2);
        c.stroke();
      } else if (phoneMood === 'love') {
        c.fillStyle = '#e85d75';
        const hx = ex + s * 5.5;
        const cy = hy + 2;
        c.beginPath();
        c.arc(hx - 1.5, cy - 1, 1.8, 0, TAU);
        c.arc(hx + 1.5, cy - 1, 1.8, 0, TAU);
        c.moveTo(hx - 3.3, cy - 0.5);
        c.lineTo(hx, cy + 3.2);
        c.lineTo(hx + 3.3, cy - 0.5);
        c.fill();
      } else if (emote === 'shock' || phoneMood === 'shock' || phoneMood === 'lewd') {
        oval(c, ex + s * 5.5, hy + 1.5, 3.8, 4.2, '#ffffff');
        oval(c, ex + s * 5.5, hy + 1.5, 1.7, 2, '#33232a');
        if (phoneMood === 'lewd') oval(c, ex + s * 8.5, hy + 5.5, 3.4, 1.8, 'rgba(242,100,115,.55)');
      } else if (closed) {
        c.beginPath();
        c.arc(ex + s * 5.5, hy + 1.5, 2.6, 0.2, Math.PI - 0.2);
        c.stroke();
      } else {
        oval(c, ex + s * 5.5, hy + 2.5, 2, 2.6, '#33232a');
      }
      if (p.gender === 'p' && !closed) strokePath(c, '#33232a', 1.3, () => { c.moveTo(ex + s * 7, hy + 1); c.lineTo(ex + s * 9.4, hy - 0.8); });
      if (p.gender === 'l') strokePath(c, '#3c2a2c', 1.7, () => { c.moveTo(ex + s * 3.4, hy - 2.6); c.lineTo(ex + s * 7.6, hy - 2.9); });
      oval(c, ex + s * 9, hy + 7.5, 2.8, 1.7, 'rgba(225,110,100,.45)');
    }
    if (emote === 'laugh' || dancing || phoneMood === 'laugh') {
      c.beginPath();
      c.arc(ex, hy + 6.5, 4, 0, Math.PI);
      c.fillStyle = '#8f3a3a';
      c.fill();
    } else if (phoneMood === 'lewd') {
      oval(c, ex, hy + 8.5, 2.8, 2.6, '#d95b72');
      oval(c, ex + 1, hy + 10.5, 1.5, 2.2, '#ff8fa3');
    } else if (emote === 'shock' || phoneMood === 'shock') oval(c, ex, hy + 9, 2.4, 3, '#8f3a3a');
    else if (phoneMood === 'love') {
      oval(c, ex - 8, hy + 5.5, 3.2, 1.8, 'rgba(242,100,115,.5)');
      oval(c, ex + 8, hy + 5.5, 3.2, 1.8, 'rgba(242,100,115,.5)');
      c.beginPath();
      c.arc(ex, hy + 6.5, 3.2, 0.2, Math.PI - 0.2);
      c.stroke();
    } else if (idleKind === 'snack' && idleAge >= 3.6) {
      oval(c, ex, hy + 8, 2.4 + Math.sin(t * 14) * 1.1, 1.6 + Math.abs(Math.sin(t * 14)) * 1.4, '#8f3a3a');
    } else if (talk && sip < 0.3) oval(c, ex, hy + 8.6, 2.5 + talk * 0.9, 0.9 + talk * 3, '#8f3a3a');
    else {
      c.beginPath();
      c.arc(ex, hy + 6.5, 2.4, 0.3, Math.PI - 0.3);
      c.stroke();
    }
  }
  if (vr) {
    drawVrGoggles(c, { x: vrX, y: vrY, hy, back, alpha: smooth((vr - 0.08) / 0.14), strap: smooth((vr - 0.62) / 0.18), t });
    for (const [s, hand] of raised) drawArm(s, hand);
  }
  if (item === 'coffee' || item === 'water') {
    const cx = cupX;
    const cy = cupY;
    drawCup(c, cx, cy, sip < 0.5, item === 'water');
    strokePath(c, '#efc6a2', 5, () => { c.moveTo(cx - 3, cy + 2); c.lineTo(cx + 3, cy + 2); });
    if (item === 'coffee') {
      strokePath(c, 'rgba(255,245,230,.45)', 1.4, () => {
        c.moveTo(cx, cy - 11);
        c.quadraticCurveTo(cx + 3 * Math.sin(t * 2), cy - 15, cx, cy - 20);
      });
    }
  }
  if (idleKind === 'phone' && !back) {
    const px = side * 8;
    const py = -35 + Math.sin(t * 4) * 0.8;
    box(c, px - 5, py - 8, 10, 15, 2, '#2b2431');
    box(c, px - 4, py - 7, 8, 12, 1, '#9de3ff');
    glow(c, px, py - 2, 16, '150,225,255', 0.35);
  }
  if (idleKind === 'snack' && !back) {
    const sx = idleAge < 1.3 ? 17 : idleAge < 3.6 ? side * 4 + 4 : side * 7 + 4;
    const sy = idleAge < 1.3 ? -19 : idleAge < 3.6 ? -33 : hy + 10;
    const peeled = idleAge >= 2.2;
    const eating = idleAge >= 3.6;
    const remain = eating ? Math.max(0.15, 1 - (idleAge - 3.6) / 3.8) : 1;
    c.save();
    c.translate(sx, sy);
    c.scale(remain, remain);
    if (idle.variant === 'banana') {
      strokePath(c, '#ffe066', 4.5, () => { c.moveTo(-2, 4); c.quadraticCurveTo(3, -3, 1, -10); });
      if (peeled) {
        strokePath(c, '#e6b830', 2.2, () => {
          c.moveTo(0, -3); c.quadraticCurveTo(-6, -1, -7, 4);
          c.moveTo(1, -3); c.quadraticCurveTo(7, -1, 8, 4);
        });
      }
    } else if (idle.variant === 'snicker') {
      box(c, -4, -9, 8, 14, 2, '#6b3e26');
      if (!peeled) box(c, -4.5, -5, 9, 10, 1.5, '#c8453d');
      else box(c, -4.5, 0, 9, 6, 1.5, '#c8453d');
    } else {
      strokePath(c, '#f4eadb', 1.8, () => { c.moveTo(0, 7); c.lineTo(0, -2); });
      oval(c, 0, -5, 4.8, 4.8, peeled ? '#ff6b8b' : 'rgba(255,255,255,.75)');
    }
    c.restore();
  }
  if ((idleKind === 'sleep_stand' || idleKind === 'sleep_sit') && !back) {
    // Bubble keluar dari hidung membesar-mengecil
    const bSize = 3.5 + Math.abs(Math.sin(t * 2.1)) * 4.5;
    oval(c, ex + side * 2 + 2, hy + 5.5, bSize, bSize * 0.9, 'rgba(205, 238, 255, 0.72)');
    oval(c, ex + side * 2 + 1, hy + 4.5, bSize * 0.35, bSize * 0.35, 'rgba(255, 255, 255, 0.85)');
  }
  if (idleKind === 'sleep_stand' || idleKind === 'sleep_sit') {
    c.fillStyle = 'rgba(255,240,220,.85)';
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.45 + i * 0.33) % 1;
      c.globalAlpha = Math.sin(p * Math.PI);
      c.font = `700 ${11 + p * 6}px ${FONT}`;
      c.textAlign = 'center';
      c.fillText('z', 14 + i * 7 + Math.sin(p * 4) * 3, hy - 14 - p * 26);
    }
    c.globalAlpha = 1;
  }
  // Gelombang suara di samping kepala, supaya terlihat juga dari belakang
  if (p.speaking) {
    const s = side || 1;
    c.lineCap = 'round';
    for (const i of [0, 1]) {
      c.globalAlpha = 0.35 + 0.6 * Math.max(0, Math.sin(t * 9 - i * 1.3));
      strokePath(c, '#fff3df', 2.4, () => c.arc(s * 24, hy + 5, 7 + i * 6, s > 0 ? -0.65 : Math.PI - 0.65, s > 0 ? 0.65 : Math.PI + 0.65));
    }
    c.globalAlpha = 1;
  }
  c.restore();
}

/* ---------- Label di atas kepala ---------- */

export function wrap(c, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  const push = () => {
    if (line) lines.push(line);
    line = '';
  };
  for (const word of text.split(' ')) {
    const joined = line ? `${line} ${word}` : word;
    if (c.measureText(joined).width <= maxWidth) {
      line = joined;
      continue;
    }
    push();
    for (const ch of word) {
      if (c.measureText(line + ch).width > maxWidth) push();
      line += ch;
    }
  }
  push();
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/.{1,2}$/u, '')}…`;
  }
  return lines;
}

/** Label benda yang bisa diklik; digeser supaya tetap di dalam layar dan di bawah tombol atas. */
function drawHint(c, h, k, min, max) {
  if (h.x + h.w < min.x || h.x > max.x) return;
  c.save();
  c.font = `700 13px ${FONT}`;
  const w = c.measureText(h.label).width + 22;
  const half = (w / 2) * k;
  c.translate(Math.max(min.x + half, Math.min(max.x - half, h.x + h.w / 2)), Math.max(min.y + 13 * k, h.y - 4));
  c.scale(k, k);
  box(c, -w / 2, -13, w, 26, 9, '#ffc877');
  c.fillStyle = '#3a2314';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(h.label, 0, 1);
  c.restore();
}

export function drawLabels(c, p, look, now, k, away, tag) {
  c.save();
  c.font = `700 14px ${FONT}`;
  const w = c.measureText(p.name).width + 20;
  // Sedang berdua: namanya bersebelahan, tidak bertumpuk
  const beside = tag && (tag.x + tag.side * (w / 2 + 2) * k - look.x) * tag.k;
  c.translate(look.x + (beside || 0), look.y - look.label);
  c.scale(k, k);
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  box(c, -w / 2, -23, w, 25, 10, 'rgba(24,18,32,.8)');
  c.fillStyle = '#fff4e4';
  c.fillText(p.name, 0, -10);
  if (p.voice) {
    const x = w / 2 + 10;
    if (p.speaking) oval(c, x, -20, 13.5, 13.5, '#fff4e4');
    oval(c, x, -20, 11, 11, p.voice === 'muted' ? '#6b5a68' : p.speaking ? '#3f9a52' : '#4d7a57');
    drawIcon(c, p.voice === 'muted' ? 'micOff' : 'mic', x, -20, 15, '#fff4e4');
  }
  if (away) { // sedang di atap atau menonton
    const x = -w / 2 + 6; // di sudut namanya sendiri, supaya tidak menutup nama orang di sebelah
    oval(c, x, -28, 11, 11, '#5b4a86');
    drawIcon(c, away, x, -28, 15, '#ffe3ae');
  }
  let y = -29;

  if (p.bubble) {
    const age = now - p.bubble.at;
    const left = p.bubble.until - now;
    c.globalAlpha = Math.max(0, Math.min(1, age / 140, left / 350));
    c.font = `500 14.5px ${FONT}`;
    p.bubble.lines ??= wrap(c, p.bubble.text, 178 / k, 5);
    const { lines } = p.bubble;
    const bw = Math.max(26, ...lines.map((l) => c.measureText(l).width)) + 24;
    const bh = lines.length * 19 + 15;
    box(c, -bw / 2, y - bh - 7, bw, bh, 13, '#fff3df');
    c.beginPath();
    c.moveTo(-7, y - 8);
    c.lineTo(7, y - 8);
    c.lineTo(0, y);
    c.fill();
    c.fillStyle = '#3a2630';
    lines.forEach((l, i) => c.fillText(l, 0, y - bh + 10 + i * 19));
    c.globalAlpha = 1;
    y -= bh + 10;
  }

  if (!p.bubble && p.typingUntil > now) {
    box(c, -21, y - 26, 42, 21, 10, '#fff3df');
    for (const i of [-1, 0, 1]) oval(c, i * 10, y - 15.5 - Math.max(0, Math.sin(now / 160 - i)) * 3, 2.7, 2.7, '#5a3a4a');
    y -= 29;
  }

  if (p.emote) {
    const f = (now - p.emote.at) / (p.emote.until - p.emote.at);
    const pop = Math.min(1, f * 9);
    c.globalAlpha = Math.max(0, Math.min(1, (1 - f) * 5));
    c.translate(Math.sin(f * 9) * 4, y - 24 - f * 16);
    c.scale(pop, pop);
    oval(c, 0, 0, 21, 21, '#fff3df');
    drawIcon(c, p.emote.type, 0, 0, 24, p.emote.type === 'heart' ? '#d4485a' : '#5a3a4a');
  }
  c.restore();
}

/* ---------- Scene ---------- */

export function createScene(canvas) {
  const c = canvas.getContext('2d', { alpha: false });
  const base = document.createElement('canvas');
  const light = document.createElement('canvas');
  const LIGHT_SCALE = 1 / 5;
  light.width = W * LIGHT_SCALE;
  light.height = DRAW_H * LIGHT_SCALE;
  const lc = light.getContext('2d');

  const view = { w: 1, h: 1, dpr: 1, scale: 1, camX: W / 2, camY: 430, bottomInset: 0 };
  let inset = 0; // mengikuti bottomInset pelan-pelan supaya ruangan tidak melompat
  let lastState = null;
  const looks = new Map(); // id orang -> tampilan yang sedang bergerak menuju keadaan sebenarnya
  const dents = {}; // bean bag -> seberapa penyok (0-1)
  const rain = Array.from({ length: 95 }, () => ({
    x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8, len: 10 + Math.random() * 14,
  }));
  const beads = Array.from({ length: 26 }, () => ({
    x: Math.random(), y: Math.random(), v: 0.01 + Math.random() * 0.05, r: 1.2 + Math.random() * 1.8,
  }));
  const hearts = [];
  let sky = { from: 'night', to: 'night', mix: 0, daylight: 0, rain: 1 };
  let brewStart = 0;
  let brewUntil = 0;
  let waterStart = 0;
  let waterUntil = 0;
  let bubbleUntil = 0;
  let freshenerUntil = 0;
  let vinylAnim = null;
  let musicUntil = 0; // kotak musik hadiah sedang main
  let catRoute = null;
  const cat = { x: HOME.x, y: HOME.y, moving: false, dir: -1, edge: 1, lift: 0, awakeUntil: 0, rollAt: -1e6, angryUntil: 0, press: 0 };
  Object.assign(cat, { size: CAT_LEVELS[0].size, wear: null, hungry: false });
  let film = 0; // 0-1: bioskop sofa menyala
  let slow = 0; // 0-1: ada yang sedang berdansa
  let slowAt = null;
  let tableLamp = 0.3;
  let guitarAlpha = 1;
  let dim = 1;
  let tallest = 0;

  function resize(w, h) {
    // Saat keyboard HP muncul tinggi layar menyusut; pertahankan skala ruangan.
    const keepScale = matchMedia('(pointer: coarse)').matches && w === view.w;
    tallest = keepScale ? Math.max(tallest, h) : h;
    view.w = w;
    view.h = h;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const contain = Math.min(w / W, tallest / H);
    const cover = Math.max(w / W, tallest / H);
    // Tablet dan monitor tegak: ruangannya diperbesar supaya tidak menyisakan pita kosong di bawah
    const upright = w >= 700 && tallest > w ? (tallest / H) * 0.95 : 0;
    view.scale = Math.min(cover, Math.max(contain * 1.25, 0.8, upright));
    // Mengisi width/height selalu mengosongkan kanvas, jadi lakukan hanya bila ukurannya berubah
    const cw = Math.round(w * view.dpr);
    const ch = Math.round(h * view.dpr);
    const changed = canvas.width !== cw || canvas.height !== ch;
    if (changed) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const px = Math.min(view.scale * view.dpr, 2.2);
    const bw = Math.round(W * px);
    if (base.width !== bw) {
      base.width = bw;
      base.height = Math.round(DRAW_H * px);
      const bc = base.getContext('2d');
      bc.scale(px, px);
      drawStatic(bc);
    }
    if (changed && lastState) render(lastState, 1e-6, performance.now()); // jangan tampilkan kanvas kosong
  }

  const clampX = (x) => {
    const half = view.w / view.scale / 2;
    return half * 2 >= W ? W / 2 : Math.max(half, Math.min(W - half, x));
  };
  const clampY = (y) => {
    const half = (view.h - inset) / view.scale / 2;
    return Math.max(half, Math.min(H - half, y));
  };

  /** Geser pandangan sejauh jari bergerak (px layar). Kembali mengikuti avatar begitu ia berpindah tempat. */
  let pan = null; // { x, y, from: titik yang diikuti kamera saat mulai digeser }
  function panBy(dx, dy) {
    pan = {
      x: clampX(view.camX - dx / view.scale),
      y: clampY(view.camY - dy / view.scale),
      from: pan?.from ?? null,
    };
    view.camX = pan.x;
    view.camY = pan.y;
  }

  function moveCamera(target, dt) {
    inset += (view.bottomInset - inset) * (dt === 0 ? 1 : 1 - Math.exp(-7 * dt));
    const visibleH = (view.h - inset) / view.scale;
    if (pan) {
      pan.from ??= { x: target.x, y: target.y };
      if (Math.hypot(target.x - pan.from.x, target.y - pan.from.y) > 1) pan = null;
    }
    // Tampilkan bagian atas ruangan selama kaki avatar masih terlihat di atas tombol bawah.
    // Saat duduk (sering dengan keyboard HP terbuka) beri ruang untuk bubble di atas kepala.
    const margin = target.seated ? 20 : visibleH > 600 ? 40 : visibleH * 0.35;
    const tx = clampX(pan ? pan.x : target.x);
    const ty = clampY(pan ? pan.y : target.y + margin - visibleH / 2);
    const k = dt === 0 ? 1 : 1 - Math.exp(-5 * dt);
    view.camX += (tx - view.camX) * k;
    view.camY += (ty - view.camY) * k;
  }

  const originY = () => (view.h - inset) / 2;
  const toWorld = (sx, sy) => ({
    x: (sx - view.w / 2) / view.scale + view.camX,
    y: (sy - originY()) / view.scale + view.camY,
  });

  // Kota di tiap suasana digambar sekali, lalu tinggal dipudarkan bergantian
  const cities = {};
  function cityImage(name) {
    if (!cities[name]) {
      const img = document.createElement('canvas');
      img.width = WINDOW.w * 2;
      img.height = WINDOW.h * 2;
      const ic = img.getContext('2d');
      ic.scale(2, 2);
      ic.translate(-WINDOW.x, -WINDOW.y);
      drawCity(ic, SKIES[name]);
      cities[name] = img;
    }
    return cities[name];
  }

  function drawWindow(dt, t) {
    const { x, y, w, h } = WINDOW;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.drawImage(cityImage(sky.from), x, y, w, h);
    if (sky.mix > 0 && sky.to !== sky.from) {
      c.globalAlpha = sky.mix;
      c.drawImage(cityImage(sky.to), x, y, w, h);
      c.globalAlpha = 1;
    }
    // Langit cerah: bulan & bintang di malam hari, matahari di siang hari
    const clear = 1 - sky.rain;
    if (clear > 0.02) {
      const night = Math.max(0, 1 - sky.daylight * 2.2);
      c.globalAlpha = clear * night;
      for (let i = 0; i < 26; i++) {
        const twinkle = 0.6 + 0.4 * Math.sin(t * 1.5 + i * 2.4);
        oval(c, x + ((i * 137) % w), y + 6 + ((i * 53) % 58), 1.2 * twinkle, 1.2 * twinkle, '#fff6dc');
      }
      oval(c, x + 555, y + 34, 15, 15, '#fbeecb');
      oval(c, x + 550, y + 30, 3.4, 3, 'rgba(200,180,140,.5)');
      oval(c, x + 560, y + 39, 2.4, 2.2, 'rgba(200,180,140,.5)');
      c.globalAlpha = clear * (1 - night);
      glow(c, x + 555, y + 36, 70, '255,240,190', 0.6);
      oval(c, x + 555, y + 36, 14, 14, '#fff4cf');
      c.globalAlpha = 1;
    } else {
      c.fillStyle = `rgba(120,135,155,${sky.daylight * 0.3})`; // mendung
      c.fillRect(x, y, w, h);
    }
    c.strokeStyle = sky.daylight > 0.7 ? 'rgba(240,247,255,.6)' : 'rgba(190,210,255,.36)';
    c.lineWidth = 1.3;
    c.beginPath();
    for (const d of rain.slice(0, Math.round(rain.length * sky.rain))) {
      d.y += d.v * dt * 1.5;
      if (d.y > 1.1) {
        d.y = -0.12;
        d.x = Math.random() * 1.1;
      }
      const px = x + d.x * w - d.y * 22;
      const py = y + d.y * h;
      c.moveTo(px, py);
      c.lineTo(px - d.len * 0.14, py + d.len);
    }
    c.stroke();
    // Butiran air merayap di kaca
    for (const b of beads.slice(0, Math.round(beads.length * (0.15 + 0.85 * sky.rain)))) {
      b.y += b.v * dt * (1 + Math.sin(t * 1.4 + b.x * 40));
      if (b.y > 1.02) {
        b.y = 0;
        b.x = Math.random();
      }
      const px = x + b.x * w;
      const py = y + b.y * h;
      c.fillStyle = 'rgba(200,220,255,.13)';
      c.fillRect(px - 0.7, py - 24, 1.4, 24);
      oval(c, px, py, b.r, b.r * 1.35, 'rgba(220,232,255,.55)');
    }
    c.restore();
    c.fillStyle = '#54342a';
    for (const f of [1, 2, 3]) c.fillRect(x + (w * f) / 4 - 4, y, 8, h);
    c.fillRect(x, y + 58, w, 7);
    drawSill(c);
  }

  const bulbs = Array.from({ length: 13 }, (_, i) => {
    const f = i / 12;
    return { x: 350 + f * 700, y: 24 + Math.sin((f * 3 % 1) * Math.PI) * 20 };
  });

  function drawStringLights(t) {
    c.strokeStyle = '#2d2130';
    c.lineWidth = 1.6;
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const f = i / 60;
      const py = 21 + Math.sin(((f * 3) % 1) * Math.PI) * 20;
      if (i) c.lineTo(350 + f * 700, py);
      else c.moveTo(350, py);
    }
    c.stroke();
    bulbs.forEach((b, i) => oval(c, b.x, b.y + 4, 4.2, 5.4, Math.sin(t * 0.9 + i * 2) > -0.6 ? '#ffd28a' : '#e8ab62'));
  }

  const noteImgs = new Map();
  function noteImage(id) {
    let entry = noteImgs.get(id);
    if (!entry) {
      const img = new Image();
      entry = { img, ready: false };
      img.onload = () => { entry.ready = true; };
      img.src = `/photos/${id}`;
      noteImgs.set(id, entry);
    }
    return entry.ready ? entry.img : null;
  }

  function drawNotes(notes) {
    notes.forEach((n, i) => {
      const px = typeof n.x === 'number' ? n.x : (i % 3) * 31 + 3;
      const py = typeof n.y === 'number' ? n.y : (Math.floor(i / 3) % 3) * 30 + 4;
      const pw = typeof n.w === 'number' ? n.w : 24;
      const nw = Math.max(18, (pw / 100) * BOARD.w);
      const nh = n.photo ? nw * 0.88 : nw * 0.72;
      const nx = Math.min(BOARD.x + BOARD.w - nw / 2, Math.max(BOARD.x + nw / 2, BOARD.x + (px / 100) * BOARD.w + nw / 2));
      const ny = Math.min(BOARD.y + BOARD.h - nh / 2, Math.max(BOARD.y + nh / 2, BOARD.y + (py / 100) * BOARD.h + nh / 2));
      c.save();
      c.translate(nx, ny);
      c.rotate((((n.id * 37) % 11) - 5) * 0.022);
      box(c, -nw / 2, -nh / 2, nw, nh, 1.5, n.color);
      const pic = n.photo ? noteImage(n.photo) : null;
      if (pic) {
        c.drawImage(pic, -nw / 2 + 3, -nh / 2 + 5, nw - 6, nh - 9);
      } else if (n.text) {
        c.fillStyle = 'rgba(60,40,40,.45)';
        const rows = Math.min(3, Math.ceil(n.text.length / 14));
        const lineW = Math.max(8, nw - 8);
        for (let r = 0; r < rows; r++) c.fillRect(-nw / 2 + 4, -nh / 2 + 8 + r * 5, r === rows - 1 ? lineW * 0.6 : lineW, 1.6);
      }
      oval(c, 0, -nh / 2 + 2.5, 2.4, 2.4, '#c8453d');
      c.restore();
    });
  }

  function drawLighting() {
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    // Ambient: gelap kebiruan -> hangat terang sesuai dimmer
    const day = sky.daylight;
    lc.fillStyle = `rgb(${56 + dim * 98 + day * 74},${52 + dim * 86 + day * 80},${86 + dim * 62 + day * 66})`;
    lc.fillRect(0, 0, light.width, light.height);
    lc.scale(LIGHT_SCALE, LIGHT_SCALE);
    lc.globalCompositeOperation = 'lighter';
    const lampPower = (0.3 + dim * 0.6) * (1 - day * 0.55);
    glow(lc, FLOOR_LAMP.x, 290, 400, '255,190,110', lampPower);
    glow(lc, 1230, 250, 330, '255,185,110', lampPower * 0.75);
    glow(lc, LANTERN.x, LANTERN.y - 20, 250, '255,180,105', 0.5);
    glow(lc, 700, 250, 430, day > 0.5 ? '200,215,225' : '110,130,210', 0.34);
    glow(lc, 700, TABLE.top - 14, 230 + tableLamp * 190, '255,196,120', 0.12 + tableLamp * 0.85);
    if (slowAt && slow > 0.02) glow(lc, slowAt.x, slowAt.y - 30, 240, '255,190,130', slow * 0.75);
    lc.fillStyle = `rgba(150,150,150,${0.75 + day * 0.25})`;
    lc.fillRect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);

    c.globalCompositeOperation = 'multiply';
    c.drawImage(light, 0, 0, W, DRAW_H);
    // Pendar di sekitar sumber cahaya
    c.globalCompositeOperation = 'lighter';
    glow(c, FLOOR_LAMP.x, FLOOR_LAMP.y - 180, 125, '255,140,60', 0.1 + dim * 0.16);
    glow(c, TABLE.x, TABLE.top - 48, 50 + tableLamp * 90, '255,190,100', 0.06 + tableLamp * 0.44);
    glow(c, LANTERN.x, LANTERN.y - 17, 62, '255,170,80', 0.3 + Math.sin(performance.now() / 170) * 0.03);
    for (const b of bulbs) glow(c, b.x, b.y + 4, 22, '255,190,100', 0.4 + slow * 0.25);
    if (slowAt && slow > 0.02) glow(c, slowAt.x, slowAt.y - 34, 150, '255,170,120', slow * 0.3);
    if (film > 0.02) { // pantulan layar di sekitar sofa
      const flick = 0.75 + 0.25 * Math.sin(performance.now() / 210) * Math.sin(performance.now() / 77);
      glow(c, 290, 500, 190, '130,170,255', film * 0.34 * flick);
    }
    c.globalCompositeOperation = 'source-over';
  }

  function drawHearts(dt) {
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.age += dt;
      if (h.age > h.life) {
        hearts.splice(i, 1);
        continue;
      }
      if (h.age < 0) continue;
      const f = h.age / h.life;
      c.save();
      c.translate(h.x + Math.sin(h.age * 4 + h.phase) * 7, h.y - f * 72);
      c.scale(h.size, h.size);
      c.globalAlpha = Math.min(1, (1 - f) * 2.2);
      if (h.note) {
        drawIcon(c, 'music', 0, 0, 20, h.color);
        c.restore();
        continue;
      }
      c.beginPath();
      c.moveTo(0, 7);
      c.bezierCurveTo(-13, -2, -7, -11, 0, -4);
      c.bezierCurveTo(7, -11, 13, -2, 0, 7);
      c.fillStyle = h.color;
      c.fill();
      c.restore();
    }
  }

  /** info = { spot, path, elapsed, duration } dari server. */
  function setCat(info) {
    const { x, y } = CAT_SPOTS[info.spot];
    catRoute = null;
    Object.assign(cat, { x, y, moving: false });
    if (info.path) {
      const legs = info.path.slice(1).map((p, i) => ({ a: info.path[i], b: p, length: Math.hypot(p.x - info.path[i].x, p.y - info.path[i].y) }));
      catRoute = { legs, total: legs.reduce((sum, l) => sum + l.length, 0), start: performance.now() - info.elapsed, duration: info.duration, x, y };
    }
    updateCat(performance.now());
  }

  function updateCat(now) {
    if (catRoute) {
      const f = Math.max(0, (now - catRoute.start) / catRoute.duration);
      if (f >= 1) {
        Object.assign(cat, { x: catRoute.x, y: catRoute.y, moving: false });
        catRoute = null;
      } else {
        let left = f * catRoute.total;
        const leg = catRoute.legs.find((l) => l.length >= left || ((left -= l.length), false)) ?? catRoute.legs.at(-1);
        const k = leg.length ? Math.min(1, left / leg.length) : 1;
        cat.x = leg.a.x + (leg.b.x - leg.a.x) * k;
        cat.y = leg.a.y + (leg.b.y - leg.a.y) * k;
        if (Math.abs(leg.b.x - leg.a.x) > 3) cat.dir = Math.sign(leg.b.x - leg.a.x);
        cat.moving = true;
        cat.edge = Math.min(1, (now - catRoute.start) / 250, (catRoute.duration - (now - catRoute.start)) / 250);
      }
    }
    Object.assign(HOTSPOTS[0], { x: cat.x - 75, y: cat.y - 60 });
  }

  const LABEL_HEIGHT = { chair: 110, stool: 123, sofa: 115, bean: 101 };
  const HOP_MS = 380;
  const POP_MS = 300;
  const liftOf = (seat) => SEAT_LIFT[SEATS[seat]?.kind] ?? 0;

  /** Perbarui tampilan seseorang: lompatan kecil saat duduk / berdiri, muncul, dan ganti rambut. */
  function updateLook(p, dt, now) {
    let look = looks.get(p.id);
    if (!look) {
      look = { bornAt: now, seat: p.seat, dir: p.dir, hair: p.hair, hairAt: -1e6, hop: null, arms: {}, label: LABEL_HEIGHT[SEATS[p.seat]?.kind] ?? 97 };
      looks.set(p.id, look);
    }
    look.p = p;
    look.goneAt = null;
    if (look.seat !== p.seat) {
      look.hop = { at: now, x: look.x - p.x, y: look.y - p.y, lift: look.lift, seat: look.seat, dir: look.dir };
      look.seat = p.seat;
    }
    if (look.hair !== p.hair) Object.assign(look, { hair: p.hair, hairAt: now });

    const f = look.hop ? Math.min(1, (now - look.hop.at) / HOP_MS) : 1;
    if (f === 1) look.hop = null;
    const { hop } = look;
    const e = smooth(f);
    const early = hop && f < 0.45; // posenya baru berganti di puncak lompatan
    look.pose = early ? hop.seat : p.seat;
    look.dir = early ? hop.dir : p.dir;
    look.x = p.x + (hop ? hop.x * (1 - e) : 0);
    look.y = p.y + (hop ? hop.y * (1 - e) : 0);
    look.lift = hop ? hop.lift + (liftOf(p.seat) - hop.lift) * e : liftOf(p.seat);
    look.rise = look.lift - liftOf(look.pose) + Math.sin(f * Math.PI) * 11;
    snuggle(look, p, dt, now);
    look.label += ((LABEL_HEIGHT[SEATS[p.seat]?.kind] ?? 97) - look.label) * (1 - Math.exp(-12 * dt));
    return look;
  }

  /** Bersandar: saling merapat di sofa. Berdansa: berputar pelan mengelilingi titik tengah berdua. */
  function snuggle(look, p, dt, now) {
    const mate = p.touch && people.get(p.touch.with);
    const kind = mate && !p.moving ? p.touch.kind : null;
    const ease = 1 - Math.exp(-4 * dt);
    look.near = (look.near ?? 0) + ((kind === 'lean' ? 1 : 0) - (look.near ?? 0)) * ease;
    look.spin = (look.spin ?? 0) + ((kind === 'dance' && !mate.moving ? 1 : 0) - (look.spin ?? 0)) * ease;
    if (kind === 'lean') look.side = Math.sign(mate.x - p.x);
    look.x += (look.side ?? 0) * look.near * 23;
    if (kind === 'dance' && look.spin > 0.02) {
      const a = (now - p.touch.since) / 1700 + (p.x > mate.x ? 0 : Math.PI);
      look.x += ((p.x + mate.x) / 2 + Math.cos(a) * 21 - look.x) * look.spin;
      look.y += ((p.y + mate.y) / 2 + Math.sin(a) * 15 - look.y) * look.spin;
      if (look.spin > 0.5) look.dir = Math.sin(a) > 0.75 ? 'up' : Math.sin(a) < -0.75 ? 'down' : Math.cos(a) > 0 ? 'left' : 'right';
    }
  }

  function drawPerson(look, t, now) {
    const { p } = look;
    const size = look.goneAt === null ? smooth((now - look.bornAt) / POP_MS) : 1 - smooth((now - look.goneAt) / POP_MS);
    if (size < 0.02) return;
    const h = Math.min(1, (now - look.hairAt) / 450);
    const boing = Math.sin(h * Math.PI * 3) * 0.09 * (1 - h);
    const seatAge = look.pose && p.seatAt ? (now - p.seatAt) / 420 : 1;
    const seatBounce = seatAge >= 0 && seatAge < 1 ? Math.sin(seatAge * Math.PI) : 0;
    const isBean = look.pose && SEATS[look.pose]?.kind === 'bean';
    c.save();
    c.translate(look.x, look.y - look.rise + seatBounce * (isBean ? 7 : -5));
    c.scale(
      size * (1 - boing) * (1 + seatBounce * (isBean ? 0.14 : 0.06)),
      size * (1 + boing) * (1 - seatBounce * (isBean ? 0.14 : 0.06)),
    );
    const other = p.touch && look.goneAt === null && looks.get(p.touch.with);
    const reach = other ? { dx: other.x - look.x, dy: other.y - look.y } : null;
    drawAvatar(c, { ...p, seat: look.pose, dir: look.dir, arms: look.arms, reach }, t);
    c.restore();
  }

  let people = new Map(); // id -> pemain di frame ini
  /** Satu frame. `s` = { players, notes, tableFull, sky, paint, playing, game, dimTarget, target, focus, us } */
  function render(s, dt, now) {
    lastState = s;
    const t = now / 1000;
    const ease = 1 - Math.exp(-3.5 * dt);
    tableLamp += ((s.tableFull ? 1 : 0.22) - tableLamp) * ease;
    const { us } = s;
    people = new Map(s.players.map((p) => [p.id, p]));
    const dancer = s.players.find((p) => p.touch?.kind === 'dance' && people.has(p.touch.with));
    slow += ((dancer ? 1 : 0) - slow) * (1 - Math.exp(-1.6 * dt));
    if (dancer) slowAt = { x: (dancer.x + people.get(dancer.touch.with).x) / 2, y: dancer.y };
    film += ((us.film ? 1 : 0) - film) * ease;
    dim += (s.dimTarget * (1 - slow) - dim) * ease; // lampunya meredup sendiri saat ada yang berdansa
    cat.size += (CAT_LEVELS[us.cat.level].size - cat.size) * ease;
    Object.assign(cat, { wear: us.cat.wear, hungry: us.cat.hungry });
    moveCamera(s.focus, dt);
    sky = s.sky;
    updateCat(now);
    // Bangun cepat, terlelap lagi pelan-pelan
    const awake = cat.moving || now < cat.awakeUntil;
    cat.lift += ((awake ? 1 : 0) - cat.lift) * (1 - Math.exp(-(awake ? 8 : 1.6) * dt));
    for (const p of s.players) p.petting = Boolean(p.pet) && now < p.pet.until && !p.moving && !p.seat;
    for (const p of s.players) p.itemMoving = Boolean(p.itemMove) && now - p.itemMove.at < ITEM_MS;
    const movers = s.players.filter((p) => p.itemMoving);
    // Kalau pemegang gitar keluar ruangan, gitar muncul lagi perlahan di dudukannya
    const guitarMoving = movers.some((p) => p.itemMove.item === 'guitar');
    const guitarHeld = s.players.some((p) => p.item === 'guitar');
    if (guitarMoving) guitarAlpha = 1;
    else if (guitarHeld) guitarAlpha = 0;
    else guitarAlpha = Math.min(1, guitarAlpha + dt * 2);
    const petters = s.players.filter((p) => p.petting);
    const here = new Set(s.players.map((p) => p.id));
    for (const p of s.players) updateLook(p, dt, now);
    for (const [id, look] of looks) {
      if (here.has(id)) continue;
      look.goneAt ??= now; // mengecil dulu sebelum benar-benar hilang
      if (now - look.goneAt > POP_MS) looks.delete(id);
    }
    for (const id of Object.keys(BEAN_COLORS)) {
      const taken = s.players.some((p) => p.seat === id) ? 1 : 0;
      dents[id] = (dents[id] ?? taken) + (taken - (dents[id] ?? taken)) * (1 - Math.exp(-9 * dt));
    }
    cat.press += ((petters.length ? 1 : 0) - cat.press) * (1 - Math.exp(-9 * dt));

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#1a1220';
    c.fillRect(0, 0, canvas.width, canvas.height);
    const k = view.scale * view.dpr;
    c.setTransform(k, 0, 0, k,
      (view.w / 2 - view.camX * view.scale) * view.dpr,
      (originY() - view.camY * view.scale) * view.dpr);

    c.drawImage(base, 0, 0, W, DRAW_H);
    drawBrewing(c, t, now, brewStart, brewUntil);
    drawPouringWater(c, now, waterStart, waterUntil);
    drawGallonBubbles(c, t, now, bubbleUntil);
    drawFreshenerMist(c, t, now, freshenerUntil);
    drawWindow(dt, t);
    if (gifts.has('clock')) drawTowerPainting(c);
    drawClock(c);
    drawStringLights(t);
    drawNotes(s.notes);
    drawCalendar(c, us.left, us.party.length > 0, us.holiday);
    if (us.party.length) drawPartyWall(c, t, us.party);
    if (gifts.has('music')) drawMusicBox(c, t, now < musicUntil);

    if (s.target) {
      const pulse = 1 + Math.sin(t * 7) * 0.14;
      c.strokeStyle = 'rgba(255,226,170,.75)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.ellipse(s.target.x, s.target.y, 15 * pulse, 7 * pulse, 0, 0, TAU);
      c.stroke();
    }

    // Urutkan dari belakang ke depan
    const items = [
      { y: 338, draw: () => drawPlant(c, 322, 338, 0.95, t, 0) },
      { y: FLOOR_LAMP.y, draw: () => drawFloorLamp(c, dim) },
      { y: 466, draw: () => drawSofa(c) },
      ...Object.entries(SEATS).filter(([, seat]) => seat.kind === 'stool').map(([, seat]) => (
        { y: seat.y - 1, draw: () => drawStool(c, seat.x, seat.y) })),
      ...Object.entries(BEAN_COLORS).map(([id, color]) => (
        { y: SEATS[id].y - 1, draw: () => drawBean(c, SEATS[id], color, dents[id]) })),
      { y: GUITAR.y, draw: () => drawGuitarStand(c, guitarMoving ? 0 : guitarAlpha) },
      { y: LANTERN.y, draw: () => drawLantern(c, t) },
      { y: 556, draw: () => { drawChair(c, 'left'); drawChair(c, 'right'); } },
      { y: TABLE.y, draw: () => drawTable(c, tableLamp, t, s.game) },
      { y: HOME.y - 30, draw: () => drawCushion(c) },
      { y: DESK.y, draw: () => drawDesk(c, t, us.desk, { letter: us.letter, parcel: us.parcel, party: us.party.length > 0 }) },
      { y: BOWL_AT.y, draw: () => drawBowl(c, us.cat.bowl) },
      ...(us.party.length ? partyItems(c, t) : []),
      { y: VINYL.y, draw: () => drawVinyl(c, t, s.playing, vinylAnim, now) },
      { y: EASEL.y, draw: () => drawEasel(c, s.paint) },
      { y: cat.y + 15, draw: () => { drawCat(c, t, now, cat); for (const p of petters) drawPetArm(c, p, t, cat); } },
      { y: 768, draw: () => drawPlant(c, 1346, 768, 1.3, t, 2) },
      { y: 770, draw: () => drawPlant(c, 66, 770, 1.2, t, 4) },
      ...[...looks.values()].map((look) => ({
        y: look.pose ? SEATS[look.pose].y : look.y,
        draw: () => {
          drawPerson(look, t, now);
          if (look.p.itemMoving && look.goneAt === null) drawMovingItem(c, look.p, now);
        },
      })),
    ].sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    drawLighting();
    if (us.party.length) drawConfetti(c, t);
    if (cat.hungry && !cat.moving && now > cat.awakeUntil) drawHungry(c, cat.x - 4, cat.y - 52 * cat.size, t);
    drawHearts(dt);
    const labelScale = Math.min(1.25, Math.max(1, 1 / view.scale));
    for (const p of [...s.players].sort((a, b) => a.y - b.y)) {
      const look = looks.get(p.id);
      const mate = p.touch && looks.get(p.touch.with);
      look.tag = (look.tag ?? 0) + ((mate ? 1 : 0) - (look.tag ?? 0)) * (1 - Math.exp(-6 * dt));
      if (mate) look.tagAt = { x: (look.x + mate.x) / 2, side: p.x < mate.p.x || (p.x === mate.p.x && p.touch.lead) ? -1 : 1 };
      drawLabels(c, p, look, now, labelScale, us.away.get(p.id), look.tag > 0.02 && look.tagAt ? { ...look.tagAt, k: look.tag } : null);
    }
    const min = toWorld(6, view.w <= 700 ? 112 : 64); // baris tombol atas
    const max = toWorld(view.w - 6, view.h);
    for (const h of s.hints) drawHint(c, h, labelScale, min, max);
  }

  function petCat(now, roll, angry = false) {
    if (angry) {
      cat.angryUntil = now + 3500;
      cat.rollAt = -ROLL_MS;
      cat.awakeUntil = Math.max(cat.awakeUntil, now + 3500);
      return;
    }
    if (roll && now - cat.rollAt > ROLL_MS) cat.rollAt = now;
    const rolling = now - cat.rollAt < ROLL_MS;
    cat.awakeUntil = Math.max(cat.awakeUntil, rolling ? cat.rollAt + ROLL_MS + 1500 : now + 2800);
    const colors = ['#ff8f9f', '#ffb3a0', '#f26d85'];
    for (let i = 0; i < (roll ? 18 : 5) && hearts.length < 60; i++) {
      hearts.push({
        x: cat.x - 26 + (Math.random() - 0.5) * (roll ? 130 : 56), y: cat.y - 42, age: -i * (roll ? 0.06 : 0.11), life: 1.5 + Math.random() * 0.6,
        size: 0.8 + Math.random() * 0.7, phase: Math.random() * TAU, color: colors[i % 3],
      });
    }
  }

  /** Hati bermunculan di sekitar seseorang. */
  function burst(p, n = 10) {
    const colors = ['#ff8f9f', '#ffb3a0', '#f26d85'];
    for (let i = 0; i < n && hearts.length < 70; i++) {
      hearts.push({
        x: p.x + (Math.random() - 0.5) * 60, y: p.y - 50, age: -i * 0.09, life: 1.6 + Math.random() * 0.5,
        size: 0.8 + Math.random() * 0.8, phase: Math.random() * TAU, color: colors[i % 3],
      });
    }
  }

  /** Not musik melayang dari pemain gitar. */
  function strum(p) {
    for (let i = 0; i < 2 && hearts.length < 60; i++) {
      hearts.push({
        note: true, x: p.x + (Math.random() - 0.5) * 70, y: p.y - 58, age: -i * 0.15, life: 1.7,
        size: 0.8 + Math.random() * 0.4, phase: Math.random() * TAU, color: i ? '#a9d6e8' : '#ffd28a',
      });
    }
  }

  return { view, resize, render, toWorld, panBy, stopPan: () => { pan = null; }, petCat, burst, strum, setCat, brewCoffee: (now, duration = 24000) => { brewStart = now; brewUntil = now + duration; }, pourWater: (now, duration = 1000) => { waterStart = now; waterUntil = now + duration; }, gallonBubble: (now) => { bubbleUntil = now + 1000; }, sprayFreshener: (now, duration = 1000) => { freshenerUntil = now + duration; }, vinylAction: (put, now) => { vinylAnim = { put, at: now }; }, playMusicBox: (ms) => { musicUntil = performance.now() + ms; }, catWalking: () => cat.moving };
}
