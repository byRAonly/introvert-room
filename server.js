import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import {
  CAT_SPEED, CAT_SPOTS, CHORDS, COLORS, EMOTES, GENDERS, HAIRS, ITEMS, ITEM_RANGE, LIMITS, MAX_PLAYERS, NOTE_COLORS, PAINT, PET_RANGE, PET_SPOTS, PLAYER_SPOT, REACTIONS, SEATS, SIT_RANGE, SPAWNS, TRACKS, VOTE_MIN_PLAYERS, clampToFloor, findPath, hairFor,
} from './public/world.js';
import { censor } from './kata-kasar.js';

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
const DATA_FILE = path.join(process.env.DATA_DIR || path.join(rootDir, 'data'), 'rooms.json');
const CAT_SECONDS = Number(process.env.CAT_SECONDS) || 90; // jeda rata-rata kucing pindah tempat
const SONG_MS = minutes(process.env.SONG_MINUTES, 4); // lalu pindah ke lagu berikutnya
const KEEP_MESSAGES = 50; // pesan yang masih bisa dibalas & diberi reaksi
const VOTE_MS = (Number(process.env.VOTE_SECONDS) || 45) * 1000;
const VOTE_PAUSE = 3 * 60_000; // jeda sebelum orang yang sama bisa divoting lagi
const BAN_MS = 15 * 60_000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// Server TURN (coturn): perantara suara & layar saat dua browser tidak bisa tersambung langsung.
const TURN_HOST = process.env.TURN_HOST ?? '';
const TURN_SECRET = process.env.TURN_SECRET ?? '';
// Port publik; bisa berbeda dari 3478 kalau penyedia VPS memakai port forwarding.
const TURN_UDP_PORT = Number(process.env.TURN_UDP_PORT) || 3478;
const TURN_TCP_PORT = Number(process.env.TURN_TCP_PORT) || 3478;
const TURN_SECONDS = 24 * 3600; // masa berlaku kredensial

const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.use('/vendor/noise', express.static(path.join(rootDir, 'node_modules/@sapphi-red/web-noise-suppressor/dist')));
app.use(express.static(publicDir));

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 32_000, // perkenalan share layar bisa belasan KB
  // Koneksi mati terdeteksi dalam ±18 detik supaya kursi di room tidak "tersangkut".
  pingInterval: 10_000,
  pingTimeout: 8_000,
});

/**
 * code -> { code, players: Map<socketId, Player>, saved, history, cat, music, game, invite, vote, spared }
 * `saved` (catatan & gambar) ditulis ke disk. Sisanya hanya di memory dan hilang saat room kosong,
 * termasuk `history`: beberapa pesan chat terakhir untuk orang yang baru masuk.
 */
const rooms = new Map();
const ROOM = 'UTAMA'; // semua orang masuk ke sini; juga kunci catatan yang tersimpan, jadi jangan diganti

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
  return censor(Array.from(text).slice(0, max).join('').trim());
}

const publicPlayer = ({ id, name, gender, hair, color, seat, item, voice, channel, sharing, x, y, dir }) => ({
  id, name, gender, hair, color, seat, item, voice, channel, sharing, x, y, dir,
});

const VOICE_CHANNELS = ['santai', 'meeting'];

/** Kredensial TURN sementara, hanya untuk orang yang sudah masuk voice. Format "TURN REST API" milik coturn. */
function turnServers(player) {
  if (!TURN_HOST || !TURN_SECRET) return [];
  const username = `${Math.floor(Date.now() / 1000) + TURN_SECONDS}:${player.id}`;
  const credential = createHmac('sha1', TURN_SECRET).update(username).digest('base64');
  return [{ urls: [`turn:${TURN_HOST}:${TURN_UDP_PORT}?transport=udp`, `turn:${TURN_HOST}:${TURN_TCP_PORT}?transport=tcp`], username, credential }];
}

/** Pesan perkenalan WebRTC. Disusun ulang supaya hanya bentuk yang dikenal yang diteruskan; null = tolak. */
function voiceSignal(data) {
  const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
  if (!data || typeof data !== 'object' || !text(data.sid, 32)) return null;
  const { kind, type, sid, sdp } = data;
  if (kind !== 'voice' && kind !== 'screen') return null;
  if (type === 'offer' || type === 'answer') return text(sdp, 24_000) ? { kind, type, sid, sdp } : null;
  const c = data.candidate;
  if (type !== 'candidate' || !c || typeof c !== 'object' || !text(c.candidate, 600)) return null;
  return {
    kind, type, sid,
    candidate: {
      candidate: c.candidate,
      sdpMid: text(c.sdpMid, 16) ? c.sdpMid : null,
      sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null,
    },
  };
}

const roomState = (room) => ({
  players: [...room.players.values()].map(publicPlayer),
});

const broadcastState = (room) => {
  syncGame(room);
  io.to(room.code).emit('state', roomState(room));
};

/** Info untuk layar masuk: perlu kata sandi atau tidak, dan warna yang sudah dipakai. */
const takenColors = (room) => [...(room?.players.values() ?? [])].map((p) => p.color);
const lobbyInfo = () => ({ password: Boolean(PASSWORD), taken: takenColors(rooms.get(ROOM)) });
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
    clearTimeout(room.cat.handle);
    clearTimeout(room.music?.handle);
    clearTimeout(room.vote?.handle);
    clearTimeout(room.invite?.handle);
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

/** `track` null = matikan. `by` null = lanjut otomatis dari lagu sebelumnya. */
function startTrack(room, track, by = null) {
  clearTimeout(room.music?.handle);
  room.music = track === null ? null : {
    track,
    startedAt: Date.now(),
    handle: setTimeout(() => startTrack(room, (track + 1) % TRACKS.length), SONG_MS),
  };
  io.to(room.code).emit('music', { music: musicInfo(room), by });
}

/* ---------- Pesan: balasan & reaksi ---------- */

/** Pesan siap kirim. Reaksi disimpan per token (tetap satu orang setelah refresh), dikirim sebagai id & nama. */
function publicMessage(room, { reactions, ...message }) {
  const ids = new Map([...room.players.values()].map((p) => [p.token, p.id]));
  return {
    ...message,
    reactions: Object.fromEntries(Object.entries(reactions)
      .map(([type, people]) => [type, [...people].map(([token, name]) => ({ id: ids.get(token) ?? null, name }))])),
  };
}

/* ---------- Voting mengeluarkan orang ---------- */

let bans = []; // { code, token, ip, until }; ip null kalau dipakai bersama orang lain di ruangan
const banFor = (code, token, ip) => {
  bans = bans.filter((b) => b.until > Date.now());
  return bans.find((b) => b.code === code && (b.token === token || b.ip === ip));
};

/** Pemilih dicatat saat voting dimulai, jadi membuka tab baru tidak menambah suara. */
function voteInfo({ vote }, player) {
  return vote && {
    name: vote.name, by: vote.by, yes: vote.yes.size, need: vote.need,
    remaining: Math.max(0, vote.endsAt - Date.now()),
    canVote: vote.voters.has(player.token) && !vote.yes.has(player.token) && !vote.no.has(player.token),
    aboutMe: vote.token === player.token,
  };
}

function sendVote(room, result = null) {
  for (const p of room.players.values()) io.to(p.id).emit('vote', { vote: voteInfo(room, p), result });
}

function endVote(room, passed) {
  const { vote } = room;
  clearTimeout(vote.handle);
  room.vote = null;
  sendVote(room, { name: vote.name, passed });
  if (!passed) {
    room.spared.set(vote.token, Date.now() + VOTE_PAUSE);
    return;
  }
  const target = [...room.players.values()].find((p) => p.token === vote.token);
  const shared = [...room.players.values()].some((p) => p !== target && p.ip === vote.ip);
  bans.push({ code: room.code, token: vote.token, ip: shared ? null : vote.ip, until: Date.now() + BAN_MS });
  const socket = target && io.sockets.sockets.get(target.id);
  if (!socket) return;
  socket.emit('kicked', { minutes: BAN_MS / 60_000 });
  socket.disconnect(true);
}

/** Selesai lebih cepat kalau hasilnya sudah pasti. */
function countVote(room) {
  const { yes, no, need, voters } = room.vote;
  if (yes.size >= need) endVote(room, true);
  else if (voters.size - no.size < need) endVote(room, false);
  else sendVote(room);
}

/* ---------- Tic-tac-toe di meja tengah ---------- */

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const INVITE_MS = 30_000;
/** Orang di kursi kiri & kanan meja; yang sedang di Meeting tidak dihitung. */
const atTable = (room) => ['left', 'right'].map((seat) => (
  [...room.players.values()].find((p) => p.seat === seat && p.channel !== 'meeting')));

/** Akhiri ajakan; `result` = declined | cancelled | expired | left, atau null kalau diterima. */
function endInvite(room, result) {
  const { from, to, handle } = room.invite;
  clearTimeout(handle);
  room.invite = null;
  io.to(from).to(to).emit('game_invite', null, result);
}

function startGame(room, x, o) {
  if (room.invite) endInvite(room, null);
  room.game = {
    x: x.id, o: o.id, names: { x: x.name, o: o.name },
    board: Array(9).fill(null), turn: 'x', first: 'x', winner: null, line: null, score: { x: 0, o: 0 },
  };
  io.to(room.code).emit('game', room.game);
}

/** `by` = { id, name } yang keluar. */
function endGame(room, by) {
  room.game = null;
  io.to(room.code).emit('game', null, by);
}

/** Ajakan dan permainan batal begitu salah satu meninggalkan meja, putus, atau masuk Meeting. */
function syncGame(room) {
  const [x, o] = atTable(room).map((p) => p?.id);
  const { game, invite } = room;
  if (invite && !(x && o && [x, o].includes(invite.from) && [x, o].includes(invite.to))) endInvite(room, 'left');
  if (game && (game.x !== x || game.o !== o)) {
    const side = game.x !== x ? 'x' : 'o';
    endGame(room, { id: game[side], name: game.names[side] });
  }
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
    const code = ROOM;
    const token = typeof data.token === 'string' ? data.token.slice(0, 64) : '';
    if (!name) return ack(fail('invalid', 'Isi nama panggilan dulu ya.'));

    if (!has(GENDERS, data.gender)) return ack(fail('invalid', 'Pilih gender dulu ya.'));
    if (!has(COLORS, data.color)) return ack(fail('invalid', 'Pilih warna baju dulu ya.'));

    const ban = banFor(code, token, ip);
    if (ban) {
      return ack(fail('banned', `Kamu dikeluarkan lewat voting. Coba lagi ${Math.ceil((ban.until - Date.now()) / 60_000)} menit lagi.`));
    }

    // Orang yang sama menyambung ulang (refresh / sinyal putus): gantikan sesi lamanya.
    const stale = [...(rooms.get(code)?.players.values() ?? [])].find((p) => p.id === socket.id || p.token === token);
    const taken = takenColors(rooms.get(code)).filter((c) => c !== stale?.color);
    if (taken.length >= MAX_PLAYERS) {
      return ack(fail('room_full', `Ruangan ini sedang penuh, sudah ada ${MAX_PLAYERS} orang di dalam. Coba lagi nanti ya.`));
    }
    if (taken.includes(data.color)) {
      return ack({ ...fail('color_taken', 'Warna itu sudah dipakai. Pilih warna lain ya.'), taken });
    }

    removePlayer(socket); // kalau socket ini masih tercatat dari sebelumnya
    if (stale && stale.id !== socket.id) {
      // Keluarkan sesi lama tanpa menghapus room, supaya chat, musik, dan permainan tetap ada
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
    if (!room) {
      room = {
        code, players: new Map(), saved: openSaved(code), history: [], nextMessageId: Date.now(),
        cat: { combo: 0, at: 0, spot: 0, path: null, duration: 0, arrivesAt: 0, handle: null },
        music: null, game: null, invite: null, vote: null, spared: new Map(),
      };
      rooms.set(code, room);
      scheduleCat(room);
    }

    const others = [...room.players.values()];
    const spawn = SPAWNS.find((s) => others.every((p) => p.spawn !== s)) ?? SPAWNS[0];
    const player = {
      id: socket.id,
      token: token || socket.id,
      ip,
      author: digest(token || socket.id).toString('hex').slice(0, 8), // penanda goresan, tanpa membocorkan token
      spawn,
      name,
      gender: data.gender,
      hair: hairFor(data.gender, data.hair),
      color: data.color,
      seat: null,
      item: null,
      voice: null, // null | 'on' | 'muted'
      channel: null, // salah satu VOICE_CHANNELS selama di voice
      sharing: false, // sedang membagikan layar di meeting
      x: spawn.x,
      y: spawn.y,
      dir: 'down',
    };
    room.players.set(socket.id, player);
    socket.data.code = code;
    socket.join(code);
    socket.leave('lobby');
    syncGame(room);
    ack({
      ok: true, id: socket.id, code, state: roomState(room),
      history: room.history.slice(-LIMITS.history).map((m) => publicMessage(room, m)), vote: voteInfo(room, player),
      notes: room.saved.notes, strokes: room.saved.strokes,
      cat: catInfo(room), music: musicInfo(room), game: room.game,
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
    const message = { key: room.nextMessageId++, id: player.id, name: player.name, color: player.color, text, at: Date.now(), reactions: {} };
    const source = room.history.find((m) => m.key === data.replyTo);
    if (source) message.reply = { key: source.key, name: source.name, text: Array.from(source.text).slice(0, 80).join('') };
    room.history.push(message);
    if (room.history.length > KEEP_MESSAGES) room.history.shift();
    io.to(room.code).emit('chat', publicMessage(room, message));
  });

  onPlayer('react', [3, 8], (data, player, room) => {
    if (!REACTIONS.includes(data.type)) return fail('invalid', 'Reaksi tidak dikenal.');
    const message = room.history.find((m) => m.key === data.key);
    if (!message) return fail('too_old', 'Pesannya sudah terlalu lama.');
    const people = message.reactions[data.type] ??= new Map();
    if (!people.delete(player.token)) people.set(player.token, player.name);
    if (!people.size) delete message.reactions[data.type];
    io.to(room.code).emit('reactions', { key: message.key, reactions: publicMessage(room, message).reactions });
  });

  onPlayer('start_vote', [0.5, 3], (data, player, room) => {
    const target = room.players.get(data.id);
    if (!target || target === player) return fail('invalid', 'Orangnya sudah tidak ada di ruangan.');
    if (room.vote) return fail('busy', 'Masih ada voting yang berjalan.');
    if (room.players.size < VOTE_MIN_PLAYERS) return fail('too_few', `Voting butuh minimal ${VOTE_MIN_PLAYERS} orang di ruangan.`);
    if (room.spared.get(target.token) > Date.now()) return fail('spared', `${target.name} baru saja divoting. Coba lagi beberapa menit lagi.`);
    const voters = new Set([...room.players.values()].filter((p) => p !== target).map((p) => p.token));
    room.vote = {
      token: target.token, ip: target.ip, name: target.name, by: player.name,
      voters, yes: new Set([player.token]), no: new Set(), need: Math.floor(voters.size / 2) + 1,
      endsAt: Date.now() + VOTE_MS,
      handle: setTimeout(() => endVote(room, false), VOTE_MS),
    };
    countVote(room);
  });

  onPlayer('cast_vote', [2, 5], (data, player, room) => {
    const { vote } = room;
    if (!vote) return fail('no_vote', 'Votingnya sudah selesai.');
    if (!voteInfo(room, player).canVote) return fail('no_right', 'Kamu tidak bisa memilih di voting ini.');
    (data.agree === true ? vote.yes : vote.no).add(player.token);
    countVote(room);
  });

  onPlayer('typing', [2, 4], (_data, player, room) => {
    socket.to(room.code).emit('typing', { id: player.id });
  });

  onPlayer('hair', [2, 6], (data, player, room) => {
    if (!has(HAIRS[player.gender], data.hair)) return fail('invalid', 'Gaya rambut tidak dikenal.');
    player.hair = data.hair;
    broadcastState(room);
  });

  onPlayer('emote', [2, 5], (data, player, room) => {
    if (!EMOTES.includes(data.type)) return fail('invalid', 'Emote tidak dikenal.');
    io.to(room.code).emit('emote', { id: player.id, type: data.type });
  });

  /* Voice chat: suaranya langsung antar browser, server hanya mencatat siapa yang ikut & mengantar perkenalan */

  onPlayer('voice', [2, 6], (data, player, room) => {
    if (![null, 'on', 'muted'].includes(data.state)) return fail('invalid', 'Status voice tidak dikenal.');
    const channel = data.state && data.channel;
    if (data.state && !VOICE_CHANNELS.includes(channel)) return fail('invalid', 'Saluran voice tidak dikenal.');
    if (player.voice === data.state && player.channel === channel) return;
    Object.assign(player, { voice: data.state, channel, sharing: player.sharing && channel === 'meeting' });
    if (channel === 'meeting') player.item = null; // ditaruh supaya bisa dipakai yang lain
    if (data.state) socket.emit('turn', turnServers(player)); // harus sampai sebelum `state`, yang memulai sambungan
    broadcastState(room);
  });

  onPlayer('share', [1, 5], (data, player, room) => {
    const on = data.on === true;
    if (on === player.sharing) return;
    if (on) {
      if (player.channel !== 'meeting') return fail('not_in_meeting', 'Masuk ruang meeting dulu untuk berbagi layar.');
      const other = [...room.players.values()].find((p) => p.sharing);
      if (other) return fail('busy', `${other.name} sedang berbagi.`);
    }
    player.sharing = on;
    broadcastState(room);
  });

  // Satu orang baru bisa menyapa 9 orang sekaligus, masing-masing dengan beberapa kandidat alamat
  onPlayer('voice_signal', [40, 300], (data, player, room) => {
    const target = typeof data.to === 'string' ? room.players.get(data.to) : null;
    if (!player.voice || !target?.voice || target === player || target.channel !== player.channel) return fail('not_in_voice', 'Orangnya tidak sedang di voice.');
    const signal = voiceSignal(data.data);
    if (!signal) return fail('invalid', 'Data voice tidak valid.');
    if (signal.kind === 'screen' && !(signal.type === 'offer' ? player.sharing : player.sharing || target.sharing)) {
      return fail('not_sharing', 'Tidak ada layar yang sedang dibagikan.');
    }
    io.to(target.id).emit('voice_signal', { from: player.id, data: signal });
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

  onPlayer('music', [2, 8], (data, player, room) => {
    if (player.seat || Math.hypot(player.x - PLAYER_SPOT.x, player.y - PLAYER_SPOT.y) > ITEM_RANGE) {
      return fail('too_far', 'Dekati piringan hitamnya dulu.');
    }
    const track = data?.track ?? null; // null = matikan
    if (track !== null && !(Number.isInteger(track) && track >= 0 && track < TRACKS.length)) {
      return fail('bad_track', 'Lagu itu tidak ada.');
    }
    if (track === (room.music?.track ?? null)) return; // sudah begitu
    startTrack(room, track, player.name);
  });

  onPlayer('game_invite', [1, 3], (_data, player, room) => {
    const [x, o] = atTable(room);
    if (player !== x && player !== o) return fail('not_seated', 'Duduk dulu di meja tengah.');
    const other = player === x ? o : x;
    if (!other) return fail('alone', 'Butuh dua orang yang duduk di meja tengah, dan tidak sedang di Meeting.');
    if (room.game) return fail('busy', 'Permainannya masih berjalan.');
    if (room.invite?.to === player.id) return startGame(room, x, o); // saling mengajak = setuju
    if (room.invite) return;
    room.invite = { from: player.id, to: other.id, handle: setTimeout(() => endInvite(room, 'expired'), INVITE_MS) };
    io.to(player.id).to(other.id).emit('game_invite', { from: player.id, fromName: player.name, toName: other.name });
  });

  onPlayer('game_answer', [2, 5], (data, player, room) => {
    const { invite } = room;
    if (invite?.from === player.id) endInvite(room, 'cancelled');
    else if (invite?.to !== player.id) return fail('no_invite', 'Ajakannya sudah tidak berlaku.');
    else if (data.accept === true) startGame(room, ...atTable(room));
    else endInvite(room, 'declined');
  });

  onPlayer('game_leave', [2, 5], (_data, player, room) => {
    if (room.game?.x === player.id || room.game?.o === player.id) endGame(room, { id: player.id, name: player.name });
  });

  onPlayer('game_move', [4, 8], (data, player, room) => {
    const { game } = room;
    const side = game?.x === player.id ? 'x' : game?.o === player.id ? 'o' : null;
    if (!side) return fail('not_playing', 'Kamu tidak sedang bermain.');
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
