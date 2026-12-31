// Gambar "Kita berdua" di ruang tamu: aksesori kucing, mangkuk, meja surat dan titipan, kalender, dan hiasan hari spesial.
import { BOWL_AT } from './world.js';

const TAU = Math.PI * 2;
const FONT = 'ui-rounded, "Segoe UI", system-ui, sans-serif';
export const DESK = { x: 690, y: 336, top: 284 };
export const CALENDAR = { x: 1300, y: 76, w: 72, h: 88 };
const PARTY = ['#f2a9a0', '#ffc877', '#a9d6b8', '#a8c8ec', '#d9b3e6'];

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
function line(c, color, width, draw) {
  c.beginPath();
  draw();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
}
export function heart(c, x, y, size, fill) {
  c.beginPath();
  c.moveTo(x, y + size * 0.7);
  c.bezierCurveTo(x - size * 1.3, y - size * 0.2, x - size * 0.7, y - size * 1.1, x, y - size * 0.4);
  c.bezierCurveTo(x + size * 0.7, y - size * 1.1, x + size * 1.3, y - size * 0.2, x, y + size * 0.7);
  c.fillStyle = fill;
  c.fill();
}
function blossom(c, x, y, r, fill) {
  for (let i = 0; i < 5; i++) oval(c, x + Math.cos((i / 5) * TAU - 1.57) * r * 0.75, y + Math.sin((i / 5) * TAU - 1.57) * r * 0.75, r * 0.6, r * 0.6, fill);
  oval(c, x, y, r * 0.42, r * 0.42, '#ffd98a');
}

/* ---------- Aksesori kucing; titik (0,0) = tengah kepala ---------- */

/** Bagian yang di belakang kepala atau di leher. */
export function drawWearBehind(c, wear) {
  if (wear === 'bell') {
    line(c, '#c8453d', 4.5, () => c.arc(0, 2, 16.5, 0.35, Math.PI - 0.35));
    oval(c, 0, 19.5, 4.4, 4.4, '#ffc94d');
    line(c, '#8a5a1a', 1.2, () => { c.moveTo(-3, 19.5); c.lineTo(3, 19.5); c.moveTo(0, 20.5); c.lineTo(0, 23); });
  } else if (wear === 'scarf') {
    line(c, '#3f8f95', 9, () => c.arc(0, 1, 16, 0.3, Math.PI - 0.3));
    line(c, '#3f8f95', 8, () => { c.moveTo(9, 15); c.lineTo(12, 28); });
    line(c, '#e9f1ef', 2, () => { c.moveTo(8, 23); c.lineTo(15.5, 22); });
  }
}
/** Bagian yang di depan kepala. */
export function drawWearFront(c, wear) {
  if (wear === 'glasses') {
    for (const s of [-1, 1]) {
      oval(c, s * 9, -1, 6.8, 6.4, 'rgba(210,235,255,.28)');
      line(c, '#2f2a3a', 2, () => c.ellipse(s * 9, -1, 6.8, 6.4, 0, 0, TAU));
    }
    line(c, '#2f2a3a', 2, () => { c.moveTo(-2.2, -1.5); c.quadraticCurveTo(0, -3, 2.2, -1.5); });
  } else if (wear === 'flower') {
    line(c, '#5f9a63', 2.6, () => c.arc(0, 3, 19, Math.PI * 1.17, Math.PI * 1.83));
    [[-13, -10, '#f2a9a0'], [-7, -14.5, '#fff3df'], [0, -16, '#e8789a'], [7, -14.5, '#fff3df'], [13, -10, '#f2a9a0']].forEach(([x, y, f]) => blossom(c, x, y, 4.4, f));
  } else if (wear === 'hat') {
    c.beginPath();
    c.moveTo(-9, -14);
    c.lineTo(1, -37);
    c.lineTo(9, -14);
    c.quadraticCurveTo(0, -10.5, -9, -14);
    c.fillStyle = '#7f6ad0';
    c.fill();
    for (const [x, y] of [[-3, -18], [3, -22], [0, -28]]) oval(c, x, y, 1.6, 1.6, '#ffe08a');
    oval(c, 1, -37.5, 3.6, 3.6, '#ffc877');
  } else if (wear === 'crown') {
    c.beginPath();
    c.moveTo(-10, -13);
    for (const [x, y] of [[-12, -26], [-5, -20], [0, -29], [5, -20], [12, -26], [10, -13]]) c.lineTo(x, y);
    c.quadraticCurveTo(0, -10, -10, -13);
    c.fillStyle = '#ffc94d';
    c.fill();
    for (const [x, f] of [[-6, '#e8606a'], [0, '#5b9bd5'], [6, '#e8606a']]) oval(c, x, -15.6, 1.7, 1.7, f);
  }
}

/** Gelembung pikiran saat kucing lapar. */
export function drawHungry(c, x, y, t) {
  const bob = Math.sin(t * 2) * 2;
  oval(c, x + 4, y + 6, 2.6, 2.2, '#fff3df');
  oval(c, x + 9, y - 1 + bob * 0.4, 4, 3.4, '#fff3df');
  oval(c, x + 24, y - 16 + bob, 19, 14, '#fff3df');
  c.save();
  c.translate(x + 24, y - 16 + bob);
  oval(c, -1, 0, 8, 4.4, '#6fa3c4');
  c.beginPath();
  c.moveTo(6, 0);
  c.lineTo(12, -5);
  c.lineTo(12, 5);
  c.fillStyle = '#6fa3c4';
  c.fill();
  oval(c, -5, -1, 1.1, 1.1, '#2c3a4a');
  c.restore();
}

export function drawBowl(c, filled) {
  const { x, y } = BOWL_AT;
  oval(c, x, y + 5, 22, 6, 'rgba(0,0,0,.3)');
  c.beginPath();
  c.moveTo(x - 15, y - 6);
  c.lineTo(x + 15, y - 6);
  c.lineTo(x + 20, y + 5);
  c.quadraticCurveTo(x, y + 11, x - 20, y + 5);
  c.closePath();
  c.fillStyle = '#c8553d';
  c.fill();
  oval(c, x, y - 6, 15, 5, '#8d3626');
  if (filled) {
    oval(c, x, y - 7.5, 12, 4.4, '#8a5a34');
    for (const [dx, dy] of [[-6, -8], [0, -10], [6, -8], [-2, -7], [3, -6.5]]) oval(c, x + dx, y + dy, 2.4, 1.8, '#a8713f');
  }
  heart(c, x, y + 1, 3.6, '#fff3df');
}

/* ---------- Meja kecil di bawah jendela ---------- */

function envelope(c, x, y, turn, seal) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  box(c, -15, -20, 30, 20, 2, '#f6e6c8');
  line(c, '#d3b98d', 1.4, () => { c.moveTo(-14, -19); c.lineTo(0, -9); c.lineTo(14, -19); });
  heart(c, 0, -9.5, 3.8, seal);
  c.restore();
}
function drawFlowers(c, x, y) {
  for (const [dx, dy, f] of [[-9, -30, '#f2a9a0'], [0, -37, '#e8789a'], [9, -30, '#ffd98a'], [-4, -26, '#fff3df'], [5, -25, '#d9b3e6']]) {
    line(c, '#5f9a63', 1.8, () => { c.moveTo(x, y - 12); c.quadraticCurveTo(x + dx * 0.3, y - 22, x + dx, y + dy); });
    blossom(c, x + dx, y + dy, 5, f);
  }
  c.beginPath();
  c.moveTo(x - 6, y - 18);
  c.lineTo(x + 6, y - 18);
  c.quadraticCurveTo(x + 11, y - 6, x + 6, y);
  c.lineTo(x - 6, y);
  c.quadraticCurveTo(x - 11, y - 6, x - 6, y - 18);
  c.fillStyle = '#7fb3bd';
  c.fill();
}
export function drawParcel(c, kind, x, y, t) {
  if (kind === 'coffee') {
    box(c, x - 7, y - 13, 14, 13, 3, '#e9e1d2');
    line(c, '#e9e1d2', 2.6, () => c.arc(x + 8, y - 7, 3.6, -1.4, 1.4));
    oval(c, x, y - 13, 7, 2, '#5a3522');
    line(c, 'rgba(255,245,230,.6)', 1.6, () => {
      for (const dx of [-3, 3]) { c.moveTo(x + dx, y - 17); c.quadraticCurveTo(x + dx + Math.sin(t * 2 + dx) * 4, y - 23, x + dx, y - 29); }
    });
  } else if (kind === 'flower') {
    c.save();
    c.translate(x, y);
    c.rotate(-0.25);
    for (const [dx, dy, f] of [[-7, -24, '#f2a9a0'], [0, -28, '#e8789a'], [7, -24, '#ffd98a']]) blossom(c, dx, dy, 4.8, f);
    c.beginPath();
    c.moveTo(-10, -21);
    c.lineTo(10, -21);
    c.lineTo(2, 0);
    c.lineTo(-2, 0);
    c.fillStyle = '#e9d2a8';
    c.fill();
    c.restore();
  } else {
    // Boneka beruang yang menunggu dipeluk
    for (const s of [-1, 1]) oval(c, x + s * 7, y - 25, 4, 4, '#a8713f');
    oval(c, x, y - 7, 9.5, 8.5, '#a8713f');
    oval(c, x, y - 19, 9, 8, '#b98250');
    oval(c, x, y - 16.5, 4.2, 3.2, '#e8caa0');
    for (const s of [-1, 1]) oval(c, x + s * 3.6, y - 20.5, 1.2, 1.4, '#33232a');
    heart(c, x, y - 7, 4, '#e8606a');
  }
}
function drawCake(c, x, y, t) {
  oval(c, x, y, 21, 4, '#e9e1d2');
  box(c, x - 16, y - 17, 32, 16, 4, '#f2a9a0');
  box(c, x - 16, y - 17, 32, 6, 3, '#fff3df');
  for (const dx of [-8, 0, 8]) {
    box(c, x + dx - 1, y - 26, 2, 9, 1, '#a8c8ec');
    oval(c, x + dx, y - 28.5 + Math.sin(t * 9 + dx) * 0.4, 1.8, 3.2, '#ffcf5e');
  }
}

/** desk = { letters, parcels: [jenis], flowers }; `glow` = ada yang menunggu dibuka oleh kita. */
export function drawDesk(c, t, desk, { letter, parcel, party }) {
  const { x, y, top } = DESK;
  oval(c, x, y + 2, 132, 7, 'rgba(0,0,0,.3)');
  for (const s of [-1, 1]) box(c, x + s * 110 - 4, top + 6, 8, y - top - 4, 2, '#4a2e24');
  box(c, x - 122, top, 244, 9, 4, '#91603f');
  box(c, x - 112, top + 9, 224, 14, 3, '#6b4230');
  for (const s of [-1, 1]) oval(c, x + s * 55, top + 16, 2.2, 2.2, '#d3a873');
  // Rak surat
  box(c, x - 108, top - 8, 74, 8, 2, '#5a3627');
  for (let i = 0; i < Math.min(4, desk.letters); i++) envelope(c, x - 93 + i * 15, top - 4, (i % 2 ? 0.08 : -0.1), ['#c8453d', '#7f6ad0', '#3f8f95', '#e0a03b'][i]);
  box(c, x - 110, top - 9, 78, 9, 2, '#7a4d36');
  if (letter) heart(c, x - 71, top - 34 + Math.sin(t * 3) * 3, 6, '#ff8f9f');
  if (desk.flowers) drawFlowers(c, x - 6, top);
  else {
    box(c, x - 12, top - 14, 12, 14, 3, '#7fb3bd');
    oval(c, x - 6, top - 14, 6, 2, '#5b8d97');
  }
  const goods = desk.parcels.slice(0, 3);
  goods.forEach((kind, i) => drawParcel(c, kind, x + 32 + i * 30, top, t));
  if (parcel) heart(c, x + 32 + (goods.length - 1) * 15, top - 42 + Math.sin(t * 3 + 1) * 3, 6, '#ff8f9f');
  if (party && !goods.length) drawCake(c, x + 62, top, t);
}

/** `left` = hari menuju perayaan terdekat, atau null. */
export function drawCalendar(c, left, party, holiday = null) {
  const { x, y, w, h } = CALENDAR;
  box(c, x + 3, y + 5, w, h, 5, 'rgba(0,0,0,.25)');
  box(c, x, y, w, h, 5, '#fff3df');
  c.beginPath();
  c.roundRect(x, y, w, 22, [5, 5, 0, 0]);
  c.fillStyle = party ? '#e8789a' : holiday ? '#d64545' : '#c8553d';
  c.fill();
  for (const s of [-1, 1]) line(c, '#5a3a4a', 3, () => { c.moveTo(x + w / 2 + s * 18, y - 4); c.lineTo(x + w / 2 + s * 18, y + 5); });
  const now = new Date();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff3df';
  c.font = `700 12px ${FONT}`;
  c.fillText(now.toLocaleDateString('id-ID', { month: 'short' }).toUpperCase(), x + w / 2, y + 13);
  c.fillStyle = holiday ? '#c8453d' : '#3a2630';
  c.font = `800 31px ${FONT}`;
  c.fillText(now.getDate(), x + w / 2, y + 44);
  if (party) heart(c, x + w / 2, y + 73, 8, '#e8606a');
  else if (holiday) {
    c.font = `16px ${FONT}`;
    c.fillText(holiday.icon, x + w / 2, y + 72);
  } else if (left !== null) {
    c.fillStyle = '#c8453d';
    c.font = `700 11px ${FONT}`;
    c.fillText(left === 1 ? 'besok!' : `${left} hari lagi`, x + w / 2, y + 73);
  } else line(c, '#d8c5a6', 2, () => { for (const dy of [69, 77]) { c.moveTo(x + 14, y + dy); c.lineTo(x + w - 14, y + dy); } });
}

/* ---------- Hiasan hari spesial ---------- */

function bunting(c, x0, y0, x1, y1, sag, n, t, shift) {
  const at = (f) => ({ x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * sag });
  line(c, '#fff3df', 1.6, () => { for (let i = 0; i <= 20; i++) { const p = at(i / 20); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } });
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(Math.sin(t * 1.3 + i) * 0.07);
    c.beginPath();
    c.moveTo(-10, 0);
    c.lineTo(10, 0);
    c.lineTo(0, 20);
    c.fillStyle = PARTY[(i + shift) % PARTY.length];
    c.fill();
    c.restore();
  }
}
function balloons(c, x, y, t, colors) {
  colors.forEach((f, i) => {
    const s = i - (colors.length - 1) / 2;
    const bx = x + s * 27 + Math.sin(t * 0.8 + i * 2) * 4;
    const by = y - 118 - (i % 2) * 24 + Math.sin(t * 1.1 + i) * 4;
    line(c, 'rgba(255,243,223,.65)', 1.2, () => { c.moveTo(x, y); c.quadraticCurveTo(x + s * 6, y - 50, bx, by + 21); });
    oval(c, bx, by, 16.5, 20, f);
    oval(c, bx - 5, by - 7, 3.4, 5, 'rgba(255,255,255,.5)');
    c.beginPath();
    c.moveTo(bx - 3.5, by + 23);
    c.lineTo(bx + 3.5, by + 23);
    c.lineTo(bx, by + 19);
    c.fillStyle = f;
    c.fill();
  });
  box(c, x - 6, y - 6, 12, 8, 2, '#d3a873');
}
export function drawPartyWall(c, t, party) {
  bunting(c, 0, 16, 352, 10, 26, 11, t, 0);
  bunting(c, 1048, 10, 1400, 16, 22, 11, t, 3);
  const [first] = party;
  const text = party.length > 1 ? party.map((p) => p.name).join(' & ') : first.turns > 0 ? `${first.name}, tahun ke-${first.turns}` : first.name;
  // Spanduk kain di depan jendela
  c.font = `800 27px ${FONT}`;
  const w = Math.min(600, Math.max(230, c.measureText(text).width + 74));
  const [x, y] = [700, 128];
  line(c, '#fff3df', 1.8, () => { c.moveTo(x - w / 2 + 4, y - 24); c.lineTo(x - w / 2 - 24, 48); c.moveTo(x + w / 2 - 4, y - 24); c.lineTo(x + w / 2 + 24, 48); });
  c.beginPath();
  c.moveTo(x - w / 2, y - 27);
  c.quadraticCurveTo(x, y - 15 + Math.sin(t) * 1.5, x + w / 2, y - 27);
  c.lineTo(x + w / 2, y + 23);
  c.quadraticCurveTo(x, y + 35 + Math.sin(t) * 1.5, x - w / 2, y + 23);
  c.fillStyle = '#e8789a';
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff8ea';
  c.fillText(text, x, y + 5, w - 60);
  for (const s of [-1, 1]) heart(c, x + s * (w / 2 - 19), y + 1, 8, '#ffd98a');
}
export const partyItems = (c, t) => [
  { y: 352, draw: () => balloons(c, 548, 350, t, ['#e8789a', '#ffc877', '#a8c8ec']) },
  { y: 353, draw: () => balloons(c, 842, 350, t, ['#a9d6b8', '#f2a9a0', '#d9b3e6']) },
  { y: 700, draw: () => balloons(c, 88, 700, t, ['#ffc877', '#e8789a']) },
  { y: 690, draw: () => balloons(c, 1330, 690, t, ['#a8c8ec', '#f2a9a0']) },
];
const paper = Array.from({ length: 46 }, (_, i) => ({ x: (i * 397) % 1400, v: 26 + (i * 13) % 30, p: (i * 211) % 800, f: PARTY[i % PARTY.length] }));
export function drawConfetti(c, t) {
  for (const { x, v, p, f } of paper) {
    c.save();
    c.translate(x + Math.sin(t * 1.2 + p) * 18, (p + t * v) % 860 - 30);
    c.rotate(t * 1.6 + p);
    c.scale(1, Math.sin(t * 3 + p));
    c.globalAlpha = 0.8;
    c.fillStyle = f;
    c.fillRect(-4, -2.6, 8, 5.2);
    c.restore();
  }
}
