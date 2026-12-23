import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import {
  CAT_SPEED, CAT_SPOTS, CHORDS, CODE_PATTERN, COLORS, EMOTES, GENDERS, ITEMS, ITEM_RANGE, LIMITS, MAX_PLAYERS, NOTE_COLORS, PAINT, PET_RANGE, PET_SPOTS, PLAYER_SPOT, SEATS, SINGLE_ROOM, SIT_RANGE, SPAWNS, STATUSES, TRACKS, clampToFloor, findPath,
} from './public/world.js';

const CAT_COMBO = 5; // jumlah elusan beruntun sampai kucing berguling
const CAT_COMBO_GAP = 3000; // ms
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(rootDir, 'public');

try {
  process.loadEnvFile(path.join(rootDir, '.env')); // variabel yang sudah ada tidak ditimpa
} catch { /* .env tidak wajib */ }
const PORT = Number(process.env.PORT) || 3000;
const PASSWORD = process.env.ROOM_PASSWORD ?? '';
// Aktifkan hanya di belakang Nginx yang mengisi X-Real-IP sendiri.
const minutes = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback) * 60_000;
const TIMER_MS = { focus: minutes(process.env.FOCUS_MINUTES, 25), break: minutes(process.env.BREAK_MINUTES, 5) };
const DATA_FILE = path.join(process.env.DATA_DIR || path.join(rootDir, 'data'), 'rooms.json');
const CAT_SECONDS = Number(process.env.CAT_SECONDS) || 90; // jeda rata-rata kucing pindah tempat
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.use(express.static(publicDir));

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 10_000,
  // Koneksi mati terdeteksi dalam ±18 detik supaya kursi di room tidak "tersangkut".
  pingInterval: 10_000,
  pingTimeout: 8_000,
});

/**
 * code -> { code, players: Map<socketId, Player>, saved, history, cat, timer, music, game }
 * `saved` (catatan & gambar) ditulis ke disk. Sisanya hanya di memory dan hilang saat room kosong,
 * termasuk `history`: beberapa pesan chat terakhir untuk orang yang baru masuk.
 */
const rooms = new Map();

/* ---------- Penyimpanan catatan & gambar ---------- */

const KEEP_MS = 60 * 24 * 3600_000; // room yang 60 hari tidak dipakai dibersihkan
const MAX_SAVED = 200;
const savedRooms = new Map(); // code -> { notes, nextNoteId, strokes, usedAt }

try {
  for (const [code, s] of Object.entries(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')))) {
    if (Date.now() - s.usedAt < KEEP_MS) savedRooms.set(code, s);
  }
} catch (err) {
  if (err.code !== 'ENOENT') {
    console.error(`Data lama tidak terbaca (${err.message}). Salinannya disimpan sebagai ${DATA_FILE}.rusak`);
    try { fs.renameSync(DATA_FILE, `${DATA_FILE}.rusak`); } catch { /* tidak bisa disalin */ }
  }
}

let saveTimer = null;
function writeSaved() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const used = [...savedRooms].filter(([, s]) => s.notes.length || s.strokes.length)
    .sort((a, b) => b[1].usedAt - a[1].usedAt).slice(0, MAX_SAVED);
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(`${DATA_FILE}.tmp`, JSON.stringify(Object.fromEntries(used)));
    fs.renameSync(`${DATA_FILE}.tmp`, DATA_FILE); // ganti sekaligus, supaya file tidak pernah setengah jadi
  } catch (err) {
    console.error('Gagal menyimpan catatan:', err.message);
  }
}
function save(room) {
  room.saved.usedAt = Date.now();
  saveTimer ??= setTimeout(writeSaved, 1500);
}

function openSaved(code) {
  if (!savedRooms.has(code)) savedRooms.set(code, { notes: [], nextNoteId: 1, strokes: [], usedAt: Date.now() });
  return savedRooms.get(code);
}

/* ---------- Helper ---------- */

const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);

/** Rapikan teks dari klien: buang karakter kontrol, rapatkan spasi, batasi panjang. */
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, max).join('').trim();
}

const publicPlayer = ({ id, name, gender, color, status, seat, item, x, y, dir }) => ({
  id, name, gender, color, status, seat, item, x, y, dir,
});

const roomState = (room) => ({
  players: [...room.players.values()].map(publicPlayer),
});

const broadcastState = (room) => {
  syncGame(room);
  io.to(room.code).emit('state', roomState(room));
};

/** Info untuk layar masuk: perlu kata sandi atau tidak, dan warna yang sudah dipakai. */
const takenColors = (room) => [...(room?.players.values() ?? [])].map((p) => p.color);
const lobbyInfo = () => ({ password: Boolean(PASSWORD), taken: SINGLE_ROOM ? takenColors(rooms.get(SINGLE_ROOM)) : [] });
const broadcastLobby = () => io.to('lobby').emit('lobby', lobbyInfo());

const digest = (text) => createHash('sha256').update(text).digest();
const passwordOk = (value) => !PASSWORD || (typeof value === 'string' && timingSafeEqual(digest(value), digest(PASSWORD)));

/** Cegah tebak-tebakan kata sandi: maksimal 10 kali salah per IP dalam 5 menit. */
const MAX_FAILS = 10;
const FAIL_WINDOW = 5 * 60_000;
const failures = new Map(); // ip -> { count, resetAt }
setInterval(() => {
  for (const [ip, f] of failures) if (f.resetAt < Date.now()) failures.delete(ip);
}, 60_000).unref();
const activeFailure = (ip) => {
  const f = failures.get(ip);
  return f && f.resetAt > Date.now() ? f : null;
};
function recordFailure(ip) {
  const f = activeFailure(ip) ?? { count: 0, resetAt: Date.now() + FAIL_WINDOW };
  f.count++;
  failures.set(ip, f);
}
const clientIp = (socket) =>
  (TRUST_PROXY && socket.handshake.headers['x-real-ip']) || socket.handshake.address;

function removePlayer(socket) {
  const room = rooms.get(socket.data.code);
  socket.data.code = null;
  if (!room || !room.players.delete(socket.id)) return;
  socket.leave(room.code);
  if (room.players.size === 0) {
    clearTimeout(room.timer?.handle);
    clearTimeout(room.cat.handle);
    rooms.delete(room.code);
    const { notes, strokes } = room.saved;
    if (!notes.length && !strokes.length) savedRooms.delete(room.code);
  } else broadcastState(room);
  broadcastLobby();
}

/* ---------- Kucing jalan-jalan ---------- */

const catInfo = ({ cat }) => ({
  spot: cat.spot,
  path: cat.arrivesAt > Date.now() ? cat.path : null,
  duration: cat.duration,
  elapsed: cat.duration - (cat.arrivesAt - Date.now()),
});

function scheduleCat(room, factor = 0.6 + Math.random() * 0.8) {
  clearTimeout(room.cat.handle);
  room.cat.handle = setTimeout(() => moveCat(room), CAT_SECONDS * 1000 * factor);
}

function moveCat(room) {
  const { cat } = room;
  if (Date.now() - cat.at < 8000) return scheduleCat(room, 0.2); // sedang dielus, jangan pergi dulu
  const seated = new Set([...room.players.values()].filter((p) => p.seat).map((p) => SEATS[p.seat].kind));
  const others = CAT_SPOTS.map((_, i) => i).filter((i) => i !== cat.spot);
  const cozy = others.filter((i) => seated.has(CAT_SPOTS[i].kind));
  const pool = cozy.length && Math.random() < 0.75 ? cozy : others;
  const next = pool[Math.floor(Math.random() * pool.length)];
  const from = CAT_SPOTS[cat.spot];
  const { x, y } = CAT_SPOTS[next];
  const points = [{ x: from.x, y: from.y }, ...findPath(from, { x, y }), { x, y }];
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  Object.assign(cat, { spot: next, path: points, duration: (length / CAT_SPEED) * 1000, combo: 0 });
  cat.arrivesAt = Date.now() + cat.duration;
  io.to(room.code).emit('cat', catInfo(room));
  scheduleCat(room);
}

/* ---------- Musik bersama ---------- */

const musicInfo = ({ music }) => music && { track: music.track, elapsed: Date.now() - music.startedAt };

/* ---------- Tic-tac-toe di meja tengah ---------- */

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

/** Permainan ada selama dua kursi meja terisi; ganti orang = mulai dari awal. */
function syncGame(room) {
  const at = (seat) => [...room.players.values()].find((p) => p.seat === seat)?.id;
  const x = at('left');
  const o = at('right');
  const { game } = room;
  if (x && o) {
    if (game?.x === x && game.o === o) return;
    room.game = { x, o, board: Array(9).fill(null), turn: 'x', first: 'x', winner: null, line: null, score: { x: 0, o: 0 } };
  } else if (game) room.game = null;
  else return;
  io.to(room.code).emit('game', room.game);
}

/* ---------- Timer fokus bersama ---------- */

// Kirim sisa waktu, bukan jam selesai, supaya jam HP yang tidak akurat tidak berpengaruh.
const timerInfo = ({ timer }) =>
  timer && { phase: timer.phase, remaining: Math.max(0, timer.endsAt - Date.now()), total: TIMER_MS[timer.phase] };

function startPhase(room, phase, by = null) {
  clearTimeout(room.timer?.handle);
  const next = phase === 'focus' ? 'break' : 'focus';
  room.timer = {
    phase,
    endsAt: Date.now() + TIMER_MS[phase],
    handle: setTimeout(() => startPhase(room, next), TIMER_MS[phase]),
  };
  io.to(room.code).emit('timer', { timer: timerInfo(room), by });
}

function stopTimer(room, by) {
  clearTimeout(room.timer?.handle);
  room.timer = null;
  io.to(room.code).emit('timer', { timer: null, by });
}

/** Token bucket sederhana per socket & per event. */
function createLimiter() {
  const buckets = new Map();
  return (key, perSecond, burst) => {
    const now = Date.now();
    const b = buckets.get(key) ?? { tokens: burst, at: now };
    b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSecond);
    b.at = now;
    buckets.set(key, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  };
}

const fail = (error, message) => ({ ok: false, error, message });

/* ---------- Socket.io ---------- */

io.on('connection', (socket) => {
  const allow = createLimiter();
  socket.join('lobby');
  socket.emit('lobby', lobbyInfo());

  /**
   * Daftarkan event yang butuh pemain di dalam room. Handler boleh mengembalikan
   * objek error; selain itu dianggap sukses. Hasilnya dikirim lewat ack.
   */
  function onPlayer(event, [perSecond, burst], handler) {
    socket.on(event, (...args) => {
      const ack = typeof args.at(-1) === 'function' ? args.pop() : () => {};
      const data = args[0] && typeof args[0] === 'object' ? args[0] : {};
      const room = rooms.get(socket.data.code);
      const player = room?.players.get(socket.id);
      if (!player) return ack(fail('not_in_room', 'Kamu belum masuk ruangan.'));
      if (!allow(event, perSecond, burst)) return ack(fail('rate_limited', 'Pelan-pelan ya, terlalu cepat.'));
      ack(handler(data, player, room) ?? { ok: true });
    });
  }

  socket.on('join_room', (data, ack) => {
    if (typeof ack !== 'function') return;
    if (!allow('join_room', 1, 6)) return ack(fail('rate_limited', 'Terlalu banyak percobaan. Tunggu sebentar.'));
    if (!data || typeof data !== 'object') return ack(fail('invalid', 'Data tidak valid.'));

    const ip = clientIp(socket);
    if (activeFailure(ip)?.count >= MAX_FAILS) {
      return ack(fail('locked', 'Terlalu banyak kata sandi salah. Coba lagi beberapa menit lagi.'));
    }
    if (!passwordOk(data.password)) {
      recordFailure(ip);
      return ack(fail('wrong_password', 'Kata sandinya belum tepat.'));
    }

    const name = cleanText(data.name, LIMITS.name);
    const code = SINGLE_ROOM || (typeof data.code === 'string' ? data.code.trim().toUpperCase() : '');
    const token = typeof data.token === 'string' ? data.token.slice(0, 64) : '';
    if (!name) return ack(fail('invalid', 'Isi nama panggilan dulu ya.'));
    if (!CODE_PATTERN.test(code)) return ack(fail('invalid', 'Room Code harus 4-10 huruf atau angka.'));

    if (!has(GENDERS, data.gender)) return ack(fail('invalid', 'Pilih gender dulu ya.'));
    if (!has(COLORS, data.color)) return ack(fail('invalid', 'Pilih warna hoodie dulu ya.'));

    removePlayer(socket); // kalau socket ini masih tercatat di room lain

    // Orang yang sama menyambung ulang (refresh / sinyal putus): gantikan sesi lamanya.
    const stale = token && [...(rooms.get(code)?.players.values() ?? [])].find((p) => p.token === token);
    const taken = takenColors(rooms.get(code)).filter((c) => c !== stale?.color);
    const isFull = taken.length >= MAX_PLAYERS;
    if (!isFull && taken.includes(data.color)) {
      return ack({ ...fail('color_taken', 'Warna itu sudah dipakai. Pilih warna lain ya.'), taken });
    }
    if (stale) {
      // Keluarkan sesi lama tanpa menghapus room, supaya catatan & timer tetap ada
      rooms.get(code).players.delete(stale.id);
      const oldSocket = io.sockets.sockets.get(stale.id);
      if (oldSocket) {
        oldSocket.data.code = null;
        oldSocket.leave(code);
        oldSocket.emit('replaced');
        oldSocket.disconnect(true);
      }
    }

    let room = rooms.get(code);
    if (room && room.players.size >= MAX_PLAYERS) {
      return ack(fail('room_full', `Ruangan ini sedang penuh, sudah ada ${MAX_PLAYERS} orang di dalam. ${SINGLE_ROOM ? 'Coba lagi nanti ya.' : 'Coba kode lain.'}`));
    }
    if (!room) {
      room = {
        code, players: new Map(), saved: openSaved(code), history: [], nextMessageId: Date.now(),
        cat: { combo: 0, at: 0, spot: 0, path: null, duration: 0, arrivesAt: 0, handle: null },
        timer: null, music: null, game: null,
      };
      rooms.set(code, room);
      scheduleCat(room);
    }

    const others = [...room.players.values()];
    const spawn = SPAWNS.find((s) => others.every((p) => p.spawn !== s)) ?? SPAWNS[0];
    room.players.set(socket.id, {
      id: socket.id,
      token,
      author: digest(token || socket.id).toString('hex').slice(0, 8), // penanda goresan, tanpa membocorkan token
      spawn,
      name,
      gender: data.gender,
      color: data.color,
      status: has(STATUSES, data.status) ? data.status : 'sapa',
      seat: null,
      item: null,
      x: spawn.x,
      y: spawn.y,
      dir: 'down',
    });
    socket.data.code = code;
    socket.join(code);
    socket.leave('lobby');
    syncGame(room);
    ack({
      ok: true, id: socket.id, code, state: roomState(room), history: room.history,
      notes: room.saved.notes, strokes: room.saved.strokes,
      timer: timerInfo(room), cat: catInfo(room), music: musicInfo(room), game: room.game,
    });
    socket.to(code).emit('state', roomState(room));
    broadcastLobby();
  });

  onPlayer('move', [30, 40], (data, player, room) => {
    if (player.seat || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    Object.assign(player, clampToFloor(data.x, data.y));
    if (['up', 'down', 'left', 'right'].includes(data.dir)) player.dir = data.dir;
    socket.to(room.code).emit('move', { id: player.id, x: player.x, y: player.y, dir: player.dir });
  });

  onPlayer('sit', [4, 8], (data, player, room) => {
    if (!has(SEATS, data.seat)) return fail('invalid', 'Kursi tidak dikenal.');
    if (player.seat) return fail('already_seated', 'Kamu sudah duduk.');
    if ([...room.players.values()].some((p) => p.seat === data.seat)) {
      return fail('seat_taken', 'Kursi itu sudah dipakai.');
    }
    const seat = SEATS[data.seat];
    if (Math.hypot(player.x - seat.exitX, player.y - seat.exitY) > SIT_RANGE) {
      return fail('too_far', 'Dekati kursinya dulu.');
    }
    Object.assign(player, { seat: data.seat, x: seat.x, y: seat.y, dir: seat.dir });
    broadcastState(room);
  });

  onPlayer('stand', [4, 8], (_data, player, room) => {
    if (!player.seat) return;
    const seat = SEATS[player.seat];
    Object.assign(player, { seat: null, x: seat.exitX, y: seat.exitY, dir: 'down' });
    broadcastState(room);
  });

  onPlayer('chat', [1.5, 6], (data, player, room) => {
    const text = cleanText(data.text, LIMITS.chat);
    if (!text) return fail('invalid', 'Pesannya kosong.');
    const message = { key: room.nextMessageId++, id: player.id, name: player.name, color: player.color, text, at: Date.now() };
    room.history.push(message);
    if (room.history.length > LIMITS.history) room.history.shift();
    io.to(room.code).emit('chat', message);
  });

  onPlayer('typing', [2, 4], (_data, player, room) => {
    socket.to(room.code).emit('typing', { id: player.id });
  });

  onPlayer('emote', [2, 5], (data, player, room) => {
    if (!EMOTES.includes(data.type)) return fail('invalid', 'Emote tidak dikenal.');
    io.to(room.code).emit('emote', { id: player.id, type: data.type });
  });

  onPlayer('status', [2, 5], (data, player, room) => {
    if (!has(STATUSES, data.status)) return fail('invalid', 'Status tidak dikenal.');
    player.status = data.status;
    broadcastState(room);
  });

  onPlayer('add_note', [0.5, 4], (data, player, room) => {
    const text = cleanText(data.text, LIMITS.note);
    if (!text) return fail('invalid', 'Catatannya masih kosong.');
    const { saved } = room;
    saved.notes.push({
      id: saved.nextNoteId++,
      text,
      author: player.name,
      color: NOTE_COLORS.includes(data.color) ? data.color : NOTE_COLORS[0],
    });
    if (saved.notes.length > LIMITS.notes) saved.notes.shift();
    save(room);
    io.to(room.code).emit('notes', saved.notes);
  });

  onPlayer('delete_note', [2, 6], (data, _player, room) => {
    const { saved } = room;
    const index = saved.notes.findIndex((n) => n.id === data.id);
    if (index < 0) return;
    saved.notes.splice(index, 1);
    save(room);
    io.to(room.code).emit('notes', saved.notes);
  });

  /* Papan gambar: satu goresan dikirim sebagai beberapa potongan dengan kunci yang sama */

  onPlayer('draw', [25, 50], (data, player, room) => {
    const { k, c, w, p } = data;
    const valid = Number.isSafeInteger(k) && PAINT.colors[c] && PAINT.sizes[w]
      && Array.isArray(p) && p.length >= 2 && p.length <= 200 && p.length % 2 === 0
      && p.every((v, i) => Number.isInteger(v) && v >= 0 && v <= (i % 2 ? PAINT.h : PAINT.w));
    if (!valid) return fail('invalid', 'Goresan tidak valid.');
    const { strokes } = room.saved;
    if (strokes.reduce((sum, s) => sum + s.p.length / 2, 0) + p.length / 2 > PAINT.maxPoints) {
      socket.emit('strokes', strokes);
      return fail('paper_full', 'Kertasnya penuh. Bersihkan dulu untuk menggambar lagi.');
    }
    const key = `${player.author}:${k}`;
    const stroke = strokes.findLast((s) => s.k === key);
    if (stroke) stroke.p.push(...p);
    else strokes.push({ k: key, c, w, p });
    save(room);
    socket.to(room.code).emit('draw', { k: key, c, w, p });
  });

  onPlayer('undo_draw', [3, 8], (_data, player, room) => {
    const { strokes } = room.saved;
    const index = strokes.findLastIndex((s) => s.k.startsWith(`${player.author}:`));
    if (index < 0) return fail('nothing', 'Tidak ada goresanmu yang bisa dibatalkan.');
    strokes.splice(index, 1);
    save(room);
    io.to(room.code).emit('strokes', strokes);
  });

  onPlayer('clear_draw', [0.5, 2], (_data, player, room) => {
    room.saved.strokes = [];
    save(room);
    io.to(room.code).emit('strokes', [], player.name);
  });

  onPlayer('music', [2, 8], (_data, player, room) => {
    if (player.seat || Math.hypot(player.x - PLAYER_SPOT.x, player.y - PLAYER_SPOT.y) > ITEM_RANGE) {
      return fail('too_far', 'Dekati piringan hitamnya dulu.');
    }
    const track = room.music ? room.music.track + 1 : 0; // mati -> lagu 1 -> 2 -> 3 -> mati
    room.music = track < TRACKS.length ? { track, startedAt: Date.now() } : null;
    io.to(room.code).emit('music', { music: musicInfo(room), by: player.name });
  });

  onPlayer('game_move', [4, 8], (data, player, room) => {
    const { game } = room;
    const side = game?.x === player.id ? 'x' : game?.o === player.id ? 'o' : null;
    if (!side) return fail('not_playing', 'Duduk berdua di meja dulu untuk main.');
    if (game.winner) return fail('game_over', 'Ronde ini sudah selesai.');
    if (game.turn !== side) return fail('not_your_turn', 'Sekarang giliran lawanmu.');
    if (!Number.isInteger(data.cell) || game.board[data.cell] !== null) return fail('invalid', 'Kotak itu tidak bisa dipilih.');
    game.board[data.cell] = side;
    game.line = LINES.find((l) => l.every((i) => game.board[i] === side)) ?? null;
    if (game.line) {
      game.winner = side;
      game.score[side]++;
    } else if (game.board.every(Boolean)) game.winner = 'draw';
    game.turn = side === 'x' ? 'o' : 'x';
    io.to(room.code).emit('game', game);
  });

  onPlayer('game_again', [1, 3], (_data, player, room) => {
    const { game } = room;
    if (!game?.winner || (game.x !== player.id && game.o !== player.id)) return;
    const first = game.first === 'x' ? 'o' : 'x'; // gantian yang mulai
    Object.assign(game, { board: Array(9).fill(null), first, turn: first, winner: null, line: null });
    io.to(room.code).emit('game', game);
  });

  const nearItem = (p, item) => !p.seat && Math.hypot(p.x - item.x, p.y - item.y) <= ITEM_RANGE;

  onPlayer('use_item', [3, 6], (data, player, room) => {
    if (!has(ITEMS, data.item)) return fail('invalid', 'Barang tidak dikenal.');
    const item = ITEMS[data.item];
    if (!nearItem(player, item)) return fail('too_far', 'Dekati dulu barangnya.');
    if (player.item) return fail('hands_full', `Taruh dulu ${ITEMS[player.item].label}nya.`);
    const holder = item.single && [...room.players.values()].find((p) => p !== player && p.item === data.item);
    if (holder) return fail('item_taken', `Sedang dipakai ${holder.name}.`);
    player.item = data.item;
    broadcastState(room);
  });

  onPlayer('drop_item', [3, 6], (_data, player, room) => {
    if (!player.item) return;
    if (!nearItem(player, ITEMS[player.item])) return fail('too_far', 'Taruh di tempatnya ya.');
    player.item = null;
    broadcastState(room);
  });

  onPlayer('sip', [1, 2], (_data, player, room) => {
    if (player.item !== 'coffee') return fail('invalid', 'Ambil kopinya dulu.');
    io.to(room.code).emit('sip', { id: player.id });
  });

  onPlayer('strum', [6, 10], (data, player, room) => {
    if (player.item !== 'guitar' || !CHORDS.includes(data.chord)) return fail('invalid', 'Ambil gitarnya dulu.');
    io.to(room.code).emit('strum', { id: player.id, chord: data.chord });
  });

  onPlayer('timer', [1, 4], (data, player, room) => {
    if (data.action === 'start' && !room.timer) startPhase(room, 'focus', player.name);
    else if (data.action === 'stop' && room.timer) stopTimer(room, player.name);
  });

  onPlayer('pet_cat', [5, 10], (_data, player, room) => {
    const near = (s) => Math.hypot(player.x - s.x, player.y - s.y);
    if (room.cat.arrivesAt > Date.now()) return fail('cat_walking', 'Kucingnya sedang jalan.');
    const spots = PET_SPOTS[room.cat.spot];
    const spot = spots.reduce((a, b) => (near(b) < near(a) ? b : a));
    if (player.seat || near(spot) > PET_RANGE) return fail('too_far', 'Dekati kucingnya dulu.');
    player.dir = spot.dir;
    // Elusan beruntun dari siapa pun di ruangan dihitung bersama.
    const now = Date.now();
    const { cat } = room;
    cat.combo = now - cat.at < CAT_COMBO_GAP ? cat.combo + 1 : 1;
    cat.at = now;
    const roll = cat.combo >= CAT_COMBO;
    if (roll) cat.combo = 0;
    io.to(room.code).emit('pet_cat', { id: player.id, spot, roll });
  });

  socket.on('disconnect', () => removePlayer(socket));
});

server.listen(PORT, () => {
  console.log(`Introvert Room siap di http://localhost:${PORT}`);
  if (!PASSWORD) console.warn('Tanpa kata sandi: siapa pun bisa masuk. Isi ROOM_PASSWORD di file .env.');
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (saveTimer) writeSaved();
    io.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
