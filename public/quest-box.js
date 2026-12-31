// Bab 4 "Kotak Musik": gambar, benda yang bisa dipakai, dan teks tujuannya.
import { BOX, KEY_W, LAST, keyAt, smallOf, trackAt } from './box-data.js';
import { heart } from './quest-yarn.js';

const TAU = Math.PI * 2;
export const BOX_ACTS = ['Babak 1: Digendong', 'Babak 2: Lantai Piano', 'Babak 3: Kereta Mainan', 'Babak 4: Kukuk Ngambek', 'Babak 5: Dansa Penutup'];
const KEY_COLORS = ['#f08a7c', '#f4ad6a', '#f3d272', '#9fd08a', '#7cc7c4', '#8aa9e0', '#c193d8'];
export const SILLY = ['Kereta nyemplung ke bak gelembung! Blub blub.', 'Kereta menabrak kue krim! Manis juga.', 'Kereta masuk gudang bantal! Bulu di mana-mana.'];

/** Tombol di bawah layar: [tindakan, tulisan]. */
export function boxMoves(q) {
  if (q.stage >= LAST) return [];
  const isBig = q.role === q.big;
  if (q.stage === 0) {
    if (q.box.carry) return isBig ? [['toss', 'Lempar!'], ['drop', 'Turunkan']] : [['tickle', 'Gelitik']];
    return isBig ? [['lift', 'Gendong'], ['hop', 'Loncat']] : [['hop', 'Loncat']];
  }
  if (q.stage === 4) return q.box.mine === null ? BOX.poses.map((label, i) => ['pose', label, i]) : [];
  return q.stage === 2 && !isBig ? [['go', 'Jalan!'], ['horn', 'Tuut!']] : [['hop', 'Loncat']];
}

/** Benda yang bisa diketuk: { x, y, label, to, act: [apa, nomor] }; tanpa `act` = cukup diinjak. */
export function boxThings(q, me) {
  const { box, stage } = q;
  const isBig = q.role === q.big;
  const list = [];
  if (stage === 0) {
    const floor = Number(me.zone.slice(1)); // NaN di tangga
    if (isBig && box.carry && BOX.ups[floor] && (!floor || box.swapped)) list.push({ ...BOX.ups[floor], label: 'Lempar ke atas', act: ['up', floor] });
    if (!isBig && !box.carry && BOX.pegs[floor - 1] && !box.ropes[floor - 1]) list.push({ ...BOX.pegs[floor - 1], label: 'Turunkan tali', act: ['rope', floor - 1] });
    if (box.ropes[0] && !box.swapped) BOX.swaps[0].forEach((p) => list.push({ ...p, label: 'Cermin' }));
    if (box.ropes[1]) BOX.exits.forEach((p) => list.push({ ...p, label: 'Injak' }));
  } else if (stage === 1) {
    if (box.song >= BOX.song.length) BOX.swaps[1].forEach((p) => list.push({ ...p, label: 'Cermin' }));
  } else if (stage === 2 && isBig) {
    BOX.levers.forEach((p, i) => list.push({ ...p, label: 'Tuas', act: ['switch', i], to: { x: p.x, y: p.y + 26 } }));
    if (box.aboard.every(Boolean) && !box.hold) list.push({ ...BOX.gap, label: 'Tahan rel', act: ['hold', 0], to: BOX.hold });
  } else if (stage === 3) {
    const riding = q.pos[smallOf(q)].zone === 'back';
    if (riding) {
      const spot = BOX.tickles[box.tickled];
      if ((box.tickled % 2 === 0) === isBig) list.push({ ...(isBig ? BOX.belly : BOX.crown)[spot], label: 'Gelitik!', act: ['tickle', spot] });
    } else if (box.held[q.role] !== null) list.push({ ...BOX.nest, label: 'Taruh', act: ['put', 0] });
    else if (box.mess.some((m) => m !== 2)) {
      BOX.mess.forEach((m, i) => { if (box.mess[i] === 0) list.push({ x: m.x, y: m.y, label: Boolean(m.heavy) === isBig ? 'Ambil' : '', to: { x: m.x, y: m.y + 18 }, act: ['take', i] }); });
    } else if (isBig) list.push({ ...BOX.wing, label: box.hold ? 'Ditahan!' : 'Tahan sayap', act: ['hold', 0] });
    else list.push({ ...BOX.ramp, label: 'Panjat', act: ['climb', 0] });
  }
  return list;
}

export function boxStuck(q) {
  if (q.stage === 2) return 'Kamu masinisnya. Tekan Jalan! untuk berangkat.';
  if (q.stage === 3) return 'Kamu di atas kepala Kukuk! Geser ke bagian yang geli.';
  return q.box.carry && q.role !== q.big ? 'Kamu lagi digendong. Tekan Gelitik kalau mau turun.' : 'Belum bisa ke sana. Kalian perlu saling bantu naik.';
}

export function boxGoal(q) {
  const isBig = q.role === q.big;
  return [
    isBig ? 'Kamu yang besar! Gendong temanmu, lalu lempar dia ke rak atas dari tanda panah.' : q.box.carry ? 'Asyik, digendong! Tahan ya, jangan digelitik dulu.' : 'Kamu yang mungil! Minta digendong dan dilempar ke rak atas, lalu turunkan talinya.',
    'Cermin ajaib! Berdiri di cermin ungu, satu orang satu, dan lihat apa yang terjadi.',
    isBig ? 'Gantian, sekarang kamu yang besar! Gendong dan lempar temanmu ke rak paling atas.' : 'Gantian, sekarang kamu yang mungil! Siap-siap dilempar, lalu turunkan tali di kiri.',
    'Naik ke rak paling atas, lalu injak pelat di depan pintu, satu orang satu.',
    isBig ? 'Injak tuts tepat di sebelah temanmu, dan dia akan terpental ke atas!' : 'Ambil nada di tiga rak. Berdiri di tuts di bawahnya, lalu minta temanmu menginjak tuts sebelahnya.',
    'Nadanya lengkap! Mainkan lagunya: injak tuts yang menyala, bergantian.',
    'Indah sekali! Berdiri di dua cermin ungu, satu orang satu.',
    isBig ? 'Arahkan rel dengan tuas supaya kereta temanmu menjemput tiga penumpang.' : 'Kamu masinisnya! Jemput tiga penumpang. Temanmu yang mengarahkan relnya.',
    isBig ? 'Semua naik! Arahkan tuas kiri atas ke tengah, lalu tahan rel yang putus supaya kereta bisa lewat.' : 'Semua naik! Menuju kotak musik di tengah. Jalan kalau temanmu sudah menahan relnya.',
    isBig ? 'Burung Kukuk ngambek, sarangnya berantakan! Kamu yang besar mengangkat barang yang berat.' : 'Burung Kukuk ngambek, sarangnya berantakan! Kamu yang mungil mengambil barang kecil yang terselip.',
    isBig ? 'Masih cemberut! Tahan sayapnya yang mengepak supaya temanmu bisa memanjat.' : 'Masih cemberut! Panjat sayapnya setelah temanmu menahannya.',
    'Gelitik dia bergantian sampai ketawa! Bagian yang geli menyala di layar yang gilirannya.',
    `Kukuk bernyanyi! Pilih gaya diam-diam. Kompak atau tidak, ya? ${q.stage === 4 && q.box.mine !== null ? 'Menunggu gaya temanmu…' : ''}`,
    `Penampilan yang indah! Kalian kompak ${q.box.match ?? 0} dari ${BOX.rounds} gaya. Ada hadiah di meja dapur ruangan kalian!`,
  ][q.step];
}

/** Letak kereta: `s` = jarak ke belakang (0 lokomotif, 1, 2, 3 gerbong). */
function trainAt(q, elapsed, back, prev) {
  const { node, trip } = q.box;
  const stop = 0.82; // berhenti sebelum kotak musiknya, supaya tidak tertutup
  const k = trip ? Math.min(1, elapsed / BOX.tripMs) : 0;
  const t = k * k * (3 - 2 * k) * (trip?.node === 3 && trip.branch === 1 ? stop : 1) - back * 0.13;
  const from = trip ? trip.node : node;
  if (t >= 0) return trackAt(from, trip ? trip.branch : 0, t);
  return trackAt((from + 3) % 4, prev, 1 + t);
}

export function drawBox(c, kit) {
  const { q, actors, now, t, marks, rect, disc, glow, ledge, tag, hero, w, h } = kit;
  const { stage, box, big } = q;
  const small = smallOf(q);
  const arrow = (x, y, color) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [ax, ay] of [[0, -20], [18, 0], [7, 0], [7, 16], [-7, 16], [-7, 0], [-18, 0]]) c.lineTo(x + ax, y + ay);
    c.fill();
  };
  const noteIcon = (x, y, size, color) => {
    disc(c, x - size * 0.3, y + size * 0.5, size * 0.42, size * 0.32, color);
    rect(c, x + size * 0.02, y - size * 0.8, size * 0.14, size * 1.3, 2, color);
    rect(c, x + size * 0.02, y - size * 0.8, size * 0.6, size * 0.26, 3, color);
  };
  const line = (points, width, color) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.y);
    c.stroke();
  };
  const mirrors = (pads) => pads.forEach((p, i) => {
    const on = Object.values(actors).some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 30);
    glow(c, p.x, p.y, on ? 95 : 65, '190,140,255', on ? 0.8 : 0.45 + Math.sin(t * 2 + i * 3) * 0.1);
    disc(c, p.x, p.y + 4, 35, 17, '#4a2d5c');
    disc(c, p.x, p.y, 35, 17, '#b58be6');
    disc(c, p.x, p.y, 26, 11, on ? '#ffffff' : '#e4d2fb');
  });

  // Dinding kotak musik: beludru dengan pola nada
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#6a3350');
  g.addColorStop(1, '#33182f');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let y = 40; y < h; y += 90) for (let x = (y / 90) % 2 < 1 ? 40 : 95; x < w; x += 110) disc(c, x, y, 3, 3, 'rgba(255,205,160,.13)');
  glow(c, 400, 40, 380, '255,190,130', 0.22);

  if (stage === 0) {
    // Pintu lengkung menuju piano
    rect(c, 340, 48, 120, 130, 60, '#4a2531');
    rect(c, 352, 60, 96, 118, 48, box.ropes[1] ? '#ffe7a8' : '#a9705a');
    if (box.ropes[1]) glow(c, 400, 110, 120, '255,225,150', 0.5);
    noteIcon(400, 112, 30, box.ropes[1] ? '#a8642c' : '#6b3a35');
    for (const name of ['a2', 'a1', 'a0']) ledge(c, BOX.zones[name]);
    // Mainan di rak
    [['#e8776a', 690, 215], ['#6fb1c9', 655, 190], ['#f0c465', 100, 455], ['#8fc48a', 560, 440]].forEach(([color, x, y]) => {
      rect(c, x - 21, y - 34, 42, 42, 7, color);
      rect(c, x - 14, y - 27, 28, 28, 5, 'rgba(255,255,255,.25)');
    });
    disc(c, 690, 800, 30, 30, '#e8776a');
    disc(c, 690, 800, 30, 9, '#fff0d8');
    BOX.pegs.forEach((p, i) => {
      const z = BOX.zones[`rope${i}`];
      if (box.ropes[i]) {
        for (const x of [z.x + 4, z.x + z.w - 4]) line([{ x, y: z.y - 12 }, { x, y: z.y + z.h }], 6, '#e6c48f');
        for (let y = z.y; y < z.y + z.h; y += 22) line([{ x: z.x + 4, y }, { x: z.x + z.w - 4, y }], 6, '#c99b62');
        return;
      }
      disc(c, p.x, p.y + 4, 26, 13, 'rgba(30,18,28,.4)');
      for (const r of [24, 17, 10]) {
        c.strokeStyle = r === 17 ? '#c99b62' : '#e6c48f';
        c.lineWidth = 6;
        c.beginPath();
        c.ellipse(p.x, p.y, r, r * 0.55, 0, 0, TAU);
        c.stroke();
      }
    });
    BOX.ups.forEach((p, i) => {
      if (box.ropes[i] || (i && !box.swapped)) return;
      disc(c, p.x, p.y, 34, 16, 'rgba(255,230,160,.35)');
      arrow(p.x, p.y - 4 + Math.sin(t * 3) * 5, '#ffe7a8');
    });
    if (box.ropes[0] && !box.swapped) mirrors(BOX.swaps[0]);
    if (box.ropes[1]) {
      for (const p of BOX.exits) {
        disc(c, p.x, p.y + 4, 33, 15, '#4a2d24');
        disc(c, p.x, p.y, 33, 15, '#ffd98a');
      }
    }
  } else if (stage === 1) {
    [0, 1, 2].forEach((i) => {
      const z = BOX.zones[`s${i}`];
      ledge(c, z);
      const [x, y] = [z.x + z.w / 2, z.y - 34 + Math.sin(t * 2 + i) * 5];
      if (box.notes[i]) return;
      glow(c, x, y, 70, '255,225,140', 0.6);
      noteIcon(x, y, 34, '#ffe08a');
    });
    // Nada yang sudah terkumpul
    [0, 1, 2].forEach((i) => noteIcon(60 + i * 42, 60, 26, box.notes[i] ? '#ffe08a' : 'rgba(255,255,255,.18)'));
    rect(c, 42, 484, 716, 224, 18, '#3a2030');
    ledge(c, { x: 60, y: 716, w: 680, h: 134 });
    const next = box.notes.every(Boolean) && box.song < BOX.song.length ? BOX.song[box.song] : -1;
    KEY_COLORS.forEach((color, i) => {
      const x = 60 + i * KEY_W;
      const press = Math.max(0, 1 - (now - marks.keys[i]) / 350);
      const held = Object.values(actors).some((a) => keyAt(a) === i);
      const dip = Math.max(press * 9, held ? 5 : 0);
      rect(c, x + 3, 502, KEY_W - 6, 190, 10, '#241320');
      rect(c, x + 3, 498 + dip, KEY_W - 6, 182, 10, press ? '#fffaf0' : '#f6e7d2');
      rect(c, x + 3, 640 + dip, KEY_W - 6, 40, 10, color);
      if (press || i === next) glow(c, x + KEY_W / 2, 600, 85, '255,225,140', i === next ? 0.7 + Math.sin(t * 5) * 0.25 : press);
      const shelf = BOX.shelfKeys.indexOf(i);
      if (shelf >= 0 && !box.notes[shelf]) arrow(x + KEY_W / 2, 540 + Math.sin(t * 3) * 4, '#c98a4c');
    });
    if (next >= 0) tag(c, (box.song % 2 === 0) === (q.role === big) ? 'Kamu!' : 'Temanmu', 60 + (next + 0.5) * KEY_W, 478, true);
    if (next >= 0) BOX.song.forEach((_, i) => disc(c, 260 + i * 40, 60, 9, 9, i < box.song ? '#ffe08a' : 'rgba(255,255,255,.2)'));
    if (box.song >= BOX.song.length) mirrors(BOX.swaps[1]);
  } else if (stage === 3) drawNest(c, kit, { noteIcon, line });
  else if (stage >= 4) drawDance(c, kit, noteIcon);
  else {
    // Karpet
    rect(c, 26, 96, 748, 780, 40, '#3f6b5c');
    rect(c, 40, 110, 720, 752, 32, '#4d7f6b');
    const active = (n, b) => box.sw[n] === b;
    for (let n = 0; n < 4; n++) {
      for (const b of [1 - box.sw[n], box.sw[n]]) {
        const on = active(n, b);
        const points = Array.from({ length: 25 }, (_, i) => trackAt(n, b, i / 24));
        const gapped = n === 3 && b === 1;
        points.forEach((p, i) => {
          if (gapped && i > 9 && i < 15) return;
          const d = points[Math.min(24, i + 1)];
          const e = points[Math.max(0, i - 1)];
          const len = Math.hypot(d.x - e.x, d.y - e.y) || 1;
          const [nx, ny] = [(-(d.y - e.y) / len) * 17, ((d.x - e.x) / len) * 17];
          line([{ x: p.x - nx, y: p.y - ny }, { x: p.x + nx, y: p.y + ny }], 6, on ? '#a87647' : 'rgba(110,80,60,.55)');
        });
        for (const side of [-10, 10]) {
          const rail = points.map((p, i) => {
            const d = points[Math.min(24, i + 1)];
            const e = points[Math.max(0, i - 1)];
            const len = Math.hypot(d.x - e.x, d.y - e.y) || 1;
            return { x: p.x - ((d.y - e.y) / len) * side, y: p.y + ((d.x - e.x) / len) * side };
          });
          for (const part of gapped ? [rail.slice(0, 11), rail.slice(14)] : [rail]) line(part, 4, on ? '#ffe3a3' : 'rgba(200,190,180,.4)');
        }
      }
    }
    // Yang konyol di jalur tanpa penumpang
    BOX.pickup.forEach((good, n) => {
      const p = trackAt(n, 1 - good, 0.5);
      if (n === 0) {
        rect(c, p.x - 40, p.y - 14, 80, 34, 14, '#e8f3f6');
        for (let i = 0; i < 9; i++) disc(c, p.x - 34 + i * 8.5, p.y - 18 - Math.abs(Math.sin(t * 1.5 + i)) * 12, 9, 9, 'rgba(190,230,245,.85)');
      } else if (n === 1) {
        rect(c, p.x - 32, p.y - 10, 64, 34, 8, '#f3c9a5');
        rect(c, p.x - 34, p.y - 22, 68, 18, 9, '#fff1f3');
        disc(c, p.x, p.y - 28, 8, 8, '#e0484f');
      } else {
        for (const [dx, dy, color] of [[-22, 4, '#cfd9f5'], [20, 6, '#f5d5de'], [0, -12, '#fff2d8']]) rect(c, p.x + dx - 24, p.y + dy - 14, 48, 28, 12, color);
      }
    });
    // Penumpang menunggu
    BOX.pickup.forEach((good, n) => {
      if (box.aboard[n]) return;
      const p = trackAt(n, good, 0.5);
      const [x, y] = [p.x + (n === 1 ? 46 : 0), p.y + (n === 1 ? 0 : n ? 44 : -38)];
      glow(c, x, y, 55, '255,225,140', 0.55);
      doll(c, disc, n, x, y - Math.abs(Math.sin(t * 4 + n)) * 6, 1);
    });
    // Kotak musik tujuan
    if (box.aboard.every(Boolean)) glow(c, 400, 480, 110, '255,220,140', 0.5);
    rect(c, 350, 470, 100, 66, 12, '#7a3f4e');
    rect(c, 356, 476, 88, 54, 9, '#a9596a');
    noteIcon(400, 504, 24, '#ffe08a');
    disc(c, 400, 468, 46, 15, '#e9c07a');
    BOX.levers.forEach((p, i) => {
      disc(c, p.x, p.y + 6, 25, 10, 'rgba(20,40,34,.5)');
      rect(c, p.x - 17, p.y - 20, 34, 26, 6, '#6b5560');
      const target = trackAt(i, box.sw[i], 0.3);
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      line([{ x: p.x, y: p.y - 14 }, { x: p.x + Math.cos(a) * 30, y: p.y - 14 + Math.sin(a) * 30 }], 7, '#ffe3a3');
      disc(c, p.x + Math.cos(a) * 32, p.y - 14 + Math.sin(a) * 32, 8, 8, '#e8776a');
    });
    if (box.aboard.every(Boolean)) {
      glow(c, BOX.gap.x, BOX.gap.y, 60, box.hold ? '150,230,160' : '255,140,110', 0.6);
      if (box.hold) line([trackAt(3, 1, 0.4), trackAt(3, 1, 0.6)], 22, '#c99b62');
    }
  }

  const heroes = [big, small];
  if (stage === 2) {
    const elapsed = (box.trip?.elapsed ?? 0) + (now - marks.at);
    hero(big);
    for (let i = 3; i >= 0; i--) {
      const p = trainAt(q, elapsed, i, marks.prev);
      if (i) {
        rect(c, p.x - 21, p.y - 20, 42, 22, 6, ['#6fb1c9', '#8fc48a', '#c193d8'][i - 1]);
        for (const x of [-12, 12]) disc(c, p.x + x, p.y + 3, 6, 6, '#3a2430');
        if (box.aboard[i - 1]) doll(c, disc, i - 1, p.x, p.y - 28, 0.72);
        continue;
      }
      const shake = box.trip ? Math.sin(now / 45) * 1.5 : 0;
      rect(c, p.x - 30, p.y - 26 + shake, 60, 28, 8, '#d9534f');
      rect(c, p.x + 12, p.y - 44 + shake, 11, 20, 3, '#4a2d34');
      for (const x of [-18, 0, 18]) disc(c, p.x + x, p.y + 4, 8, 8, '#3a2430');
      const puff = (now - marks.horn) / 900;
      if (box.trip || puff < 1) {
        for (let k = 0; k < 3; k++) {
          const r = ((now / 700 + k / 3) % 1);
          disc(c, p.x + 17 - r * 26, p.y - 50 - r * 46, 6 + r * 11, 6 + r * 11, `rgba(255,255,255,${0.6 * (1 - r)})`);
        }
      }
      if (puff < 1) tag(c, 'Tuuut!', p.x, p.y - 118, true);
      hero(small, { x: p.x - 8, y: p.y, lift: 18, noLabel: false });
      if (now < marks.sillyUntil) {
        for (let k = 0; k < 12; k++) {
          const a = k * 2.4 + t * (k % 2 ? 1.2 : -1);
          const d = 24 + (k % 4) * 9;
          disc(c, p.x + Math.cos(a) * d, p.y - 34 + Math.sin(a) * d * 0.8, 5 + (k % 3) * 2, 5 + (k % 3) * 2, ['rgba(200,235,250,.85)', 'rgba(255,240,243,.95)', 'rgba(255,246,225,.95)'][marks.silly]);
        }
      }
    }
  } else {
    // Yang digendong selalu di depan penggendongnya
    if (!box.carry) heroes.sort((a, b) => actors[a].y - actors[b].y);
    for (const role of heroes) {
      hero(role);
      const item = stage === 3 ? box.held[role] : null;
      if (item !== null) mess(c, kit, item, actors[role].x, actors[role].y - (role === big ? 118 : 62));
    }
  }

}

/** Barang yang berserakan di sekitar sarang. */
function mess(c, { rect, disc }, i, x, y) {
  if (i === 0) {
    rect(c, x - 30, y - 34, 60, 40, 7, '#e8776a');
    rect(c, x - 22, y - 26, 44, 24, 5, 'rgba(255,255,255,.3)');
  } else if (i === 1) {
    disc(c, x, y - 4, 32, 14, '#6fb1c9');
    rect(c, x - 32, y - 32, 64, 28, 4, '#6fb1c9');
    disc(c, x, y - 32, 32, 14, '#fff0d8');
  } else if (i === 2) {
    rect(c, x - 32, y - 12, 64, 14, 3, '#8fc48a');
    rect(c, x - 28, y - 26, 58, 14, 3, '#c193d8');
    rect(c, x - 32, y - 38, 60, 12, 3, '#f0c465');
  } else if (i === 3) {
    disc(c, x, y - 6, 11, 11, '#f0c465');
    disc(c, x, y - 6, 6, 6, '#d9a441');
  } else if (i === 4) {
    disc(c, x, y - 6, 11, 11, '#7cc7c4');
    for (const dx of [-3, 3]) disc(c, x + dx, y - 6, 2, 2, '#33505a');
  } else {
    disc(c, x, y - 6, 11, 11, '#e58aa0');
    disc(c, x, y - 6, 5, 5, '#fff0f4');
  }
}

/** Burung Kukuk di sarangnya. `joy` 0 = cemberut, 1 = ketawa. */
function cuckoo(c, { rect, disc, t }, x, y, s, joy, flap, held) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const blue = '#5f9fd0';
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 112, 10);
    c.rotate(side * (side < 0 && held ? -0.95 : -0.3 - Math.abs(Math.sin(t * (flap ? 9 : 2))) * (flap ? 0.9 : 0.12)));
    disc(c, side * 52, 14, 78, 34, '#4a83b4');
    for (let i = 0; i < 3; i++) disc(c, side * (74 + i * 22), 24 + i * 3, 24, 13, i % 2 ? blue : '#7db6de');
    c.restore();
  }
  disc(c, 0, 0, 138, 142, blue);
  disc(c, 0, 48, 92, 84, '#f7e7c8');
  for (const [dx, dy, r] of [[-12, -146, 0.5], [0, -154, 0.6], [13, -146, 0.5]]) disc(c, dx, dy, 9, 26 * r + 6, '#7db6de');
  for (const side of [-1, 1]) {
    disc(c, side * 46, -46, 27, 27, '#ffffff');
    if (joy > 0.6) {
      c.strokeStyle = '#33304a';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(side * 46, -40, 14, Math.PI, TAU);
      c.stroke();
    } else {
      disc(c, side * 42, -42, 11, 12, '#33304a');
      c.save();
      c.translate(side * 46, -72);
      c.rotate(side * -0.35 * (1 - joy));
      rect(c, -26, -7, 52, 13, 6, '#3f709c');
      c.restore();
    }
    disc(c, side * 82, -6, 18, 12, `rgba(240,120,130,${0.25 + joy * 0.5})`);
  }
  const open = joy > 0.3 ? 8 + Math.abs(Math.sin(t * 9)) * 16 * joy : 0;
  c.fillStyle = '#f0a13c';
  c.beginPath();
  c.moveTo(-24, -18);
  c.lineTo(24, -18);
  c.lineTo(0, 8);
  c.fill();
  if (open) {
    c.fillStyle = '#d17f22';
    c.beginPath();
    c.moveTo(-17, -4);
    c.lineTo(17, -4);
    c.lineTo(0, 8 + open);
    c.fill();
  }
  c.restore();
}

function drawNest(c, kit, { line }) {
  const { q, t, now, marks, rect, disc, glow, ledge, tag } = kit;
  const { box } = q;
  const tidy = box.mess.every((m) => m === 2);
  const riding = q.pos[smallOf(q)].zone === 'back';
  ledge(c, BOX.zones.d0);
  const laugh = Math.max(0, 1 - (now - marks.laugh) / 1100);
  const joy = riding ? Math.min(1, box.tickled / 10 + laugh * 0.8) : 0;
  glow(c, 400, 430, 300, '255,205,150', 0.25);
  cuckoo(c, kit, 400 + Math.sin(now / 28) * 5 * laugh, 440, 1, joy, tidy && !riding, box.hold);
  // Sarang ranting di depannya
  for (let i = 0; i < 26; i++) {
    const a = (i / 25) * Math.PI;
    line([{ x: 400 - Math.cos(a) * 205, y: 552 + Math.sin(a) * 34 }, { x: 400 - Math.cos(a + 0.5) * 190, y: 570 + Math.sin(a + 0.5) * 36 }], 9, i % 3 ? '#a87043' : '#7a4f33');
  }
  BOX.mess.forEach((m, i) => {
    if (box.mess[i] === 2) mess(c, kit, i, 262 + i * 55, 582 - (i % 2) * 8);
    if (box.mess[i]) return;
    if (!m.heavy) disc(c, m.x, m.y, 24, 9, '#4a2d24'); // celah lantai
    mess(c, kit, i, m.x, m.y);
  });
  // Bulu beterbangan
  if (tidy) {
    for (let i = 0; i < 9; i++) {
      const p = (t * 0.22 + i / 9) % 1;
      c.save();
      c.translate(100 + ((i * 97) % 600) + Math.sin(p * 9 + i) * 40, 200 + p * 560);
      c.rotate(Math.sin(p * 8 + i));
      disc(c, 0, 0, 15, 5, i % 2 ? 'rgba(125,182,222,.8)' : 'rgba(255,255,255,.75)');
      c.restore();
    }
  }
  if (riding) {
    const spot = BOX.tickles[box.tickled];
    const at = box.tickled % 2 ? BOX.crown[spot] : { x: BOX.belly[spot].x, y: 560 };
    glow(c, at.x, at.y, 75, '255,235,140', 0.75 + Math.sin(t * 6) * 0.2);
    BOX.tickles.forEach((_, i) => disc(c, 260 + i * 40, 60, 11, 11, i < box.tickled ? '#ffe08a' : 'rgba(255,255,255,.2)'));
    if (laugh) tag(c, ['Hihihi!', 'Hahaha!', 'Aduh geli!', 'KUKUKUK!'][box.tickled % 4], 560, 250, true);
  } else tag(c, tidy ? 'Hmph! Jangan dekat-dekat!' : 'Sarangku berantakan! Hmph!', 400, 250, false);
}

function drawDance(c, kit, noteIcon) {
  const { q, t, now, marks, rect, disc, glow, tag } = kit;
  const { box } = q;
  const age = now - (marks.dance?.at ?? -9999);
  glow(c, 400, 560, 420, '255,215,140', 0.55);
  for (let i = 0; i < 7; i++) {
    const p = (t * 0.2 + i / 7) % 1;
    c.globalAlpha = Math.sin(p * Math.PI);
    noteIcon(90 + i * 105 + Math.sin(p * 6 + i) * 30, 560 - p * 420, 28, KEY_COLORS[i]);
    c.globalAlpha = 1;
  }
  cuckoo(c, kit, 400, 330, 0.72, 1, false, false);
  // Panggung berputar
  rect(c, 130, 610, 540, 170, 40, '#7a3f4e');
  rect(c, 146, 640, 508, 122, 30, '#a9596a');
  noteIcon(400, 712, 52, '#ffe08a');
  disc(c, 400, 625, 285, 92, '#c98f4a');
  disc(c, 400, 612, 285, 92, '#f0cf8c');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.4;
    disc(c, 400 + Math.cos(a) * 262, 612 + Math.sin(a) * 80, 7, 5, '#d9a650');
  }
  for (let i = 0; i < 3; i++) doll(c, disc, i, [175, 400, 625][i], [612, 548, 612][i] - Math.abs(Math.sin(t * 4 + i)) * 12, 1.1);
  for (let i = 0; i < BOX.rounds; i++) disc(c, 275 + i * 50, 60, 12, 12, i < box.round ? '#ffe08a' : 'rgba(255,255,255,.2)');
  if (age < 1900 && marks.dance) {
    tag(c, marks.dance.same ? 'KOMPAK!' : 'Gaya bebas!', 400, 160, true);
    if (marks.dance.same) for (let i = 0; i < 8; i++) heart(c, 260 + i * 40, 520 - age * 0.13 - (i % 3) * 30, 13, `rgba(255,120,140,${1 - age / 1900})`);
  } else if (q.stage === 4 && box.waiting && box.mine === null) tag(c, 'Temanmu sudah memilih!', 400, 160, true);
}

/** Tirai judul saat babak berganti, dipakai bab 4 dan 5. */
export function drawCurtain(c, title, k, w, h) {
  if (k >= 1 || !title) return;
  const alpha = k < 0.6 ? 1 : (1 - k) / 0.4;
  c.fillStyle = `rgba(40,18,36,${alpha})`;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = alpha;
  c.fillStyle = '#ffe08a';
  c.fillRect(340, 425, 120, 5);
  c.fillStyle = '#fff3e2';
  c.font = '700 44px ui-rounded, "Segoe UI", system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(title, 400, 480);
  c.globalAlpha = 1;
}

/** Penumpang: 0 beruang, 1 bebek, 2 kelinci. */
function doll(c, disc, kind, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const color = ['#b98255', '#f3cf57', '#f3e3ea'][kind];
  disc(c, 0, 14, 14, 13, color);
  if (kind === 0) for (const dx of [-11, 11]) disc(c, dx, -15, 6, 6, color);
  if (kind === 2) for (const dx of [-6, 6]) disc(c, dx, -23, 4.5, 13, color);
  disc(c, 0, -4, 14, 13, color);
  for (const dx of [-5, 5]) disc(c, dx, -6, 2.2, 2.6, '#3a2430');
  if (kind === 1) disc(c, 0, 0, 7, 3.5, '#ee8a3a');
  else disc(c, 0, -1, 3, 2.2, kind ? '#e58aa0' : '#5a3a2a');
  c.restore();
}
