import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import {
  CODE_PATTERN, COLORS, EMOTES, LIMITS, NOTE_COLORS, SEATS, SIT_RANGE, SPAWNS, STATUSES, clampToFloor,
} from './public/world.js';

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 2;
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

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
 * code -> { code, players: Map<socketId, Player>, notes: Note[], nextNoteId }
 * Semua hanya di memory. Isi chat tidak pernah disimpan di server.
 */
const rooms = new Map();

/* ---------- Helper ---------- */

const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);

/** Rapikan teks dari klien: buang karakter kontrol, rapatkan spasi, batasi panjang. */
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, max).join('').trim();
}

const seatedCount = (room) => [...room.players.values()].filter((p) => p.seat).length;
const isChatOpen = (room) => seatedCount(room) === MAX_PLAYERS;

const publicPlayer = ({ id, name, color, status, seat, x, y, dir }) => ({ id, name, color, status, seat, x, y, dir });

const roomState = (room) => ({
  players: [...room.players.values()].map(publicPlayer),
  chatOpen: isChatOpen(room),
});

const broadcastState = (room) => io.to(room.code).emit('state', roomState(room));

function removePlayer(socket) {
  const room = rooms.get(socket.data.code);
  socket.data.code = null;
  if (!room || !room.players.delete(socket.id)) return;
  socket.leave(room.code);
  if (room.players.size === 0) rooms.delete(room.code);
  else broadcastState(room);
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

    const name = cleanText(data.name, LIMITS.name);
    const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
    const token = typeof data.token === 'string' ? data.token.slice(0, 64) : '';
    if (!name) return ack(fail('invalid', 'Isi nama panggilan dulu ya.'));
    if (!CODE_PATTERN.test(code)) return ack(fail('invalid', 'Room Code harus 4-10 huruf atau angka.'));

    removePlayer(socket); // kalau socket ini masih tercatat di room lain

    // Orang yang sama menyambung ulang (refresh / sinyal putus): gantikan sesi lamanya.
    const stale = token && [...(rooms.get(code)?.players.values() ?? [])].find((p) => p.token === token);
    let notes = [];
    if (stale) {
      notes = rooms.get(code).notes;
      const oldSocket = io.sockets.sockets.get(stale.id);
      if (oldSocket) {
        oldSocket.emit('replaced');
        removePlayer(oldSocket);
        oldSocket.disconnect(true);
      }
    }

    let room = rooms.get(code);
    if (room && room.players.size >= MAX_PLAYERS) {
      return ack(fail('room_full', 'Ruangan ini sedang penuh, sudah ada 2 orang di dalam. Coba kode lain.'));
    }
    if (!room) {
      room = { code, players: new Map(), notes, nextNoteId: (notes.at(-1)?.id ?? 0) + 1 };
      rooms.set(code, room);
    }

    const others = [...room.players.values()];
    const spawn = SPAWNS.find((s) => others.every((p) => p.spawn !== s)) ?? SPAWNS[0];
    room.players.set(socket.id, {
      id: socket.id,
      token,
      spawn,
      name,
      color: has(COLORS, data.color) ? data.color : Object.keys(COLORS)[0],
      status: has(STATUSES, data.status) ? data.status : 'sapa',
      seat: null,
      x: spawn.x,
      y: spawn.y,
      dir: 'down',
    });
    socket.data.code = code;
    socket.join(code);
    ack({ ok: true, id: socket.id, code, notes: room.notes, state: roomState(room) });
    socket.to(code).emit('state', roomState(room));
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
    // Aturan wajib: chat hanya hidup kalau KEDUA pemain duduk di Meja Berdua.
    if (!isChatOpen(room)) return fail('chat_locked', 'Chat terkunci. Kalian berdua harus duduk dulu.');
    const text = cleanText(data.text, LIMITS.chat);
    if (!text) return fail('invalid', 'Pesannya kosong.');
    io.to(room.code).emit('chat', { id: player.id, name: player.name, text, at: Date.now() });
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
    room.notes.push({
      id: room.nextNoteId++,
      text,
      author: player.name,
      color: NOTE_COLORS.includes(data.color) ? data.color : NOTE_COLORS[0],
    });
    if (room.notes.length > LIMITS.notes) room.notes.shift();
    io.to(room.code).emit('notes', room.notes);
  });

  onPlayer('pet_cat', [3, 6], (_data, player, room) => {
    io.to(room.code).emit('pet_cat', { id: player.id });
  });

  socket.on('disconnect', () => removePlayer(socket));
});

server.listen(PORT, () => console.log(`Introvert Room siap di http://localhost:${PORT}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    io.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
