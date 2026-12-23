// Semua gambar ruangan: murni Canvas 2D, tanpa aset eksternal.
import { W, H, SEATS, STATUSES } from './world.js';
import { ICONS } from './icons.js';

const TAU = Math.PI * 2;
// Lantai digambar lebih panjang dari dunia supaya area di balik tombol bawah tidak kosong.
const DRAW_H = H + 180;
const FONT = 'ui-rounded, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

const WINDOW = { x: 370, y: 40, w: 660, h: 200 };
const BOARD = { x: 1085, y: 46, w: 190, h: 136 };
const CAT = { x: 290, y: 655 };
const TABLE = { x: 700, y: 566, top: 518 };
const FLOOR_LAMP = { x: 130, y: 442 };

/** Area yang bisa diklik (koordinat dunia). */
export const HOTSPOTS = [
  { type: 'cat', x: 215, y: 595, w: 150, h: 95 },
  { type: 'board', x: BOARD.x - 8, y: BOARD.y - 8, w: BOARD.w + 16, h: BOARD.h + 16 },
  { type: 'seat', seat: 'left', x: 535, y: 455, w: 90, h: 135 },
  { type: 'seat', seat: 'right', x: 775, y: 455, w: 90, h: 135 },
  { type: 'table', x: 625, y: 440, w: 150, h: 145 },
];

export const hotspotAt = (x, y) =>
  HOTSPOTS.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) ?? null;

/* ---------- Alat bantu ---------- */

function rng(seed) {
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

function box(c, x, y, w, h, r, fill) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function oval(c, x, y, rx, ry, fill) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

function glow(c, x, y, r, rgb, alpha) {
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

function drawCity(c) {
  const { x, y, w, h } = WINDOW;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const sky = c.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#141a38');
  sky.addColorStop(0.6, '#2c3160');
  sky.addColorStop(1, '#5a4770');
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);

  const rand = rng(77);
  const layers = [
    { color: '#2b2f58', min: 60, max: 135, lit: 0.12, light: 'rgba(255,214,150,.45)' },
    { color: '#1c2044', min: 35, max: 105, lit: 0.26, light: 'rgba(255,203,128,.85)' },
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
          c.fillStyle = rand() > 0.85 ? 'rgba(150,200,255,.7)' : layer.light;
          c.fillRect(wx, wy, 4, 5);
        }
      }
      bx += bw + 2 + rand() * 9;
    }
  }
  // Bokeh lampu jalan yang kabur di balik kaca basah
  for (let i = 0; i < 24; i++) {
    const rgb = ['255,176,92', '255,120,110', '140,190,255'][Math.floor(rand() * 3)];
    oval(c, x + rand() * w, y + h - 6 - rand() * 44, 4 + rand() * 9, 4 + rand() * 9, `rgba(${rgb},${0.1 + rand() * 0.2})`);
  }
  c.restore();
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
    const stop = x + w - 24 - (row % 2 ? 46 : 0);
    while (bx < stop) {
      const bw = 8 + rand() * 9;
      const bh = 34 + rand() * 16;
      box(c, bx, base - bh, bw, bh, 1.5, covers[Math.floor(rand() * covers.length)]);
      c.fillStyle = 'rgba(255,240,210,.35)';
      c.fillRect(bx + 2, base - bh + 6, bw - 4, 2);
      bx += bw + 1.5;
      if (rand() > 0.88) bx += 9;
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
  // Toples biji kopi, teko, tumpukan cangkir
  box(c, 1100, 238, 30, 44, 6, 'rgba(200,215,220,.4)');
  box(c, 1103, 252, 24, 28, 4, '#5a3422');
  box(c, 1098, 232, 34, 9, 3, '#c98d3c');
  box(c, 1146, 254, 26, 28, 6, '#c8553d');
  for (let i = 0; i < 3; i++) box(c, 1194, 271 - i * 11, 26, 11, 3, i % 2 ? '#d7819b' : '#f0e4d0');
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

  drawShelf(c);

  // Kusen jendela + pemandangan
  const { x, y, w, h } = WINDOW;
  box(c, x - 16, y - 14, w + 32, h + 30, 6, '#54342a');
  drawCity(c);
  box(c, x - 26, y + h + 8, w + 52, 16, 4, '#7a4e38');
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

function drawPlant(c, x, y, size, t, phase) {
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

function drawCat(c, t, awake) {
  const { x, y } = CAT;
  const breathe = Math.sin(t * 1.7) * 1.4;
  oval(c, x, y + 10, 74, 25, 'rgba(0,0,0,.3)');
  oval(c, x, y + 3, 70, 25, '#46686e');
  oval(c, x, y - 4, 62, 20, '#5d868a');
  // Badan meringkuk
  oval(c, x + 6, y - 21 - breathe / 2, 40, 23 + breathe, '#d9914f');
  c.strokeStyle = '#b9713a';
  c.lineWidth = 4;
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(x + 6 + i * 12, y - 41 - breathe + i * 3);
    c.lineTo(x + 9 + i * 12, y - 30 + i * 2);
    c.stroke();
  }
  // Ekor
  c.strokeStyle = '#c98144';
  c.lineWidth = 11;
  c.beginPath();
  c.moveTo(x + 40, y - 12);
  c.quadraticCurveTo(x + 24, y + 8, x - 8 + Math.sin(t * 0.9) * 4, y - 1);
  c.stroke();
  // Kepala
  const hx = x - 27, hy = y - 19;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(hx + s * 17, hy - 6);
    c.lineTo(hx + s * 15, hy - 27);
    c.lineTo(hx + s * 3, hy - 14);
    c.closePath();
    c.fillStyle = '#d9914f';
    c.fill();
  }
  oval(c, hx, hy, 20, 16, '#e5a261');
  oval(c, hx, hy + 6, 9, 6, '#f7e0c0');
  oval(c, hx, hy + 2.5, 2.4, 1.8, '#a5524a');
  c.strokeStyle = '#5a3324';
  c.lineWidth = 1.9;
  for (const s of [-1, 1]) {
    c.beginPath();
    // Merem saat tidur, melengkung senang saat dielus
    c.arc(hx + s * 9, awake ? hy + 1 : hy - 3, 4, awake ? Math.PI : 0, awake ? TAU : Math.PI);
    c.stroke();
  }
  if (!awake) {
    c.fillStyle = 'rgba(255,240,220,.7)';
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.35 + i * 0.5) % 1;
      c.globalAlpha = Math.sin(p * Math.PI) * 0.8;
      c.font = `700 ${11 + p * 7}px ${FONT}`;
      c.fillText('z', hx - 14 - p * 13, hy - 24 - p * 32);
    }
    c.globalAlpha = 1;
  }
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

function drawTable(c, lamp, t) {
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

/* ---------- Avatar ---------- */

/** Digambar relatif ke titik kaki (0,0). `p` = { color, dir, status, seat, walk, moving, emote } */
export function drawAvatar(c, p, t) {
  const main = p.color;
  const dark = shade(main, -0.22);
  const deep = shade(main, -0.42);
  const seated = Boolean(p.seat);
  const side = p.dir === 'left' ? -1 : p.dir === 'right' ? 1 : 0;
  const back = p.dir === 'up' && !seated;
  const swing = p.moving ? Math.sin(p.walk) : 0;
  const bob = p.moving ? Math.abs(Math.cos(p.walk)) * 3 : Math.sin(t * 2 + p.color.charCodeAt(2)) * 0.8;
  const emote = p.emote?.type;
  const nod = emote === 'nod' ? Math.abs(Math.sin(t * 7)) * 5 : 0;

  c.save();
  if (seated) {
    c.translate(0, -14);
    // Paha & kaki menghadap meja
    box(c, side > 0 ? -8 : -20, -16, 28, 13, 6, '#39344a');
    box(c, side > 0 ? 9 : -20, -10, 11, 22, 4, '#39344a');
  } else {
    oval(c, 0, 0, 21, 7, 'rgba(0,0,0,.32)');
    box(c, -12, -18 - Math.max(0, swing) * 5, 10, 18, 4, '#39344a');
    box(c, 2, -18 - Math.max(0, -swing) * 5, 10, 18, 4, '#39344a');
  }
  c.translate(0, -bob);

  // Badan hoodie
  c.beginPath();
  c.moveTo(-15, -47);
  c.quadraticCurveTo(-23, -30, -20, -13);
  c.quadraticCurveTo(0, -7, 20, -13);
  c.quadraticCurveTo(23, -30, 15, -47);
  c.closePath();
  c.fillStyle = main;
  c.fill();
  if (!back) {
    c.fillStyle = dark;
    c.beginPath();
    c.roundRect(-10 + side * 5, -27, 20, 12, [7, 7, 3, 3]);
    c.fill();
  }

  // Lengan
  c.lineCap = 'round';
  c.lineWidth = 10;
  c.strokeStyle = dark;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 16, -40);
    let hand = [s * 21, -20 + s * swing * 3];
    if (emote === 'wave' && s === (side || 1)) hand = [s * 30 + Math.sin(t * 12) * 5, -66];
    else if (seated) hand = [side * 21 + s * 4, -27];
    c.lineTo(...hand);
    c.stroke();
    oval(c, hand[0], hand[1], 4.6, 4.6, '#efc6a2');
  }

  // Kepala + tudung
  const hy = -62 + nod;
  oval(c, 0, hy + 14, 16, 7, deep);
  c.beginPath();
  c.moveTo(-23, hy + 4);
  c.bezierCurveTo(-25, hy - 20, -9, hy - 27, 0, hy - 26);
  c.bezierCurveTo(9, hy - 27, 25, hy - 20, 23, hy + 4);
  c.bezierCurveTo(21, hy + 19, -21, hy + 19, -23, hy + 4);
  c.fillStyle = main;
  c.fill();
  if (!back) {
    const fx = side * 6;
    oval(c, fx, hy, 17.5, 16, deep);
    oval(c, fx, hy + 1.5, 15, 13.5, '#f3cfae');
    // Poni
    c.beginPath();
    c.moveTo(fx - 14.5, hy - 1);
    c.quadraticCurveTo(fx - 12, hy - 14, fx, hy - 13);
    c.quadraticCurveTo(fx + 12, hy - 14, fx + 14.5, hy - 1);
    c.quadraticCurveTo(fx + 6, hy - 8, fx - 1, hy - 5);
    c.quadraticCurveTo(fx - 8, hy - 7, fx - 14.5, hy - 1);
    c.fillStyle = '#3c2a2c';
    c.fill();
    const ex = fx + side * 3;
    const closed = p.status === 'rebahan' || emote === 'sleepy' || (t + p.color.charCodeAt(3)) % 4.2 < 0.13;
    c.strokeStyle = c.fillStyle = '#33232a';
    c.lineWidth = 1.8;
    for (const s of [-1, 1]) {
      if (closed) {
        c.beginPath();
        c.arc(ex + s * 5.5, hy + 1.5, 2.6, 0.2, Math.PI - 0.2);
        c.stroke();
      } else {
        oval(c, ex + s * 5.5, hy + 2.5, 2, 2.6, '#33232a');
      }
      oval(c, ex + s * 9, hy + 7.5, 2.8, 1.7, 'rgba(225,110,100,.45)');
    }
    c.beginPath();
    c.arc(ex, hy + 6.5, 2.4, 0.3, Math.PI - 0.3);
    c.stroke();
    // Tali hoodie
    c.strokeStyle = '#f4eadb';
    c.lineWidth = 1.7;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(fx * 0.6 + s * 5, -44);
      c.lineTo(fx * 0.6 + s * 6, -34);
      c.stroke();
    }
  }
  // "Lagi fokus" = pakai headphone
  if (p.status === 'fokus') {
    c.strokeStyle = '#2a2531';
    c.lineWidth = 4.5;
    c.beginPath();
    c.arc(0, hy - 2, 24, Math.PI * 1.03, Math.PI * 1.97);
    c.stroke();
    for (const s of [-1, 1]) {
      if (s === side) continue;
      box(c, s * 23 - 5, hy - 8, 10, 18, 5, '#2a2531');
      box(c, s * 25 - 2, hy - 4, 4, 10, 2, '#e8b56a');
    }
  }
  c.restore();
}

/* ---------- Label di atas kepala ---------- */

function wrap(c, text, maxWidth, maxLines) {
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

const STATUS_DOT = { fokus: '#f0a35e', sapa: '#8fd08c', rebahan: '#9db4f0' };

function drawLabels(c, p, now, k) {
  c.save();
  c.translate(p.x, p.y - (p.seat ? 110 : 97));
  c.scale(k, k);
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  const status = STATUSES[p.status] ?? '';
  c.font = `700 14px ${FONT}`;
  const nameW = c.measureText(p.name).width;
  c.font = `500 11.5px ${FONT}`;
  const statusW = c.measureText(status).width + 12;
  const w = Math.max(nameW, statusW) + 20;
  box(c, -w / 2, -34, w, 36, 11, 'rgba(24,18,32,.8)');
  c.fillStyle = '#d5c8d3';
  c.fillText(status, 6, -9);
  oval(c, 6 - statusW / 2 - 1, -9.5, 3.2, 3.2, STATUS_DOT[p.status]);
  c.font = `700 14px ${FONT}`;
  c.fillStyle = '#fff4e4';
  c.fillText(p.name, 0, -23);
  let y = -40;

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
  const rain = Array.from({ length: 95 }, () => ({
    x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8, len: 10 + Math.random() * 14,
  }));
  const beads = Array.from({ length: 26 }, () => ({
    x: Math.random(), y: Math.random(), v: 0.01 + Math.random() * 0.05, r: 1.2 + Math.random() * 1.8,
  }));
  const hearts = [];
  let catAwakeUntil = 0;
  let tableLamp = 0.3;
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
    view.scale = Math.min(cover, Math.max(contain * 1.25, 0.8));
    canvas.width = Math.round(w * view.dpr);
    canvas.height = Math.round(h * view.dpr);

    const px = Math.min(view.scale * view.dpr, 2.2);
    const bw = Math.round(W * px);
    if (base.width !== bw) {
      base.width = bw;
      base.height = Math.round(DRAW_H * px);
      const bc = base.getContext('2d');
      bc.scale(px, px);
      drawStatic(bc);
    }
  }

  function moveCamera(target, dt) {
    const halfW = view.w / view.scale / 2;
    const visibleH = (view.h - view.bottomInset) / view.scale;
    const limit = (v, half, size) => (half * 2 >= size ? size / 2 : Math.max(half, Math.min(size - half, v)));
    const tx = limit(target.x, halfW, W);
    // Tampilkan bagian atas ruangan selama kaki avatar masih terlihat di atas tombol bawah.
    // Saat duduk (sering dengan keyboard HP terbuka) beri ruang untuk bubble di atas kepala.
    const margin = target.seated ? 20 : visibleH > 600 ? 40 : visibleH * 0.35;
    const ty = Math.max(visibleH / 2, Math.min(H - visibleH / 2, target.y + margin - visibleH / 2));
    const k = dt === 0 ? 1 : 1 - Math.exp(-5 * dt);
    view.camX += (tx - view.camX) * k;
    view.camY += (ty - view.camY) * k;
  }

  const originY = () => (view.h - view.bottomInset) / 2;
  const toWorld = (sx, sy) => ({
    x: (sx - view.w / 2) / view.scale + view.camX,
    y: (sy - originY()) / view.scale + view.camY,
  });

  function drawWindow(dt, t) {
    const { x, y, w, h } = WINDOW;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.strokeStyle = 'rgba(190,210,255,.36)';
    c.lineWidth = 1.3;
    c.beginPath();
    for (const d of rain) {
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
    for (const b of beads) {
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

  function drawNotes(notes) {
    notes.forEach((n, i) => {
      const nx = BOARD.x + 21 + (i % 5) * 37;
      const ny = BOARD.y + 20 + Math.floor(i / 5) * 32;
      c.save();
      c.translate(nx, ny);
      c.rotate((((n.id * 37) % 11) - 5) * 0.022);
      box(c, -14, -12, 28, 25, 1.5, n.color);
      c.fillStyle = 'rgba(60,40,40,.45)';
      const rows = Math.min(3, Math.ceil(n.text.length / 14));
      for (let r = 0; r < rows; r++) c.fillRect(-10, -4 + r * 5, r === rows - 1 ? 12 : 20, 1.6);
      oval(c, 0, -10, 2.4, 2.4, '#c8453d');
      c.restore();
    });
  }

  function drawLighting() {
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    // Ambient: gelap kebiruan -> hangat terang sesuai dimmer
    lc.fillStyle = `rgb(${56 + dim * 98},${52 + dim * 86},${86 + dim * 62})`;
    lc.fillRect(0, 0, light.width, light.height);
    lc.scale(LIGHT_SCALE, LIGHT_SCALE);
    lc.globalCompositeOperation = 'lighter';
    const lampPower = 0.3 + dim * 0.6;
    glow(lc, FLOOR_LAMP.x, 290, 400, '255,190,110', lampPower);
    glow(lc, 1230, 250, 330, '255,185,110', lampPower * 0.75);
    glow(lc, 700, 250, 430, '110,130,210', 0.34);
    glow(lc, 700, TABLE.top - 14, 230 + tableLamp * 190, '255,196,120', 0.12 + tableLamp * 0.85);
    lc.fillStyle = 'rgba(150,150,150,.75)';
    lc.fillRect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);

    c.globalCompositeOperation = 'multiply';
    c.drawImage(light, 0, 0, W, DRAW_H);
    // Pendar di sekitar sumber cahaya
    c.globalCompositeOperation = 'lighter';
    glow(c, FLOOR_LAMP.x, FLOOR_LAMP.y - 180, 125, '255,140,60', 0.1 + dim * 0.16);
    glow(c, TABLE.x, TABLE.top - 48, 50 + tableLamp * 90, '255,190,100', 0.06 + tableLamp * 0.44);
    for (const b of bulbs) glow(c, b.x, b.y + 4, 22, '255,190,100', 0.4);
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
      c.beginPath();
      c.moveTo(0, 7);
      c.bezierCurveTo(-13, -2, -7, -11, 0, -4);
      c.bezierCurveTo(7, -11, 13, -2, 0, 7);
      c.fillStyle = h.color;
      c.fill();
      c.restore();
    }
  }

  /** Satu frame. `s` = { players, notes, chatOpen, dimTarget, target, focus } */
  function render(s, dt, now) {
    const t = now / 1000;
    const ease = 1 - Math.exp(-3.5 * dt);
    tableLamp += ((s.chatOpen ? 1 : 0.22) - tableLamp) * ease;
    dim += (s.dimTarget - dim) * ease;
    moveCamera(s.focus, dt);

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#1a1220';
    c.fillRect(0, 0, canvas.width, canvas.height);
    const k = view.scale * view.dpr;
    c.setTransform(k, 0, 0, k,
      (view.w / 2 - view.camX * view.scale) * view.dpr,
      (originY() - view.camY * view.scale) * view.dpr);

    c.drawImage(base, 0, 0, W, DRAW_H);
    drawWindow(dt, t);
    drawStringLights(t);
    drawNotes(s.notes);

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
      { y: 556, draw: () => { drawChair(c, 'left'); drawChair(c, 'right'); } },
      { y: TABLE.y, draw: () => drawTable(c, tableLamp, t) },
      { y: CAT.y + 15, draw: () => drawCat(c, t, now < catAwakeUntil) },
      { y: 738, draw: () => drawPlant(c, 1290, 738, 1.35, t, 2) },
      { y: 770, draw: () => drawPlant(c, 66, 770, 1.2, t, 4) },
      ...s.players.map((p) => ({
        y: p.seat ? SEATS[p.seat].y : p.y,
        draw: () => {
          c.save();
          c.translate(p.x, p.y);
          drawAvatar(c, p, t);
          c.restore();
        },
      })),
    ].sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    drawLighting();
    drawHearts(dt);
    const labelScale = Math.min(1.25, Math.max(1, 1 / view.scale));
    for (const p of [...s.players].sort((a, b) => a.y - b.y)) drawLabels(c, p, now, labelScale);
  }

  function petCat(now) {
    catAwakeUntil = now + 2200;
    const colors = ['#ff8f9f', '#ffb3a0', '#f26d85'];
    for (let i = 0; i < 6 && hearts.length < 40; i++) {
      hearts.push({
        x: CAT.x - 26 + (Math.random() - 0.5) * 56, y: CAT.y - 42, age: -i * 0.11, life: 1.5 + Math.random() * 0.6,
        size: 0.8 + Math.random() * 0.7, phase: Math.random() * TAU, color: colors[i % 3],
      });
    }
  }

  return { view, resize, render, toWorld, petCat };
}
