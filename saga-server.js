// Sisi server petualangan 3D "Rumah Pukul 11.11": peran, progres per episode, dan pesan ke dua pemain.
import { randomInt } from 'node:crypto';
import * as G from './public/saga/engine.js';

const LOADED = await Promise.all([1, 2, 3, 4, 5].map((n) => import(`./public/saga/ep${n}.js`)));
const EPS = LOADED.map((m) => G.compile(m.default));
const ROLES = ['terang', 'gema'];
const rnd = (n) => randomInt(n);
const mateOf = (role) => (role === 'terang' ? 'gema' : 'terang');
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Progres lama tetap bisa dibuka walau episodenya berubah di versi baru. */
function mend(E, st) {
  const fresh = G.newState(E, rnd);
  if (!isObject(st)) return fresh;
  for (const [key, value] of Object.entries(fresh)) st[key] ??= value;
  for (const m of E.machines) st.m[m.id] ??= fresh.m[m.id];
  for (const role of ROLES) {
    const p = st.pos[role];
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z) || !G.canStand(E, st, p.x, p.z).ok) st.pos[role] = fresh.pos[role];
  }
  return st;
}

export function attachSaga({ io, save, fail, hintMs, onEnd }) {
  const ready = new WeakSet(); // keadaan yang sudah diperiksa sejak server menyala
  /** Peran yang sedang dipegang; tidak ikut disimpan. */
  const live = (room) => (room.saga ??= { slots: { terang: null, gema: null }, open: new Set(), lobby: true });
  const book = (room) => (room.saved.saga ??= { ep: 0, open: 0, eps: {}, done: [] });
  const roleOf = (room, id) => ROLES.find((r) => live(room).slots[r] === id) ?? null;
  const full = (room) => ROLES.every((r) => live(room).slots[r]);
  const playing = (room) => full(room) && !live(room).lobby;

  function current(room) {
    const b = book(room);
    const E = EPS[b.ep];
    if (!ready.has(b.eps[b.ep] ?? {})) {
      b.eps[b.ep] = mend(E, b.eps[b.ep]);
      ready.add(b.eps[b.ep]);
      G.step(E, b.eps[b.ep]);
    }
    return { b, E, st: b.eps[b.ep] };
  }

  function viewFor(room, id) {
    const { b, E, st } = current(room);
    const role = roleOf(room, id);
    const { slots } = live(room);
    const base = {
      ep: b.ep, open: b.open, finished: b.done, ending: b.ending ?? null, role, playing: playing(room), lobby: live(room).lobby,
      started: EPS.map((_, i) => Boolean(b.eps[i]?.ms)),
      slots: Object.fromEntries(ROLES.map((r) => [r, slots[r] && { id: slots[r], name: room.players.get(slots[r])?.name ?? '' }])),
    };
    if (!role || !base.playing) return base;
    const help = {};
    for (const t of G.tasks(E, st)) {
      const used = st.hints[t.id] ?? 0;
      const wait = hintMs * (used + 1) - (st.ms - (st.since[t.id] ?? st.ms));
      help[t.id] = { used, wait: Math.max(0, wait), votes: st.skip?.[t.id] ?? [] };
    }
    return { ...base, ...G.viewOf(E, st, role), help };
  }

  const each = (room, send) => { for (const id of live(room).open) send(io.to(id), id); };
  const sendAll = (room) => each(room, (to, id) => to.emit('saga', viewFor(room, id)));
  const fx = (room, info) => each(room, (to) => to.emit('saga_fx', info));
  /** Ajakan untuk yang belum membuka jamnya; null = tidak ada yang menunggu lagi. */
  function call(room, name) {
    for (const p of room.players.values()) if (!live(room).open.has(p.id)) io.to(p.id).emit('saga_call', name);
  }

  function close(room, id) {
    const s = live(room);
    if (!s.open.delete(id)) return;
    const role = roleOf(room, id);
    if (role) {
      s.slots[role] = null;
      if (!ROLES.some((r) => s.slots[r])) { s.lobby = true; call(room, null); }
      const { E, st } = current(room);
      for (const m of E.machines) if (m.t === 'pair') st.m[m.id].on[ROLES.indexOf(role)] = 0; // tuasnya terlepas
    }
    sendAll(room);
  }

  function finish(room, b, E, st) {
    if (!G.finished(E, st) || st.done) return;
    st.done = 1;
    b.done = [...new Set([...b.done, b.ep])];
    b.open = Math.max(b.open, Math.min(EPS.length - 1, b.ep + 1));
    if (b.ep === EPS.length - 1) {
      b.ending = st.flags['pilihan:0'] ? 0 : 1;
      onEnd(room);
    }
  }

  /** Kirim kejadian sesaat dulu, baru keadaan barunya. */
  function publish(room, { b, E, st }, events) {
    for (const e of events) fx(room, e);
    finish(room, b, E, st);
    save(room);
    sendAll(room);
  }

  const watched = new Set();
  // Waktu bermain hanya berjalan selama keduanya ada
  setInterval(() => {
    for (const room of watched) {
      if (!live(room).open.size) { watched.delete(room); continue; }
      if (playing(room)) current(room).st.ms += 1000;
    }
  }, 1000).unref();

  function register(onPlayer) {
    onPlayer('saga_open', [2, 6], (_data, player, room) => {
      if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
      live(room).open.add(player.id);
      watched.add(room);
      return { ok: true, saga: viewFor(room, player.id) };
    });
    onPlayer('saga_close', [2, 10], (_data, player, room) => close(room, player.id));

    onPlayer('saga_role', [2, 8], (data, player, room) => {
      const s = live(room);
      if (!s.open.has(player.id) || !ROLES.includes(data.role)) return fail('invalid', 'Peran itu tidak ada.');
      if (s.slots[data.role] && s.slots[data.role] !== player.id) return fail('taken', 'Peran itu sudah diambil.');
      if (playing(room)) return fail('playing', 'Keluar ke daftar episode dulu.');
      const before = roleOf(room, player.id);
      if (before === data.role) return;
      if (before) s.slots[before] = null;
      s.slots[data.role] = player.id;
      call(room, full(room) ? null : player.name);
      sendAll(room);
    });

    onPlayer('saga_episode', [2, 8], (data, player, room) => {
      const b = book(room);
      if (!roleOf(room, player.id)) return fail('no_role', 'Pilih peranmu dulu.');
      if (!Number.isInteger(data.ep) || !EPS[data.ep] || data.ep > b.open) return fail('locked', 'Tamatkan episode sebelumnya dulu.');
      if (playing(room)) return fail('playing', 'Keluar ke daftar episode dulu.');
      b.ep = data.ep;
      sendAll(room);
    });

    onPlayer('saga_start', [2, 6], (_data, player, room) => {
      if (!roleOf(room, player.id)) return fail('no_role', 'Pilih peranmu dulu.');
      if (!full(room)) return fail('not_playing', 'Tunggu temanmu mengambil peran satunya.');
      live(room).lobby = false;
      const now = current(room);
      const events = [];
      if (!now.st.ms) { now.st.ms = 1; now.st.seen = {}; }
      G.step(now.E, now.st, events);
      sendAll(room);
      for (const e of events) fx(room, e);
      save(room);
    });

    /** Handler untuk yang sedang bermain. */
    const onSaga = (event, limit, handler) => onPlayer(event, limit, (data, player, room) => {
      const role = roleOf(room, player.id);
      if (!role || !playing(room)) return fail('not_playing', 'Tunggu temanmu dulu.');
      return handler(data, role, room, current(room));
    });

    onPlayer('saga_lobby', [1, 4], (_data, player, room) => {
      if (!roleOf(room, player.id)) return fail('no_role', 'Pilih peranmu dulu.');
      live(room).lobby = true;
      sendAll(room);
    });

    onSaga('saga_move', [24, 60], (data, role, room, now) => {
      const { E, st } = now;
      const { x, z, t } = data;
      const me = st.pos[role];
      const result = [x, z, t].every(Number.isFinite) ? G.moved(E, st, role, x, z, t, rnd) : null;
      if (!result) {
        io.to(live(room).slots[role]).emit('saga_back', me);
        return fail('blocked', '');
      }
      io.to(live(room).slots[mateOf(role)]).volatile.emit('saga_move', me);
      if (result.push) io.to(live(room).slots[role]).emit('saga_back', me);
      if (result.changed || result.events.length) publish(room, now, result.events);
    });

    onSaga('saga_act', [8, 20], (data, role, room, now) => {
      const { E, st } = now;
      if (typeof data.id !== 'string' || !Object.hasOwn(E.things, data.id)) return fail('invalid', 'Tidak terjadi apa-apa.');
      const i = data.i ?? 0;
      if (!Number.isInteger(i)) return fail('invalid', 'Tidak terjadi apa-apa.');
      const result = G.act(E, st, role, data.id, i, rnd);
      if (typeof result === 'string') return fail('refused', result);
      if (result.fx === 'read' && !result.id) return; // hanya membaca petunjuk
      const events = [{ ...result, role }];
      G.step(E, st, events);
      publish(room, now, events);
    });

    onSaga('saga_hint', [1, 5], (data, _role, room, now) => {
      const { E, st } = now;
      const t = G.tasks(E, st).find((m) => m.id === data.id);
      if (!t) return fail('invalid', 'Belum perlu petunjuk di sini.');
      const used = st.hints[t.id] ?? 0;
      if (used >= (t.hints?.length ?? 0)) return fail('invalid', 'Petunjuknya sudah habis.');
      if (st.ms - (st.since[t.id] ?? st.ms) < hintMs * (used + 1)) return fail('too_early', 'Coba ngobrol dulu sebentar lagi.');
      st.hints[t.id] = used + 1;
      publish(room, now, []);
    });

    /** Benar-benar buntu: setelah semua petunjuk keluar, keduanya boleh sepakat melewatinya. */
    onSaga('saga_skip', [1, 5], (data, role, room, now) => {
      const { E, st } = now;
      const t = G.tasks(E, st).find((m) => m.id === data.id);
      if (!t || t.t === 'choice' || t.takes || (st.hints[t.id] ?? 0) < (t.hints?.length ?? 0)) return fail('invalid', 'Yang ini belum bisa dilewati.');
      if (st.ms - (st.since[t.id] ?? st.ms) < hintMs * ((t.hints?.length ?? 0) + 1)) return fail('too_early', 'Coba sebentar lagi.');
      st.skip ??= {};
      const votes = new Set(st.skip[t.id] ?? []).add(role);
      st.skip[t.id] = [...votes];
      const events = [];
      if (votes.size === 2) {
        st.flags[t.id] = 1;
        events.push({ fx: 'good', id: t.id, solved: t.id });
        G.step(E, st, events);
      }
      publish(room, now, events);
    });

    /** Menunjuk sesuatu supaya temannya melihat tandanya. */
    onSaga('saga_ping', [2, 5], (data, role, room, { st }) => {
      const p = st.pos[role];
      if (![data.x, data.y, data.z].every(Number.isFinite) || Math.hypot(data.x - p.x, data.z - p.z) > 30 || Math.abs(data.y - p.y) > 12) return fail('invalid', '');
      fx(room, { fx: 'ping', role, x: data.x, y: data.y, z: data.z });
    });

    onSaga('saga_new', [0.5, 3], (_data, _role, room, { b, E }) => {
      const st = G.newState(E, rnd);
      ready.add(st);
      st.ms = 1;
      b.eps[b.ep] = st;
      const events = [];
      G.step(E, st, events);
      fx(room, { fx: 'new' });
      publish(room, { b, E, st }, events);
    });
  }

  /** Dipanggil setiap kali daftar pemain di ruangan berubah. */
  const sync = (room) => { if (room.saga) for (const id of room.saga.open) if (!room.players.has(id)) close(room, id); };
  return { register, sync, waiting: (room) => (room.saga && !full(room) ? room.players.get(ROLES.map((r) => room.saga.slots[r]).find(Boolean))?.name ?? null : null) };
}
