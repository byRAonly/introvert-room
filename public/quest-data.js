// "Di Balik Jam Dinding": peta dan aturan jalan. Dipakai bersama oleh server.js dan klien.
import { BOX, boxZones } from './box-data.js';
import { YARN, yarnZones } from './yarn-data.js';

export const ROLES = {
  terang: { name: 'Si Terang', about: 'Membawa lentera. Bisa memunculkan jembatan cahaya dan melihat tanda yang tersembunyi.' },
  gema: { name: 'Si Gema', about: 'Membawa garpu tala. Bisa menyeberangi cahaya, membunyikan lonceng, dan melihat simbol di udara.' },
};
export const CHAPTERS = ['Jembatan Cahaya', 'Roda Bersimbol', 'Cermin dan Bandul', 'Kotak Musik', 'Dunia Benang'];
export const GLYPHS = ['bulan', 'bintang', 'tetes', 'daun'];

export const QUEST = {
  w: 800,
  h: 900,
  reach: 46, // jarak untuk memakai benda
  zones: {
    start: { x: 60, y: 660, w: 680, h: 190 },
    island: { x: 80, y: 400, w: 360, h: 130 },
    top: { x: 60, y: 130, w: 680, h: 150 },
    light0: { x: 215, y: 530, w: 60, h: 130 }, // jembatan cahaya: start -> island
    light1: { x: 340, y: 280, w: 60, h: 120 }, // island -> top
    bridge: { x: 620, y: 280, w: 70, h: 380 }, // jembatan besi: start -> top
    ...BOX.zones,
    ...YARN.zones,
  },
  links: { light0: ['start', 'island'], light1: ['island', 'top'], bridge: ['start', 'top'], ...BOX.links },
  spawn: { terang: { x: 480, y: 790 }, gema: { x: 330, y: 790 } },
  stands: [{ x: 400, y: 745 }, { x: 545, y: 745 }], // tempat lentera; yang kedua baru muncul nanti
  bells: [{ x: 130, y: 465 }, { x: 205, y: 445 }, { x: 290, y: 465 }],
  winches: { terang: { x: 705, y: 740 }, gema: { x: 705, y: 215 } },
  plates: [{ x: 330, y: 215 }, { x: 470, y: 215 }],
  door: { x: 400, y: 130 },
  // Bab 2 dan 3: Si Terang di bawah, Si Gema di atas, mesinnya di tengah
  apart: { terang: { x: 400, y: 795 }, gema: { x: 580, y: 235 } },
  wheels: [{ x: 160, y: 487 }, { x: 330, y: 487 }, { x: 500, y: 487 }],
  posts: { terang: 740, gema: 215 }, // tinggi tempat berdiri / engkol di depan tiap roda
  mirrors: { cols: [170, 330, 490], rows: [430, 545], left: 75, right: 580, top: 352, bottom: 622 },
  sources: { terang: { x: 170, y: 740 }, gema: { x: 490, y: 215 } },
  dials: [{ x: 240, y: 740 }, { x: 420, y: 740 }], // tempo, lebar ayunan
  gong: { x: 240, y: 215 },
  tempos: [1.5, 2.6, 4.4], // detik sekali bolak-balik
  widths: [12, 26, 42], // derajat
};
export const STAGES = 3; // teka-teki di bab 2 dan 3 sebelum jembatannya turun

const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
export const standOf = (pos) => QUEST.stands.findIndex((s) => near(pos, s, 24));
export const onPlate = (pos) => QUEST.plates.findIndex((s) => near(pos, s, 26));
export const inReach = (pos, thing) => near(pos, thing, QUEST.reach);

/* ---------- Bab 2 & 3 ---------- */

/** Yang mengubah mesin di tahap ini. Tahap terakhir perannya terbalik. */
export const turnerOf = (stage) => (stage === 2 ? 'terang' : 'gema');
export const seerOf = (stage) => (stage === 2 ? 'gema' : 'terang');
export const isMirrors = (q) => q.chapter === 2 && q.stage !== 1 && q.stage < STAGES;
export const postsOf = (role) => QUEST.wheels.map(({ x }) => ({ x, y: QUEST.posts[role] }));

/** Tempat yang sedang diinjak si pelihat: nomor roda (bab 2) atau 0 di sumber cahaya (bab 3); -1 = tidak ada. */
export function spotOf(q) {
  if (q.chapter !== 1 && q.chapter !== 2) return -1;
  if (q.stage >= STAGES) return -1;
  const role = seerOf(q.stage);
  if (q.chapter === 1) return postsOf(role).findIndex((p) => near(q.pos[role], p, 32));
  return isMirrors(q) && near(q.pos[role], QUEST.sources[role], 32) ? 0 : -1;
}

const { cols, rows, left, right, top, bottom } = QUEST.mirrors;
/** Tempat cahaya bisa keluar dari susunan cermin. */
export const EXITS = {
  ...Object.fromEntries(cols.flatMap((x, i) => [[`top${i}`, { x, y: top }], [`bottom${i}`, { x, y: bottom }]])),
  ...Object.fromEntries(rows.flatMap((y, i) => [[`left${i}`, { x: left, y }], [`right${i}`, { x: right, y }]])),
};
export const MIRRORS = rows.flatMap((y) => cols.map((x) => ({ x, y })));
export const entryOf = (stage) => (stage === 2 ? 'top2' : 'bottom0');

/** Ikuti cahaya lewat cermin (1 = "/", 0 = "\\"). Selalu keluar, karena jalannya bisa dibalik. */
export function traceBeam(mirrors, stage) {
  const role = seerOf(stage);
  const points = [QUEST.sources[role]];
  let [col, row, dx, dy] = stage === 2 ? [2, 0, 0, 1] : [0, 1, 0, -1];
  while (cols[col] !== undefined && rows[row] !== undefined) {
    points.push({ x: cols[col], y: rows[row] });
    [dx, dy] = mirrors[row * cols.length + col] ? [-dy, -dx] : [dy, dx];
    col += dx;
    row += dy;
  }
  const exit = dy ? `${dy < 0 ? 'top' : 'bottom'}${col}` : `${dx < 0 ? 'left' : 'right'}${row}`;
  return { exit, points: [...points, EXITS[exit]] };
}

/** Tempat yang boleh diinjak peran ini. `q.solid` = jembatan cahaya yang sedang padat. */
export function openZones(q, role) {
  if (q.chapter === 3) return boxZones(q, role);
  if (q.chapter === 4) return yarnZones(q, role);
  const open = q.chapter ? ['start', 'top'] : ['start', 'island', 'top'];
  if (role === 'gema') q.solid.forEach((on, i) => { if (on) open.push(`light${i}`); });
  if (q.bridge) open.push('bridge');
  return open;
}
const contains = (z, { x, y }) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
const joined = (a, b) => a === b || QUEST.links[a]?.includes(b) || QUEST.links[b]?.includes(a);

/** Zona di titik itu yang bisa dicapai langsung dari zona sekarang; null = jurang atau tertutup. */
export function stepZone(q, role, from, point) {
  const open = openZones(q, role).filter((name) => joined(from, name) && contains(QUEST.zones[name], point));
  return open.includes(from) ? from : open[0] ?? null;
}

/** Titik-titik menuju tujuan, atau null kalau belum ada jalannya. */
export function route(q, role, pos, zone, target) {
  const open = openZones(q, role);
  const goal = open.find((name) => contains(QUEST.zones[name], target));
  if (!goal) return null;
  const from = new Map([[zone, null]]);
  const queue = [zone];
  for (const at of queue) {
    for (const next of open) {
      if (from.has(next) || !joined(at, next)) continue;
      from.set(next, at);
      queue.push(next);
    }
  }
  if (!from.has(goal)) return null;
  const chain = [];
  for (let z = goal; z; z = from.get(z)) chain.unshift(z);
  const points = [];
  chain.forEach((name, i) => {
    if (!i) return;
    const link = QUEST.links[name] ? name : chain[i - 1];
    const z = QUEST.zones[link];
    const x = z.x + z.w / 2;
    // Titik di garis batas, dilewati sedikit supaya pasti masuk zona berikutnya
    const up = QUEST.zones[name].y < QUEST.zones[chain[i - 1]].y;
    const edge = up === (link === name) ? z.y + z.h : z.y;
    points.push({ x, y: edge + (up ? 8 : -8) }, { x, y: edge + (up ? -8 : 8) });
  });
  return [...points, { x: target.x, y: target.y }];
}
