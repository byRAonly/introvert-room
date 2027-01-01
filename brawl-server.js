// Sisi server "Gulat Hewan": kursi pemain, urutan enam ronde, skor, dan dunia fisika tiap ruangan.
// Tidak ada yang disimpan; pertandingannya hilang kalau semua orang keluar.
import { ANIMALS, MAX, MODES, STEP, createWorld, remove, result, snapshot, step } from './public/brawl/rules.js';
import { think } from './brawl-bots.js';

const INTRO_MS = [7000, 5500]; // ronde pertama, berikutnya: waktu membaca aturan
const AFTER_MS = 1100; // dunia masih berjalan sebentar setelah ronde selesai
const RESULT_MS = 5500;
const SEND_EVERY = 2; // kabar tiap 2 langkah = 15 kali sedetik
const FILL = 4; // jumlah hewan minimal kalau diisi komputer
const KINDS = Object.keys(ANIMALS);
const BOT_COLORS = ['#d9534a', '#6f9a6a', '#e0a03b', '#9a6bb5', '#3f8f95', '#d7819b', '#8fc7e8', '#5b74c4'];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

export function attachBrawl({ io, fail }) {
  const live = (room) => (room.brawl ??= {
    open: new Set(), seats: [], bots: true, phase: 'lobby', round: 0, until: 0, world: null, last: null, timer: null, serial: 1, clock: 0, debt: 0, tick: 0,
  });
  const seatOf = (b, id) => b.seats.find((s) => s.id === id);
  const humans = (b) => b.seats.filter((s) => !s.bot && s.id);

  function metaFor(b, id) {
    return {
      phase: b.phase, round: b.round, ms: Math.max(0, b.until - Date.now()), bots: b.bots, last: b.last,
      me: seatOf(b, id)?.key ?? null,
      order: b.world?.bodies.map((o) => [o.id, o.team]) ?? [],
      seats: b.seats.map(({ key, name, color, animal, bot, points, id: who }) => ({ key, name, color, animal, bot, points, here: bot || Boolean(who) })),
    };
  }
  const sendMeta = (b) => { for (const id of b.open) io.to(id).emit('brawl', metaFor(b, id)); };
  /** Ajakan untuk yang belum membuka arenanya; null = tidak ada yang menunggu lagi. */
  function call(room, name) {
    for (const p of room.players.values()) if (!live(room).open.has(p.id)) io.to(p.id).emit('brawl_call', name);
  }

  function addHuman(b, player) {
    const mine = b.seats.find((s) => s.token === player.token);
    if (mine) { // kembali setelah sinyal putus: poinnya masih ada
      Object.assign(mine, { id: player.id, name: player.name, color: player.color });
      return;
    }
    if (b.seats.length >= MAX) {
      const bot = b.phase === 'lobby' ? b.seats.findIndex((s) => s.bot) : -1;
      if (bot < 0) return; // menonton dulu
      b.seats.splice(bot, 1);
    }
    const free = KINDS.filter((k) => !b.seats.some((s) => s.animal === k));
    b.seats.push({ key: `p${b.serial++}`, id: player.id, token: player.token, name: player.name, color: player.color, animal: free[0] ?? KINDS[0], bot: false, points: 0 });
  }

  /** Atur jumlah komputer: genapkan sampai FILL, dan selalu genap supaya timnya seimbang. */
  function fillBots(b) {
    b.seats = b.seats.filter((s) => !s.bot);
    if (!b.bots) return;
    const n = b.seats.length;
    for (let want = Math.min(MAX, Math.max(FILL, n + (n % 2))) - n; want > 0; want--) {
      const animal = shuffle(KINDS).find((k) => !b.seats.some((s) => s.animal === k)) ?? KINDS[0];
      const color = BOT_COLORS.find((c) => !b.seats.some((s) => s.color === c)) ?? BOT_COLORS[0];
      b.seats.push({ key: `p${b.serial++}`, id: null, token: null, name: `Si ${ANIMALS[animal]}`, color, animal, bot: true, points: 0 });
    }
  }

  function startRound(b, round) {
    b.round = round;
    // Penonton yang menunggu masuk di pergantian ronde
    b.seats = b.seats.filter((s) => s.bot || s.id || s.points);
    const ready = [...shuffle(b.seats.filter((s) => !s.bot && s.id)), ...b.seats.filter((s) => s.bot)];
    b.world = createWorld(ready.map((s) => ({ id: s.key })), round);
    b.phase = 'intro';
    b.last = null;
    b.until = Date.now() + INTRO_MS[round ? 1 : 0];
    b.tick = 0;
  }

  function toLobby(room, b) {
    b.phase = 'lobby';
    b.world = null;
    b.last = null;
    clearInterval(b.timer);
    b.timer = null;
    b.seats = b.seats.filter((s) => s.bot || s.id);
    for (const s of b.seats) s.points = 0;
    for (const id of b.open) { const p = room.players.get(id); if (p) addHuman(b, p); }
    fillBots(b);
    sendMeta(b);
  }

  function advance(room, b) {
    if (b.phase === 'intro') {
      b.phase = 'play';
      b.until = Date.now() + MODES[b.round].sec * 1000;
    } else if (b.phase === 'after') {
      b.last = b.fixed;
      for (const s of b.seats) s.points += b.last.points[s.key] ?? 0;
      b.phase = 'result';
      b.until = Date.now() + RESULT_MS;
    } else if (b.phase === 'result') {
      for (const id of b.open) { const p = room.players.get(id); if (p && !seatOf(b, id)) addHuman(b, p); }
      if (b.round === MODES.length - 1) {
        b.phase = 'final';
        b.until = Date.now() + 60_000;
      } else if (b.seats.filter((s) => s.bot || s.id).length < 2) return toLobby(room, b);
      else startRound(b, b.round + 1);
    } else return toLobby(room, b);
    return sendMeta(b);
  }

  function loop(room) {
    const b = live(room);
    if (!b.open.size) return stop(b);
    const now = Date.now();
    b.debt = Math.min(0.2, b.debt + (now - b.clock) / 1000); // jeda panjang tidak dikejar
    b.clock = now;
    const moving = b.phase === 'play' || b.phase === 'after';
    while (b.debt >= STEP) {
      b.debt -= STEP;
      if (moving) {
        for (const body of b.world.bodies) if (b.seats.find((s) => s.key === body.id)?.bot) think(b.world, body);
        if (b.phase === 'after') b.world.over = false;
        step(b.world);
      }
      b.tick++;
      if (b.world && b.tick % SEND_EVERY === 0) {
        const snap = snapshot(b.world);
        snap.n = b.world.bodies.map((o) => o.seq ?? 0);
        if (b.world.fx.length) snap.f = b.world.fx.splice(0);
        for (const id of b.open) io.to(id).emit('brawl_s', snap);
      }
    }
    if (b.phase === 'play' && b.world.over) {
      // Hasilnya dikunci sekarang, walau dunianya masih bergerak sebentar
      b.fixed = result(b.world);
      b.phase = 'after';
      b.until = now + AFTER_MS;
      sendMeta(b);
    } else if (b.phase !== 'play' && now >= b.until) advance(room, b);
    return undefined;
  }

  function stop(b) {
    clearInterval(b.timer);
    Object.assign(b, { timer: null, phase: 'lobby', world: null, seats: [], last: null });
  }

  /** Tinggalkan arena. `away` = terputus: kursinya ditahan selama pertandingan. */
  function close(room, id, away = false) {
    const b = live(room);
    if (!b.open.delete(id)) return;
    const seat = seatOf(b, id);
    if (seat) {
      seat.id = null;
      if (b.world) remove(b.world, seat.key);
      if (b.phase === 'lobby' || !away) {
        if (b.phase === 'lobby') b.seats = b.seats.filter((s) => s !== seat);
        else seat.token = null; // keluar sendiri: masuk lagi mulai dari nol
      }
    }
    if (!b.open.size) { stop(b); call(room, null); return; }
    if (b.phase === 'lobby') fillBots(b);
    sendMeta(b);
  }

  function register(onPlayer) {
    onPlayer('brawl_open', [2, 6], (_data, player, room) => {
      if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
      const b = live(room);
      const first = !b.open.size;
      b.open.add(player.id);
      if (b.phase === 'lobby' || b.seats.some((s) => s.token === player.token)) addHuman(b, player);
      if (b.phase === 'lobby') fillBots(b);
      if (first) call(room, player.name);
      sendMeta(b);
      return { ok: true, brawl: metaFor(b, player.id) };
    });
    onPlayer('brawl_close', [2, 10], (_data, player, room) => close(room, player.id));

    onPlayer('brawl_animal', [4, 12], (data, player, room) => {
      const b = live(room);
      const seat = seatOf(b, player.id);
      if (!seat || b.phase !== 'lobby' || !KINDS.includes(data.animal)) return fail('invalid', 'Hewannya belum bisa diganti sekarang.');
      const other = b.seats.find((s) => s.animal === data.animal && s !== seat);
      if (other && !other.bot) return fail('taken', `${ANIMALS[data.animal]} sudah dipakai ${other.name}.`);
      seat.animal = data.animal;
      fillBots(b);
      sendMeta(b);
      return undefined;
    });

    onPlayer('brawl_bots', [2, 8], (data, player, room) => {
      const b = live(room);
      if (!seatOf(b, player.id) || b.phase !== 'lobby') return fail('invalid', 'Belum bisa diganti sekarang.');
      b.bots = Boolean(data.on);
      fillBots(b);
      sendMeta(b);
      return undefined;
    });

    onPlayer('brawl_start', [2, 6], (_data, player, room) => {
      const b = live(room);
      if (!seatOf(b, player.id)) return fail('invalid', 'Pertandingannya sedang penuh.');
      if (b.phase === 'final') { toLobby(room, b); return undefined; }
      if (b.phase !== 'lobby') return fail('playing', 'Pertandingannya sudah mulai.');
      if (b.seats.length < 2) return fail('alone', 'Butuh minimal dua hewan. Ajak teman atau nyalakan lawan komputer.');
      for (const s of b.seats) s.points = 0;
      startRound(b, 0);
      Object.assign(b, { clock: Date.now(), debt: 0 });
      b.timer = setInterval(() => {
        try { loop(room); } catch (err) {
          console.error('Gulat hewan berhenti:', err);
          toLobby(room, b);
        }
      }, 1000 * STEP);
      b.timer.unref();
      call(room, humans(b)[0]?.name ?? player.name);
      sendMeta(b);
      return undefined;
    });

    // Arah jalan (x, z), tombol yang baru ditekan (p: 1 lompat, 2 pukul, 4 pegang), dan nomor urut untuk penyelarasan
    onPlayer('brawl_in', [45, 90], (data, player, room) => {
      const b = live(room);
      const seat = b.phase === 'play' && seatOf(b, player.id);
      const body = seat && b.world.bodies.find((o) => o.id === seat.key);
      if (!body) return;
      const { x, z, p, n } = data;
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const size = Math.max(1, Math.hypot(x, z));
        body.in = { x: x / size, z: z / size };
      }
      if (Number.isInteger(n)) body.seq = n;
      if (p & 1) body.press.jump++;
      if (p & 2) body.press.hit++;
      if (p & 4) body.press.grab++;
    });
  }

  /** Dipanggil setiap daftar orang di ruangan berubah. */
  function sync(room) {
    if (!room.brawl) return;
    for (const id of [...room.brawl.open]) {
      const p = room.players.get(id);
      if (!p || p.channel === 'meeting') close(room, id, !p);
    }
  }

  return { register, sync };
}
