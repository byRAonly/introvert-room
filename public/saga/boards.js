// Muka setiap mesin dan petunjuk, digambar di kanvas lalu ditempel di benda 3D-nya.
import { SETS, STEPS, WIRES, trace, valuesOf } from './kinds.js';

const TAU = Math.PI * 2;
const FONT = 'ui-rounded, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
// Browser bawaan TV lama belum punya roundRect
CanvasRenderingContext2D.prototype.roundRect ??= function roundRect(x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
const INK = '#3a2630';
const PAPER = '#fbf0d8';
const GOLD = '#ffcf7a';
export const TONES = ['#e2725b', '#e8b04a', '#7fb069', '#4fa3b5', '#7d83d6', '#c77dba', '#a08468', '#8fb8d8'];
export const PAINTS = { merah: '#d9503f', kuning: '#f0c040', hijau: '#5fa860', biru: '#4a86d0', ungu: '#9a64c0', putih: '#f7f2ea' };

const font = (c, size, weight = 700) => { c.font = `${weight} ${size}px ${FONT}`; };
function text(c, value, x, y, size, color = PAPER, align = 'center', max = 0) {
  font(c, size);
  if (max && c.measureText(value).width > max) font(c, size * max / c.measureText(value).width);
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(value, x, y);
}
function round(c, x, y, w, h, r, fill, stroke, width = 4) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
const line = (c, pts, color, width) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
};
const dot = (c, x, y, r, color) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = color; c.fill(); };
export function wrap(c, value, width) {
  const out = [];
  for (const para of value.split('\n')) {
    let row = '';
    for (const word of para.split(' ')) {
      if (row && c.measureText(`${row} ${word}`).width > width) { out.push(row); row = word; } else row = row ? `${row} ${word}` : word;
    }
    out.push(row);
  }
  return out;
}

/** Simbol sandi dan musim. */
export function glyph(c, name, x, y, s, color = INK) {
  c.save();
  c.translate(x, y);
  c.scale(s / 24, s / 24);
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = 4.5;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  const star = (n, a, b) => { for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a; c.lineTo(Math.sin((i / n) * Math.PI) * r, -Math.cos((i / n) * Math.PI) * r); } c.closePath(); };
  if (name === 'bulan') { c.arc(0, 0, 20, 0.6, TAU - 1.6); c.quadraticCurveTo(-8, 2, 16.5, 11.3); c.fill(); }
  if (name === 'bintang') { star(5, 22, 9.5); c.fill(); }
  if (name === 'tetes') { c.moveTo(0, -22); c.bezierCurveTo(8, -8, 15, 0, 15, 8); c.arc(0, 8, 15, 0, Math.PI); c.bezierCurveTo(-15, 0, -8, -8, 0, -22); c.fill(); }
  if (name === 'daun') { c.moveTo(-17, 17); c.bezierCurveTo(-20, -12, 2, -20, 19, -19); c.bezierCurveTo(20, 2, 10, 20, -17, 17); c.fill(); c.beginPath(); c.moveTo(-20, 21); c.lineTo(7, -7); c.strokeStyle = PAPER; c.lineWidth = 3; c.stroke(); }
  if (name === 'matahari') { c.arc(0, 0, 10, 0, TAU); c.fill(); for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(Math.cos(i * 0.785) * 15, Math.sin(i * 0.785) * 15); c.lineTo(Math.cos(i * 0.785) * 21, Math.sin(i * 0.785) * 21); c.stroke(); } }
  if (name === 'hati') { c.moveTo(0, 19); c.bezierCurveTo(-30, -4, -16, -24, 0, -9); c.bezierCurveTo(16, -24, 30, -4, 0, 19); c.fill(); }
  if (name === 'kunci') { c.arc(-9, -9, 8, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(-3, -3); c.lineTo(17, 17); c.moveTo(11, 11); c.lineTo(17, 5); c.stroke(); }
  if (name === 'awan') { c.arc(-9, 4, 10, 0, TAU); c.arc(4, -4, 13, 0, TAU); c.arc(13, 6, 8.5, 0, TAU); c.rect(-10, 4, 24, 10); c.fill(); }
  if (name === 'semi') { for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(Math.sin(i * 1.257) * 12, -Math.cos(i * 1.257) * 12, 8.5, 0, TAU); c.fill(); } dot(c, 0, 0, 6, '#ffd27a'); }
  if (name === 'panas') { c.restore(); return glyph(c, 'matahari', x, y, s, color); }
  if (name === 'gugur') { c.restore(); return glyph(c, 'daun', x, y, s, color); }
  if (name === 'dingin') for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * 1.047); c.beginPath(); c.moveTo(0, -20); c.lineTo(0, 20); c.moveTo(-6, -17); c.lineTo(0, -11); c.lineTo(6, -17); c.moveTo(-6, 17); c.lineTo(0, 11); c.lineTo(6, 17); c.stroke(); c.restore(); }
  c.restore();
}
const SEASON = { semi: '#d9688a', panas: '#e09a20', gugur: '#c9583a', dingin: '#4a90b8' };
const COMPASS = { utara: 0, timur: 1, selatan: 2, barat: 3 };
/** Satu nilai gelang: huruf, angka, simbol, warna, atau arah. */
function value(c, o, v, x, y, s) {
  const name = valuesOf(o)[v];
  if (o.letters || ['angka', 'romawi'].includes(o.set)) return text(c, name, x, y + 2, s * 1.5, INK, 'center', s * 1.8);
  if (o.set === 'warna') { dot(c, x, y - s * 0.12, s * 0.66, PAINTS[name]); c.strokeStyle = 'rgba(58,38,48,.5)'; c.lineWidth = 3; c.stroke(); return text(c, name, x, y + s * 0.82, s * 0.36, INK); }
  if (o.set === 'arah') {
    c.save();
    c.translate(x, y - s * 0.12);
    c.rotate(COMPASS[name] * Math.PI / 2);
    line(c, [[0, s * 0.5], [0, -s * 0.5]], INK, s * 0.16);
    line(c, [[-s * 0.32, -s * 0.16], [0, -s * 0.56], [s * 0.32, -s * 0.16]], '#c9583a', s * 0.16);
    c.restore();
    return text(c, name, x, y + s * 0.82, s * 0.34, INK);
  }
  glyph(c, name, x, y - (o.set === 'musim' ? s * 0.12 : 0), s * 0.72, SEASON[name] ?? INK);
  if (o.set === 'musim') text(c, name, x, y + s * 0.82, s * 0.34, INK);
  return undefined;
}

const row = (n, W, y, h, gap = 10, pad = 24) => Array.from({ length: n }, (_, i) => { const w = (W - pad * 2 - gap * (n - 1)) / n; return { part: i, x: pad + i * (w + gap), y, w, h }; });
const cells = (cols, rows, W, H, top, pad) => {
  const s = Math.min((W - pad * 2) / cols, (H - top - pad) / rows);
  const [x0, y0] = [(W - s * cols) / 2, top + (H - top - pad - s * rows) / 2];
  return Array.from({ length: cols * rows }, (_, i) => ({ part: i, x: x0 + (i % cols) * s, y: y0 + Math.floor(i / cols) * s, w: s, h: s }));
};
const CHECK = { dial: 'Tarik tuas', order: 'Periksa', scale: 'Timbang', fuse: 'Nyalakan' };
export const SIZE = { dial: [640, 300], clock: [640, 400], gauge: [640, 290], pipes: [640, 520], seq: [640, 270], order: [640, 330], scale: [640, 380], fuse: [640, 390], grid: [600, 520], shadow: [640, 190], wave: [640, 310], choice: [640, 300], beam: [600, 520], maze: [600, 600], lever: [320, 200], path: [600, 500] };
const TITLE = 54;

/** Bagian yang bisa ditekan di muka mesin: { part, x, y, w, h, label }. */
export function partsOf(kind, o) {
  const [W, H] = SIZE[kind];
  const button = (n, w = 240) => ({ part: n, x: (W - w) / 2, y: H - 66, w, h: 52, label: CHECK[kind], button: true });
  if (kind === 'dial') { const n = o.word?.length ?? o.answer?.length ?? o.n; return [...row(n, W, TITLE + 14, 142), button(n)]; }
  if (kind === 'clock') return ['Jam', 'Menit', 'Periksa'].map((label, i) => ({ part: i, x: 400, y: TITLE + 28 + i * 100, w: 210, h: 82, label, button: true }));
  if (kind === 'gauge') return row(o.n, W, TITLE + 14, 200);
  if (kind === 'pipes') return cells(o.cols, o.rows, W, H, TITLE + 26, 40);
  if (kind === 'seq') return row(o.n, W, TITLE + 60, 132);
  if (kind === 'order') return [...row(o.names.length, W, TITLE + 14, 172, 8, 18), button(o.names.length)];
  if (kind === 'scale') return [...row(o.n, W, 178, 120), button(o.n)];
  if (kind === 'fuse') return [...row(o.n, W, TITLE + 10, 248, 8, 18), button(o.n)];
  if (kind === 'grid') return cells(o.cols, o.rows, W, H, TITLE + 6, 16);
  if (kind === 'shadow') return ['Jungkir', 'Putar', 'Guling'].map((label, i) => ({ ...row(3, W, TITLE + 14, 106)[i], label, button: true }));
  if (kind === 'wave') return ['Tinggi', 'Rapat', 'Geser'].map((label, i) => ({ ...row(3, W, TITLE + 14, 220)[i], label }));
  if (kind === 'choice') return o.options.map((label, i) => ({ ...row(o.options.length, W, TITLE + 24, 190)[i], label }));
  return [{ part: 0, x: 10, y: TITLE, w: W - 20, h: H - TITLE - 10, label: 'Tarik' }];
}

/** Muka mesin yang terlihat keduanya. `s` = keadaan umum, `sel` = bagian yang ditunjuk. */
export function drawMachine(c, t, o, s, { sel = -1, locked = false, solved = false, blocked = '' } = {}) {
  const [W, H] = SIZE[t.t];
  c.clearRect(0, 0, W, H);
  round(c, 3, 3, W - 6, H - 6, 26, '#4a3040', '#d9a441', 6);
  text(c, t.name, W / 2, 32, 27, GOLD, 'center', W - 60);
  if (locked || solved || blocked) {
    text(c, solved ? '✓' : '\u{1F512}\uFE0E', W / 2, H / 2 - 4, 84, solved ? '#9fd08a' : '#a48b98');
    text(c, solved ? 'Selesai' : blocked || 'Terkunci', W / 2, H / 2 + 62, 26, solved ? '#9fd08a' : '#cdb6c0', 'center', W - 50);
    return;
  }
  const parts = partsOf(t.t, o);
  for (const p of parts) {
    const i = p.part;
    const mid = [p.x + p.w / 2, p.y + p.h / 2];
    if (p.button) {
      round(c, p.x, p.y, p.w, p.h, 16, '#e0a03b');
      text(c, p.label, ...mid, Math.min(30, p.h * 0.5), INK, 'center', p.w - 20);
    } else if (t.t === 'dial') {
      round(c, p.x, p.y, p.w, p.h, 14, PAPER, '#a08468');
      value(c, o, s.v[i], mid[0], mid[1] - 4, Math.min(p.w * 0.46, 44));
      text(c, String(i + 1), p.x + 15, p.y + 17, 17, '#a08468');
    } else if (t.t === 'gauge') {
      round(c, p.x, p.y, p.w, p.h, 14, '#5f4353');
      text(c, `${i + 1}`, mid[0], p.y + 24, 26);
      c.save();
      c.translate(mid[0], p.y + 98);
      c.rotate(s.v[i] * 1.05 - 1.05);
      dot(c, 0, 0, Math.min(44, p.w * 0.4), '#c8553d');
      line(c, [[0, 0], [0, -Math.min(40, p.w * 0.36)]], PAPER, 8);
      c.restore();
      for (let k = 0; k < 3; k++) dot(c, mid[0] + (k - 1) * 24, p.y + 174, 8, k <= s.v[i] - 1 ? GOLD : '#3a2630');
    } else if (t.t === 'pipes') {
      round(c, p.x + 3, p.y + 3, p.w - 6, p.h - 6, 10, '#8a7484');
      c.save();
      c.translate(...mid);
      c.rotate(s.turns[i] * Math.PI / 2);
      dot(c, 0, 0, p.w * 0.24, '#6b5566');
      dot(c, 0, -p.w * 0.14, p.w * 0.06, GOLD);
      c.restore();
    } else if (t.t === 'seq') {
      round(c, p.x, p.y, p.w, p.h, 18, TONES[i]);
      text(c, String(i + 1), ...mid, 46, INK);
    } else if (t.t === 'order') {
      const v = s.p[i];
      round(c, p.x, p.y, p.w, p.h, 14, s.sel === i ? GOLD : PAPER, TONES[v], 8);
      c.save();
      c.translate(mid[0], mid[1]);
      c.rotate(-Math.PI / 2);
      text(c, o.names[v], 0, 0, 30, INK, 'center', p.h - 24);
      c.restore();
    } else if (t.t === 'scale') {
      const r = Math.min(p.w * 0.44, 44);
      dot(c, mid[0], mid[1] + (s.on[i] ? -18 : 10), r, s.on[i] ? GOLD : '#a08468');
      text(c, String(i + 1), mid[0], mid[1] + (s.on[i] ? -16 : 12), 32, INK);
    } else if (t.t === 'fuse') {
      const color = PAINTS[s.c[i]];
      round(c, p.x, p.y, p.w, p.h, 12, '#5f4353');
      line(c, [[mid[0], p.y + 16], [mid[0], p.y + 76]], color, 16);
      if (s.star[i]) glyph(c, 'bintang', mid[0], p.y + 48, 17, PAPER);
      text(c, s.c[i], mid[0], p.y + 96, 18, PAPER, 'center', p.w - 6);
      round(c, mid[0] - 17, p.y + 118, 34, 112, 14, '#2f1f28');
      round(c, mid[0] - 24, p.y + (s.v[i] ? 122 : 176), 48, 48, 10, s.v[i] ? '#8fcf7a' : '#c48a90');
    } else if (t.t === 'grid') {
      round(c, p.x + 4, p.y + 4, p.w - 8, p.h - 8, 12, s.v[i] ? GOLD : '#352330', '#7b6272', 3);
    } else if (t.t === 'wave') {
      round(c, p.x, p.y, p.w, p.h, 14, '#5f4353');
      text(c, p.label, mid[0], p.y + 28, 26);
      const n = [5, 5, 4][i];
      for (let k = 0; k < n; k++) { const a = -2.2 + (k / (n - 1)) * 4.4; dot(c, mid[0] + Math.sin(a) * 68, p.y + 128 - Math.cos(a) * 68, 7, k <= s.v[i] ? GOLD : '#3a2630'); }
      const a = -2.2 + (s.v[i] / (n - 1)) * 4.4;
      dot(c, mid[0], p.y + 128, 46, '#3f8f95');
      line(c, [[mid[0], p.y + 128], [mid[0] + Math.sin(a) * 36, p.y + 128 - Math.cos(a) * 36]], PAPER, 8);
    } else if (t.t === 'choice') {
      round(c, p.x, p.y, p.w, p.h, 20, i ? '#4f5fa0' : '#c8803a');
      font(c, 32);
      wrap(c, p.label, p.w - 30).forEach((l, k, all) => text(c, l, mid[0], mid[1] - 16 + (k - (all.length - 1) / 2) * 38, 32));
      if (s.vote.terang === i) dot(c, mid[0] - 22, p.y + p.h - 26, 13, '#ffcf5a');
      if (s.vote.gema === i) dot(c, mid[0] + 22, p.y + p.h - 26, 13, '#6fc3e8');
    }
    if (i === sel) round(c, p.x - 4, p.y - 4, p.w + 8, p.h + 8, 18, null, '#fff', 7);
  }
  if (t.t === 'clock') {
    dot(c, 200, 224, 158, '#d9a441');
    dot(c, 200, 224, 142, PAPER);
    for (let i = 1; i <= 12; i++) text(c, String(i), 200 + Math.sin(i * TAU / 12) * 116, 226 - Math.cos(i * TAU / 12) * 116, 26, INK);
    const [h, m] = s.v;
    const hand = (a, len, w, color) => line(c, [[200, 224], [200 + Math.sin(a) * len, 224 - Math.cos(a) * len]], color, w);
    hand(((h + m / 12) / 12) * TAU, 62, 12, INK);
    hand((m / 12) * TAU, 98, 7, '#c8553d');
    round(c, 158, 268, 84, 36, 8, PAPER);
    text(c, `${String(h || 12).padStart(2, '0')}.${String(m * 5).padStart(2, '0')}`, 200, 286, 30, '#7a5a48');
  }
  if (t.t === 'pipes') {
    for (let x = 0; x < o.cols; x++) text(c, String(x + 1), parts[x].x + parts[x].w / 2, parts[0].y - 13, 20, '#cdb6c0');
    for (let y = 0; y < o.rows; y++) text(c, String(y + 1), parts[y * o.cols].x - 14, parts[y * o.cols].y + parts[0].h / 2, 20, '#cdb6c0');
  }
  if (t.t === 'seq') for (let i = 0; i < s.long; i++) dot(c, W / 2 + (i - (s.long - 1) / 2) * 34, TITLE + 28, 10, i < s.at ? '#9fd08a' : '#2f1f28');
  if (t.t === 'scale') {
    c.save();
    c.translate(W / 2, 118);
    c.rotate((s.tilt ?? 0) * 0.13);
    line(c, [[-190, 0], [190, 0]], '#d9a441', 10);
    for (const x of [-190, 190]) { line(c, [[x, 0], [x, 26]], '#d9a441', 4); round(c, x - 48, 26, 96, 16, 8, '#d9a441'); }
    text(c, 'pilihan', -190, -24, 18, '#cdb6c0');
    c.restore();
    line(c, [[W / 2, 118], [W / 2, 168]], '#d9a441', 10);
    if (s.tilt) text(c, s.tilt < 0 ? 'Terlalu ringan' : 'Terlalu berat', W / 2, 76, 24, '#f0a090');
  }
}

/* ---------- Petunjuk yang hanya dilihat satu orang ---------- */

const CLUE_H = { sandi: 260, kunci: 330, a: 250, lines: 460 };
export function clueSize(t, o, clue) {
  if (['ganjil', 'genap'].includes(clue.part) && t.t === 'dial') return [640, CLUE_H.a];
  if (t.t === 'dial') return [640, CLUE_H[clue.part] ?? CLUE_H.lines];
  if (['clock', 'order', 'fuse'].includes(t.t)) return [640, CLUE_H.lines];
  if (t.t === 'gauge') return [640, 420];
  if (t.t === 'scale') return [640, 300];
  if (t.t === 'seq') return [640, 260];
  if (t.t === 'wave') return [640, 340];
  if (t.t === 'shadow') return [560, 560];
  return SIZE[t.t];
}
const BITS = [10, 3, 11];
/** `live` = { mate: posisi teman di kisi 0..1, at: kemajuan lagu }. */
export function drawClue(c, clue, t, o, s, live = {}) {
  const [W, H] = clueSize(t, o, clue);
  c.clearRect(0, 0, W, H);
  const dark = ['pipes', 'wave', 'shadow', 'beam', 'maze', 'gauge'].includes(t.t);
  round(c, 3, 3, W - 6, H - 6, 20, dark ? '#1f2b3d' : PAPER, dark ? '#6fc3e8' : '#c9a06a', 6);
  const ink = dark ? '#dff2fb' : INK;
  text(c, clue.name, W / 2, 32, 25, dark ? '#9fd8f0' : '#a0603a', 'center', W - 40);
  if (!s) return text(c, 'Belum terbaca', W / 2, H / 2 + 10, 30, dark ? '#7f98ac' : '#a08468');
  if (s.lines) {
    let size = 30;
    let rows;
    do { font(c, size); rows = s.lines.flatMap((l) => [...wrap(c, l, W - 70), '']); size -= 2; } while (rows.length * size * 1.28 > H - 76 && size > 16);
    size += 2;
    let y = 70;
    for (const l of rows) { if (l) text(c, l, 36, y + size / 2, size, ink, 'left'); y += l ? size * 1.28 : size * 0.45; }
    return undefined;
  }
  if (s.word) return row(s.word.length, W, 70, 150).forEach((p, i) => { round(c, p.x, p.y, p.w, p.h, 12, '#efdcb4'); glyph(c, SETS.simbol[s.word[i]], p.x + p.w / 2, p.y + 70, Math.min(38, p.w * 0.38)); text(c, String(i + 1), p.x + p.w / 2, p.y + 134, 18, '#a08468'); });
  if (s.key) return s.key.forEach((sym, i) => { const p = { x: 30 + (i % 4) * 146, y: 62 + Math.floor(i / 4) * 128 }; round(c, p.x, p.y, 138, 118, 12, '#efdcb4'); glyph(c, SETS.simbol[sym], p.x + 40, p.y + 60, 28); text(c, '=', p.x + 78, p.y + 60, 28); text(c, valuesOf(o)[i], p.x + 108, p.y + 62, 42, '#a0402c'); });
  if (t.t === 'dial') return row(s.a.length, W, 70, 150).forEach((p, i) => { round(c, p.x, p.y, p.w, p.h, 12, s.a[i] === null ? '#d9c8a4' : '#efdcb4'); if (s.a[i] === null) text(c, '?', p.x + p.w / 2, p.y + 72, 50, '#a08468'); else value(c, o, s.a[i], p.x + p.w / 2, p.y + 66, Math.min(40, p.w * 0.42)); text(c, String(i + 1), p.x + 16, p.y + 18, 17, '#a08468'); });
  if (t.t === 'gauge') {
    return row(s.now.length, W, 60, 330, 22).forEach((p, i) => {
      const y = (v) => p.y + 290 - (v / s.max) * 270;
      round(c, p.x + p.w / 2 - 34, p.y + 10, 68, 288, 30, '#33465c');
      const good = s.now[i] === s.goal[i];
      round(c, p.x + p.w / 2 - 26, y(s.now[i]), 52, p.y + 292 - y(s.now[i]), 14, good ? '#8fcf7a' : '#e8804a');
      line(c, [[p.x + p.w / 2 - 50, y(s.goal[i])], [p.x + p.w / 2 + 50, y(s.goal[i])]], GOLD, 7);
      for (let k = 1; k < s.max; k++) line(c, [[p.x + p.w / 2 + 38, y(k)], [p.x + p.w / 2 + 46, y(k)]], '#7f98ac', 2);
      text(c, `${s.now[i]} / ${s.goal[i]}`, p.x + p.w / 2, p.y + 320, 24, good ? '#a8e094' : ink);
    });
  }
  if (t.t === 'pipes') {
    const list = partsOf('pipes', o);
    list.forEach((p, i) => {
      const spinBits = (b, r) => { let v = b; for (let k = 0; k < r % 4; k++) v = ((v << 1) | (v >> 3)) & 15; return v; };
      const bits = spinBits(BITS[s.shape[i]], s.rot[i]);
      round(c, p.x + 2, p.y + 2, p.w - 4, p.h - 4, 8, '#2c3d52');
      const [x, y] = [p.x + p.w / 2, p.y + p.h / 2];
      for (const [dx, dy, bit] of STEPS) if (bits & bit) line(c, [[x, y], [x + dx * (p.w / 2 - 4), y + dy * (p.h / 2 - 4)]], s.wet[i] ? '#6fd0f0' : '#8a9db0', p.w * 0.2);
    });
    const arrow = (x, y) => { c.beginPath(); c.moveTo(x - 9, y - 13); c.lineTo(x + 9, y); c.lineTo(x - 9, y + 13); c.fillStyle = GOLD; c.fill(); };
    const [a, b] = [list[s.from * o.cols], list[s.to * o.cols + o.cols - 1]];
    arrow(a.x - 13, a.y + a.h / 2);
    arrow(b.x + b.w + 15, b.y + b.h / 2);
    for (let x = 0; x < o.cols; x++) text(c, String(x + 1), list[x].x + list[x].w / 2, list[0].y - 12, 19, '#9fd8f0');
    for (let y = 0; y < o.rows; y++) if (y !== s.from) text(c, String(y + 1), list[y * o.cols].x - 13, list[y * o.cols].y + list[0].h / 2, 19, '#9fd8f0');
    return undefined;
  }
  if (t.t === 'seq') {
    return row(s.song.length, W, 76, 130, 8, 20).forEach((p, i) => {
      const v = s.song[i];
      round(c, p.x, p.y, p.w, p.h, 12, v === null ? '#d9c8a4' : TONES[v], i === live.at ? '#a0402c' : null, 7);
      text(c, v === null ? '?' : String(v + 1), p.x + p.w / 2, p.y + 66, Math.min(44, p.w * 0.7), INK);
      if (i < live.at) line(c, [[p.x + 8, p.y + p.h + 14], [p.x + p.w - 8, p.y + p.h + 14]], '#5fa860', 7);
    });
  }
  if (t.t === 'scale') {
    if (s.w) row(s.w.length, W, 66, 130).forEach((p, i) => { dot(c, p.x + p.w / 2, p.y + 58, Math.min(44, p.w * 0.45), s.w[i] === null ? '#d9c8a4' : '#e0a03b'); text(c, s.w[i] === null ? '?' : String(s.w[i]), p.x + p.w / 2, p.y + 60, 38, INK); text(c, `no. ${i + 1}`, p.x + p.w / 2, p.y + 120, 20, '#a08468'); });
    if (s.goal !== undefined) text(c, `Jumlah yang diminta: ${s.goal}`, W / 2, 246, 32, '#a0402c');
    return undefined;
  }
  if (t.t === 'grid') return partsOf('grid', o).forEach((p, i) => round(c, p.x + 4, p.y + 4, p.w - 8, p.h - 8, 12, s.a[i] === null ? '#cdbd98' : s.a[i] ? '#e8a030' : '#4a3040', '#a08468', 3));
  if (t.t === 'wave') {
    const wave = ([h, f, sh], color, width) => {
      const pts = [];
      for (let x = 0; x <= 560; x += 5) pts.push([40 + x, 192 - Math.sin((x / 560) * TAU * (1 + f * 0.7) + sh * TAU / 4) * (22 + h * 22)]);
      line(c, pts, color, width);
    };
    wave(s.goal, '#e8b04a', 13);
    return wave(s.now, '#ffffff', 5);
  }
  if (t.t === 'shadow') {
    const list = (v) => v.split(' ').map((p) => p.split(',').map(Number));
    const [now, goal] = [list(s.now), list(s.goal)];
    const all = [...now, ...goal];
    const [mx, my] = [Math.max(...all.map((p) => p[0])) + 1, Math.max(...all.map((p) => p[1])) + 1];
    const k = Math.min(420 / mx, 420 / my, 130);
    const [x0, y0] = [(W - k * mx) / 2, 60 + (470 + k * my) / 2];
    for (const [x, y] of now) round(c, x0 + x * k + 2, y0 - (y + 1) * k + 2, k - 4, k - 4, 8, 'rgba(160,190,215,.55)');
    for (const [x, y] of goal) round(c, x0 + x * k + 5, y0 - (y + 1) * k + 5, k - 10, k - 10, 8, null, GOLD, 7);
    return undefined;
  }
  if (t.t === 'beam') {
    const pad = 74;
    const k = Math.min((W - pad * 2) / o.cols, (H - 60 - pad * 1.3) / o.rows);
    const [x0, y0] = [(W - k * o.cols) / 2, 58 + (H - 58 - k * o.rows) / 2];
    const at = ([x, y]) => [x0 + (Math.max(-0.9, Math.min(o.cols - 0.1, x)) + 0.5) * k, y0 + (Math.max(-0.9, Math.min(o.rows - 0.1, y)) + 0.5) * k];
    round(c, x0, y0, k * o.cols, k * o.rows, 8, '#2c3d52');
    text(c, 'U', W / 2, y0 - 34, 22, '#9fd8f0');
    if (s.points) line(c, s.points.map(at), '#ffe08a', 9);
    o.cells.forEach((cell, i) => {
      const [x, y] = at(cell);
      if (s.m) line(c, s.m[i] ? [[x - k * 0.3, y - k * 0.3], [x + k * 0.3, y + k * 0.3]] : [[x + k * 0.3, y - k * 0.3], [x - k * 0.3, y + k * 0.3]], '#bfe6f5', 9);
      dot(c, x, y, 17, '#3f5a78');
      text(c, String(i + 1), x, y + 1, 20);
    });
    const [sx, sy] = at([-1, o.from]);
    glyph(c, 'matahari', sx - 4, sy, 20, GOLD);
    for (const e of s.exits ?? []) {
      const n = Number(e.slice(1));
      const [x, y] = at({ n: [n, -1], s: [n, o.rows], e: [o.cols, n], w: [-1, n] }[e[0]]);
      dot(c, x, y, e === s.goal ? 20 : 11, e === s.goal ? '#ff8fd0' : '#5b7590');
      if (e === s.goal) glyph(c, 'bintang', x, y, 13, '#fff');
    }
    return undefined;
  }
  if (t.t === 'maze') {
    const k = Math.min((W - 60) / o.cols, (H - 90) / o.rows);
    const [x0, y0] = [(W - k * o.cols) / 2, 58 + (H - 68 - k * o.rows) / 2];
    round(c, x0, y0, k * o.cols, k * o.rows, 4, '#2c3d52');
    const wall = (a, b, x, y) => line(c, [[x0 + a * k, y0 + b * k], [x0 + x * k, y0 + y * k]], '#9fd8f0', 6);
    for (let r = 0; r < o.rows; r++) for (let q = 0; q < o.cols; q++) {
      if (!r) wall(q, 0, q + 1, 0);
      if (!q) wall(0, r, 0, r + 1);
      if (r === o.rows - 1 ? q !== Math.floor(o.cols / 2) : !(s.open[r * o.cols + q] & 2)) wall(q, r + 1, q + 1, r + 1);
      if (q === o.cols - 1 || !(s.open[r * o.cols + q] & 1)) wall(q + 1, r, q + 1, r + 1);
    }
    glyph(c, 'bintang', x0 + (s.goal + 0.5) * k, y0 + k / 2, 20, GOLD);
    text(c, 'U', W / 2, y0 - 12, 20, '#9fd8f0');
    if (live.mate) { const [x, y, a] = live.mate; const [px, py] = [x0 + x * k * o.cols, y0 + Math.min(1.06, y) * k * o.rows]; dot(c, px, py, 17, '#fff'); dot(c, px, py, 13, live.color ?? '#ff8a5a'); line(c, [[px, py], [px + Math.sin(a) * 24, py + Math.cos(a) * 24]], '#fff', 5); }
  }
  return undefined;
}
export { WIRES, trace };
