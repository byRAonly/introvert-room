// "Di Balik Jam Dinding": gambar dan kontrol. Keadaan teka-teki ditentukan server.
import {
  EXITS, GLYPHS, MIRRORS, QUEST, STAGES, entryOf, inReach, isMirrors, onPlate, openZones, postsOf, route, seerOf, standOf, stepZone, traceBeam, turnerOf,
} from './quest-data.js';
import { BOX, LAST, keyAt, keyCenter, smallOf } from './box-data.js';
import { BOX_ACTS, SILLY, boxMoves, boxStuck, boxThings, drawBox, drawCurtain } from './quest-box.js';
import { YARN_ACTS, drawYarn, yarnMoves, yarnStuck, yarnThings } from './quest-yarn.js';
import { YARN_LAST, yarnTug } from './yarn-data.js';
import { drawAvatar } from './scene.js';

const { zones: Z } = QUEST;
const SPEED = 185;
const SEND_EVERY = 66; // ms
const USE_RANGE = 130; // sejauh ini benda bisa dipilih tombol stick; karakternya berjalan sendiri ke sana
const TAU = Math.PI * 2;
const FONT = 'ui-rounded, "Segoe UI", system-ui, sans-serif';

const SHAPES = {
  bulan: (c) => { c.arc(0, 0, 10, 0.6, TAU - 0.6); c.arc(5, 0, 8, TAU - 0.9, 0.9, true); },
  bintang: (c) => { for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12; const a = (i * Math.PI) / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } },
  tetes: (c) => { c.moveTo(0, -12); c.bezierCurveTo(4, -5, 9, 0, 9, 4); c.arc(0, 4, 9, 0, Math.PI); c.bezierCurveTo(-9, 0, -4, -5, 0, -12); },
  daun: (c) => { c.moveTo(-9, 9); c.quadraticCurveTo(-11, -8, 10, -10); c.quadraticCurveTo(10, 9, -9, 9); },
};
export function drawGlyph(c, glyph, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size / 12, size / 12);
  c.beginPath();
  SHAPES[glyph](c);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function rect(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function disc(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}
function glow(c, x, y, r, rgb, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function gear(c, x, y, r, teeth, angle, color, hole) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    const s = TAU / teeth;
    c.arc(0, 0, r, a, a + s * 0.5);
    c.arc(0, 0, r * 0.86, a + s * 0.58, a + s * 0.92);
  }
  c.closePath();
  c.fill();
  c.fillStyle = hole;
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    c.moveTo(Math.cos(a) * r * 0.52 + r * 0.17, Math.sin(a) * r * 0.52);
    c.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.17, 0, TAU);
  }
  c.moveTo(r * 0.12, 0);
  c.arc(0, 0, r * 0.12, 0, TAU);
  c.fill();
  c.restore();
}
/** Bab 4 dan 5: isi babaknya beda, mesin geraknya sama. */
const STORIES = {
  3: { last: LAST, acts: BOX_ACTS, moves: boxMoves, things: boxThings, stuck: boxStuck, draw: drawBox },
  4: { last: YARN_LAST, acts: YARN_ACTS, moves: yarnMoves, things: yarnThings, stuck: yarnStuck, draw: drawYarn },
};
let textSize = 17; // membesar di layar kecil supaya tetap terbaca
function tag(c, text, x, y, strong) {
  c.font = `700 ${textSize}px ${FONT}`;
  const w = c.measureText(text).width + textSize;
  const h = textSize * 1.6;
  const left = Math.max(6, Math.min(QUEST.w - w - 6, x - w / 2));
  rect(c, left, y - h / 2, w, h, 9, strong ? '#ffc877' : 'rgba(26,18,32,.85)');
  c.fillStyle = strong ? '#3a2214' : '#fff3e2';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, left + w / 2, y);
}

function ledge(c, { x, y, w, h }) {
  rect(c, x - 18, y - 8, w + 36, h + 48, 20, '#2f2130'); // sisi tebing
  rect(c, x - 18, y - 14, w + 36, h + 28, 20, '#8a5f3c');
  rect(c, x - 10, y - 7, w + 20, h + 14, 15, '#a87647');
  c.strokeStyle = 'rgba(70,40,25,.28)';
  c.lineWidth = 2;
  c.beginPath();
  for (let i = x + 30; i < x + w; i += 58) { c.moveTo(i, y - 5); c.lineTo(i, y + h + 5); }
  c.stroke();
  for (const [sx, sy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) disc(c, sx, sy, 4, 4, '#e0b274');
}

/**
 * @param emit(event, data, ack)  kirim ke server; ack(balasan)
 * @param lookOf(id)              penampilan pemain: { name, gender, hair, color, talk }
 * @param note(text)              pesan singkat untuk pemain
 * @param rumble(power, ms)       getaran stick, kalau ada
 * @param sound(kind, i, high)    bunyi bab 4 dan 5: 'key', 'step', 'boing', 'horn', 'swap', 'song'
 */
export function createQuest({ canvas, emit, lookOf, note, sound, rumble = () => {} }) {
  const ctx = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let q = null; // pandangan dari server, sudah disaring sesuai peran
  let at = 0;
  const actors = {}; // peran -> { x, y, tx, ty, zone, dir, walk, moving, arms }
  let path = [];
  let after = null; // dijalankan setelah sampai
  let sent = { x: 0, y: 0, at: 0 };
  const stick = { x: 0, y: 0, at: -9999, told: -9999, down: -9999 }; // arah dari stick atau keyboard
  let keysOf = null; // nama tombol yang sedang dipakai: { use, help }; null = sentuh / mouse
  let mirror = 4; // cermin yang ditunjuk stick di bab 3
  let life = 0; // 0-1, seberapa hidup mesin jamnya
  let spin = 0;
  const fades = [0, 0, 0]; // jembatan cahaya 0, 1, dan jembatan besi
  let wobble = null; // { i, at, good } lonceng yang baru dibunyikan
  let sparks = [];
  const angles = [0, 0, 0]; // putaran roda yang sedang digambar
  let wonAt = -9999; // baru menyelesaikan satu tahap: susunannya dipamerkan sebentar
  // Kejadian sesaat di bab 4 dan 5
  const marks = { at: 0, keys: Array(7).fill(-9999), horn: -9999, curtain: -9999, prev: 0, silly: 0, sillyUntil: 0, laugh: -9999, dance: null, noise: 0, roll: -9999, pounce: -9999, cat: null };
  const story = () => STORIES[q?.chapter];
  const inBox = () => Boolean(story());
  const taps = MIRRORS.map(() => -9999);
  const showing = () => Boolean(q?.won) && performance.now() - wonAt < 1900;
  let frame = 0;
  let last = 0;

  const mine = () => actors[q?.role];
  const other = () => (q?.role === 'terang' ? 'gema' : 'terang');

  function load(next) {
    const fresh = !q || !next || q.role !== next.role || q.game !== next.game;
    if (fresh) wonAt = -9999;
    else if (next.chapter && next.stage > q.stage) wonAt = performance.now();
    const before = q;
    q = next;
    at = performance.now();
    if (!q) return;
    if (inBox()) boxLoaded(fresh ? null : before);
    for (const role of ['terang', 'gema']) {
      const p = q.pos[role];
      if (fresh || !actors[role]) actors[role] = { ...p, tx: p.x, ty: p.y, dir: 'up', walk: 0, moving: false, stride: 0, arms: {} };
      else if (role !== q.role) Object.assign(actors[role], { tx: p.x, ty: p.y, zone: p.zone });
    }
    if (fresh) {
      path = [];
      after = null;
      q.turns.forEach((n, i) => { angles[i] = n; });
      sent = { ...q.pos[q.role], at: 0 };
    }
  }
  /** Bab 4: server bisa memindahkan pemain (dilempar, terpental, ganti babak). */
  function boxLoaded(before) {
    marks.at = at;
    if (!before || before.stage !== q.stage) marks.curtain = q.stage < story().last ? at : -9999;
    if (!before || before.stage !== q.stage) Object.assign(marks, { cat: null, noise: q.box.noise ?? 0, dance: before?.stage === 4 ? marks.dance : null });
    if (!before) marks.prev = BOX.pickup[(q.box.node + 3) % 4] ?? 0;
    if (before && before.stage !== q.stage) { // babak selesai saat masih berjalan: berhenti dulu
      path = [];
      after = null;
    }
    if (before && before.warp !== q.warp) {
      for (const [role, a] of Object.entries(actors)) {
        const p = q.pos[role];
        Object.assign(a, { x: p.x, y: p.y, tx: p.x, ty: p.y, zone: p.zone });
      }
      path = [];
      after = null;
      sent = { ...q.pos[q.role], at: 0 };
    }
    const trip = before?.box.trip;
    if (trip && !q.box.trip) {
      marks.prev = trip.branch;
      if (trip.node < 3 && trip.branch !== BOX.pickup[trip.node]) {
        marks.silly = trip.node;
        marks.sillyUntil = at + 9000;
        note(SILLY[trip.node]);
        sound('boing');
      }
    }
    if (before && q.stage === story().last && before.stage < q.stage) sound('song');
  }
  /** Kejadian sesaat dari server. */
  function fx({ kind, role, from, to, via, ms, high, spin, i, v, text, picks, same, x, y }) {
    if (!inBox()) return;
    const now = performance.now();
    if (kind === 'hop' && actors[role]) {
      actors[role].hop = { from, to, via, high, spin, at: now, ms: ms ?? (high > 100 ? 750 : 420) };
      if (high > 100) sound('boing');
      if (role === q.role) rumble(high > 100 ? 0.7 : 0.25, high > 100 ? 260 : 90);
    } else if (kind === 'note') {
      marks.keys[i] = now;
      sound('key', i, high);
    } else if (kind === 'horn') {
      marks.horn = now;
      sound('horn');
    } else if (kind === 'laugh') {
      marks.laugh = now;
      sound('boing');
    } else if (kind === 'swap') {
      sound('swap');
      rumble(0.5, 260);
    } else if (kind === 'say') note(text);
    else if (kind === 'giggle') {
      marks.laugh = now;
      sound('giggle', i);
      rumble(0.3, 160);
    } else if (kind === 'dance') {
      marks.dance = { picks, same, at: now };
      sound(same ? 'swap' : 'boing');
      rumble(same ? 0.7 : 0.25, same ? 420 : 120);
    } else if (kind === 'noise') {
      marks.noise = v;
      if (v > 55 && !role) rumble((v - 40) / 75, 140); // kucingnya hampir bangun
      if (role) sound('purr');
    } else if (kind === 'roll') {
      marks.roll = now;
      rumble(1, 600);
      marks.noise = 0;
      sound('boing');
    } else if (kind === 'pounce') {
      marks.pounce = now;
      rumble(0.55, 220);
      sound('giggle', i);
    } else if (kind === 'pick') {
      sound('swap');
      if (!calm.matches) sparks.push(...Array.from({ length: 14 }, () => ({ x, y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 200, life: 0.9, color: '#ffe7a8' })));
    }
  }
  /** Bab 5: terseret benang teman. */
  function tugged({ x, y, zone }) {
    const p = mine();
    if (!p || !inBox()) return;
    if (Math.abs(x - p.x) > 1) p.dir = x < p.x ? 'left' : 'right';
    Object.assign(p, { x, y, zone, tugAt: performance.now() });
    rumble(0.35, 130);
    sent = { x, y, at: performance.now() };
  }
  function partnerMoved({ x, y, zone }) {
    const a = q && actors[other()];
    if (a) Object.assign(a, { tx: x, ty: y, zone });
  }
  function rang(i, good) {
    wobble = { i, good, at: performance.now() };
    rumble(good ? 0.6 : 0.25, 300);
  }
  function celebrate() {
    if (calm.matches) return;
    sparks = Array.from({ length: 70 }, () => ({ ...(inBox() ? { x: 400, y: 430 } : QUEST.door), vx: (Math.random() - 0.5) * 420, vy: -Math.random() * 260, life: 1.6 + Math.random() * 1.4, color: ['#ffc877', '#ffe7a8', '#ff9c83', '#7fd0d4'][Math.floor(Math.random() * 4)] }));
  }

  function go(target, then = null) {
    const p = mine();
    if (!p || !q.playing) return;
    if (q.chapter === 3 && q.stage === 1 && p.zone !== 'b0') { // turun dari rak kecil
      act('down')();
      return;
    }
    const next = route(q, q.role, p, p.zone, target);
    if (!next) {
      if (inBox()) {
        if (q.stage < story().last) note(story().stuck(q));
        return;
      }
      note(q.chapter ? 'Belum ada jalan ke sana. Selesaikan dulu mesin di tengah.' : q.role === 'gema' ? 'Belum ada jalan ke sana. Temanmu bisa memunculkan jembatan cahaya.' : 'Belum ada jalan ke sana. Jembatan cahaya terlalu tipis untukmu dan lenteramu.');
      return;
    }
    path = next;
    after = then;
  }
  /** Kabari server posisi sekarang. */
  function report(p, now) {
    if (p.x === sent.x && p.y === sent.y) return;
    sent = { x: p.x, y: p.y, at: now };
    emit('quest_move', { x: p.x, y: p.y, dir: p.dir }, (res) => {
      if (res.ok || !res.pos || !q) return;
      path = []; // server tidak setuju: kembali ke posisi menurut server
      after = null;
      Object.assign(p, res.pos);
    });
  }
  const act = (what, i) => () => emit('quest_act', { what, i }, (res) => { if (!res.ok) note(res.message); });

  /** Benda yang bisa dipakai peran ini sekarang. */
  function things() {
    if (!q) return [];
    const list = [];
    if (inBox()) return mine() ? story().things(q, mine()).map((b) => ({ ...b, then: b.act ? act(...b.act) : null })) : list;
    if (q.chapter) {
      if (showing()) return list;
      const { stage, role } = q;
      const turner = stage < STAGES && role === turnerOf(stage);
      if (stage >= STAGES) {
        if (!q.done) QUEST.plates.forEach((p) => list.push({ ...p, label: 'Injak', then: null }));
      } else if (q.chapter === 1) {
        postsOf(role).forEach((p, i) => list.push(turner ? { ...p, label: `${i + 1}`, to: { x: p.x, y: p.y + 28 }, then: act('crank', i) } : { ...p, label: `${i + 1}`, then: null }));
      } else if (stage === 1) {
        if (role === 'gema') list.push({ ...QUEST.gong, label: 'Gong', to: { x: QUEST.gong.x, y: QUEST.gong.y + 28 }, then: act('gong', 0) });
        else QUEST.dials.forEach((p, i) => list.push({ ...p, label: ['Tempo', 'Lebar'][i], to: { x: p.x, y: p.y + 28 }, then: act('dial', i) }));
      } else if (turner) {
        MIRRORS.forEach((p, i) => list.push({ ...p, remote: () => { taps[i] = performance.now(); act('mirror', i)(); } }));
      } else list.push({ ...QUEST.sources[role], label: role === 'terang' ? 'Lentera' : 'Garpu tala', then: null });
      return list;
    }
    if (q.role === 'terang' && !q.bridge) QUEST.stands.forEach((s, i) => { if (!i || q.raised) list.push({ ...s, label: 'Lentera', then: null }); });
    else if (q.role === 'gema' && !q.raised) QUEST.bells.forEach((b, i) => list.push({ ...b, label: `${i + 1}`, to: { x: b.x, y: b.y + 30 }, then: act('bell', i) }));
    if (!q.bridge) list.push({ ...QUEST.winches[q.role], label: q.ready[q.role] ? 'Siap!' : 'Tuas', to: { x: QUEST.winches[q.role].x - 34, y: QUEST.winches[q.role].y + 14 }, then: act('winch') });
    else if (!q.done) QUEST.plates.forEach((p) => list.push({ ...p, label: 'Injak', then: null }));
    return list;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!q || e.button) return;
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * QUEST.w;
    const y = ((e.clientY - r.top) / r.height) * QUEST.h;
    const hit = things().map((t) => ({ t, d: Math.hypot(t.x - x, t.y - (t.remote ? 0 : 14) - y) })).filter(({ t, d }) => d < (t.remote ? 56 : 44)).sort((a, b) => a.d - b.d)[0]?.t;
    if (!hit && q.chapter === 3 && q.stage === 1 && mine().zone === 'b0' && y >= 490 && y <= BOX.keysBottom) {
      const key = keyAt({ x, y, zone: 'b0' });
      go(keyCenter(key), act('key', key));
    } else if (hit?.remote) {
      if (q.playing) hit.remote();
    } else if (hit) go(hit.to ?? hit, hit.then);
    else go({ x, y });
  });

  /* Stick dan keyboard: jalan langsung ke arahnya, dan pakai benda terdekat. */

  const picking = () => q.playing && isMirrors(q) && q.role === turnerOf(q.stage) && !showing();
  const from = (p, thing) => Math.hypot((thing.to ?? thing).x - p.x, (thing.to ?? thing).y - p.y);
  /** Benda yang akan dipakai tombol utama sekarang, atau null. */
  function target() {
    const p = mine();
    if (!p || !q.playing) return null;
    if (picking()) return { ...MIRRORS[mirror], remote: things()[mirror].remote };
    return things().filter((t) => t.then && t.label && from(p, t) < USE_RANGE && route(q, q.role, p, p.zone, t.to ?? t))
      .sort((a, b) => from(p, a) - from(p, b))[0] ?? null;
  }
  function use() {
    const p = mine();
    if (!p || !q.playing || after) return;
    const t = target();
    if (t?.remote) t.remote();
    else if (t) {
      stick.at = performance.now();
      go(t.to ?? t, t.then);
    } else if (q.chapter === 3 && q.stage === 1 && keyAt(p) >= 0) {
      report(p, performance.now());
      act('key', keyAt(p))();
    } else if (inBox() && ['hop', 'pet'].includes(story().moves(q)[0]?.[0])) move(...story().moves(q)[0].filter((_, i) => i !== 1));
  }
  /** Arah jalan, masing-masing -1 sampai 1. */
  function steer(x, y) {
    Object.assign(stick, { x, y });
  }
  /** Satu ketukan arah: hanya untuk memilih cermin. */
  function nudge(way) {
    if (!q || !mine() || !picking()) return;
    const [col, row] = [mirror % 3, Math.floor(mirror / 3)];
    const step = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[way];
    mirror = Math.max(0, Math.min(1, row + step[1])) * 3 + Math.max(0, Math.min(2, col + step[0]));
  }

  /** Tombol tindakan di bab 4 dan 5. */
  function move(what, i) {
    const p = mine();
    if (!p || !q.playing || !inBox()) return;
    const mate = actors[other()];
    const run = () => {
      report(p, performance.now()); // sambil berjalan pun, yang dinilai server harus posisi yang terlihat
      emit('quest_act', { what, i, dir: p.dir }, (res) => { if (!res.ok) note(res.message); });
    };
    if (what === 'lift' && p.zone === mate.zone && Math.hypot(p.x - mate.x, p.y - mate.y) > 90) {
      stick.at = performance.now(); // stick yang masih didorong tidak membatalkannya
      go({ x: mate.x, y: mate.y }, run);
    } else run();
  }

  let arriveAt = 0;
  function updateBox(dt, now) {
    const { box, big, role } = q;
    const small = smallOf(q);
    if (box.carry && actors[small]) {
      const { x, y, zone, dir } = actors[big];
      Object.assign(actors[small], { x, y, tx: x, ty: y, zone, dir, moving: false });
      if (role === small) {
        path = [];
        sent = { x, y, at: now };
      }
    }
    for (const [r, a] of Object.entries(actors)) {
      const size = q.chapter === 4 ? 0.75 : q.stage >= 4 ? 0.95 : r === big ? 1.2 : 0.55;
      a.size = a.size === undefined ? size : a.size + (size - a.size) * Math.min(1, dt * 5);
      const key = q.chapter === 3 && q.stage === 1 ? keyAt(a) : -1;
      if (key >= 0 && key !== a.key && a.moving) {
        marks.keys[key] = now;
        sound('step', key, r !== big);
      }
      a.key = key;
    }
    if (box.trip && role === small && box.trip.elapsed + now - at >= BOX.tripMs && now - arriveAt > 700) {
      arriveAt = now;
      act('arrive')();
    }
  }

  /** Satu langkah: 'ok', 'gap' (tidak ada lantai), atau 'tight' (benangnya mentok). */
  function tread(p, next) {
    const zone = stepZone(q, q.role, p.zone, next);
    if (!zone) return 'gap';
    if (q.chapter === 4) { // terikat benang: teman ikut terseret, atau benangnya mentok
      const mate = actors[other()];
      const pulled = yarnTug({ stage: q.stage, box: q.box, pos: { [q.role]: p, [other()]: { x: mate.tx, y: mate.ty } } }, q.role, next);
      if (pulled === false) return 'tight';
      if (pulled) Object.assign(mate, { tx: pulled.x, ty: pulled.y });
    }
    const [dx, dy] = [next.x - p.x, next.y - p.y];
    if (Math.hypot(dx, dy) > 0.5) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    Object.assign(p, next, { zone });
    return 'ok';
  }
  const TIGHT = 'Benangnya mentok! Coba mendekat ke temanmu.';

  /** Jalan dengan stick atau keyboard. Hasil: true kalau sedang dikemudikan. */
  function drive(p, dt, now) {
    const { x, y } = stick;
    if (!(x || y) || picking()) return false;
    if (after && now - stick.at < 1500) return false; // sedang berjalan ke benda yang dipilih tombol
    if (inBox() && q.box.carry && q.role !== q.big) return false;
    path = [];
    after = null;
    if (q.chapter === 3 && q.stage === 1 && p.zone !== 'b0') { // dari rak kecil hanya bisa turun
      if (y > 0.5 && now - stick.down > 700) {
        stick.down = now;
        act('down')();
      }
      return false;
    }
    const step = SPEED * dt;
    const [dx, dy] = [x * step, y * step];
    // Kalau mentok, geser menyusuri tepinya
    const tries = [[dx, dy], [dx, 0], [0, dy]].filter(([a, b], i) => !i || Math.abs(a || b) > step * 0.2);
    let result = 'gap';
    for (const [a, b] of tries) {
      result = tread(p, { x: p.x + a, y: p.y + b });
      if (result === 'ok') break;
      if (result === 'tight' && now - stick.told > 3000) {
        stick.told = now;
        note(TIGHT);
        rumble(0.4, 160);
      }
    }
    // Jembatan dan tali sempit: bantu meluruskan kalau jalannya ada di dekat situ
    if (Math.abs(y) > 0.5 && !stepZone(q, q.role, p.zone, { x: p.x, y: p.y + dy })) {
      const gate = openZones(q, q.role).map((name) => Z[name]).map((z) => Math.max(z.x + 6, Math.min(z.x + z.w - 6, p.x)))
        .filter((gx) => Math.abs(gx - p.x) < 75 && stepZone(q, q.role, p.zone, { x: gx, y: p.y + dy }))
        .sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
      if (gate !== undefined) result = tread(p, { x: p.x + Math.max(-step, Math.min(step, gate - p.x)), y: p.y });
    }
    p.moving = p.moving || result === 'ok';
    return true;
  }

  function update(dt, now) {
    if (inBox()) updateBox(dt, now);
    const p = mine();
    if (p && q.playing) {
      let left = SPEED * dt;
      p.moving = path.length > 0 || now - (p.tugAt ?? -9999) < 180;
      const driving = drive(p, dt, now);
      while (path.length && left > 0) {
        const [t] = path;
        const [dx, dy] = [t.x - p.x, t.y - p.y];
        const d = Math.hypot(dx, dy);
        const k = d <= left ? 1 : left / d;
        const next = { x: p.x + dx * k, y: p.y + dy * k };
        const result = tread(p, next);
        if (result !== 'ok') {
          path = [];
          after = null;
          if (result === 'tight') note(TIGHT);
          else if (!inBox()) note('Jembatannya padam. Minta temanmu menyalakannya lagi.'); // keburu padam
          break;
        }
        left -= d;
        if (k === 1) path.shift();
      }
      const arrived = !path.length && !driving;
      if (arrived || now - sent.at >= SEND_EVERY) report(p, now);
      if (arrived && after) {
        const then = after;
        after = null;
        p.dir = 'up';
        then();
      }
    }
    const b = actors[other()];
    if (b) {
      const d = Math.hypot(b.tx - b.x, b.ty - b.y);
      b.moving = d > 2;
      if (b.moving) {
        const [dx, dy] = [b.tx - b.x, b.ty - b.y];
        b.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        const k = d > 200 ? 1 : Math.min(1, (Math.max(SPEED, d * 5) * dt) / d);
        b.x += dx * k;
        b.y += dy * k;
      }
    }
    for (const a of Object.values(actors)) {
      a.stride += ((a.moving ? 1 : 0) - a.stride) * Math.min(1, dt * 12);
      if (a.moving) a.walk += dt * 11;
    }
    q.turns.forEach((n, i) => { angles[i] += (n - angles[i]) * Math.min(1, dt * 9); });
    const goal = q.done ? 1 : q.chapter ? q.stage * 0.22 : (q.raised ? 0.3 : 0) + (q.bridge ? 0.35 : 0);
    life += (goal - life) * Math.min(1, dt * 1.5);
    if (!calm.matches) spin += dt * (0.05 + life * 0.75);
    [q.solid[0], q.solid[1], q.bridge].forEach((on, i) => { fades[i] += ((on ? 1 : 0) - fades[i]) * Math.min(1, dt * 7); });
    sparks = sparks.filter((s) => (s.life -= dt) > 0);
    for (const s of sparks) {
      s.vy += 330 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  function drawWorld(c, now) {
    if (inBox()) {
      story().draw(c, {
        pose: (role) => boxPose(role, now),
        q, actors, now, t: now / 1000, marks, rect, disc, glow, ledge, tag, w: QUEST.w, h: QUEST.h,
        hero: (role, pose) => drawHero(c, role, now / 1000, { ...boxPose(role, now), ...pose }),
      });
      if (now - marks.curtain > 1100) drawTags(c);
      drawCurtain(c, story().acts[q.stage], (now - marks.curtain) / 1600, QUEST.w, QUEST.h);
    } else drawClock(c, now);
    for (const s of sparks) {
      c.globalAlpha = Math.min(1, s.life);
      disc(c, s.x, s.y, 5, 5, s.color);
    }
    c.globalAlpha = 1;
  }
  /** Ukuran, gendongan, dan lompatan di bab 4. */
  function boxPose(role, now) {
    const a = actors[role];
    const pose = { scale: a.size ?? 1, lift: 0, spin: 0 };
    if (q.box.carry && role !== q.big) Object.assign(pose, { lift: 96, noLabel: true });
    if (a.hop) {
      const { from, to, via, high, spin, at: start, ms } = a.hop;
      const k = (now - start) / ms;
      if (k >= 1) a.hop = null;
      else {
        // `via`: mendarat dulu di sana, lalu memantul ke tujuan
        const [p1, p2, f] = !via ? [from, to, k] : k < 0.6 ? [from, via, k / 0.6] : [via, to, (k - 0.6) / 0.4];
        const rise = Math.sin(f * Math.PI) * high * (via && k >= 0.6 ? 0.5 : 1);
        Object.assign(pose, { x: p1.x + (p2.x - p1.x) * f, y: p1.y + (p2.y - p1.y) * f, lift: rise, spin: calm.matches ? 0 : spin * k * TAU });
      }
    }
    const step = marks.dance ? (now - marks.dance.at) / 1700 : 1;
    if (q.chapter === 3 && q.stage >= 4 && step < 1) {
      const pick = marks.dance.picks[role];
      if (pick === 0) pose.dir = ['down', 'left', 'up', 'right'][Math.floor(step * 12) % 4];
      else if (pick === 1) pose.lift = Math.abs(Math.sin(step * 3 * Math.PI)) * 60;
      else if (pick === 2) pose.spin = Math.sin(step * 6 * Math.PI) * 0.3;
      else pose.x = a.x + (400 + (role === 'terang' ? -26 : 26) - a.x) * Math.sin(step * Math.PI);
    }
    if (q.chapter === 3 && q.stage === 0 && role === q.big && now - marks.laugh < 900) pose.spin = Math.sin(now / 50) * 0.08;
    return pose;
  }

  function drawClock(c, now) {
    const t = now / 1000;
    const g = c.createLinearGradient(0, 0, 0, QUEST.h);
    g.addColorStop(0, '#3b2a45');
    g.addColorStop(1, '#17101f');
    c.fillStyle = g;
    c.fillRect(0, 0, QUEST.w, QUEST.h);
    // Mesin jam di latar: makin hidup, makin terang dan makin cepat
    const tone = (a) => `rgba(${Math.round(120 + life * 90)},${Math.round(85 + life * 65)},${Math.round(80 + life * 10)},${a})`;
    gear(c, 610, 420, 190, 22, spin, tone(0.34), '#2a1d33');
    gear(c, 330, 345, 112, 14, -spin * 1.7 + 0.1, tone(0.26), '#2a1d33');
    gear(c, 70, 560, 150, 18, spin * 1.25, tone(0.3), '#231830');
    gear(c, 480, 610, 84, 11, -spin * 2.2, tone(0.24), '#21172c');
    gear(c, 760, 60, 130, 16, -spin * 1.4, tone(0.24), '#33243d');
    glow(c, 400, 60, 330, '255,200,120', 0.1 + life * 0.3);

    if (!q.chapter) ledge(c, Z.island);
    ledge(c, Z.top);
    // Pintu berbentuk muka jam
    const { door } = QUEST;
    disc(c, door.x, door.y - 42, 66, 66, '#5a3a2a');
    disc(c, door.x, door.y - 42, 56, 56, q.done ? '#ffe7a8' : '#f3dfbd');
    if (q.done) glow(c, door.x, door.y - 42, 150, '255,225,150', 0.7);
    c.strokeStyle = '#4a2d24';
    c.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      c.lineWidth = i % 3 ? 2 : 4;
      c.beginPath();
      c.moveTo(door.x + Math.cos(a) * 45, door.y - 42 + Math.sin(a) * 45);
      c.lineTo(door.x + Math.cos(a) * 51, door.y - 42 + Math.sin(a) * 51);
      c.stroke();
    }
    const tick = q.done ? Math.floor(t) * (TAU / 60) : 0;
    for (const [a, len, w] of [[(11 + 11 / 60) * (TAU / 12), 25, 6], [(11 / 60) * TAU + tick, 38, 4]]) {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(door.x, door.y - 42);
      c.lineTo(door.x + Math.sin(a) * len, door.y - 42 - Math.cos(a) * len);
      c.stroke();
    }
    ledge(c, Z.start);

    // Jembatan besi turun dari atas
    if (fades[2] > 0.01) {
      const z = Z.bridge;
      const h = (z.h + 16) * fades[2];
      rect(c, z.x - 6, z.y - 8, 8, h, 3, '#5d4a52');
      rect(c, z.x + z.w - 2, z.y - 8, 8, h, 3, '#5d4a52');
      for (let y = 0; y < h - 10; y += 24) rect(c, z.x, z.y - 6 + y, z.w, 18, 4, y % 48 ? '#9a7f63' : '#ab8f70');
    }
    [Z.light0, Z.light1].forEach((z, i) => {
      if (fades[i] < 0.01) return;
      c.save();
      c.globalAlpha = fades[i];
      glow(c, z.x + z.w / 2, z.y + z.h / 2, 120, '255,220,130', 0.4);
      for (let y = z.y - 8; y < z.y + z.h; y += 24) {
        rect(c, z.x + Math.sin(t * 2 + y) * 2, y, z.w, 18, 7, 'rgba(255,231,160,.85)');
        rect(c, z.x + 6 + Math.sin(t * 2 + y) * 2, y + 3, z.w - 12, 5, 3, 'rgba(255,255,255,.7)');
      }
      c.restore();
    });

    if (q.chapter) drawMachine(c, now, t);
    else drawFirst(c, now, t);
    // Pelat di depan pintu
    if (q.bridge) {
      QUEST.plates.forEach((p, i) => {
        const on = q.done || ['terang', 'gema'].some((r) => actors[r] && onPlate(actors[r]) === i);
        if (on) glow(c, p.x, p.y, 70, '255,215,120', 0.5);
        disc(c, p.x, p.y + 4, 33, 15, '#4a2d24');
        disc(c, p.x, p.y + (on ? 3 : 0), 33, 15, on ? '#ffd98a' : '#b98d5b');
      });
    }

    for (const role of ['terang', 'gema'].sort((a, b) => actors[a].y - actors[b].y)) drawHero(c, role, t);

    // Simbol di udara: hanya terkirim ke Si Gema
    (q.signs ?? []).forEach((sign, i) => {
      if (!sign || q.bridge) return;
      const z = i ? Z.light1 : Z.light0;
      const y = z.y + z.h / 2 + Math.sin(t * 1.6 + i) * 6;
      glow(c, z.x + z.w / 2, y, 62, '127,208,212', 0.6);
      drawGlyph(c, sign, z.x + z.w / 2, y, 25, '#c9f6f4');
    });

    drawTags(c);
  }
  function drawTags(c) {
    if (q.playing) {
      const p = mine();
      const chosen = keysOf && target();
      for (const thing of things()) {
        const now = chosen && !thing.remote && thing.x === chosen.x && thing.y === chosen.y;
        const close = p && inReach(p, thing.to ?? thing);
        const below = thing.y > QUEST.h / 2 && thing.then === null;
        if (!thing.label) continue;
        tag(c, now ? `${keysOf.use}  ${thing.label}` : thing.label, thing.x, below ? thing.y + 22 + textSize : thing.y - 62 - textSize, now || (close && !chosen));
      }
      if (chosen?.remote) {
        c.strokeStyle = '#ffc877';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(chosen.x, chosen.y, 46, 0, TAU);
        c.stroke();
        tag(c, `${keysOf.use}  Putar`, chosen.x, chosen.y + 46 + textSize, true);
      }
      if (keysOf && !q.done) tag(c, keysOf.help(picking()), QUEST.w / 2, QUEST.h - 6 - textSize * 0.8, false);
    }
  }

  /** Benda-benda bab 1. */
  function drawFirst(c, now, t) {
    // Tempat lentera
    QUEST.stands.forEach((s, i) => {
      if (i && !q.raised) return;
      const lit = q.lit[i];
      if (lit) glow(c, s.x, s.y, 95, '255,215,120', 0.55);
      disc(c, s.x, s.y + 5, 31, 14, '#4a2d24');
      disc(c, s.x, s.y, 31, 14, lit ? '#ffd98a' : '#c99b62');
      disc(c, s.x, s.y, 22, 9, lit ? '#fff3c8' : '#8a5f3c');
    });
    // Lonceng di pulau
    QUEST.bells.forEach((b, i) => {
      const w = wobble?.i === i ? (now - wobble.at) / 900 : 1;
      const swing = w < 1 ? Math.sin(w * 26) * (1 - w) * 0.5 : 0;
      const secret = q.bell === i && !q.raised; // hanya terkirim ke Si Terang
      if (secret) glow(c, b.x, b.y - 24, 85, '255,240,160', 0.85 + Math.sin(t * 3) * 0.15);
      rect(c, b.x - 24, b.y - 56, 6, 58, 3, '#4a2d24');
      rect(c, b.x + 18, b.y - 56, 6, 58, 3, '#4a2d24');
      rect(c, b.x - 27, b.y - 60, 54, 8, 4, '#5f3c2b');
      c.save();
      c.translate(b.x, b.y - 53);
      c.rotate(swing);
      c.fillStyle = ['#c8697a', '#5f9fa8', '#d9a441'][i];
      c.beginPath();
      c.moveTo(-6, 3);
      c.quadraticCurveTo(-13, 14, -16, 32);
      c.lineTo(16, 32);
      c.quadraticCurveTo(13, 14, 6, 3);
      c.fill();
      disc(c, 0, 35, 4.5, 4.5, '#3b2a30');
      c.restore();
      if (secret) drawGlyph(c, 'bintang', b.x, b.y - 82 + Math.sin(t * 3) * 4, 19, '#fff0a8');
      if (w < 1) {
        c.strokeStyle = wobble.good ? `rgba(255,220,130,${1 - w})` : `rgba(200,180,220,${1 - w})`;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(b.x, b.y - 32, 24 + w * 60, 0, TAU);
        c.stroke();
      }
    });
    // Tuas
    for (const role of ['terang', 'gema']) {
      const w = QUEST.winches[role];
      const on = q.bridge || q.ready[role];
      disc(c, w.x, w.y + 6, 25, 10, 'rgba(30,18,28,.5)');
      rect(c, w.x - 17, w.y - 22, 34, 28, 6, '#6b5560');
      c.strokeStyle = '#d9b98a';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(w.x, w.y - 12);
      c.lineTo(w.x + (on ? 19 : -19), w.y - 44);
      c.stroke();
      disc(c, w.x + (on ? 19 : -19), w.y - 46, 8, 8, on ? '#7fc98a' : '#d1493f');
    }
  }

  /** Engkol dengan pegangan yang ikut berputar. */
  function crank(c, x, y, angle, color = '#d9b98a') {
    disc(c, x, y + 6, 25, 10, 'rgba(30,18,28,.5)');
    rect(c, x - 15, y - 24, 30, 30, 6, '#6b5560');
    disc(c, x, y - 28, 17, 17, '#4a3440');
    disc(c, x, y - 28, 12, 12, color);
    const [hx, hy] = [x + Math.cos(angle) * 20, y - 28 + Math.sin(angle) * 20];
    c.strokeStyle = color;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y - 28);
    c.lineTo(hx, hy);
    c.stroke();
    disc(c, hx, hy, 6, 6, '#d1493f');
  }
  /** Tempat berdiri yang menyala saat diinjak. */
  function post(c, { x, y }, lit) {
    if (lit) glow(c, x, y, 95, '255,215,120', 0.55);
    disc(c, x, y + 5, 31, 14, '#4a2d24');
    disc(c, x, y, 31, 14, lit ? '#ffd98a' : '#c99b62');
    disc(c, x, y, 22, 9, lit ? '#fff3c8' : '#8a5f3c');
  }

  /** Mesin di tengah pada bab 2 dan 3. Yang baru selesai dipamerkan dulu sebelum tahap berikutnya. */
  function drawMachine(c, now, t) {
    const won = showing() ? q.won : null;
    const stage = won ? won.stage : q.stage;
    if (stage >= STAGES) return;
    const turner = q.role === turnerOf(stage);
    if (won) glow(c, 330, 487, 330, '255,225,150', 0.4 * (1 - (now - wonAt) / 1900) + 0.1);
    if (q.chapter === 1) drawWheels(c, t, won, stage, turner);
    else if (stage === 1) drawPendulum(c, t, won);
    else drawMirrors(c, now, t, won, stage, turner);
  }

  function drawWheels(c, t, won, stage, turner) {
    const seer = seerOf(stage);
    postsOf(seer).forEach((p, i) => post(c, p, !won && q.spot === i));
    postsOf(turnerOf(stage)).forEach((p, i) => crank(c, p.x, p.y, (angles[i] * TAU) / 4));
    QUEST.wheels.forEach(({ x, y }, i) => {
      const face = won ? GLYPHS[won.wheels[i]] : GLYPHS[q.faces?.[i]];
      if (face) glow(c, x, y, 125, '255,220,130', 0.55);
      gear(c, x, y, 75, 12, (angles[i] * TAU) / 4, face ? '#d9a95f' : '#9a7450', '#5a3f35');
      disc(c, x, y, 45, 45, '#4a2d24');
      disc(c, x, y, 39, 39, face ? '#fff0c4' : '#6d5148');
      if (face) drawGlyph(c, face, x, y, 25, '#8a4f2c');
      else {
        c.fillStyle = 'rgba(255,243,226,.4)';
        c.font = `700 34px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('?', x, y + 2);
      }
      tag(c, `${i + 1}`, x, y + 92, false);
      if (!won && turner) { // simbol tujuan, hanya terkirim ke yang memutar
        const top = y - 108 + Math.sin(t * 1.6 + i) * 4;
        glow(c, x, top, 48, '127,208,212', 0.6);
        drawGlyph(c, GLYPHS[q.target[i]], x, top, 21, '#c9f6f4');
      }
    });
  }

  function drawPendulum(c, t, won) {
    const [x, y, len] = [330, 345, 230];
    QUEST.dials.forEach((p, i) => crank(c, p.x, p.y, ((q.swing?.[i] ?? 0) * TAU) / 3 - 0.6));
    // Gong
    const { gong } = QUEST;
    const w = wobble ? (t * 1000 - wobble.at) / 900 : 1;
    rect(c, gong.x - 32, gong.y - 62, 6, 66, 3, '#4a2d24');
    rect(c, gong.x + 26, gong.y - 62, 6, 66, 3, '#4a2d24');
    rect(c, gong.x - 35, gong.y - 66, 70, 8, 4, '#5f3c2b');
    const shake = w < 1 ? Math.sin(w * 40) * (1 - w) * 4 : 0;
    disc(c, gong.x + shake, gong.y - 30, 23, 23, '#a8742c');
    disc(c, gong.x + shake, gong.y - 30, 17, 17, '#e0b04e');
    disc(c, gong.x + shake, gong.y - 30, 6, 6, '#f7d98a');
    // Garis ukur, sama di dua layar, supaya lebarnya bisa diceritakan
    c.lineCap = 'round';
    for (let i = -5; i <= 5; i++) {
      const a = (i * 10 * Math.PI) / 180;
      c.strokeStyle = i ? 'rgba(255,243,226,.5)' : '#ffc877';
      c.lineWidth = i ? 3 : 5;
      c.beginPath();
      c.moveTo(x + Math.sin(a) * (len + 36), y + Math.cos(a) * (len + 36));
      c.lineTo(x + Math.sin(a) * (len + 50), y + Math.cos(a) * (len + 50));
      c.stroke();
    }
    const swing = won?.swing ?? q.swing ?? q.shadow;
    if (!swing) return;
    const ghost = !won && Boolean(q.shadow); // bayangan tujuan, hanya terkirim ke Si Gema
    const a = ((QUEST.widths[swing[1]] * Math.PI) / 180) * Math.sin((t * TAU) / QUEST.tempos[swing[0]]);
    const [bx, by] = [x + Math.sin(a) * len, y + Math.cos(a) * len];
    glow(c, bx, by, 80, ghost ? '127,208,212' : '255,215,120', 0.55);
    c.strokeStyle = ghost ? 'rgba(160,230,232,.75)' : '#d9b98a';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(bx, by);
    c.stroke();
    disc(c, x, y, 13, 13, '#6b5560');
    disc(c, bx, by, 29, 29, ghost ? 'rgba(127,208,212,.75)' : '#a8742c');
    disc(c, bx, by, 21, 21, ghost ? 'rgba(201,246,244,.8)' : '#f0c465');
  }

  function drawMirrors(c, now, t, won, stage, turner) {
    const seer = seerOf(stage);
    const mirrors = won?.mirrors ?? q.mirrors;
    const crystal = won?.crystal ?? q.crystal;
    post(c, QUEST.sources[seer], !won && q.spot === 0);
    const beam = mirrors && traceBeam(mirrors, stage);
    for (const [name, { x, y }] of Object.entries(EXITS)) {
      if (name === entryOf(stage)) continue;
      const right = name === crystal;
      const hit = beam?.exit === name;
      if (right) glow(c, x, y, 62, '127,208,212', 0.75 + Math.sin(t * 3) * 0.15);
      if (hit) glow(c, x, y, 62, '255,225,140', 0.9);
      c.fillStyle = hit ? '#ffe7a8' : right ? '#c9f6f4' : '#7d6a8c';
      const r = right || hit ? 21 : 15;
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r * 0.7, y);
      c.lineTo(x, y + r);
      c.lineTo(x - r * 0.7, y);
      c.fill();
    }
    MIRRORS.forEach(({ x, y }, i) => {
      const press = Math.max(0, 1 - (now - taps[i]) / 350);
      disc(c, x, y, 38 + press * 5, 38 + press * 5, turner && !won ? '#c99b62' : '#6b5560');
      disc(c, x, y, 32, 32, '#33243d');
      if (!mirrors) disc(c, x, y, 20, 20, '#4b3857');
    });
    if (beam) {
      const color = seer === 'terang' ? '255,226,140' : '140,225,230';
      c.lineCap = c.lineJoin = 'round';
      for (const [w, alpha] of [[20, 0.18], [11, 0.4], [4, 1]]) {
        c.strokeStyle = `rgba(${color},${alpha})`;
        c.lineWidth = w;
        c.beginPath();
        for (const p of beam.points) c.lineTo(p.x, p.y);
        c.stroke();
      }
    }
    MIRRORS.forEach(({ x, y }, i) => {
      if (mirrors) { // arahnya hanya terkirim ke yang berdiri di sumber cahaya
        const s = mirrors[i] ? -1 : 1;
        c.lineCap = 'round';
        for (const [w, color] of [[12, '#4a3440'], [7, '#e6f3f5']]) {
          c.strokeStyle = color;
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(x - 21, y - 21 * s);
          c.lineTo(x + 21, y + 21 * s);
          c.stroke();
        }
      }
      tag(c, `${i + 1}`, x + 38, y - 34, turner && !won);
    });
  }

  function drawHero(c, role, t, { x, y, scale = 0.82, lift = 0, spin = 0, noLabel = false, dir } = {}) {
    const a = { ...actors[role] };
    a.x = x ?? a.x;
    a.y = y ?? a.y;
    a.dir = dir ?? a.dir;
    const look = q.slots[role] && lookOf(q.slots[role].id);
    if (!look) return;
    if (role === 'terang') glow(c, a.x, a.y - 30, 115, '255,205,120', 0.4);
    c.save();
    if (lift) disc(c, a.x, a.y, 22 * scale, 9 * scale, 'rgba(20,10,20,.3)');
    c.translate(a.x, a.y - lift);
    if (spin) {
      c.translate(0, -40 * scale);
      c.rotate(spin);
      c.translate(0, 40 * scale);
    }
    c.scale(scale, scale);
    drawAvatar(c, {
      ...look, id: undefined, dir: a.dir, walk: a.walk, stride: a.stride, moving: a.moving, arms: a.arms,
      seat: null, item: null, channel: null, vrMove: null, petting: false, itemMoving: false, emote: null,
    }, t);
    // Bawaan peran, melayang di samping
    c.translate(31, -44 + Math.sin(t * 2.2) * 3);
    if (role === 'terang') {
      glow(c, 0, 0, 34, '255,220,130', 0.9);
      rect(c, -8, -10, 16, 20, 4, '#ffe49a');
      rect(c, -10, -14, 20, 5, 2, '#4a3440');
      rect(c, -10, 9, 20, 5, 2, '#4a3440');
      if (q.glyph) drawGlyph(c, q.glyph, 0, 0, 6, '#8a4f2c');
    } else {
      c.strokeStyle = '#bfe3e6';
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-6, -15);
      c.lineTo(-6, -3);
      c.arc(0, -3, 6, Math.PI, 0, true);
      c.lineTo(6, -15);
      c.moveTo(0, 3);
      c.lineTo(0, 15);
      c.stroke();
    }
    c.restore();
    if (noLabel) return;
    const label = role === q.role ? 'Kamu' : look.name;
    const size = textSize * 0.9;
    c.font = `700 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(label).width + 14;
    rect(c, a.x - w / 2, a.y + 7, w, size * 1.4, 7, 'rgba(26,18,32,.82)');
    c.fillStyle = '#fff3e2';
    c.fillText(label, a.x, a.y + 7 + size * 0.72);
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const width = canvas.clientWidth;
    if (!q?.role || !width) return;
    const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / QUEST.w;
    const [w, h] = [Math.round(QUEST.w * scale), Math.round(QUEST.h * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    textSize = Math.max(17, (11 * QUEST.w) / width);
    update(dt, now);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawWorld(ctx, now);
  }

  return {
    load, partnerMoved, rang, celebrate, fx, move, tugged, steer, nudge, use,
    /** Tombol yang ditulis di layar: { use, help(memilihCermin) }, atau null untuk sentuh dan mouse. */
    set keys(names) { keysOf = names; },
    get moves() { return inBox() && q.playing ? story().moves(q) : []; },
    start() {
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(draw);
    },
    stop: () => cancelAnimationFrame(frame),
    get state() { return q; },
    /** Lama di langkah ini, dalam ms. */
    get stuckFor() { return q ? q.stepFor + performance.now() - at : 0; },
    get onStand() { return mine() ? standOf(mine()) : -1; },
  };
}
export { GLYPHS };
