import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import express from 'express';
import { Server } from 'socket.io';
import {
  BOWL, BREW_MS, CAT_SPEED, CAT_SPOTS, CHORDS, COLORS, EMOTES, FRESHENER_MS, GENDERS, HAIRS, ITEMS, ITEM_RANGE, LIMITS, MAX_PLAYERS, MEETING_SEATS, NOTE_COLORS, PAINT, PET_RANGE, PET_SPOTS, PLAYER_SPOT, PUZZLE, REACTIONS, SEATS, SIP_MS, SIT_RANGE, SPAWNS, TRACKS, VOTE_MIN_PLAYERS, WATER_MS, clampToFloor, clampToMeeting, findPath, hairFor,
} from './public/world.js';
import { BRICKS, MODELS, cleanBrick, currentLayer, landing } from './public/bricks-data.js';
import { LAST, boxAct, boxMoved, boxStep, setBox } from './public/box-data.js';
import { YARN_LAST, setYarn, yarnAct, yarnMoved, yarnStep, yarnTug } from './public/yarn-data.js';
import {
  CHAPTERS, GLYPHS, MIRRORS, QUEST, ROLES, STAGES, inReach, isMirrors, onPlate, postsOf, spotOf, standOf, stepZone, traceBeam, turnerOf,
} from './public/quest-data.js';
import { censor } from './kata-kasar.js';
import { attachSaga } from './saga-server.js';
import { attachBrawl } from './brawl-server.js';
import { attachCouple, whoIs } from './couple-server.js';

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 64;
const CAT_COMBO = 5; // jumlah elusan beruntun sampai kucing berguling
const CAT_COMBO_GAP = 3000; // ms
const CAT_ANGRY_COUNT = 10; // elusan dalam jeda singkat membuat kucing marah
const CAT_ANGRY_WINDOW = 5000; // ms
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(rootDir, 'public');

try {
  process.loadEnvFile(path.join(rootDir, '.env')); // variabel yang sudah ada tidak ditimpa
} catch { /* .env tidak wajib */ }
const PORT = Number(process.env.PORT) || 3000;
const FIRST_PASSWORD = process.env.ROOM_PASSWORD ?? ''; // opsional: kata sandi host ruangan pertama
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 200;
const ROOMS_PER_DAY = Number(process.env.ROOMS_PER_DAY) || 10; // ruangan baru per IP
// Aktifkan hanya di belakang Nginx yang mengisi X-Real-IP sendiri.
const minutes = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback) * 60_000;
const DATA_FILE = path.join(process.env.DATA_DIR || path.join(rootDir, 'data'), 'rooms.json');
const CAT_SECONDS = Number(process.env.CAT_SECONDS) || 90; // jeda rata-rata kucing pindah tempat
const SONG_MS = minutes(process.env.SONG_MINUTES, 4); // lalu pindah ke lagu berikutnya
const KEEP_MESSAGES = 50; // pesan yang masih bisa dibalas & diberi reaksi
const VOTE_MS = (Number(process.env.VOTE_SECONDS) || 45) * 1000;
const VOTE_PAUSE = 3 * 60_000; // jeda sebelum orang yang sama bisa divoting lagi
const BAN_MS = 15 * 60_000;
const HINT_MS = (Number(process.env.HINT_SECONDS) || 120) * 1000; // petualangan: petunjuk ditawarkan setelah selama ini
const MEAL_MS = minutes(process.env.CAT_MEAL_MINUTES, 180); // jeda sampai kucing mau makan lagi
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
/** Pustaka 3D (2 MB) dikirim terkompresi supaya cepat dimuat di HP dan TV. */
const packed = new Map();
app.get(/^\/vendor\/three\/(three\.(?:module|core)\.js)$/, (req, res, next) => {
  const name = req.params[0];
  fs.stat(path.join(rootDir, 'node_modules/three/build', name), (err, info) => {
    if (err) return next();
    res.set({ 'Cache-Control': 'public, max-age=86400', Vary: 'Accept-Encoding', ETag: `"${name}-${info.size}"` });
    if (req.fresh) return res.status(304).end();
    res.type('js');
    if (!req.acceptsEncodings('gzip')) return res.sendFile(name, { root: path.join(rootDir, 'node_modules/three/build'), cacheControl: false });
    if (!packed.has(name)) packed.set(name, gzipSync(fs.readFileSync(path.join(rootDir, 'node_modules/three/build', name))));
    return res.set('Content-Encoding', 'gzip').end(packed.get(name));
  });
});
app.use(express.static(publicDir));

/* Gambar puzzle unggahan. Nama berkasnya acak dan hanya diberitahukan ke orang di ruangannya. */
app.get('/photos/:id', (req, res) => {
  if (!/^[0-9a-f]{32}$/.test(req.params.id)) return res.sendStatus(404);
  res.set({ 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.type('jpg').sendFile(`${req.params.id}.jpg`, { root: PHOTO_DIR }, (err) => {
    if (err && !res.headersSent) res.set('Cache-Control', 'no-store').sendStatus(404);
  });
});
/** Unggahan butuh karcis sekali pakai dari socket, jadi hanya pemain di meja yang bisa mengirim. */
app.post('/photos', (req, res, next) => {
  const ticket = tickets.get(req.query.ticket);
  tickets.delete(req.query.ticket);
  if (!ticket || ticket.until < Date.now()) return res.status(403).json(fail('ticket', 'Unggahannya kedaluwarsa. Coba lagi.'));
  req.ticket = ticket;
  next();
}, express.raw({ type: 'image/jpeg', limit: PUZZLE.photoBytes }), (req, res) => {
  const room = rooms.get(req.ticket.room);
  const player = room?.players.get(req.ticket.player);
  if (!player) return res.status(403).json(fail('not_in_room', 'Kamu sudah tidak di ruangan.'));
  const data = req.body;
  const jpeg = Buffer.isBuffer(data) && data.length > 100 && data.readUIntBE(0, 3) === 0xffd8ff;
  if (!jpeg) return res.status(400).json(fail('invalid', 'Berkas itu bukan gambar yang didukung.'));
  const forNote = req.ticket.kind === 'note';
  const photos = room.saved.photos ??= [];
  if (!forNote && photos.length >= PUZZLE.maxPhotos) return res.status(409).json(fail('full', photosFull));
  const id = randomBytes(16).toString('hex');
  try {
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    fs.writeFileSync(path.join(PHOTO_DIR, `${id}.jpg`), data);
  } catch (err) {
    console.error('Gagal menyimpan gambar:', err.message);
    return res.status(500).json(fail('save_failed', 'Gambarnya gagal disimpan di server. Coba lagi.'));
  }
  if (!forNote) {
    photos.push({ id, name: player.name, by: player.author });
    save(room);
    sendPhotos(room);
  }
  res.json({ ok: true, id });
});
app.use((err, _req, res, next) => {
  if (err.type !== 'entity.too.large') return next(err);
  res.status(413).json(fail('too_large', 'Gambarnya terlalu besar.'));
});

let holidayCache = { at: 0, data: [] };
app.get('/api/holidays', async (_req, res) => {
  const now = Date.now();
  if (holidayCache.data.length && now - holidayCache.at < 6 * 3600_000) {
    return res.json({ ok: true, data: holidayCache.data });
  }
  try {
    const health = await fetch('https://app.opica.id/api-libur/api/health', { signal: AbortSignal.timeout(5000) }).then((r) => r.json());
    if (health?.status !== 'ok') throw new Error('unhealthy');
    const body = await fetch('https://app.opica.id/api-libur/api', { signal: AbortSignal.timeout(6000) }).then((r) => r.json());
    const list = Array.isArray(body?.data) ? body.data : [];
    holidayCache = { at: now, data: list };
    res.json({ ok: true, data: list });
  } catch {
    res.json({ ok: false, data: holidayCache.data });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 32_000, // perkenalan share layar bisa belasan KB
  // Koneksi mati terdeteksi dalam ±18 detik supaya kursi di room tidak "tersangkut".
  pingInterval: 10_000,
  pingTimeout: 8_000,
});

/**
 * id -> { code: id, players: Map<socketId, Player>, saved, history, cat, music, game, invite, vote, spared }
 * `saved` (catatan, gambar, puzzle & rakitan balok) ditulis ke disk. Sisanya hanya di memory dan hilang saat room kosong,
 * termasuk `history`: beberapa pesan chat terakhir untuk orang yang baru masuk.
 */
const rooms = new Map();
const FIRST_ROOM = 'UTAMA'; // id ruangan dari versi lama; juga kunci catatannya, jadi jangan diganti

/* ---------- Ruangan: kata sandi host & kode undangan ---------- */

const KEEP_MS = 60 * 24 * 3600_000; // ruangan yang 60 hari tidak dipakai dibersihkan
const ACCESS_FILE = path.join(path.dirname(DATA_FILE), 'access.json');
const PHOTO_DIR = path.join(path.dirname(DATA_FILE), 'photos');
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa I, L, O, 0, 1
const MAX_OLD_CODES = 20;
const homes = new Map(); // id -> { id, salt, hash, code, old, usedAt }

const hashPassword = (password, salt) => scryptSync(password, salt, 32).toString('hex');
const newPassword = (password) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
};
const passwordValid = (value) => typeof value === 'string' && value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX;
const passwordOk = (home, value) => typeof value === 'string' && value.length <= 200
  && timingSafeEqual(Buffer.from(hashPassword(value, home.salt), 'hex'), Buffer.from(home.hash, 'hex'));

/** Kode lama tetap mengenali ruangannya untuk host (yang masih harus tahu kata sandinya), tapi tidak untuk tamu. */
function findHome(value, asHost) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const code = value.toUpperCase().replace(/[\s-]/g, '');
  return [...homes.values()].find((h) => h.code === code || (asHost && h.old.includes(code))) ?? null;
}
function newCode() {
  let code;
  do code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(''); while (findHome(code, true));
  return code;
}

function writeHomes(list) {
  try {
    fs.mkdirSync(path.dirname(ACCESS_FILE), { recursive: true });
    fs.writeFileSync(`${ACCESS_FILE}.tmp`, JSON.stringify({ rooms: list }), { mode: 0o600 });
    fs.renameSync(`${ACCESS_FILE}.tmp`, ACCESS_FILE);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan data ruangan:', err.message);
    return false;
  }
}
/** Simpan dulu, baru berlaku. Mengembalikan false kalau gagal menulis. */
function saveHome(home) {
  if (!writeHomes([...new Map(homes).set(home.id, home).values()])) return false;
  homes.set(home.id, home);
  return true;
}

try {
  const data = JSON.parse(fs.readFileSync(ACCESS_FILE, 'utf8'));
  // Versi lama hanya punya satu ruangan, tanpa daftar
  const list = Array.isArray(data?.rooms) ? data.rooms : [{ ...data, id: FIRST_ROOM, old: [], usedAt: Date.now() }];
  for (const h of list) {
    if (![h.id, h.salt, h.hash, h.code].every((v) => typeof v === 'string' && v)) throw new Error('isinya tidak lengkap');
    homes.set(h.id, h);
  }
} catch (err) {
  if (err.code !== 'ENOENT') {
    // Jangan lanjut: menyimpan ruangan baru akan menimpa ruangan yang tidak terbaca
    console.error(`${ACCESS_FILE} tidak terbaca (${err.message}). Perbaiki, atau pindahkan untuk mulai dari kosong.`);
    process.exit(1);
  }
}
if (!homes.size && FIRST_PASSWORD) {
  const home = { id: FIRST_ROOM, ...newPassword(FIRST_PASSWORD), code: newCode(), old: [], usedAt: Date.now() };
  if (!saveHome(home)) process.exit(1);
  console.log(`Ruangan pertama dibuat dengan ROOM_PASSWORD. Kode ruangannya: ${home.code}`);
}

const deletePhoto = (id) => fs.rm(path.join(PHOTO_DIR, `${id}.jpg`), { force: true }, (err) => {
  if (err) console.error('Gagal menghapus gambar:', err.message);
});

function removeUnusedRooms() {
  const unused = [...homes.values()].filter((h) => !rooms.has(h.id) && Date.now() - h.usedAt > KEEP_MS);
  if (!unused.length || !writeHomes([...homes.values()].filter((h) => !unused.includes(h)))) return;
  for (const { id } of unused) {
    homes.delete(id);
    for (const photo of savedRooms.get(id)?.photos ?? []) deletePhoto(photo.id);
    for (const note of savedRooms.get(id)?.notes ?? []) if (note.photo) deletePhoto(note.photo);
    savedRooms.delete(id);
  }
  writeSaved();
}
setInterval(removeUnusedRooms, 3600_000).unref();

/** Kode undangan hanya dikirim ke host. */
function sendCode(room) {
  const { code } = homes.get(room.code);
  for (const p of room.players.values()) if (p.host) io.to(p.id).emit('access', { code });
}

/* ---------- Penyimpanan catatan & gambar ---------- */

const savedRooms = new Map(); // code -> { notes, nextNoteId, strokes, puzzle, bricks, photos, quest, usedAt }

try {
  for (const [code, s] of Object.entries(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')))) {
    if (homes.has(code) || Date.now() - s.usedAt < KEEP_MS) savedRooms.set(code, s);
  }
} catch (err) {
  if (err.code !== 'ENOENT') {
    console.error(`Data lama tidak terbaca (${err.message}). Salinannya disimpan sebagai ${DATA_FILE}.rusak`);
    try { fs.renameSync(DATA_FILE, `${DATA_FILE}.rusak`); } catch { /* tidak bisa disalin */ }
  }
}

const hasContent = (s) => Boolean(s.notes.length || s.strokes.length || s.puzzle || s.bricks || s.photos?.length || s.quest || s.saga || s.gifts?.length || s.couple || s.cat || s.films?.length);

let saveTimer = null;
function writeSaved() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const used = [...savedRooms].filter(([, s]) => hasContent(s))
    .sort((a, b) => b[1].usedAt - a[1].usedAt).slice(0, MAX_ROOMS);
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
function cleanText(value, max, allowExplicit = false) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const trimmed = Array.from(text).slice(0, max).join('').trim();
  return allowExplicit ? trimmed : censor(trimmed);
}

const publicPlayer = ({ id, name, gender, hair, color, seat, item, voice, channel, sharing, meetingSeat, meetingAt, x, y, dir, mate, touch }) => ({
  id, name, gender, hair, color, seat, item, voice, channel, sharing, meetingSeat, meetingAt, x, y, dir, mate, touch,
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
  explicit: Boolean(room.explicit),
  players: [...room.players.values()].map(publicPlayer),
});

const broadcastState = (room) => {
  syncGame(room);
  io.to(room.code).emit('state', roomState(room));
};

const takenColors = (room) => [...(room?.players.values() ?? [])].map((p) => p.color);

const digest = (text) => createHash('sha256').update(text).digest();

/** Hitungan per IP yang kembali ke nol setelah `windowMs`. */
function createCounter(windowMs) {
  const entries = new Map(); // ip -> { count, resetAt }
  setInterval(() => {
    for (const [ip, e] of entries) if (e.resetAt < Date.now()) entries.delete(ip);
  }, 60_000).unref();
  const active = (ip) => (entries.get(ip)?.resetAt > Date.now() ? entries.get(ip) : null);
  return {
    count: (ip) => active(ip)?.count ?? 0,
    add(ip) {
      const e = active(ip) ?? { count: 0, resetAt: Date.now() + windowMs };
      e.count++;
      entries.set(ip, e);
    },
  };
}
const MAX_FAILS = 10; // cegah tebak-tebakan kode & kata sandi
const failures = createCounter(5 * 60_000);
const creations = createCounter(24 * 3600_000);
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
    clearTimeout(room.ambient?.gallon);
    clearTimeout(room.ambient?.freshener);
    couple.close(room);
    rooms.delete(room.code);
    if (!hasContent(room.saved)) savedRooms.delete(room.code);
  } else broadcastState(room);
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

/** `to` = tempat yang dituju; tanpa itu kucing memilih sendiri. */
function moveCat(room, to = null) {
  const { cat } = room;
  if (cat.spot === to) return;
  if (to === null && Date.now() - cat.at < 8000) return scheduleCat(room, 0.2); // sedang dielus, jangan pergi dulu
  const seated = new Set([...room.players.values()].filter((p) => p.seat).map((p) => SEATS[p.seat].kind));
  const others = CAT_SPOTS.map((_, i) => i).filter((i) => i !== cat.spot && CAT_SPOTS[i] !== BOWL);
  const cozy = others.filter((i) => seated.has(CAT_SPOTS[i].kind));
  const pool = cozy.length && Math.random() < 0.75 ? cozy : others;
  const wanted = Math.random() < 0.6 ? couple.catWants(room, others) : null; // menyusul orang kesayangannya
  const next = to ?? wanted ?? pool[Math.floor(Math.random() * pool.length)];
  const from = CAT_SPOTS[cat.spot];
  const { x, y } = CAT_SPOTS[next];
  const points = [{ x: from.x, y: from.y }, ...findPath(from, { x, y }), { x, y }];
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  Object.assign(cat, { spot: next, path: points, duration: (length / CAT_SPEED) * 1000, combo: 0 });
  cat.arrivesAt = Date.now() + cat.duration;
  io.to(room.code).emit('cat', catInfo(room));
  scheduleCat(room, to === null ? undefined : 0.35);
}

function scheduleAmbient(room, kind) {
  const delay = 5000 + Math.random() * 115_000;
  room.ambient[kind] = setTimeout(() => {
    if (!rooms.has(room.code)) return;
    const now = Date.now();
    if (now < room.ambient.busyUntil) {
      const wait = room.ambient.busyUntil - now + 500 + Math.random() * 4500;
      room.ambient[kind] = setTimeout(() => {
        if (!rooms.has(room.code)) return;
        scheduleAmbient(room, kind);
      }, wait);
      return;
    }
    const duration = kind === 'freshener' ? FRESHENER_MS : WATER_MS;
    room.ambient.busyUntil = now + duration + 5000; // durasi SFX + 5 detik jeda anti-overlap
    const shocked = kind === 'freshener' && Math.random() < 0.2;
    io.to(room.code).emit('ambient', { kind, shocked });
    scheduleAmbient(room, kind);
  }, delay);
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
  banish(room, vote);
}

/** Keluarkan dan tolak selama BAN_MS. `by` = nama host, atau null kalau lewat voting. */
function banish(room, { token, ip }, by = null) {
  const target = [...room.players.values()].find((p) => p.token === token);
  const shared = [...room.players.values()].some((p) => p !== target && p.ip === ip);
  bans.push({ code: room.code, token, ip: shared ? null : ip, until: Date.now() + BAN_MS });
  const socket = target && io.sockets.sockets.get(target.id);
  if (!socket) return;
  socket.emit('kicked', { minutes: BAN_MS / 60_000, by });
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
  for (const [i, id] of room.holds) {
    if (id === x || id === o) continue;
    room.holds.delete(i); // ditinggal pemegangnya: kepingnya tergeletak di posisi terakhir
    toTable(room, 'puzzle_piece', pieceInfo(room, i));
  }
  for (const id of room.questOpen) if (!room.players.has(id)) closeQuest(room, id);
  saga.sync(room);
  brawl.sync(room);
  couple.sync(room);
}

/* ---------- Petualangan "Di Balik Jam Dinding" ---------- */

const HINTS = [[
  'Si Gema melihat simbol melayang di atas jurang. Sebutkan simbolnya, lalu Si Terang berdiri di tempat lentera dan memilih simbol yang sama.',
  'Si Terang melihat salah satu lonceng di pulau bercahaya. Beri tahu Si Gema lonceng yang mana.',
  'Tempat lentera yang baru muncul di sebelah yang lama. Simbolnya juga baru, dan lagi-lagi hanya Si Gema yang melihatnya.',
  'Ada tuas di atas dan di bawah, dua-duanya di sisi kanan. Kalian perlu siap di tuas masing-masing.',
  'Seberangi jembatan besi, lalu masing-masing berdiri di satu pelat di depan pintu jam.',
], [
  'Si Terang berdiri di depan sebuah roda dan menyebutkan simbolnya. Si Gema tahu simbol tujuannya, lalu memutar engkol bernomor sama sampai cocok.',
  'Dua engkol sekarang ikut memutar roda sebelahnya. Mulai dari roda di ujung yang tidak ikut terputar oleh engkol lain, lalu lanjut ke sebelahnya.',
  'Perannya terbalik. Sekarang Si Gema yang berdiri di depan roda dan menyebutkan simbolnya, Si Terang yang memutar.',
  'Seberangi jembatan besi, lalu masing-masing berdiri di satu pelat di depan pintu jam.',
], [
  'Si Terang berdiri di tempat lentera supaya melihat cahaya dan arah cermin. Si Gema tahu kristal yang benar. Sebutkan nomor cermin yang perlu diputar.',
  'Samakan lebarnya dulu: hitung garis yang dicapai bandul. Lalu samakan temponya sambil menghitung bareng. Kalau sudah sama, Si Gema memukul gong.',
  'Perannya terbalik. Si Gema berdiri di tempat garpu tala dan melihat gelombangnya, Si Terang memutar cermin dan tahu kristal yang benar.',
  'Seberangi jembatan besi, lalu masing-masing berdiri di satu pelat di depan pintu jam.',
], [
  'Yang besar menggendong yang kecil, lalu melemparnya ke rak dari tanda panah. Yang kecil menurunkan tali di ujung kanan.',
  'Berdiri di dua cermin ungu di rak tengah, satu orang satu.',
  'Ukuran kalian sudah bertukar. Gendong dan lempar lagi ke rak paling atas, lalu turunkan tali di ujung kiri.',
  'Naik ke rak paling atas, lalu masing-masing berdiri di satu pelat di depan pintu.',
  'Yang kecil berdiri di tuts di bawah rak yang ada nadanya. Yang besar menginjak tuts tepat di sebelahnya.',
  'Injak tuts yang menyala, bergantian: yang besar, lalu yang kecil.',
  'Berdiri di dua cermin ungu di lantai, satu orang satu.',
  'Penumpang ada di pinggir rel. Yang besar mengarahkan rel ke sana dengan tuas, yang kecil menjalankan keretanya.',
  'Arahkan tuas di kiri atas ke tengah, lalu yang besar menahan rel yang putus selama kereta lewat.',
  'Yang besar mengambil balok, drum, dan buku. Yang kecil mengambil koin, kancing, dan cincin di celah lantai. Taruh semuanya di sarang.',
  'Yang besar berdiri di bawah sayap kiri dan menahannya. Selama ditahan, yang kecil memanjat dari sebelahnya.',
  'Ketuk bagian yang menyala. Mulai dari yang besar di perut, lalu yang kecil di kepala, bergantian.',
  'Masing-masing memilih satu gaya. Mau kompak? Sepakati dulu lewat voice.',
], [
  'Kancing diambil dengan mendekatinya. Kalau benang nyangkut di gulungan, saling mendekat supaya lepas.',
  'Dua pelat ada di dekat pintu atas. Berdiri satu orang satu.',
  'Yang satu mengetuk gulungan besar untuk pegangan dan diam di sana. Yang lain mengetuk ujung rak untuk berayun.',
  'Yang sudah di atas pegangan di gulungan di raknya, supaya temannya bisa menyusul.',
  'Dua pelat ada di rak paling atas. Berdiri satu orang satu.',
  'Satu naik ketapel. Yang lain mundur ke arah berlawanan dari keranjang, lihat lingkaran putihnya, lalu tekan Lepas!',
  'Dua pelat ada di lapangan bawah. Berdiri satu orang satu.',
  'Jalan satu per satu. Kalau batangnya menguning, berhenti dan tekan Elus kucing beberapa kali.',
  'Bolanya selalu di tengah kalian berdua. Berdirilah di dua sisi lingkaran yang menyala.',
]];
const pick = (list) => list[randomInt(list.length)];
/** Bab 4 dan 5 punya aturan sendiri; `gift` = hadiah yang muncul di ruangan setelah tamat. */
const STORIES = {
  3: { last: LAST, act: boxAct, moved: boxMoved, step: boxStep, gift: 'music' },
  4: { last: YARN_LAST, act: yarnAct, moved: yarnMoved, step: yarnStep, gift: 'ribbon' },
};

/** Teka-teki berikutnya di bab 2 dan 3. Setelah yang terakhir, jembatannya turun. */
function setStage(quest, stage) {
  if (quest.chapter === 3) {
    quest.big ??= 'terang';
    setBox(quest, stage);
    return;
  }
  if (quest.chapter === 4) {
    setYarn(quest, stage);
    return;
  }
  quest.stage = stage;
  if (stage >= STAGES) {
    quest.bridge = true;
  } else if (quest.chapter === 1) {
    quest.target = QUEST.wheels.map(() => randomInt(GLYPHS.length));
    quest.wheels = quest.target.map((g) => (g + 1 + randomInt(GLYPHS.length - 1)) % GLYPHS.length);
    // Tahap kedua: dua engkol ikut memutar roda sebelahnya, ke kanan atau ke kiri. Selalu bisa diselesaikan berurutan.
    quest.link = stage === 1 ? pick([1, -1]) : 0;
  } else if (stage === 1) {
    quest.shadow = [randomInt(3), randomInt(3)];
    quest.swing = quest.shadow.map((v) => (v + 1 + randomInt(2)) % 3);
  } else {
    const all = Array.from({ length: 2 ** MIRRORS.length }, (_, n) => MIRRORS.map((_m, i) => (n >> i) & 1));
    const far = new Map(); // kristal -> paling sedikit berapa cermin yang harus diputar
    do {
      quest.mirrors = pick(all);
      far.clear();
      for (const m of all) {
        const { exit } = traceBeam(m, stage);
        far.set(exit, Math.min(far.get(exit) ?? 9, m.filter((v, i) => v !== quest.mirrors[i]).length));
      }
    } while (![...far.values()].some((n) => n >= 2));
    quest.crystal = pick([...far].filter(([, n]) => n >= 2).map(([exit]) => exit));
  }
}
function newQuest(chapter = 0) {
  const first = pick(GLYPHS);
  const quest = {
    chapter, game: randomBytes(4).toString('hex'),
    pos: chapter
      ? { terang: { ...QUEST.apart.terang, zone: 'start' }, gema: { ...QUEST.apart.gema, zone: 'top' } }
      : { terang: { ...QUEST.spawn.terang, zone: 'start' }, gema: { ...QUEST.spawn.gema, zone: 'start' } },
    signs: chapter ? [] : [first, pick(GLYPHS.filter((g) => g !== first))], bell: randomInt(QUEST.bells.length),
    turns: [0, 0, 0], won: null, // putaran tiap roda; susunan terakhir yang benar
    glyph: null, raised: false, bridge: false, done: false, ready: { terang: false, gema: false },
    step: 0, hints: 0, votes: [], stepAt: Date.now(),
  };
  if (chapter) setStage(quest, 0);
  return quest;
}
/** Bosan di tengah jalan tidak apa-apa: bab yang ditinggal disimpan di `questShelf`. */
function switchChapter(room, chapter) {
  const { saved } = room;
  const shelf = saved.questShelf ??= {};
  shelf[saved.quest.chapter] = saved.quest;
  saved.quest = shelf[chapter] && !shelf[chapter].done ? shelf[chapter] : newQuest(chapter);
  delete shelf[chapter];
  Object.assign(saved.quest, { stepAt: Date.now(), votes: [], ready: { terang: false, gema: false } });
}
function freeRoles(room) {
  room.questSlots = { terang: null, gema: null };
  room.saved.quest.ready = { terang: false, gema: false };
  callQuest(room, null);
}
const roleOf = (room, id) => Object.keys(ROLES).find((role) => room.questSlots[role] === id) ?? null;
const questPlaying = (room) => Object.values(room.questSlots).every(Boolean);

/** Jembatan cahaya menyala selama Si Terang di tempatnya dengan simbol yang tepat, dan tidak padam selama diinjak. */
function questLight(quest) {
  const stand = standOf(quest.pos.terang);
  const lit = quest.signs.map((sign, i) => stand === i && quest.glyph === sign && (!i || quest.raised));
  return { lit, solid: lit.map((on, i) => on || quest.pos.gema.zone === `light${i}`) };
}
const questState = (quest) => ({ ...quest, ...questLight(quest) });
/** Rahasia bab 2 dan 3: yang memutar tahu tujuannya, yang melihat tahu keadaannya. */
function stageView(quest, role) {
  const { chapter, stage, turns, won } = quest;
  if (!chapter) return { turns: [] };
  if (STORIES[chapter]) {
    const { trip, picks, ...box } = quest.box;
    if (trip !== undefined) box.trip = trip && { ...trip, elapsed: Date.now() - trip.at };
    if (picks) { // gaya dansa teman baru terlihat setelah dua-duanya memilih
      box.mine = picks[role] ?? null;
      box.waiting = Object.entries(picks).some(([r, pick]) => r !== role && pick !== null);
    }
    return { stage, spot: -1, turns, won, big: quest.big, warp: quest.warp, box };
  }
  const spot = spotOf(quest);
  const view = { stage, spot, turns, won };
  if (!role || stage >= STAGES) return view;
  const turner = role === turnerOf(stage);
  if (chapter === 1) return turner ? { ...view, target: quest.target } : { ...view, faces: quest.wheels.map((g, i) => (i === spot ? g : null)) };
  if (stage === 1) return role === 'terang' ? { ...view, swing: quest.swing } : { ...view, shadow: quest.shadow };
  return turner ? { ...view, crystal: quest.crystal } : { ...view, mirrors: spot === 0 ? quest.mirrors : null };
}
/** Tiap peran hanya menerima rahasianya sendiri. */
function questView(room, id) {
  const { quest } = room.saved;
  const role = roleOf(room, id);
  const slots = Object.fromEntries(Object.entries(room.questSlots).map(([r, pid]) => [r, pid && { id: pid, name: room.players.get(pid)?.name ?? '' }]));
  const { chapter, game, pos, glyph, raised, bridge, done, ready, step, hints, votes, stepAt } = quest;
  return {
    chapter, finished: room.saved.questDone ?? [],
    game, pos, glyph, raised, bridge, done, ready, step, role, slots, ...questLight(quest), ...stageView(quest, role),
    playing: questPlaying(room),
    signs: role === 'gema' && !chapter ? quest.signs.map((s, i) => (step === [0, 2][i] ? s : null)) : null,
    bell: role === 'terang' && !chapter && step === 1 ? quest.bell : null,
    hint: hints ? HINTS[chapter][step] : null, voted: votes.includes(role), asked: votes.length > 0,
    stepFor: Date.now() - stepAt, hintAfter: HINT_MS,
  };
}
function sendQuest(room) {
  for (const id of room.questOpen) io.to(id).emit('quest', questView(room, id));
}
/** Ajakan untuk yang belum membuka petualangan; null = sudah tidak ada yang menunggu. */
function callQuest(room, name) {
  for (const p of room.players.values()) if (!room.questOpen.has(p.id)) io.to(p.id).emit('quest_call', name);
}
/** Kejadian sesaat (lompat, nada, klakson) untuk semua yang menonton petualangan. */
const questFx = (room) => (info) => {
  for (const id of room.questOpen) io.to(id).emit('quest_fx', info);
};
function closeQuest(room, id) {
  if (!room.questOpen.delete(id)) return;
  const role = roleOf(room, id);
  if (role) {
    room.questSlots[role] = null;
    room.saved.quest.ready = { terang: false, gema: false };
    if (!Object.values(room.questSlots).some(Boolean)) callQuest(room, null);
  }
  sendQuest(room);
}
/** Hadiah tamat yang menetap di ruang tamu. */
function giveGift(room, gift) {
  const { saved } = room;
  if (saved.gifts?.includes(gift)) return;
  saved.gifts = [...(saved.gifts ?? []), gift];
  io.to(room.code).emit('gifts', saved.gifts);
}
/** Dipanggil setelah sesuatu berubah: hitung langkahnya, lalu kabari keduanya. */
function advanceQuest(room) {
  const { quest } = room.saved;
  const { pos, ready } = quest;
  for (const role of Object.keys(ROLES)) if (ready[role] && !inReach(pos[role], QUEST.winches[role])) ready[role] = false;
  if (ready.terang && ready.gema) quest.bridge = true;
  if (quest.chapter === 1 && quest.stage < STAGES && quest.wheels.every((g, i) => g === quest.target[i])) {
    quest.won = { stage: quest.stage, wheels: quest.wheels };
    setStage(quest, quest.stage + 1);
  } else if (isMirrors(quest) && spotOf(quest) === 0 && traceBeam(quest.mirrors, quest.stage).exit === quest.crystal) {
    quest.won = { stage: quest.stage, mirrors: quest.mirrors, crystal: quest.crystal };
    setStage(quest, quest.stage + 1);
  }
  const plates = [onPlate(pos.terang), onPlate(pos.gema)];
  const story = STORIES[quest.chapter];
  if ((story && quest.stage >= story.last) || (quest.bridge && plates.every((p) => p >= 0) && plates[0] !== plates[1])) {
    quest.done = true;
    if (story) giveGift(room, story.gift);
    room.saved.questDone = [...new Set([...(room.saved.questDone ?? []), quest.chapter])];
  }
  const step = story ? story.step(quest) : quest.chapter ? quest.stage + (quest.done ? 1 : 0) : quest.done ? 5 : quest.bridge ? 4 : quest.raised ? (pos.gema.zone === 'top' ? 3 : 2) : pos.gema.zone === 'island' ? 1 : 0;
  if (step > quest.step) Object.assign(quest, { step, hints: 0, votes: [], stepAt: Date.now() }); // tidak mundur walau Si Gema berbalik
  save(room);
  sendQuest(room);
}

/* ---------- Puzzle bersama di meja tengah ---------- */

function toTable(room, event, ...args) {
  for (const p of atTable(room)) if (p) io.to(p.id).emit(event, ...args);
}

const pieceInfo = (room, i) => ({ i, ...room.saved.puzzle.pieces[i], by: room.holds.get(i) ?? null });
const puzzleInfo = (room) => {
  const { puzzle } = room.saved;
  return puzzle ? { ...puzzle, pieces: puzzle.pieces.map((_, i) => pieceInfo(room, i)) } : null;
};

/** Rakitan memakai model hanya menyimpan nomor baloknya; rakitan bebas (`model` null) menyimpan semuanya. */
const bricksInfo = ({ saved: { bricks } }) => bricks && {
  model: bricks.model,
  bricks: bricks.model ? bricks.placed.map((n) => ({ ...MODELS[bricks.model].bricks[n], n })) : bricks.placed,
};
const toPartner = (room, player, event, data) => {
  const other = atTable(room).find((p) => p && p !== player);
  if (other) io.to(other.id).emit(event, data);
};

const tickets = new Map(); // karcis unggah -> { room, player, until }
const photosFull = `Sudah ada ${PUZZLE.maxPhotos} gambar. Hapus salah satu dulu.`;
/** Yang boleh menghapus: host dan pengunggahnya. */
const mayRemove = (player, photo) => player.host || photo.by === player.author;
const photosFor = (room, player) => (room.saved.photos ?? []).map((p) => ({ id: p.id, name: p.name, removable: mayRemove(player, p) }));
function sendPhotos(room) {
  for (const p of atTable(room)) if (p) io.to(p.id).emit('puzzle_photos', photosFor(room, p));
}

/** Keping disebar acak di bawah bingkai. */
function newPuzzle(picture, size) {
  const [cols, rows] = PUZZLE.sizes[size];
  const count = cols * rows;
  const top = PUZZLE.y + PUZZLE.ph + 15;
  const across = Math.ceil(Math.sqrt((count * PUZZLE.w) / (PUZZLE.h - top)));
  const down = Math.ceil(count / across);
  const cellW = PUZZLE.w / across;
  const cellH = (PUZZLE.h - top) / down;
  const slots = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return {
    picture, size, seed: randomInt(2 ** 31),
    pieces: slots.map((slot, z) => ({
      x: Math.round(((slot % across) + 0.4 + Math.random() * 0.2) * cellW),
      y: Math.round(top + (Math.floor(slot / across) + 0.4 + Math.random() * 0.2) * cellH),
      z, placed: false,
    })),
  };
}

/** Pindahkan keping yang sedang dipegang pemain; false kalau datanya tidak sah. */
function movePiece(room, player, { i, x, y }) {
  if (!Number.isInteger(i) || room.holds.get(i) !== player.id || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const inside = (v, max) => Math.round(Math.max(20, Math.min(max - 20, v)));
  Object.assign(room.saved.puzzle.pieces[i], { x: inside(x, PUZZLE.w), y: inside(y, PUZZLE.h) });
  return true;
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

/** Satu pesan yang rusak tidak boleh menjatuhkan server untuk semua ruangan. */
function safely(event, ack, run) {
  try {
    run();
  } catch (err) {
    console.error(`Gagal memproses ${event}:`, err);
    ack?.(fail('server_error', 'Ada yang tidak beres di server. Coba lagi ya.'));
  }
}

/* ---------- Petualangan 3D "Rumah Pukul 11.11" ---------- */

const saga = attachSaga({ io, save, fail, hintMs: HINT_MS, onEnd: (room) => giveGift(room, 'clock') });
const brawl = attachBrawl({ io, fail });

/* ---------- Kita berdua ---------- */

const couple = attachCouple({
  io, save, fail, cleanText, broadcast: broadcastState, moveCat, startTrack, mealMs: MEAL_MS,
});
/** Surat yang waktunya tiba dan hari yang berganti muncul tanpa perlu masuk ulang. */
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.saved.couple || room.saved.cat) safely('us_tick', null, () => couple.tick(room));
  }
}, 15_000).unref();

/* ---------- Socket.io ---------- */

io.on('connection', (socket) => {
  const allow = createLimiter();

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
      safely(event, ack, () => ack(handler(data, player, room) ?? { ok: true }));
    });
  }

  const join = (data, ack) => {
    if (!allow('join_room', 1, 6)) return ack(fail('rate_limited', 'Terlalu banyak percobaan. Tunggu sebentar.'));
    if (!data || typeof data !== 'object') return ack(fail('invalid', 'Data tidak valid.'));

    const ip = clientIp(socket);
    if (failures.count(ip) >= MAX_FAILS) {
      return ack(fail('locked', 'Terlalu banyak percobaan yang salah. Coba lagi beberapa menit lagi.'));
    }
    const creating = data.mode === 'create';
    if (!creating && data.mode !== 'guest' && data.mode !== 'host') return ack(fail('old_page', 'Aplikasinya baru diperbarui. Muat ulang halaman ini ya.'));
    let home;
    if (creating) {
      if (!passwordValid(data.password)) return ack(fail('invalid', `Kata sandinya minimal ${PASSWORD_MIN} karakter ya.`));
      if (homes.size >= MAX_ROOMS) return ack(fail('server_full', 'Server ini sudah penuh, belum bisa membuat ruangan baru.'));
      if (creations.count(ip) >= ROOMS_PER_DAY) return ack(fail('too_many_rooms', 'Kamu sudah membuat banyak ruangan hari ini. Coba lagi besok.'));
      home = { id: `r-${randomBytes(8).toString('hex')}`, code: newCode(), old: [], explicit: Boolean(data.explicit), usedAt: 0 }; // baru disimpan setelah isian lain sah
    } else {
      const asHost = data.mode === 'host';
      home = findHome(data.code, asHost);
      if (!home) {
        failures.add(ip);
        return ack(fail('wrong_code', asHost ? 'Kode ruangannya tidak ditemukan.' : 'Kode undangannya salah atau sudah diganti. Minta kode terbaru ke host-nya.'));
      }
      if (asHost && !passwordOk(home, data.password)) {
        failures.add(ip);
        return ack(fail('wrong_password', 'Kode ruangannya benar, tapi kata sandi host-nya salah.'));
      }
    }

    const name = cleanText(data.name, LIMITS.name, Boolean(home.explicit));
    const code = home.id;
    const token = typeof data.token === 'string' ? data.token.slice(0, 64) : '';
    if (!name) return ack(fail('invalid', 'Isi nama panggilan dulu ya.'));

    if (!has(GENDERS, data.gender)) return ack(fail('invalid', 'Pilih gender dulu ya.'));
    if (!has(COLORS, data.color)) return ack(fail('invalid', 'Pilih warna baju dulu ya.'));

    const ban = banFor(code, token, ip);
    if (ban) {
      return ack(fail('banned', `Kamu sedang dikeluarkan dari ruangan. Coba lagi ${Math.ceil((ban.until - Date.now()) / 60_000)} menit lagi.`));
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

    if (creating || Date.now() - home.usedAt > 3600_000) {
      const saved = saveHome({ ...home, ...(creating && newPassword(data.password)), usedAt: Date.now() });
      if (creating && !saved) return ack(fail('save_failed', 'Ruangannya gagal disimpan di server. Coba lagi.'));
      if (creating) creations.add(ip);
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
        code, explicit: Boolean(home.explicit), players: new Map(), saved: openSaved(code), history: [], nextMessageId: Date.now(),
        cat: { combo: 0, at: 0, spot: 0, path: null, duration: 0, arrivesAt: 0, handle: null },
        ambient: { busyUntil: 0, gallon: null, freshener: null },
        music: null, game: null, invite: null, vote: null, spared: new Map(),
        questSlots: { terang: null, gema: null }, // id pemain tiap peran
        questOpen: new Set(), // yang sedang membuka petualangan
        holds: new Map(), // nomor keping puzzle -> id pemegangnya
      };
      rooms.set(code, room);
      scheduleCat(room);
      scheduleAmbient(room, 'gallon');
      scheduleAmbient(room, 'freshener');
    }

    const others = [...room.players.values()];
    const spawn = SPAWNS.find((s) => others.every((p) => p.spawn !== s)) ?? SPAWNS[0];
    const player = {
      id: socket.id,
      token: token || socket.id,
      ip,
      host: data.mode !== 'guest', // boleh melihat kode undangan & mengganti kata sandi
      who: whoIs(data.device, token || socket.id), // penanda perangkat, tetap sama setelah browser ditutup
      mate: null, // 0 | 1 kalau termasuk pasangan di ruangan ini
      touch: null, // gestur berdua yang sedang berjalan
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
      meetingSeat: null, // nomor kursi di ruang meeting
      meetingAt: null, // { x, y, dir } selama berdiri di ruang meeting
      x: spawn.x,
      y: spawn.y,
      dir: 'down',
    };
    room.players.set(socket.id, player);
    socket.data.code = code;
    socket.join(code);
    syncGame(room);
    ack({
      ok: true, id: socket.id, code, state: roomState(room),
      history: room.history.slice(-LIMITS.history).map((m) => publicMessage(room, m)), vote: voteInfo(room, player),
      notes: room.saved.notes, strokes: room.saved.strokes,
      cat: catInfo(room), music: musicInfo(room), game: room.game,
      access: player.host ? { code: homes.get(code).code } : null, gifts: room.saved.gifts ?? [], us: couple.welcome(room, player),
    });
    socket.to(code).emit('state', roomState(room));
  };
  socket.on('join_room', (data, ack) => {
    if (typeof ack === 'function') safely('join_room', ack, () => join(data, ack));
  });

  onPlayer('renew_code', [0.5, 3], (_data, player, room) => {
    if (!player.host) return fail('not_host', 'Hanya host yang bisa mengganti kode undangan.');
    const home = homes.get(room.code);
    const old = [...home.old, home.code].slice(-MAX_OLD_CODES);
    if (!saveHome({ ...home, code: newCode(), old })) return fail('save_failed', 'Kode barunya gagal disimpan. Coba lagi.');
    sendCode(room);
  });

  onPlayer('change_password', [0.2, 3], (data, player, room) => {
    if (!player.host) return fail('not_host', 'Hanya host yang bisa mengganti kata sandi.');
    if (!passwordValid(data.password)) return fail('invalid', `Kata sandinya minimal ${PASSWORD_MIN} karakter ya.`);
    if (!saveHome({ ...homes.get(room.code), ...newPassword(data.password) })) return fail('save_failed', 'Kata sandinya gagal disimpan. Coba lagi.');
    // Yang masuk dengan kata sandi lama bukan host lagi
    for (const p of room.players.values()) {
      if (p === player || !p.host) continue;
      p.host = false;
      io.to(p.id).emit('access', null);
    }
  });

  onPlayer('move', [30, 40], (data, player, room) => {
    if (Date.now() < (player.brewingUntil ?? 0)) return;
    if (player.seat || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    if (!couple.mayMove(room, player)) return;
    Object.assign(player, clampToFloor(data.x, data.y));
    if (['up', 'down', 'left', 'right'].includes(data.dir)) player.dir = data.dir;
    socket.to(room.code).emit('move', { id: player.id, x: player.x, y: player.y, dir: player.dir });
    const tail = couple.drag(room, player); // yang digandeng ikut
    if (tail) socket.to(room.code).emit('move', { id: tail.id, x: tail.x, y: tail.y, dir: tail.dir });
  });

  onPlayer('sit', [4, 8], (data, player, room) => {
    if (Date.now() < (player.brewingUntil ?? 0)) return fail('brewing', 'Tunggu kopi selesai diseduh ya.');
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
    const text = cleanText(data.text, LIMITS.chat, room.explicit);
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

  onPlayer('kick', [1, 5], (data, player, room) => {
    if (!player.host) return fail('not_host', 'Hanya host yang bisa langsung mengeluarkan orang.');
    const target = room.players.get(data.id);
    if (!target || target === player) return fail('invalid', 'Orangnya sudah tidak ada di ruangan.');
    if (room.vote?.token === target.token) { // votingnya tidak diperlukan lagi
      clearTimeout(room.vote.handle);
      room.vote = null;
      sendVote(room);
    }
    banish(room, target, player.name);
    io.to(room.code).emit('removed', { name: target.name, by: player.name });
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

  onPlayer('idle', [1, 3], (data, player, room) => {
    const kinds = ['sleep_stand', 'sleep_sit', 'stretch', 'snack', 'phone'];
    if (!kinds.includes(data.kind)) return;
    const variant = typeof data.variant === 'string' ? data.variant.slice(0, 20) : null;
    io.to(room.code).emit('idle', { id: player.id, kind: data.kind, variant });
  });

  /* Voice chat: suaranya langsung antar browser, server hanya mencatat siapa yang ikut & mengantar perkenalan */

  onPlayer('voice', [2, 6], (data, player, room) => {
    if (![null, 'on', 'muted'].includes(data.state)) return fail('invalid', 'Status voice tidak dikenal.');
    const channel = data.state && data.channel;
    if (data.state && !VOICE_CHANNELS.includes(channel)) return fail('invalid', 'Saluran voice tidak dikenal.');
    if (player.voice === data.state && player.channel === channel) return;
    if (channel !== 'meeting') Object.assign(player, { meetingSeat: null, meetingAt: null });
    else if (player.channel !== 'meeting') { // langsung duduk di kursi kosong pertama
      const taken = new Set([...room.players.values()].map((p) => p.meetingSeat));
      player.meetingSeat = 0;
      while (taken.has(player.meetingSeat)) player.meetingSeat++;
    }
    Object.assign(player, { voice: data.state, channel, sharing: player.sharing && channel === 'meeting' });
    if (channel === 'meeting') player.item = null; // ditaruh supaya bisa dipakai yang lain
    if (data.state) socket.emit('turn', turnServers(player)); // harus sampai sebelum `state`, yang memulai sambungan
    broadcastState(room);
  });

  onPlayer('meeting_move', [30, 40], (data, player, room) => {
    if (!player.meetingAt || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    Object.assign(player.meetingAt, clampToMeeting(data.x, data.y));
    if (['up', 'down', 'left', 'right'].includes(data.dir)) player.meetingAt.dir = data.dir;
    socket.to(room.code).emit('meeting_move', { id: player.id, ...player.meetingAt });
  });

  onPlayer('meeting_stand', [4, 8], (_data, player, room) => {
    const seat = MEETING_SEATS[player.meetingSeat];
    if (!seat) return;
    Object.assign(player, { meetingSeat: null, meetingAt: { x: seat.exitX, y: seat.exitY, dir: 'down' } });
    broadcastState(room);
  });

  onPlayer('meeting_sit', [4, 8], (data, player, room) => {
    const seat = Number.isInteger(data.seat) ? MEETING_SEATS[data.seat] : null;
    if (!seat || !player.meetingAt) return fail('invalid', 'Kursi itu tidak bisa dipakai.');
    if ([...room.players.values()].some((p) => p.meetingSeat === data.seat)) return fail('seat_taken', 'Kursi itu sudah dipakai.');
    if (Math.hypot(player.meetingAt.x - seat.exitX, player.meetingAt.y - seat.exitY) > SIT_RANGE) return fail('too_far', 'Dekati kursinya dulu.');
    Object.assign(player, { meetingSeat: data.seat, meetingAt: null });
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

  onPlayer('note_photo_ticket', [0.2, 5], (_data, player, room) => {
    for (const [id, t] of tickets) if (t.until < Date.now() || t.player === player.id) tickets.delete(id);
    const ticket = randomBytes(16).toString('hex');
    tickets.set(ticket, { kind: 'note', room: room.code, player: player.id, until: Date.now() + 60_000 });
    return { ok: true, ticket };
  });

  onPlayer('add_note', [0.5, 4], (data, player, room) => {
    const text = cleanText(data.text, LIMITS.note, room.explicit);
    const photo = typeof data.photo === 'string' && /^[0-9a-f]{32}$/.test(data.photo)
      && fs.existsSync(path.join(PHOTO_DIR, `${data.photo}.jpg`)) ? data.photo : null;
    if (!text && !photo) return fail('invalid', 'Catatannya masih kosong.');
    const { saved } = room;
    const slot = saved.notes.length;
    const clampNum = (v, min, max, fallback) => (typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v * 10) / 10)) : fallback);
    saved.notes.push({
      id: saved.nextNoteId++,
      text,
      ...(photo && { photo }),
      x: clampNum(data.x, 0, 88, (slot % 3) * 31 + 3),
      y: clampNum(data.y, 0, 88, (Math.floor(slot / 3) % 3) * 30 + 4),
      w: clampNum(data.w, 12, 60, 24),
      author: player.name,
      color: NOTE_COLORS.includes(data.color) ? data.color : NOTE_COLORS[0],
    });
    if (saved.notes.length > LIMITS.notes) {
      const removed = saved.notes.shift();
      if (removed?.photo) deletePhoto(removed.photo);
    }
    save(room);
    io.to(room.code).emit('notes', saved.notes);
  });

  onPlayer('move_note', [4, 12], (data, _player, room) => {
    const note = room.saved.notes.find((n) => n.id === data.id);
    if (!note) return;
    const valid = ['x', 'y', 'w'].some((k) => typeof data[k] === 'number' && Number.isFinite(data[k]));
    if (!valid) return fail('invalid', 'Posisi tidak valid.');
    if (typeof data.x === 'number' && Number.isFinite(data.x)) note.x = Math.max(0, Math.min(88, Math.round(data.x * 10) / 10));
    if (typeof data.y === 'number' && Number.isFinite(data.y)) note.y = Math.max(0, Math.min(88, Math.round(data.y * 10) / 10));
    if (typeof data.w === 'number' && Number.isFinite(data.w)) note.w = Math.max(12, Math.min(60, Math.round(data.w * 10) / 10));
    save(room);
    io.to(room.code).emit('notes', room.saved.notes);
  });

  onPlayer('delete_note', [2, 6], (data, _player, room) => {
    const { saved } = room;
    const index = saved.notes.findIndex((n) => n.id === data.id);
    if (index < 0) return;
    const [removed] = saved.notes.splice(index, 1);
    if (removed?.photo) deletePhoto(removed.photo);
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

  /* Puzzle: hanya untuk yang duduk di meja tengah */
  function onTable(event, limit, handler) {
    onPlayer(event, limit, (data, player, room) => (
      atTable(room).includes(player) ? handler(data, player, room) : fail('not_seated', 'Duduk dulu di meja tengah.')));
  }

  onTable('puzzle_open', [2, 6], (_data, player, room) => ({ ok: true, puzzle: puzzleInfo(room), photos: photosFor(room, player) }));

  onTable('photo_ticket', [0.2, 5], (_data, player, room) => {
    if ((room.saved.photos ?? []).length >= PUZZLE.maxPhotos) return fail('full', photosFull);
    for (const [id, t] of tickets) if (t.until < Date.now() || t.player === player.id) tickets.delete(id);
    const ticket = randomBytes(16).toString('hex');
    tickets.set(ticket, { room: room.code, player: player.id, until: Date.now() + 60_000 });
    return { ok: true, ticket };
  });

  onTable('photo_remove', [1, 5], (data, player, room) => {
    const photos = room.saved.photos ?? [];
    const photo = photos.find((p) => p.id === data.id);
    if (!photo) return fail('invalid', 'Gambar itu sudah tidak ada.');
    if (!mayRemove(player, photo)) return fail('not_yours', 'Hanya host atau pengunggahnya yang bisa menghapus.');
    if (room.saved.puzzle?.picture === photo.id) return fail('in_use', 'Gambar ini masih ada di meja. Mulai puzzle lain dulu.');
    room.saved.photos = photos.filter((p) => p !== photo);
    save(room);
    deletePhoto(photo.id);
    sendPhotos(room);
  });

  onTable('puzzle_new', [0.5, 3], (data, player, room) => {
    const known = Number.isInteger(data.picture) ? PUZZLE.pictures[data.picture] : room.saved.photos?.some((p) => p.id === data.picture);
    if (!known || !has(PUZZLE.sizes, String(data.size))) {
      return fail('invalid', 'Puzzle itu tidak ada.');
    }
    room.holds.clear();
    room.saved.puzzle = newPuzzle(data.picture, Number(data.size));
    save(room);
    toTable(room, 'puzzle', puzzleInfo(room), { id: player.id, name: player.name });
  });

  onTable('puzzle_grab', [8, 20], (data, player, room) => {
    const pieces = room.saved.puzzle?.pieces;
    const piece = Number.isInteger(data.i) ? pieces?.[data.i] : null;
    if (!piece || piece.placed) return fail('invalid', 'Keping itu tidak bisa diambil.');
    if (room.holds.has(data.i) && room.holds.get(data.i) !== player.id) return fail('held', 'Keping itu sedang dipegang.');
    for (const [i, id] of room.holds) { // satu orang satu keping
      if (id !== player.id || i === data.i) continue;
      room.holds.delete(i);
      toTable(room, 'puzzle_piece', pieceInfo(room, i));
    }
    room.holds.set(data.i, player.id);
    piece.z = Math.max(...pieces.map((p) => p.z)) + 1;
    toTable(room, 'puzzle_piece', pieceInfo(room, data.i));
  });

  onTable('puzzle_move', [30, 60], (data, player, room) => {
    if (!movePiece(room, player, data)) return fail('not_held', 'Keping itu tidak sedang kamu pegang.');
    toPartner(room, player, 'puzzle_piece', pieceInfo(room, data.i));
  });

  onTable('puzzle_drop', [10, 30], (data, player, room) => {
    if (!movePiece(room, player, data)) return fail('not_held', 'Keping itu tidak sedang kamu pegang.');
    const { pieces, size } = room.saved.puzzle;
    const [cols, rows] = PUZZLE.sizes[size];
    const [w, h] = [PUZZLE.pw / cols, PUZZLE.ph / rows];
    const home = { x: PUZZLE.x + ((data.i % cols) + 0.5) * w, y: PUZZLE.y + (Math.floor(data.i / cols) + 0.5) * h };
    const piece = pieces[data.i];
    if (Math.hypot(piece.x - home.x, piece.y - home.y) < Math.min(w, h) * 0.3) Object.assign(piece, home, { placed: true });
    room.holds.delete(data.i);
    save(room);
    toTable(room, 'puzzle_piece', pieceInfo(room, data.i));
  });

  /* Rakit balok: juga hanya untuk yang duduk di meja tengah */

  onTable('bricks_open', [2, 6], (_data, _player, room) => ({ ok: true, build: bricksInfo(room) ?? null }));

  onTable('bricks_new', [0.5, 3], (data, player, room) => {
    const model = data.model ?? null; // null = rakit bebas
    if (model !== null && !has(MODELS, model)) return fail('invalid', 'Model itu tidak ada.');
    room.saved.bricks = { model, placed: [], next: 1 };
    save(room);
    toTable(room, 'bricks', bricksInfo(room), { id: player.id, name: player.name });
  });

  onTable('bricks_add', [6, 15], (data, _player, room) => {
    const { bricks } = room.saved;
    if (!bricks) return fail('invalid', 'Belum ada rakitan.');
    let brick;
    if (bricks.model) {
      const model = MODELS[bricks.model];
      const target = Number.isInteger(data.n) ? model.bricks[data.n] : null;
      if (!target || target.z !== currentLayer(model, (n) => bricks.placed.includes(n))) return fail('invalid', 'Balok itu belum gilirannya.');
      if (bricks.placed.includes(data.n)) return fail('taken', 'Balok itu sudah terpasang.');
      bricks.placed.push(data.n);
      brick = { ...target, n: data.n };
    } else {
      const clean = cleanBrick(data);
      if (!clean) return fail('invalid', 'Balok itu tidak bisa dipasang.');
      if (bricks.placed.length >= BRICKS.max) return fail('full', `Rakitannya sudah ${BRICKS.max} balok. Lepas beberapa dulu.`);
      const z = landing(bricks.placed, clean);
      if (z >= BRICKS.layers) return fail('too_high', 'Sudah terlalu tinggi.');
      brick = { ...clean, z, n: bricks.next++ };
      bricks.placed.push(brick);
    }
    save(room);
    toTable(room, 'bricks_add', brick);
  });

  onTable('bricks_remove', [6, 15], (data, _player, room) => {
    const { bricks } = room.saved;
    const brick = bricks && !bricks.model && bricks.placed.find((b) => b.n === data.n);
    if (!brick) return fail('invalid', 'Balok itu sudah tidak ada.');
    // landing() > lapisannya + 1 berarti ada balok lain di atasnya
    if (landing(bricks.placed, brick) > brick.z + 1) return fail('covered', 'Lepas dulu balok di atasnya.');
    bricks.placed = bricks.placed.filter((b) => b !== brick);
    save(room);
    toTable(room, 'bricks_remove', brick.n);
  });

  onTable('bricks_hover', [15, 30], (data, player, room) => {
    const brick = cleanBrick(data);
    const z = Number.isInteger(data.z) && data.z >= 0 && data.z < BRICKS.layers;
    toPartner(room, player, 'bricks_hover', brick && z ? { ...brick, z: data.z } : null);
  });

  /* Petualangan: siapa pun bisa membuka, tapi hanya dua yang memegang peran */

  onPlayer('quest_open', [2, 6], (_data, player, room) => {
    if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
    room.saved.quest ??= newQuest();
    const { quest } = room.saved;
    quest.chapter ??= 0; // tersimpan sebelum ada bab lain
    if (quest.chapter === 3 && quest.done && quest.stage < LAST) { // tamat sebelum babak Burung Kukuk ada: lanjutkan
      quest.done = false;
      setBox(quest, 3);
    }
    room.questOpen.add(player.id);
    return { ok: true, quest: questView(room, player.id) };
  });

  onPlayer('music_box', [0.25, 1], (_data, player, room) => {
    if (!room.saved.gifts?.includes('music')) return fail('invalid', 'Kotak musiknya belum ada.');
    io.to(room.code).emit('music_box', player.name);
  });

  onPlayer('quest_close', [2, 10], (_data, player, room) => closeQuest(room, player.id));

  onPlayer('quest_role', [2, 6], (data, player, room) => {
    if (!room.questOpen.has(player.id) || !has(ROLES, data.role)) return fail('invalid', 'Peran itu tidak ada.');
    const { questSlots } = room;
    if (questSlots[data.role] && questSlots[data.role] !== player.id) return fail('taken', 'Peran itu sudah diambil.');
    const before = roleOf(room, player.id);
    if (before === data.role) return;
    if (before) questSlots[before] = null;
    questSlots[data.role] = player.id;
    if (questPlaying(room)) room.saved.quest.stepAt = Date.now(); // waktu menunggu teman tidak dihitung
    callQuest(room, questPlaying(room) ? null : player.name);
    sendQuest(room);
  });

  onPlayer('quest_chapter', [2, 6], (data, player, room) => {
    if (!room.questOpen.has(player.id) || !Number.isInteger(data.chapter) || !CHAPTERS[data.chapter]) return fail('invalid', 'Bab itu tidak ada.');
    const { quest } = room.saved;
    if (quest.chapter === data.chapter) return; // keburu dipilih temannya
    const taken = Object.values(room.questSlots).some(Boolean);
    if (taken && !roleOf(room, player.id)) return fail('not_yours', 'Yang sudah mengambil peran yang memilih babnya.');
    if (questPlaying(room) && !quest.done) return fail('playing', 'Tekan Pilih bab dulu.');
    switchChapter(room, data.chapter);
    save(room);
    sendQuest(room);
  });

  /** Handler untuk yang memegang peran, selama keduanya ada. */
  function onQuest(event, limit, handler) {
    onPlayer(event, limit, (data, player, room) => {
      const role = roleOf(room, player.id);
      if (!role || !questPlaying(room)) return fail('not_playing', 'Tunggu temanmu dulu.');
      return handler(data, role, room, room.saved.quest);
    });
  }

  onQuest('quest_move', [30, 60], (data, role, room, quest) => {
    const me = quest.pos[role];
    const point = { x: data.x, y: data.y };
    const zone = Number.isFinite(point.x) && Number.isFinite(point.y) ? stepZone(questState(quest), role, me.zone, point) : null;
    if (!zone) return { ...fail('blocked', 'Belum ada jalan ke sana.'), pos: me };
    const before = JSON.stringify([questLight(quest), quest.ready, onPlate(me), me.zone, spotOf(quest)]);
    const mateRole = role === 'terang' ? 'gema' : 'terang';
    const other = room.questSlots[mateRole];
    const story = STORIES[quest.chapter];
    if (story) {
      const mate = quest.pos[mateRole];
      const pulled = quest.chapter === 4 ? yarnTug(quest, role, point) : null;
      if (pulled === false) return { ...fail('blocked', 'Benangnya mentok.'), pos: me };
      const [from, mateFrom] = [{ x: me.x, y: me.y }, pulled && { x: mate.x, y: mate.y }];
      Object.assign(me, point, { zone });
      io.to(other).emit('quest_move', me);
      if (pulled) {
        Object.assign(mate, pulled);
        io.to(other).emit('quest_tug', mate);
        io.to(room.questSlots[role]).emit('quest_move', mate);
      }
      if (story.moved(quest, questFx(room), role, from, mateFrom)) advanceQuest(room);
      return;
    }
    Object.assign(me, point, { zone });
    io.to(other).emit('quest_move', me);
    if (JSON.stringify([questLight(quest), quest.ready, onPlate(me), zone, spotOf(quest)]) !== before || (quest.ready[role] && !inReach(me, QUEST.winches[role]))) advanceQuest(room);
  });

  onQuest('quest_glyph', [4, 10], (data, role, room, quest) => {
    if (role !== 'terang' || quest.chapter || !GLYPHS.includes(data.glyph)) return fail('invalid', 'Simbol itu tidak ada.');
    quest.glyph = data.glyph;
    advanceQuest(room);
  });

  onQuest('quest_act', [3, 8], (data, role, room, quest) => {
    const me = quest.pos[role];
    const { chapter, stage } = quest;
    const story = STORIES[chapter];
    if (story) {
      if (stage >= story.last) return;
      const { what, dir } = data;
      if (typeof what !== 'string') return fail('invalid', 'Tidak terjadi apa-apa.');
      const action = { what, i: Number.isInteger(data.i) ? data.i : -1, dir: typeof dir === 'string' ? dir : null };
      const result = story.act(quest, role, action, questFx(room), Date.now());
      if (typeof result === 'string') return fail('box', result);
      if (result) {
        story.moved(quest, questFx(room), role);
        advanceQuest(room);
      }
      return;
    }
    if (chapter) {
      const { i } = data;
      const turner = role === turnerOf(stage);
      if (stage >= STAGES || !Number.isInteger(i)) return fail('invalid', 'Tidak terjadi apa-apa.');
      if (data.what === 'crank' && chapter === 1 && turner && QUEST.wheels[i]) {
        if (!inReach(me, postsOf(role)[i])) return fail('too_far', 'Dekati engkolnya dulu.');
        for (const j of quest.link ? [i, i + quest.link] : [i]) {
          if (!QUEST.wheels[j]) continue;
          quest.wheels[j] = (quest.wheels[j] + 1) % GLYPHS.length;
          quest.turns[j] += 1;
        }
      } else if (data.what === 'mirror' && isMirrors(quest) && turner && MIRRORS[i]) {
        quest.mirrors[i] = 1 - quest.mirrors[i];
      } else if (data.what === 'dial' && chapter === 2 && stage === 1 && role === 'terang' && QUEST.dials[i]) {
        if (!inReach(me, QUEST.dials[i])) return fail('too_far', 'Dekati engkolnya dulu.');
        quest.swing[i] = (quest.swing[i] + 1) % 3;
      } else if (data.what === 'gong' && chapter === 2 && stage === 1 && role === 'gema') {
        if (!inReach(me, QUEST.gong)) return fail('too_far', 'Dekati gongnya dulu.');
        const good = quest.swing.every((v, k) => v === quest.shadow[k]);
        for (const id of room.questOpen) io.to(id).emit('quest_bell', { i: 0, good });
        if (!good) return;
        quest.won = { stage, swing: quest.swing };
        setStage(quest, stage + 1);
      } else return fail('invalid', 'Tidak terjadi apa-apa.');
      advanceQuest(room);
      return;
    }
    if (data.what === 'bell') {
      const bell = Number.isInteger(data.i) ? QUEST.bells[data.i] : null;
      if (role !== 'gema' || !bell || quest.raised) return fail('invalid', 'Lonceng itu diam saja.');
      if (me.zone !== 'island' || !inReach(me, bell)) return fail('too_far', 'Dekati loncengnya dulu.');
      const good = data.i === quest.bell;
      if (good) quest.raised = true;
      for (const id of room.questOpen) io.to(id).emit('quest_bell', { i: data.i, good });
      if (good) advanceQuest(room);
    } else if (data.what === 'winch') {
      if (quest.bridge) return;
      if (!inReach(me, QUEST.winches[role])) return fail('too_far', 'Dekati tuasnya dulu.');
      quest.ready[role] = !quest.ready[role];
      advanceQuest(room);
    } else return fail('invalid', 'Tidak terjadi apa-apa.');
  });

  onQuest('quest_hint', [1, 4], (_data, role, room, quest) => {
    if (quest.done || quest.hints || Date.now() - quest.stepAt < HINT_MS) return fail('too_early', 'Belum perlu petunjuk. Coba ngobrol dulu.');
    if (!quest.votes.includes(role)) quest.votes.push(role);
    if (quest.votes.length === 2) quest.hints = 1;
    save(room);
    sendQuest(room);
  });

  onQuest('quest_new', [0.5, 3], (_data, _role, room) => {
    room.saved.quest = newQuest(room.saved.quest.chapter);
    freeRoles(room); // pilih peran lagi, siapa tahu mau bertukar
    save(room);
    sendQuest(room);
  });

  onQuest('quest_lobby', [1, 4], (_data, _role, room) => {
    freeRoles(room);
    sendQuest(room);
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
    if (Date.now() < (player.brewingUntil ?? 0)) return fail('brewing', 'Tunggu kopi selesai diseduh ya.');
    if (!has(ITEMS, data.item)) return fail('invalid', 'Barang tidak dikenal.');
    const item = ITEMS[data.item];
    if (!nearItem(player, item)) return fail('too_far', 'Dekati dulu barangnya.');
    if (player.item) return fail('hands_full', `Taruh dulu ${ITEMS[player.item].label}nya.`);
    const holder = item.single && [...room.players.values()].find((p) => p !== player && p.item === data.item);
    if (holder) return fail('item_taken', `Sedang dipakai ${holder.name}.`);
    if (data.item === 'coffee' || data.item === 'water') {
      const now = Date.now();
      const busyKey = data.item === 'coffee' ? 'brewingUntil' : 'waterUntil';
      if (now < (room[busyKey] ?? 0)) return fail('brewing', data.item === 'coffee' ? 'Mesin kopi sedang menyeduh.' : 'Galon sedang dipakai.');
      const duration = data.item === 'coffee' ? BREW_MS : WATER_MS;
      const until = now + duration;
      room[busyKey] = until;
      player.brewingUntil = until;
      io.to(room.code).emit('brew', { id: player.id, item: data.item, duration });
      setTimeout(() => {
        if (!room.players.has(player.id) || player.brewingUntil !== until) return;
        player.brewingUntil = 0;
        room[busyKey] = 0;
        player.item = data.item;
        broadcastState(room);
      }, duration);
      return;
    }
    player.item = data.item;
    broadcastState(room);
  });

  onPlayer('drop_item', [3, 6], (_data, player, room) => {
    if (Date.now() < (player.brewingUntil ?? 0)) return fail('brewing', 'Tunggu kopi selesai diseduh ya.');
    if (!player.item) return;
    if (!nearItem(player, ITEMS[player.item])) return fail('too_far', 'Taruh di tempatnya ya.');
    player.item = null;
    broadcastState(room);
  });

  onPlayer('sip', [1, 2], (_data, player, room) => {
    if (Date.now() < (player.brewingUntil ?? 0)) return fail('brewing', 'Tunggu sebentar ya.');
    if (player.item !== 'coffee' && player.item !== 'water') return fail('invalid', 'Ambil kopi atau airnya dulu.');
    player.brewingUntil = Date.now() + SIP_MS;
    io.to(room.code).emit('sip', { id: player.id, duration: SIP_MS });
  });

  onPlayer('strum', [6, 10], (data, player, room) => {
    if (player.item !== 'guitar' || !CHORDS.includes(data.chord)) return fail('invalid', 'Ambil gitarnya dulu.');
    const tone = ['acoustic', 'rock', 'jazz'].includes(data.tone) ? data.tone : 'acoustic';
    io.to(room.code).emit('strum', { id: player.id, chord: data.chord, tone });
  });

  onPlayer('tune_guitar', [1, 3], (data, player, room) => {
    if (player.item !== 'guitar') return fail('invalid', 'Ambil gitarnya dulu.');
    const tone = ['acoustic', 'rock', 'jazz'].includes(data.tone) ? data.tone : 'acoustic';
    io.to(room.code).emit('tune_guitar', { id: player.id, tone });
  });

  saga.register(onPlayer);
  brawl.register(onPlayer);
  couple.register(onPlayer);

  onPlayer('pet_cat', [5, 10], (_data, player, room) => {
    if (Date.now() < (player.brewingUntil ?? 0)) return fail('brewing', 'Tunggu kopi selesai diseduh ya.');
    const near = (s) => Math.hypot(player.x - s.x, player.y - s.y);
    if (room.cat.arrivesAt > Date.now()) return fail('cat_walking', 'Kucingnya sedang jalan.');
    const spots = PET_SPOTS[room.cat.spot];
    const spot = spots.reduce((a, b) => (near(b) < near(a) ? b : a));
    if (player.seat || near(spot) > PET_RANGE) return fail('too_far', 'Dekati kucingnya dulu.');
    player.dir = spot.dir;
    // Elusan beruntun dari siapa pun di ruangan dihitung bersama.
    const now = Date.now();
    const { cat } = room;
    cat.recentPets = (cat.recentPets ?? []).filter((ts) => now - ts < CAT_ANGRY_WINDOW);
    cat.recentPets.push(now);
    if (cat.recentPets.length >= CAT_ANGRY_COUNT) {
      cat.recentPets = [];
      cat.combo = 0;
      cat.at = 0; // supaya langsung mau berpindah tempat
      io.to(room.code).emit('pet_cat', { id: player.id, spot, roll: false, angry: true });
      moveCat(room);
      return;
    }
    cat.combo = now - cat.at < CAT_COMBO_GAP ? cat.combo + 1 : 1;
    cat.at = now;
    const roll = cat.combo >= CAT_COMBO;
    if (roll) cat.combo = 0;
    io.to(room.code).emit('pet_cat', { id: player.id, spot, roll, angry: false });
    couple.petted(room, player);
  });

  socket.on('disconnect', () => removePlayer(socket));
});

server.listen(PORT, () => {
  console.log(`Introvert Room siap di http://localhost:${PORT}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (saveTimer) writeSaved();
    io.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
