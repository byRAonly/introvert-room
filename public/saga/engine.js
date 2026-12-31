// "Rumah Pukul 11.11": peta 3D dan aturan episode. Satuan meter; y ke atas, z ke arah kamera (selatan).
import { KINDS } from './kinds.js';

export const BODY = 0.3;
export const DOOR = 1.8; // lebar pintu
export const REACH = 1.6; // dari tempat berdiri di depan benda
export const STEP = 0.55; // naik setinggi ini masih bisa dilangkahi
const CELL = 0.35; // kisi pencari jalan
export const FACE = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // rot 0-3: selatan, timur, utara, barat
const SIDE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** Ukuran benda di lantai [lebar, dalam]; tanpa ukuran = bisa dilewati. */
export const FOOT = {
  meja: [2.2, 1], mejaKecil: [1, 1], rak: [2, 0.6], lemari: [1.6, 0.7], peti: [1, 0.8], tong: [0.8, 0.8], kursi: [0.6, 0.6], sofa: [2.2, 0.9],
  mesin: [2.4, 1.4], ketel: [1.8, 1.8], jamBesar: [1.2, 0.8], rodaDiri: [2.4, 0.5], pot: [0.7, 0.7], potBesar: [1.3, 1.3], pohon: [0.8, 0.8],
  air: [3, 3], bangku: [1.8, 0.6], patung: [0.9, 0.9], piano: [2, 1], tempatTidur: [2, 2.8], koper: [1, 0.6], kardus: [1.1, 0.9], pilar: [0.7, 0.7],
  lonceng: [1.6, 1.6], bukuTumpuk: [0.7, 0.7], globe: [0.8, 0.8], teropong: [0.8, 0.8], manekin: [0.6, 0.6], kereta: [1.6, 0.9], perapian: [2, 0.7], biola: [0.6, 0.6],
};
const STATION = { dial: 0.7, clock: 0.7, gauge: 0.7, pipes: 0.6, seq: 0.7, order: 0.7, scale: 0.7, fuse: 0.5, grid: 0.6, shadow: 0.9, wave: 0.7, lever: 0.5, choice: 0.8, pair: 0.5 };
export const stationWidth = (m) => {
  const n = KINDS[m.t].parts(m.o);
  if (['pipes', 'grid'].includes(m.t)) return m.o.cols * 0.42 + 0.5;
  return { shadow: 1.6, wave: 1.7, clock: 1.8, lever: 0.7, pair: 0.7 }[m.t] ?? Math.max(1.4, n * 0.46 + 0.4);
};

const turned = ([w, d], rot) => (rot % 2 ? [d, w] : [w, d]);
const inside = (r, x, z, grow = 0) => Math.abs(x - r.x) <= r.w / 2 + grow && Math.abs(z - r.z) <= r.d / 2 + grow;

/** Menyusun ruangan-ruangan menurut pintunya, lalu memberi semua benda letak di dunia. */
export function compile(ep) {
  const rooms = Object.entries(ep.rooms).map(([id, r]) => ({ h: 4.2, y: 0, plats: [], props: [], has: [], ...r, id }));
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  Object.assign(rooms[0], { x: 0, z: 0 });
  const doors = ep.doors.map((d) => ({ at: 0, bt: 0, needs: [], ...d, id: d.id ?? `${d.a}-${d.b}` }));
  for (let left = doors.length; left--;) {
    for (const d of doors) {
      const [a, b] = [byId[d.a], byId[d.b]];
      if (!a || !b) throw Error(`Pintu ${d.id}: ruangan tidak ada`);
      const [sx, sz] = SIDE[d.side];
      const [gx, gz] = [sx * (a.w + b.w) / 2 + (sz ? d.at - d.bt : 0), sz * (a.d + b.d) / 2 + (sx ? d.at - d.bt : 0)];
      if (a.x !== undefined && b.x === undefined) Object.assign(b, { x: a.x + gx, z: a.z + gz });
      else if (b.x !== undefined && a.x === undefined) Object.assign(a, { x: b.x - gx, z: b.z - gz });
    }
  }
  for (const d of doors) {
    const a = byId[d.a];
    const [sx, sz] = SIDE[d.side];
    Object.assign(d, { x: a.x + sx * a.w / 2 + (sz ? d.at : 0), z: a.z + sz * a.d / 2 + (sx ? d.at : 0), along: sx ? 'x' : 'z' });
    // Lorong pintu menembus dinding di antara dua ruangan
    d.pass = sx ? { x: d.x, z: d.z, w: 2 * BODY + 0.8, d: DOOR - 2 * BODY } : { x: d.x, z: d.z, w: DOOR - 2 * BODY, d: 2 * BODY + 0.8 };
  }
  const E = { ...ep, rooms, room: byId, doors, machines: [], clues: [], things: {}, scenes: ep.scenes ?? [] };
  for (const r of rooms) {
    r.solids = [];
    // Lift naik begitu diinjak, lalu turun lagi setelah ditinggal
    r.plats = r.plats.map((p, k) => ({ ...p, x: r.x + p.x, z: r.z + p.z, ...(p.lift ? { id: `lift:${r.id}${k}`, lift: { ...p.lift, on: [...p.lift.on, `on:lift:${r.id}${k}`] } } : {}) }));
    const place = (x, z) => ({ x: r.x + x, z: r.z + z });
    const base = (x, z) => heightOf(r, {}, x, z);
    r.props = r.props.map(([name, x, z, rot = 0, extra]) => {
      const p = { name, ...place(x, z), rot, extra };
      p.y = base(p.x, p.z);
      if (FOOT[name]) { const [w, d] = turned(FOOT[name], rot); r.solids.push({ x: p.x, z: p.z, w, d }); }
      return p;
    });
    r.things = r.has.map((h, k) => {
      const t = { rot: 0, needs: [], o: {}, ...h, room: r.id, ...place(h.x ?? 0, h.z ?? 0) };
      t.id ??= `${r.id}-${t.t}${t.of ? `-${t.of}` : ''}${t.part !== undefined ? `-${t.part}` : ''}-${k}`;
      if (E.things[t.id]) throw Error(`Dua benda bernama ${t.id}`);
      t.y = base(t.x, t.z);
      const [fx, fz] = FACE[t.rot];
      if (t.zone) t.zone = { ...t.zone, x: r.x + t.zone.x, z: r.z + t.zone.z };
      if (KINDS[t.t]) {
        t.machine = true;
        if (t.o.cells) t.at = t.o.cells.map(([c, v]) => ({ x: t.zone.x - t.zone.w / 2 + (c + 0.5) * t.zone.w / t.o.cols, z: t.zone.z - t.zone.d / 2 + (v + 0.5) * t.zone.d / t.o.rows }));
        else if (t.at) t.at = t.at.map(([x, z]) => place(x, z));
        t.at?.forEach((p) => { p.y = base(p.x, p.z); });
        E.machines.push(t);
      }
      if (t.t === 'clue') E.clues.push(t);
      if (t.at) for (const p of t.at) r.solids.push({ x: p.x, z: p.z, w: 0.7, d: 0.7 });
      else if (t.machine && !t.zone) {
        const [w, d] = turned([stationWidth(t), STATION[t.t]], t.rot);
        r.solids.push({ x: t.x, z: t.z, w, d });
      } else if (t.t === 'gate') r.solids.push({ x: t.x, z: t.z, w: t.w, d: t.d, until: t.until });
      else if (t.t === 'clue' && t.look !== 'dinding') { const [w, d] = turned([1.3, 0.5], t.rot); r.solids.push({ x: t.x, z: t.z, w, d }); }
      const depth = t.machine ? (STATION[t.t] ?? 0) / 2 : t.t === 'clue' ? (t.look === 'dinding' ? 0 : 0.25) : 0;
      t.stand = t.zone || ['item', 'memory', 'look', 'plate'].includes(t.t) ? { x: t.x, z: t.z } : { x: t.x + fx * (depth + 0.75), z: t.z + fz * (depth + 0.75) };
      E.things[t.id] = t;
      return t;
    });
  }
  for (const c of E.clues) if (!E.things[c.of]?.machine) throw Error(`Petunjuk ${c.id} untuk mesin yang tidak ada: ${c.of}`);
  for (const role of ['terang', 'gema']) E.start[role] = [rooms[0].x + ep.start[role][0], rooms[0].z + ep.start[role][1]];
  return E;
}

/** Syarat: 'x' sudah terjadi, '!x' belum, 'a|b' salah satu, 'on:x' pelat x sedang diinjak. */
export const met = (st, needs) => !needs?.length || needs.every((n) => (n.includes('|') ? n.split('|').some((k) => met(st, [k])) : n[0] === '!' ? !met(st, [n.slice(1)]) : n.startsWith('on:') ? Boolean(st.on?.[n.slice(3)]) : Boolean(st.flags?.[n])));

/** Pintu yang ditahan pelat tidak menjepit orang yang sedang lewat. */
export const doorOpen = (st, d) => met(st, d.needs) || Boolean(st.on?.[`di:${d.id}`]);

function heightOf(room, st, x, z) {
  let y = room.y; // tinggi panggung ditulis dari lantai ruangannya
  for (const p of room.plats) {
    if (!inside(p, x, z, 0.02)) continue; // tepinya menempel dinding
    let h = p.y ?? 0;
    if (p.ramp) {
      const f = p.ramp[0] === 'x' ? (x - p.x) / p.w + 0.5 : (z - p.z) / p.d + 0.5;
      h = p.ramp[1] + (p.ramp[2] - p.ramp[1]) * f;
    } else if (p.lift) h = met(st, p.lift.on) ? p.lift.up : p.lift.low;
    y = Math.max(y, room.y + h);
  }
  return y;
}

const mazeCache = new WeakMap();
/** Dinding labirin sebagai kotak-kotak tipis. */
export function mazeWalls(t, s) {
  if (mazeCache.has(s.open)) return mazeCache.get(s.open);
  const { cols, rows } = t.o;
  const { x, z, w, d } = t.zone;
  const [cw, cd, x0, z0] = [w / cols, d / rows, x - w / 2, z - d / 2];
  const list = [];
  const wide = (c, r) => list.push({ x: x0 + (c + 0.5) * cw, z: z0 + r * cd, w: cw + 0.16, d: 0.16 });
  const deep = (c, r) => list.push({ x: x0 + c * cw, z: z0 + (r + 0.5) * cd, w: 0.16, d: cd + 0.16 });
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!r) wide(c, 0);
      if (!c) deep(0, r);
      if (r === rows - 1 ? c !== Math.floor(cols / 2) : !(s.open[r * cols + c] & 2)) wide(c, r + 1); // pintu masuk di selatan
      if (c === cols - 1 || !(s.open[r * cols + c] & 1)) deep(c + 1, r);
    }
  }
  mazeCache.set(s.open, list);
  return list;
}

/** Bisakah berdiri di (x, z)? Hasil: { ok, room, y }. */
export function canStand(E, st, x, z) {
  let room = E.rooms.find((r) => inside(r, x, z, -BODY));
  if (!room) {
    const door = E.doors.find((d) => inside(d.pass, x, z) && doorOpen(st, d));
    if (!door) return { ok: false };
    room = E.rooms.find((r) => inside(r, x, z)) ?? E.room[door.a];
  }
  for (const s of room.solids) if (inside(s, x, z, BODY) && !(s.until && met(st, s.until))) return { ok: false };
  for (const t of room.things) {
    if (t.t !== 'maze' || st.flags?.[t.id] || !inside(t.zone, x, z, BODY + 0.1)) continue;
    if (mazeWalls(t, st.m[t.id]).some((w) => inside(w, x, z, BODY))) return { ok: false };
  }
  return { ok: true, room, y: heightOf(room, st, x, z) };
}

/** Jalan dari satu titik ke titik lain sebagai daftar titik, atau null. */
export function route(E, st, from, to, near = 0.4, avoid = null) {
  const key = (i, j) => i * 100003 + j;
  const start = [Math.round(from.x / CELL), Math.round(from.z / CELL)];
  const goal = [to.x / CELL, to.z / CELL];
  const seen = new Map();
  const here = canStand(E, st, from.x, from.z);
  let open = [{ i: start[0], j: start[1], y: here.y ?? 0, g: 0, f: 0, back: null }];
  seen.set(key(...start), 0);
  const cache = new Map();
  const stand = (i, j) => { const k = key(i, j); if (!cache.has(k)) cache.set(k, canStand(E, st, i * CELL, j * CELL)); return cache.get(k); };
  while (open.length) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k].f < open[best].f) best = k;
    const n = open[best];
    open[best] = open.at(-1);
    open.pop();
    if (Math.hypot(n.i * CELL - to.x, n.j * CELL - to.z) <= near) {
      const path = [];
      for (let k = n; k; k = k.back) path.push({ x: k.i * CELL, z: k.j * CELL });
      return path.reverse();
    }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [i, j] = [n.i + di, n.j + dj];
      const s = stand(i, j);
      if (!s.ok || s.y - n.y > STEP || (avoid && avoid(i * CELL, j * CELL))) continue;
      if (di && dj && !(stand(n.i + di, n.j).ok && stand(n.i, n.j + dj).ok)) continue;
      const g = n.g + Math.hypot(di, dj);
      if (g >= (seen.get(key(i, j)) ?? Infinity) - 1e-6) continue;
      seen.set(key(i, j), g);
      open.push({ i, j, y: s.y, g, f: g + Math.hypot(i - goal[0], j - goal[1]), back: n });
    }
    if (seen.size > 40_000) return null;
  }
  return null;
}

/* ---------- Keadaan dan aturan ---------- */

const at = ([x, z], y = 0) => ({ x, z, y, turn: Math.PI });
export function newState(E, rnd) {
  const st = { flags: {}, on: {}, bag: [], m: {}, seen: {}, hints: {}, since: {}, pos: { terang: at(E.start.terang), gema: at(E.start.gema) }, ms: 0 };
  for (const m of E.machines) st.m[m.id] = KINDS[m.t].init(roundOf(m, 0), rnd);
  return st;
}
/** Mesin dengan beberapa babak: tiap babak menimpa sebagian aturannya. */
export const roundOf = (m, r) => (m.o.rounds ? { ...m.o, ...m.o.rounds[r] } : m.o);
export const optsOf = (m, s) => roundOf(m, s.r ?? 0);

const mates = { terang: 'gema', gema: 'terang' };
/** Titik yang harus didekati untuk memakai bagian ke-i. */
export const spotOf = (t, i = 0) => (t.at ? t.at[Math.min(i, t.at.length - 1)] : t.stand);
export function reaches(st, role, t, i = 0) {
  const p = st.pos[role];
  const s = spotOf(t, i);
  return Math.hypot(p.x - s.x, p.z - s.z) <= (t.at ? 1.9 : REACH) && Math.abs(p.y - (t.at ? s.y : t.y)) < 1.2;
}
export const allowed = (t, role) => !t.by || t.by === role;

/** Memakai benda. Hasil: string = ditolak, atau { fx, ... }. */
export function act(E, st, role, id, i, rnd) {
  const t = E.things[id];
  if (!t || st.flags[id]) return 'Tidak terjadi apa-apa.';
  if (t.sees && t.sees !== role) return 'Kamu tidak melihat apa-apa di sini.';
  if (!reaches(st, role, t, i)) return 'Dekati dulu.';
  if (!met(st, t.needs)) return t.locked ?? 'Belum bisa dipakai.';
  if (t.t === 'item') {
    st.flags[id] = 1;
    st.bag.push(id);
    return { fx: 'item', id };
  }
  if (['look', 'memory', 'clue'].includes(t.t)) {
    if (t.t === 'clue') return { fx: 'read' };
    st.flags[id] = 1;
    return { fx: t.t === 'memory' ? 'memory' : 'read', id };
  }
  if (!t.machine) return 'Tidak terjadi apa-apa.';
  if (!allowed(t, role)) return t.by === 'terang' ? 'Hanya Si Terang yang bisa memakainya.' : 'Hanya Si Gema yang bisa memakainya.';
  const s = st.m[id];
  const o = optsOf(t, s);
  if (!Number.isInteger(i) || i < 0 || i >= KINDS[t.t].parts(o)) return 'Tidak terjadi apa-apa.';
  if (t.takes) {
    const missing = t.takes.filter((k) => !st.bag.includes(k));
    if (missing.length) return t.locked ?? `Masih kurang: ${missing.map((k) => E.things[k].name).join(', ')}.`;
    st.bag = st.bag.filter((k) => !t.takes.includes(k));
  }
  const res = KINDS[t.t].act(s, i, o, role);
  if (typeof res === 'string') return res;
  return { ...res, id, part: i, ...settle(E, st, t, rnd) };
}

function settle(E, st, t, rnd) {
  const s = st.m[t.id];
  const o = optsOf(t, s);
  if (!KINDS[t.t].solved(s, o)) return {};
  const r = (s.r ?? 0) + 1;
  if (t.o.rounds && r < t.o.rounds.length) {
    st.m[t.id] = { ...KINDS[t.t].init(roundOf(t, r), rnd), r };
    return { round: r };
  }
  st.flags[t.id] = 1;
  if (t.t === 'choice') st.flags[`${t.id}:${s.vote.terang}`] = 1;
  return { solved: t.id };
}

/** Sel ubin di bawah kaki, atau null. */
export function tileAt(t, x, z) {
  if (!inside(t.zone, x, z)) return null;
  const c = Math.min(t.o.cols - 1, Math.floor((x - t.zone.x + t.zone.w / 2) / t.zone.w * t.o.cols));
  const r = Math.min(t.o.rows - 1, Math.floor((t.zone.z + t.zone.d / 2 - z) / t.zone.d * t.o.rows)); // baris 0 di selatan
  return { c, r, k: r * t.o.cols + c };
}
export const mazeGoal = (t, s) => ({ x: t.zone.x - t.zone.w / 2 + (s.goal + 0.5) * t.zone.w / t.o.cols, z: t.zone.z - t.zone.d / 2 + 0.5 * t.zone.d / t.o.rows });

/** Memindahkan pemain. Hasil: null = ditolak, atau { changed, push, events }. */
export function moved(E, st, role, x, z, turn, rnd) {
  const me = st.pos[role];
  const to = canStand(E, st, x, z);
  if (!to.ok || to.y - me.y > STEP + 0.45 || Math.hypot(x - me.x, z - me.z) > 2.5) return null;
  Object.assign(me, { x, z, y: to.y, turn, room: to.room.id });
  const events = [];
  let changed = false;
  let push = null;
  for (const t of to.room.things) {
    if (st.flags[t.id] || !met(st, t.needs)) continue;
    const s = st.m[t.id];
    if (t.t === 'path') {
      const cell = tileAt(t, x, z);
      if (!cell) continue;
      if (!s.safe.includes(cell.k)) {
        s.falls = (s.falls ?? 0) + 1;
        push = { x: t.stand.x, z: t.stand.z };
        Object.assign(me, push, { y: heightOf(to.room, st, push.x, push.z) });
        events.push({ fx: 'fall', id: t.id, role, k: cell.k });
        changed = true;
      } else if (allowed(t, role) && cell.r === t.o.rows - 1) {
        s.ok = 1;
        events.push({ fx: 'good', id: t.id, ...settle(E, st, t, rnd) });
        changed = true;
      }
    } else if (t.t === 'maze' && allowed(t, role)) {
      const g = mazeGoal(t, s);
      if (Math.hypot(g.x - x, g.z - z) < 0.6) {
        s.ok = 1;
        events.push({ fx: 'good', id: t.id, ...settle(E, st, t, rnd) });
        changed = true;
      }
    } else if (t.t === 'pair' && s.on[['terang', 'gema'].indexOf(role)] && !reaches(st, role, t, ['terang', 'gema'].indexOf(role))) {
      s.on[['terang', 'gema'].indexOf(role)] = 0;
      changed = true;
    }
  }
  return { changed: step(E, st, events) || changed, push, events };
}

/** Akibat dari keadaan sekarang: pelat, ruangan yang sudah dimasuki berdua, dan adegan cerita. */
export function step(E, st, events = []) {
  let changed = false;
  for (const role of Object.keys(st.pos)) st.pos[role].room ??= canStand(E, st, st.pos[role].x, st.pos[role].z).room?.id ?? E.rooms[0].id;
  const on = {};
  for (const r of E.rooms) {
    for (const t of r.things) {
      if (t.t !== 'plate') continue;
      if (Object.entries(st.pos).some(([role, p]) => (!t.by || t.by === role) && Math.hypot(p.x - t.x, p.z - t.z) < 0.75)) on[t.id] = 1;
    }
  }
  for (const p of Object.values(st.pos)) for (const lift of E.room[p.room].plats) if (lift.lift && inside(lift, p.x, p.z)) on[lift.id] = 1;
  for (const d of E.doors) if (Object.values(st.pos).some((p) => inside(d.pass, p.x, p.z))) on[`di:${d.id}`] = 1;
  if (Object.keys(on).join() !== Object.keys(st.on).join()) { st.on = on; changed = true; }
  const { terang, gema } = st.pos;
  for (const room of [terang.room, gema.room]) if (!st.flags[`ke:${room}`]) { st.flags[`ke:${room}`] = 1; changed = true; }
  if (terang.room === gema.room && !st.flags[`di:${terang.room}`]) { st.flags[`di:${terang.room}`] = 1; changed = true; }
  // Lift membawa siapa pun yang berdiri di atasnya
  for (const p of Object.values(st.pos)) p.y = heightOf(E.room[p.room], st, p.x, p.z);
  for (const sc of E.scenes) {
    if (st.seen[sc.id] || !met(st, sc.when)) continue;
    st.seen[sc.id] = 1;
    events.push({ scene: sc.id });
    changed = true;
  }
  for (const m of tasks(E, st)) st.since[m.id] ??= st.ms;
  return changed;
}
export const finished = (E, st) => met(st, E.finish);

/** Mesin yang sekarang bisa dikerjakan di ruangan yang sudah pernah dimasuki. */
export const tasks = (E, st) => E.machines.filter((m) => !st.flags[m.id] && st.flags[`ke:${m.room}`] && met(st, m.needs));

/** Yang boleh diketahui satu peran. */
export function viewOf(E, st, role) {
  const m = {};
  for (const t of E.machines) {
    const s = st.m[t.id];
    m[t.id] = { ...KINDS[t.t].pub(s, optsOf(t, s)), ...(s.r ? { r: s.r } : {}) };
    // Jalur aman hanya menyala di mata yang memandu
    if (t.t === 'path' && t.by !== role && met(st, t.needs) && st.flags[`ke:${t.room}`]) m[t.id].safe = s.safe;
  }
  const clues = {};
  for (const c of E.clues) {
    if (c.sees && c.sees !== role) continue;
    const t = E.things[c.of];
    if (!met(st, c.needs) || !st.flags[`ke:${c.room}`]) continue;
    clues[c.id] = KINDS[t.t].secret(st.m[c.of], optsOf(t, st.m[c.of]), c.part);
  }
  return { flags: st.flags, on: st.on, bag: st.bag, m, clues, pos: st.pos, seen: st.seen, hints: st.hints, tasks: tasks(E, st).map((t) => t.id), done: finished(E, st) };
}
