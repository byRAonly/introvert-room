import {
  CODE_PATTERN, COLORS, EMOTES, H, LIMITS, NOTE_COLORS, SEATS, STATUSES, W, findPath, isBlocked,
} from './world.js';
import { createScene, drawAvatar, hotspotAt } from './scene.js';
import { iconSvg } from './icons.js';
import { setMusic, setRain, wakeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const socket = window.io({ autoConnect: true });
const scene = createScene($('room'));

const SPEED = 205;
const SEND_EVERY = 66; // ms
const EMOTE_LABELS = { wave: 'Melambai', coffee: 'Kopi', heart: 'Hati', nod: 'Mengangguk', sleepy: 'Mengantuk' };
const DIM_LEVELS = [
  { value: 1, label: 'terang' },
  { value: 0.45, label: 'redup' },
  { value: 0, label: 'gelap' },
];

const players = new Map();
let session = null; // { name, color, code, id } selama di dalam ruangan
let notes = [];
let chatOpen = false;
let dimIndex = 0;

// Gerak pemain lokal
const keys = new Set();
let path = [];
let targetSeat = null;
let seatRequest = false; // menunggu jawaban server untuk sit/stand
let lastSent = { x: 0, y: 0, dir: '', at: 0 };

const me = () => (session ? players.get(session.id) : null);
const friend = () => [...players.values()].find((p) => p.id !== session?.id) ?? null;

/* ---------- Penyimpanan kecil (aman kalau diblokir browser) ---------- */

const store = {
  get(area, key) {
    try { return window[area].getItem(key); } catch { return null; }
  },
  set(area, key, value) {
    try { window[area].setItem(key, value); } catch { /* mode privat */ }
  },
};

function randomString(length) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa I, L, O, 0, 1
  return Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => alphabet[n % alphabet.length]).join('');
}

// Token per tab: saat sinyal putus, server tahu ini orang yang sama (bukan tamu ke-3).
let token = store.get('sessionStorage', 'ir-token');
if (!token) {
  token = randomString(24);
  store.set('sessionStorage', 'ir-token', token);
}

/* ---------- Toast & link ---------- */

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2600);
}

async function copyLink(code) {
  const url = `${location.origin}${location.pathname}?room=${code}`;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Clipboard API butuh HTTPS; ini jalur cadangan untuk http://ip-vps
    const area = document.createElement('textarea');
    area.value = url;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    if (!copied) {
      window.prompt('Salin link ini:', url);
      return;
    }
  }
  toast('Link disalin. Kirim ke temanmu.');
}

/* ---------- Layar masuk ---------- */

const colorKeys = Object.keys(COLORS);
let color = store.get('localStorage', 'ir-color');
if (!colorKeys.includes(color)) color = colorKeys[Math.floor(Math.random() * colorKeys.length)];

for (const [hex, label] of Object.entries(COLORS)) {
  const el = document.createElement('label');
  el.title = label;
  el.style.setProperty('--c', hex);
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'color';
  input.value = hex;
  input.checked = hex === color;
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => { color = hex; });
  el.append(input, document.createElement('span'));
  $('colors').append(el);
}

const readCode = () => $('code').value.trim().toUpperCase();

$('name').value = store.get('localStorage', 'ir-name') ?? '';
$('code').value = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 10);
$('makeCode').addEventListener('click', () => {
  $('code').value = randomString(6);
  showJoinError('');
});
$('copyLinkJoin').addEventListener('click', () => {
  if (!CODE_PATTERN.test(readCode())) $('code').value = randomString(6);
  copyLink(readCode());
});

function showJoinError(message) {
  $('joinError').textContent = message;
  $('joinError').hidden = !message;
}

$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name').value.trim();
  const code = readCode();
  if (!name) {
    showJoinError('Isi nama panggilan dulu ya.');
    $('name').focus();
    return;
  }
  if (!CODE_PATTERN.test(code)) {
    showJoinError('Room Code harus 4-10 huruf atau angka. Belum punya? Tekan Buat Kode.');
    $('code').focus();
    return;
  }
  store.set('localStorage', 'ir-name', name);
  store.set('localStorage', 'ir-color', color);
  join({ name, color, code });
});

function join(profile) {
  $('joinBtn').disabled = true;
  if (!socket.connected) socket.connect();
  const payload = { ...profile, token, status: $('status').value };
  socket.timeout(8000).emit('join_room', payload, (err, res) => {
    $('joinBtn').disabled = false;
    if (err || !res.ok) {
      leaveRoom(err ? 'Server belum bisa dihubungi. Coba lagi sebentar.' : res.message);
      if (err) socket.disconnect(); // jangan sampai join yang terlambat tetap diproses
      return;
    }
    const firstTime = !session;
    session = { ...profile, id: res.id };
    players.clear();
    stopMoving();
    seatRequest = false;
    notes = res.notes;
    renderNotes();
    applyState(res.state, true);
    $('offline').hidden = true;
    if (firstTime) enterRoom();
  });
}

function enterRoom() {
  document.activeElement?.blur();
  $('join').hidden = true;
  $('hud').hidden = false;
  $('roomCode').textContent = session.code;
  $('log').replaceChildren();
  setUnread(0);
  history.replaceState(null, '', `?room=${session.code}`);
  addLog(null, `Kamu masuk ruangan ${session.code}.`);
  if (friend()) addLog(null, `${friend().name} sudah ada di sini.`);
  measure();
}

function leaveRoom(message = '') {
  session = null;
  players.clear();
  notes = [];
  chatOpen = false;
  stopMoving();
  keys.clear();
  if ($('notesDialog').open) $('notesDialog').close();
  $('chatInput').value = '';
  $('offline').hidden = true;
  $('hud').hidden = true;
  $('join').hidden = false;
  toggleLog(false);
  showJoinError(message);
  measure();
}

/* ---------- Sinkronisasi dari server ---------- */

function applyState(state, silent = false) {
  const seen = new Set();
  for (const data of state.players) {
    seen.add(data.id);
    const p = players.get(data.id);
    if (!p) {
      players.set(data.id, { ...data, tx: data.x, ty: data.y, walk: 0, moving: false });
      if (!silent) {
        addLog(null, `${data.name} masuk ruangan.`);
        toast(`${data.name} datang`);
      }
      continue;
    }
    const isMe = data.id === session.id;
    p.status = data.status;
    if (isMe && seatRequest === 'stand') continue; // sudah berdiri duluan di layar sendiri
    const seatChanged = p.seat !== data.seat;
    p.seat = data.seat;
    if (seatChanged) {
      Object.assign(p, { x: data.x, y: data.y, tx: data.x, ty: data.y, dir: data.dir, moving: false });
      if (isMe) stopMoving();
    }
  }
  for (const [id, p] of players) {
    if (seen.has(id)) continue;
    players.delete(id);
    if (!silent) {
      addLog(null, `${p.name} keluar.`);
      toast(`${p.name} pamit`);
    }
  }
  if (state.chatOpen && !chatOpen) toast('Kalian sudah duduk berdua. Chat terbuka.');
  chatOpen = state.chatOpen;
  updateDock();
}

socket.on('state', (state) => session && applyState(state));

socket.on('move', ({ id, x, y, dir }) => {
  const p = players.get(id);
  if (p && !p.seat) Object.assign(p, { tx: x, ty: y, dir });
});

socket.on('chat', ({ id, text, name, at }) => {
  const p = players.get(id);
  const now = performance.now();
  if (p) p.bubble = { text, at: now, until: now + 4000 + text.length * 60 };
  addLog({ name, color: p?.color, at }, text);
});

socket.on('emote', ({ id, type }) => {
  const p = players.get(id);
  const now = performance.now();
  if (p) p.emote = { type, at: now, until: now + 2600 };
});

socket.on('notes', (list) => {
  notes = list;
  renderNotes();
});

socket.on('pet_cat', () => scene.petCat(performance.now()));

socket.on('replaced', () => leaveRoom('Sesi ini dibuka di tab lain.'));

socket.on('disconnect', () => {
  if (!session) return;
  $('offline').hidden = false;
  chatOpen = false;
  stopMoving();
  updateDock();
});

socket.on('connect', () => {
  if (session) join({ name: session.name, color: session.color, code: session.code });
});

/** Kirim event; tampilkan pesan error dari server bila ditolak. */
function send(event, data, done) {
  if (!socket.connected) return done?.(false);
  socket.timeout(5000).emit(event, data, (err, res) => {
    const ok = !err && res.ok;
    if (!ok) toast(res?.message ?? 'Server tidak menjawab. Coba lagi.');
    done?.(ok);
  });
}

/* ---------- Gerak ---------- */

function stopMoving() {
  path = [];
  targetSeat = null;
}

function sendMove(p, now) {
  if (p.x === lastSent.x && p.y === lastSent.y && p.dir === lastSent.dir) return;
  lastSent = { x: p.x, y: p.y, dir: p.dir, at: now };
  if (socket.connected) socket.emit('move', { x: p.x, y: p.y, dir: p.dir });
}

function standUp() {
  const p = me();
  if (!p?.seat || seatRequest || !socket.connected) return false;
  const seat = SEATS[p.seat];
  Object.assign(p, { seat: null, x: seat.exitX, y: seat.exitY, dir: 'down' });
  seatRequest = 'stand';
  chatOpen = false;
  send('stand', {}, () => { seatRequest = false; });
  updateDock();
  return true;
}

function walkTo(x, y) {
  const p = me();
  if (!p || seatRequest === 'sit') return;
  if (p.seat && !standUp()) return;
  targetSeat = null;
  path = findPath(p, { x, y });
}

function goSit(seatId) {
  const p = me();
  if (!p || p.seat === seatId) return;
  if (friend()?.seat === seatId) {
    toast(`Kursi itu dipakai ${friend().name}.`);
    return;
  }
  const seat = SEATS[seatId];
  walkTo(seat.exitX, seat.exitY);
  targetSeat = seatId;
}

function goNearestSeat() {
  const p = me();
  if (!p || p.seat) return;
  const free = Object.keys(SEATS).filter((id) => friend()?.seat !== id);
  const distance = (id) => Math.hypot(SEATS[id].exitX - p.x, SEATS[id].exitY - p.y);
  goSit(free.sort((a, b) => distance(a) - distance(b))[0]);
}

function arriveAtSeat(p) {
  // Tunggu dulu kalau permintaan berdiri sebelumnya belum dijawab server.
  if (seatRequest) return;
  const seat = targetSeat;
  targetSeat = null;
  sendMove(p, performance.now());
  seatRequest = 'sit';
  send('sit', { seat }, () => { seatRequest = false; });
}

const facing = (dx, dy, current) => {
  if (!dx && !dy) return current;
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
};

function updateMe(p, dt, now) {
  p.moving = false;
  if (seatRequest === 'sit') return;
  const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  const ky = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);

  if (kx || ky) {
    if (p.seat && !standUp()) return;
    stopMoving();
    const step = (SPEED * dt) / Math.hypot(kx, ky);
    if (!isBlocked(p.x + kx * step, p.y)) p.x += kx * step;
    if (!isBlocked(p.x, p.y + ky * step)) p.y += ky * step;
    p.dir = facing(kx, ky, p.dir);
    p.moving = true;
  } else if (path.length) {
    let left = SPEED * dt;
    while (left > 0 && path.length) {
      const dx = path[0].x - p.x;
      const dy = path[0].y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) p.dir = facing(dx, dy, p.dir);
      if (d <= left) {
        p.x = path[0].x;
        p.y = path[0].y;
        path.shift();
        left -= d;
      } else {
        p.x += (dx / d) * left;
        p.y += (dy / d) * left;
        left = 0;
      }
    }
    p.moving = true;
  }
  if (!path.length && targetSeat) arriveAtSeat(p);
  if (!p.seat && now - lastSent.at >= SEND_EVERY) sendMove(p, now);
}

function updateFriend(p, dt) {
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const d = Math.hypot(dx, dy);
  p.moving = !p.seat && d > 2.5;
  const k = d > 320 || d < 0.3 ? 1 : 1 - Math.exp(-11 * dt);
  p.x += dx * k;
  p.y += dy * k;
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};
const isTyping = (el) => el.matches?.('input, textarea, select') || $('notesDialog').open;

window.addEventListener('keydown', (e) => {
  if (!session || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYMAP[e.code]) {
    e.preventDefault();
    keys.add(KEYMAP[e.code]);
  } else if (e.code === 'KeyE' && !e.repeat) {
    if (me()?.seat) standUp();
    else goNearestSeat();
  } else if (e.code === 'Enter' && e.target === document.body && chatOpen) {
    e.preventDefault();
    $('chatInput').focus();
  }
});
window.addEventListener('keyup', (e) => keys.delete(KEYMAP[e.code]));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('focusin', (e) => isTyping(e.target) && keys.clear());

/* ---------- Klik / tap di ruangan ---------- */

// Tap pertama saat mengetik hanya menutup keyboard, supaya tidak berdiri tanpa sengaja.
let wasTyping = false;
$('room').addEventListener('pointerdown', () => {
  wasTyping = document.activeElement === $('chatInput');
});

$('room').addEventListener('click', (e) => {
  if (!session) return;
  const typing = wasTyping;
  wasTyping = false;
  document.activeElement?.blur();
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  const spot = hotspotAt(pos.x, pos.y);
  if (spot?.type === 'cat') send('pet_cat', {});
  else if (spot?.type === 'board') openNotes();
  else if (typing) return;
  else if (spot?.type === 'seat') goSit(spot.seat);
  else if (spot?.type === 'table') goNearestSeat();
  else walkTo(pos.x, pos.y);
});

$('room').addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  $('room').style.cursor = session && hotspotAt(pos.x, pos.y) ? 'pointer' : 'default';
});

/* ---------- Dock: duduk, emote, status, chat ---------- */

for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = iconSvg(el.dataset.icon);

for (const type of EMOTES) {
  const b = document.createElement('button');
  b.className = 'icon';
  b.title = EMOTE_LABELS[type];
  b.setAttribute('aria-label', EMOTE_LABELS[type]);
  b.innerHTML = iconSvg(type);
  b.addEventListener('click', () => send('emote', { type }));
  $('emotes').append(b);
}

for (const [value, label] of Object.entries(STATUSES)) $('status').add(new Option(label, value));
$('status').value = 'sapa';
$('status').addEventListener('change', () => {
  send('status', { status: $('status').value });
  $('status').blur();
});

$('seatBtn').addEventListener('click', () => {
  if (me()?.seat) standUp();
  else goNearestSeat();
});

function lockReason() {
  if (!socket.connected) return 'Terkunci: koneksi terputus';
  const mate = friend();
  if (!mate) return 'Terkunci: menunggu teman datang';
  if (!me()?.seat && !mate.seat) return 'Terkunci: kalian belum duduk';
  if (!me()?.seat) return `Terkunci: ${mate.name} menunggumu duduk`;
  return `Terkunci: menunggu ${mate.name} duduk`;
}

function updateDock() {
  const seated = Boolean(me()?.seat);
  $('seatBtn').textContent = seated ? 'Berdiri' : 'Duduk';
  $('seatBtn').classList.toggle('up', seated);
  $('chatInput').disabled = !chatOpen;
  $('sendBtn').disabled = !chatOpen;
  $('chatForm').classList.toggle('open', chatOpen);
  // Draf yang belum terkirim disimpan sementara agar alasan terkunci tetap terbaca.
  const input = $('chatInput');
  if (!chatOpen && input.value) {
    input.dataset.draft = input.value;
    input.value = '';
  } else if (chatOpen && input.dataset.draft) {
    input.value ||= input.dataset.draft;
    delete input.dataset.draft;
  }
  input.placeholder = chatOpen ? 'Tulis pesan…' : lockReason();
}

$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('chatInput');
  const text = input.value.trim();
  if (!text || !chatOpen) return;
  input.value = '';
  send('chat', { text }, (ok) => {
    if (ok || input.value) return;
    input.value = text;
    updateDock();
  });
});

/* ---------- Log chat ---------- */

let unread = 0;
function setUnread(n) {
  unread = n;
  if (n) $('logBtn').dataset.unread = n > 9 ? '9+' : n;
  else delete $('logBtn').dataset.unread;
}

function addLog(author, text) {
  const li = document.createElement('li');
  if (author) {
    const name = document.createElement('b');
    name.textContent = author.name;
    name.style.color = `color-mix(in srgb, ${author.color ?? '#fff'} 60%, white)`;
    const time = document.createElement('time');
    time.textContent = new Date(author.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const body = document.createElement('p');
    body.textContent = text;
    li.append(name, time, body);
    if ($('logPanel').hidden) setUnread(unread + 1);
  } else {
    li.className = 'system';
    li.textContent = text;
  }
  const log = $('log');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.append(li);
  while (log.children.length > 300) log.firstChild.remove();
  if (atBottom) log.scrollTop = log.scrollHeight;
}

function toggleLog(open) {
  $('logPanel').hidden = !open;
  $('logBtn').setAttribute('aria-expanded', open);
  $('logBtn').setAttribute('aria-label', open ? 'Tutup log chat' : 'Buka log chat');
  if (open) {
    setUnread(0);
    $('log').scrollTop = $('log').scrollHeight;
  }
}
$('logBtn').addEventListener('click', () => toggleLog($('logPanel').hidden));
$('closeLog').addEventListener('click', () => toggleLog(false));

/* ---------- Papan catatan ---------- */

let noteColor = NOTE_COLORS[0];
NOTE_COLORS.forEach((hex, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--c', hex);
  b.setAttribute('aria-label', ['Kuning', 'Merah muda', 'Hijau', 'Biru'][i]);
  b.setAttribute('aria-pressed', i === 0);
  b.addEventListener('click', () => {
    noteColor = hex;
    for (const other of $('noteColors').children) other.setAttribute('aria-pressed', other === b);
  });
  $('noteColors').append(b);
});

function renderNotes() {
  const items = notes.map((n) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', n.color);
    const text = document.createElement('span');
    text.textContent = n.text;
    const author = document.createElement('small');
    author.textContent = n.author;
    li.append(text, author);
    return li;
  });
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Belum ada catatan. Tempel yang pertama di bawah.';
    items.push(li);
  }
  $('notesList').replaceChildren(...items);
  $('notesList').scrollTop = $('notesList').scrollHeight;
}

function openNotes() {
  keys.clear();
  if (!$('notesDialog').open) $('notesDialog').showModal();
  $('notesList').scrollTop = $('notesList').scrollHeight;
}
$('notesBtn').addEventListener('click', openNotes);
$('closeNotes').addEventListener('click', () => $('notesDialog').close());
$('notesDialog').addEventListener('click', (e) => e.target === $('notesDialog') && $('notesDialog').close());
$('noteForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('noteText').value.trim().slice(0, LIMITS.note);
  if (!text) {
    $('noteText').focus();
    return;
  }
  send('add_note', { text, color: noteColor }, (ok) => {
    if (ok) $('noteText').value = '';
  });
});

/* ---------- Kontrol suasana ---------- */

function toggleButton(id, apply) {
  $(id).addEventListener('click', () => {
    const on = $(id).getAttribute('aria-pressed') !== 'true';
    $(id).setAttribute('aria-pressed', on);
    apply(on);
  });
}
toggleButton('rainBtn', setRain);
toggleButton('musicBtn', setMusic);
document.addEventListener('pointerdown', wakeAudio);
document.addEventListener('visibilitychange', () => !document.hidden && wakeAudio());

function setDim(index) {
  dimIndex = index;
  $('dimBtn').setAttribute('aria-label', `Lampu ruangan: ${DIM_LEVELS[index].label}`);
}
setDim(0);
$('dimBtn').addEventListener('click', () => {
  setDim((dimIndex + 1) % DIM_LEVELS.length);
  toast(`Lampu ruangan ${DIM_LEVELS[dimIndex].label}`);
});

$('copyLink').addEventListener('click', () => copyLink(session.code));
$('leaveBtn').addEventListener('click', () => {
  socket.disconnect();
  setRain(false);
  setMusic(false);
  for (const id of ['rainBtn', 'musicBtn']) $(id).setAttribute('aria-pressed', false);
  leaveRoom();
});

/* ---------- Ukuran layar & loop utama ---------- */

function measure() {
  const vv = window.visualViewport;
  const zoomed = vv && vv.scale > 1.01;
  const h = vv && !zoomed ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${h}px`);
  document.documentElement.style.setProperty('--app-top', `${vv && !zoomed ? vv.offsetTop : 0}px`);
  scene.view.bottomInset = $('hud').hidden ? 0 : $('dock').offsetHeight;
  scene.resize(window.innerWidth, h);
}
window.addEventListener('resize', measure);
window.visualViewport?.addEventListener('resize', measure);
window.visualViewport?.addEventListener('scroll', measure);
new ResizeObserver(measure).observe($('dock'));
measure();
updateDock();
renderNotes();

const preview = $('preview').getContext('2d');
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  const self = me();
  for (const p of players.values()) {
    if (p === self) updateMe(p, dt, now);
    else updateFriend(p, dt);
    p.walk = p.moving ? p.walk + dt * 11 : 0;
    if (p.bubble && now > p.bubble.until) p.bubble = null;
    if (p.emote && now > p.emote.until) p.emote = null;
  }

  // Saat duduk, kamera berpusat di meja supaya kedua orang terlihat di layar HP.
  let focus = { x: W / 2, y: H };
  if (self) focus = self.seat ? { x: W / 2, y: self.y, seated: true } : { x: self.x, y: self.y };

  scene.render({
    players: [...players.values()],
    notes,
    chatOpen,
    dimTarget: DIM_LEVELS[dimIndex].value,
    target: path.at(-1) ?? null,
    focus,
  }, dt, now);

  if (!session) {
    preview.setTransform(1, 0, 0, 1, 0, 0);
    preview.clearRect(0, 0, 180, 210);
    preview.setTransform(2.1, 0, 0, 2.1, 90, 196);
    drawAvatar(preview, { color, dir: 'down', status: 'sapa', seat: null, walk: 0, moving: false }, now / 1000);
  }
}
requestAnimationFrame(frame);
