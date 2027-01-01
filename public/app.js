import {
  CHORDS, COLORS, EMOTES, FRESHENER_MS, GENDERS, H, HAIRS, ITEMS, ITEM_MS, LIMITS, MAX_PLAYERS, NOTE_COLORS, PAINT, PET_SPOTS, PLAYER_SPOT, PUZZLE, REACTIONS, SEATS, SIP_MS, TRACKS, VOTE_MIN_PLAYERS, VR_MS, W, findPath, hairFor, isBlocked,
} from './world.js';
import { GUIDE, createScene, drawAvatar, hotspotAt, personAt, setGifts, spotsNear } from './scene.js';
import { createMeetingScene } from './scene-meeting.js';
import { createMeetingWalk } from './meeting-walk.js';
import { leash } from './us-data.js';
import { createUs } from './us.js';
import { createPad } from './gamepad.js';
import { iconSvg } from './icons.js';
import {
  bookSound, boxSound, brawlSound, brushStroke, coffeeSound, freshenerSound, gallonBubbleSound, hiss, ping, playChord, playTrack, playTuneTab, preloadGuitar, purr, setDucked, setEffects, setMusicAudible, setRain, setRainLevel, sipSound, sitSound, questSound, snap, unlockAudio, vinylSound, wakeAudio, waterSound,
} from './audio.js';
import { outside } from './weather.js';
import { setTurnServers } from './rtc.js';
import { createVoice } from './voice.js';
import { canShare, createScreen } from './screen.js';
import { createCropper, createPuzzle, photoUrl, pictureOf } from './puzzle.js';
import { BRICKS, MODELS } from './bricks-data.js';
import { createBricks, drawModel, drawPart } from './bricks.js';
import { CHAPTERS, ROLES } from './quest-data.js';
import { boxGoal } from './quest-box.js';
import { yarnGoal } from './quest-yarn.js';
import { GLYPHS, createQuest, drawGlyph } from './quest.js';

const $ = (id) => document.getElementById(id);
const socket = window.io({ autoConnect: true });
const scene = createScene($('room'));

const SPEED = 205;
const SEND_EVERY = 66; // ms
const EMOTE_LABELS = {
  wave: 'Melambai', coffee: 'Kopi', heart: 'Hati', nod: 'Mengangguk', sleepy: 'Mengantuk',
  laugh: 'Tertawa', clap: 'Tepuk tangan', shock: 'Kaget', dance: 'Menari',
};
const DIM_LEVELS = [
  { value: 1, label: 'terang' },
  { value: 0.45, label: 'redup' },
  { value: 0, label: 'gelap' },
];

const players = new Map();
let session = null; // { name, gender, hair, color, mode, code, password, id } selama di dalam ruangan
let notes = [];
let catSpot = 0;
let track = null; // nomor lagu yang sedang diputar
let game = null;
let invite = null; // ajakan tic-tac-toe: { from, fromName, toName }
let vote = null; // voting yang sedang berjalan
let voteTick = 0;
let lastMessage = 0;
let dimIndex = 0;
let brawlCalled = false; // ada teman yang menunggu di Gulat Hewan
let sagaCalled = false; // ada teman yang menunggu di petualangan 3D
let questCalled = false; // ada teman yang menunggu di balik jam

// Gerak pemain lokal
const keys = new Set();
let path = [];
let brewingUntil = 0;
let lastActiveAt = performance.now();
function markActive() {
  lastActiveAt = performance.now();
  const self = me();
  if (self) self.idle = null;
}
let targetSeat = null;
let targetItem = null; // { name, next }
let targetVinyl = false;
let targetUse = null; // yang dijalankan begitu sampai di tempat yang dituju
let targetPet = null; // titik di dekat kucing yang sedang dituju
let seatRequest = false; // menunggu jawaban server untuk sit/stand
let lastSent = { x: 0, y: 0, dir: '', at: 0 };

const me = () => (session ? players.get(session.id) : null);
const others = () => [...players.values()].filter((p) => p.id !== session?.id);
const atMeeting = (p) => p.channel === 'meeting'; // avatarnya diam di ruang utama, memakai kacamata VR
const sitterOf = (seatId) => others().find((p) => p.seat === seatId) ?? null;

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

// Token per tab: saat sinyal putus, server tahu ini orang yang sama (bukan tamu baru).
let token = store.get('sessionStorage', 'ir-token');
if (!token) {
  token = randomString(24);
  store.set('sessionStorage', 'ir-token', token);
}

// Penanda perangkat yang tetap: dari sini server tahu siapa pasangannya siapa, juga setelah browser ditutup.
let deviceKey = store.get('localStorage', 'ir-device');
if (!deviceKey) {
  deviceKey = randomString(32);
  store.set('localStorage', 'ir-device', deviceKey);
}

/* ---------- Toast ---------- */

let toastTimer;
function toast(text, ms = 2600) {
  if ($('puzzleDialog').open) puzzleNote(text, ms); // toast tertutup dialog
  if ($('bricksDialog').open) bricksNote(text, ms);
  if ($('questDialog').open) questNote(text, ms);
  if ($('sagaDialog').open) saga?.say(text, ms);
  if ($('brawlDialog').open) brawl?.say(text, ms);
  if ($('usDialog').open) us.tell(text, ms);
  if ($('roofDialog').open) us.roof.tell(text, ms);
  if ($('filmDialog').open) us.film.tell(text, ms);
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

/* ---------- Layar masuk ---------- */

/** Radio bergaya tombol; mengembalikan input-nya. */
function addRadio(parent, name, value, label, onChange) {
  const el = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => onChange(value));
  el.append(input, document.createElement('span'));
  $(parent).append(el);
  return input;
}

let gender = store.get('localStorage', 'ir-gender');
if (!Object.hasOwn(GENDERS, gender ?? '')) gender = null;
for (const [value, label] of Object.entries(GENDERS)) {
  const input = addRadio('genders', 'gender', value, label, (v) => { gender = v; showHairs(); });
  input.nextSibling.textContent = label;
  input.checked = value === gender;
}

/** Pilihan gaya rambut bergambar, sesuai gender; dipakai di layar masuk dan dialog di ruangan. */
function createHairPicker(parent, onPick) {
  let shown = null; // gender yang pilihannya sedang tampil
  let faces = []; // [gaya, input, konteks canvas]
  return (look) => {
    if (shown !== look.gender) {
      shown = look.gender;
      $(parent).replaceChildren();
      faces = Object.entries(HAIRS[shown]).map(([value, label]) => {
        const input = addRadio(parent, parent, value, label, onPick);
        input.parentElement.title = label;
        const canvas = document.createElement('canvas');
        canvas.width = 150;
        canvas.height = 126;
        input.nextSibling.append(canvas);
        return [value, input, canvas.getContext('2d')];
      });
    }
    for (const [value, input, c] of faces) {
      input.checked = value === look.hair;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 150, 126);
      c.setTransform(2, 0, 0, 2, 75, 188);
      drawAvatar(c, { ...look, hair: value, dir: 'down', seat: null, walk: 0, moving: false }, 1.19); // saat matanya terbuka
    }
  };
}

let hair = store.get('localStorage', 'ir-hair');
const joinHairs = createHairPicker('hairs', (v) => { hair = v; });
/** Di layar masuk pilihannya baru muncul setelah gender dipilih. */
function showHairs() {
  $('hairField').hidden = !gender;
  if (!gender) return;
  hair = hairFor(gender, hair);
  joinHairs({ gender, color, hair });
}

const colorKeys = Object.keys(COLORS);
const colorInputs = new Map();
let color = store.get('localStorage', 'ir-color');
if (!colorKeys.includes(color)) color = colorKeys[Math.floor(Math.random() * colorKeys.length)];
for (const [hex, label] of Object.entries(COLORS)) {
  const input = addRadio('colors', 'color', hex, label, (v) => { color = v; showHairs(); });
  input.parentElement.style.setProperty('--c', hex);
  colorInputs.set(hex, input);
}

/** Tandai warna yang sudah dipakai; pindah ke warna kosong bila pilihan sekarang terpakai. */
function setTakenColors(taken) {
  const free = colorKeys.filter((hex) => !taken.includes(hex));
  if (!free.includes(color) && free.length) color = free[Math.floor(Math.random() * free.length)];
  for (const [hex, input] of colorInputs) {
    input.disabled = taken.includes(hex);
    input.checked = hex === color;
    input.parentElement.classList.toggle('taken', input.disabled);
    input.parentElement.title = COLORS[hex] + (input.disabled ? ' (sudah dipakai)' : '');
  }
  showHairs();
}
setTakenColors([]);

const PASSWORD_MIN = 8;
const MODES = {
  create: {
    tab: 'Buat baru', button: 'Buat ruangan', password: 'Buat kata sandi host', hint: 'Kamu jadi host di ruanganmu sendiri, lalu dapat kode untuk mengundang teman.',
  },
  guest: { tab: 'Diundang', button: 'Masuk ruangan', code: 'Kode undangan', hint: 'Masuk ke ruangan temanmu dengan kode darinya.' },
  host: {
    tab: 'Saya host', button: 'Masuk sebagai host', code: 'Kode ruangan', password: 'Kata sandi host', hint: 'Kembali ke ruangan yang pernah kamu buat.',
  },
};
const formatCode = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;
// Kode ruangan sendiri diingat di perangkat ini; kode dari teman hanya di tab ini
const codes = { host: store.get('localStorage', 'ir-host-code') ?? '', guest: store.get('sessionStorage', 'ir-guest-code') ?? '' };
function rememberCode(kind, code) {
  codes[kind] = code;
  if (kind === 'host') store.set('localStorage', 'ir-host-code', code);
  else store.set('sessionStorage', 'ir-guest-code', code);
}
let mode = 'create'; // cara masuk yang sedang dipilih
const modeInputs = Object.entries(MODES).map(([value, { tab }]) => {
  const input = addRadio('modes', 'mode', value, tab, setMode);
  input.nextSibling.textContent = tab;
  return input;
});
function setMode(next) {
  mode = next;
  const { button, code, password, hint } = MODES[mode];
  for (const input of modeInputs) input.checked = input.value === mode;
  $('modeHint').textContent = hint;
  $('codeField').hidden = !code;
  $('codeLabel').textContent = code ?? '';
  $('code').value = codes[mode] ?? '';
  $('passwordField').hidden = !password;
  $('passwordLabel').textContent = password ?? '';
  $('password').placeholder = mode === 'create' ? `Minimal ${PASSWORD_MIN} karakter` : '';
  $('password').autocomplete = mode === 'create' ? 'new-password' : 'current-password';
  $('explicitField').hidden = mode !== 'create';
  if (mode !== 'create') {
    $('explicitHint').hidden = true;
    $('explicitHelp').setAttribute('aria-expanded', 'false');
  }
  $('joinBtn').textContent = button;
  if (session) return;
  showJoinError('');
  setTakenColors([]);
}
$('code').addEventListener('input', () => { codes[mode] = $('code').value; });
$('password').value = store.get('sessionStorage', 'ir-password') ?? '';

/** Tautan undangan: kodenya ditaruh setelah # supaya tidak ikut tercatat di log server. */
function readInviteLink() {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('undangan');
  if (!code) return false;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (session) return false;
  rememberCode('guest', code);
  setMode('guest');
  return true;
}
if (!readInviteLink()) {
  const last = store.get('sessionStorage', 'ir-mode');
  setMode(Object.hasOwn(MODES, last ?? '') ? last : codes.host ? 'host' : 'create');
}
window.addEventListener('hashchange', readInviteLink);

$('explicitHelp').addEventListener('click', () => {
  const open = $('explicitHint').hidden;
  $('explicitHint').hidden = !open;
  $('explicitHelp').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if ($('explicitHint').hidden) return;
  if (!e.target.closest('.help-wrap')) {
    $('explicitHint').hidden = true;
    $('explicitHelp').setAttribute('aria-expanded', 'false');
  }
});

$('name').value = store.get('localStorage', 'ir-name') ?? '';

function showJoinError(message) {
  $('joinError').textContent = message;
  $('joinError').hidden = !message;
}

$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  unlockAudio();
  const name = $('name').value.trim();
  if (!name) {
    showJoinError('Isi nama panggilan dulu ya.');
    $('name').focus();
    return;
  }
  if (!gender) {
    showJoinError('Pilih gender dulu ya.');
    $('genders').querySelector('input').focus();
    return;
  }
  store.set('localStorage', 'ir-name', name);
  const password = $('password').value;
  const code = mode === 'create' ? '' : $('code').value.trim();
  if (mode !== 'create' && !code) {
    showJoinError(mode === 'host' ? 'Isi kode ruanganmu dulu ya.' : 'Isi kode undangannya dulu ya.');
    $('code').focus();
    return;
  }
  if (mode === 'create' ? password.length < PASSWORD_MIN : mode === 'host' && !password) {
    showJoinError(mode === 'create' ? `Kata sandinya minimal ${PASSWORD_MIN} karakter ya.` : 'Isi kata sandi host-nya dulu ya.');
    $('password').focus();
    return;
  }
  store.set('localStorage', 'ir-gender', gender);
  store.set('localStorage', 'ir-hair', hair);
  store.set('localStorage', 'ir-color', color);
  join({ name, gender, hair, color, mode, code, password: mode === 'guest' ? '' : password, explicit: mode === 'create' && $('explicit').checked });
});

function join(profile) {
  $('joinBtn').disabled = true;
  if (!socket.active) socket.connect(); // yang sedang menyambung jangan disambung dua kali, nanti malah diputus
  const payload = { ...profile, token, device: deviceKey };
  socket.timeout(8000).emit('join_room', payload, (err, res) => {
    $('joinBtn').disabled = false;
    if (res?.error === 'color_taken') {
      if (!session) showJoinError(res.message);
      setTakenColors(res.taken);
      // Saat menyambung ulang, langsung lanjut dengan warna kosong tanpa bertanya
      if (session) {
        toast('Warnamu keburu dipakai, jadi kami ganti.');
        join({ ...profile, color });
      }
      return;
    }
    if (err && session) {
      // Putus lagi saat sedang masuk ulang: tetap menunggu, 'connect' berikutnya mencoba lagi
      if (socket.connected) socket.disconnect().connect();
      return;
    }
    if (err || !res.ok) {
      leaveRoom(err ? 'Server belum bisa dihubungi. Coba lagi sebentar.' : res.message);
      if (err && socket.connected) socket.disconnect().connect(); // jangan sampai join yang terlambat tetap diproses
      if (res?.error === 'wrong_password') $('password').select();
      if (res?.error === 'wrong_code') $('code').select();
      return;
    }
    const created = profile.mode === 'create';
    const firstTime = !session;
    // Ruangan baru: selanjutnya (menyambung ulang, muat ulang) masuk sebagai host biasa
    session = { ...profile, mode: created ? 'host' : profile.mode, id: res.id };
    store.set('sessionStorage', 'ir-password', profile.password);
    store.set('sessionStorage', 'ir-mode', session.mode);
    if (session.mode === 'guest') rememberCode('guest', profile.code);
    players.clear();
    stopMoving();
    seatRequest = false;
    notes = res.notes;
    renderNotes();
    setCat(res.cat);
    setGifts(res.gifts);
    setMusicInfo(res.music);
    setInvite(null);
    setGame(res.game);
    setVote(res.vote);
    redrawPaint(res.strokes);
    us.load(res.us);
    applyState(res.state, true);
    $('offline').hidden = true;
    setAccess(res.access);
    if (firstTime) enterRoom();
    if (firstTime) setMode(session.mode);
    if (created) openDialog('accessDialog');
    if (voice.active) announceVoice(); // tersambung lagi setelah sinyal putus
    for (const m of res.history) logMessage(m);
    if (firstTime) setUnread(0);
    else {
      saga?.resume();
      brawl?.resume();
    }
    us.greet(res.us.news, !firstTime);
  });
}

const TOUCH = window.matchMedia('(hover: none)').matches;
let guideUntil = 0;
/** Beberapa detik memberi label pada semua benda yang bisa dipakai. */
function showGuide() {
  guideUntil = performance.now() + 7000;
  toast(`${TOUCH ? 'Tap' : 'Klik'} benda untuk memakainya, lantai untuk jalan atau berdiri. Geser layar untuk melihat sekeliling.`, 7000);
}
$('helpBtn').addEventListener('click', () => {
  if (performance.now() < guideUntil) {
    guideUntil = 0;
    $('toast').classList.remove('show');
  } else showGuide();
});

function enterRoom() {
  document.activeElement?.blur();
  $('join').hidden = true;
  $('hud').hidden = false;
  $('log').replaceChildren();
  lastMessage = 0;
  setUnread(0);
  addLog(null, 'Kamu masuk ruangan.');
  if (others().length) addLog(null, `Sudah ada di sini: ${others().map((p) => p.name).join(', ')}.`);
  measure();
}

function leaveRoom(message = '') {
  session = null;
  questCalled = false;
  setMode(mode); // kodenya bisa saja sudah diganti selama di dalam
  setAccess(null);
  stopVoice();
  players.clear();
  notes = [];
  stopMoving();
  keys.clear();
  setMusicInfo(null);
  setInvite(null);
  setGame(null);
  setVote(null);
  setReply(null);
  setMissed(0);
  us.reset();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('chatInput').value = '';
  $('offline').hidden = true;
  $('hud').hidden = true;
  $('join').hidden = false;
  toggleLog(false);
  toggleEmotes(false);
  showJoinError(message);
  measure();
}

/* ---------- Sinkronisasi dari server ---------- */

function applyState(state, silent = false) {
  $('explicitBadge').hidden = !state.explicit;
  const seen = new Set();
  for (const data of state.players) {
    seen.add(data.id);
    const p = players.get(data.id);
    if (!p) {
      players.set(data.id, { ...data, tx: data.x, ty: data.y, walk: 0, moving: false });
      stroll.apply(players.get(data.id), data, data.id === session.id);
      if (!silent) {
        addLog(null, `${data.name} masuk ruangan.`);
        toast(`${data.name} datang`);
      }
      continue;
    }
    const isMe = data.id === session.id;
    if (atMeeting(p) !== atMeeting(data)) {
      const now = performance.now();
      const undone = VR_MS - Math.min(VR_MS, Math.max(0, now - (p.vrMove?.at ?? 0))); // dibalik di tengah gerakan
      p.vrMove = { at: now - undone + (p.item && !data.item ? ITEM_MS : 0) }; // barangnya ditaruh dulu
    }
    if (!isMe && atMeeting(p) !== atMeeting(data)) {
      const text = atMeeting(data) ? `${p.name} masuk Meeting` : `${p.name} kembali dari Meeting`;
      addLog(null, `${text}.`);
      toast(text);
    }
    if (JSON.stringify(p.touch) !== JSON.stringify(p.touch && data.touch ? { ...data.touch, since: p.touch.since } : data.touch)) {
      const began = data.touch && (p.touch?.with !== data.touch.with || p.touch?.kind !== data.touch.kind);
      p.touch = data.touch && { ...data.touch, since: performance.now() };
      if (began && !data.seat && !p.seat) { // meluncur ke posisi berdua
        if (isMe) stopMoving();
        Object.assign(p, { tx: data.x, ty: data.y, dir: data.dir });
      }
    }
    p.mate = data.mate;
    Object.assign(p, { hair: data.hair, voice: data.voice, channel: data.channel, sharing: data.sharing });
    stroll.apply(p, data, isMe);
    if (p.item !== data.item) {
      const now = performance.now();
      p.itemMove = { item: data.item ?? p.item, taking: Boolean(data.item), at: now };
      if (data.item === 'book') bookSound();
      if (data.item === 'guitar') preloadGuitar(guitarTone);
    }
    p.item = data.item;
    if (isMe && seatRequest === 'stand') continue; // sudah berdiri duluan di layar sendiri
    const seatChanged = p.seat !== data.seat;
    p.seat = data.seat;
    if (seatChanged) {
      const now = performance.now();
      p.idle = null;
      if (isMe) lastActiveAt = now;
      if (data.seat) {
        p.seatAt = now;
        sitSound(SEATS[data.seat].kind);
      }
      Object.assign(p, { x: data.x, y: data.y, tx: data.x, ty: data.y, dir: data.dir, moving: false });
      if (isMe) stopMoving();
      if (isMe && data.seat && !store.get('localStorage', 'ir-stand')) {
        store.set('localStorage', 'ir-stand', '1');
        toast(device === 'pad' ? `Tekan ${pad.names.b} untuk berdiri lagi.` : `${TOUCH ? 'Tap' : 'Klik'} lantai untuk berdiri lagi.`);
      }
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
  syncVoice();
  updateDock();
}

socket.on('state', (state) => session && applyState(state));

socket.on('meeting_move', ({ id, ...at }) => {
  const p = players.get(id);
  if (p) stroll.moved(p, at);
});

socket.on('move', ({ id, x, y, dir }) => {
  const p = players.get(id);
  if (!p || p.seat || (id === session?.id && p.moving && (path.length || keys.size))) return; // kita sendiri yang sedang memimpin
  p.idle = null;
  Object.assign(p, { tx: x, ty: y, dir });
});

/** Catat pesan sekali saja, walau datang lagi lewat riwayat setelah menyambung ulang. */
function logMessage(message) {
  if (message.key > lastMessage) {
    lastMessage = message.key;
    addLog({ name: message.name, color: message.color, at: message.at }, message.text, message);
  }
  setReactions(message.key, message.reactions);
}

socket.on('chat', (message) => {
  const p = players.get(message.id);
  const now = performance.now();
  if (p) {
    const text = message.reply ? `@${message.reply.name} ${message.text}` : message.text;
    p.bubble = { text, at: now, until: now + 4000 + message.text.length * 60 };
    p.typingUntil = 0;
  }
  logMessage(message);
  // Selama ada yang berbagi layar di meeting, gelembung chatnya tidak digambar
  if (!$('meeting').hidden && !$('stage').hidden && $('logPanel').hidden && message.id !== session?.id) toast(`${message.name}: ${message.text}`, 4000);
  if (message.id !== session?.id && (document.hidden || !document.hasFocus())) {
    setMissed(missed + 1);
    if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
  }
});
socket.on('reactions', ({ key, reactions }) => setReactions(key, reactions));

/* Pesan yang datang saat tab tidak dilihat, ditampilkan di judul tab */
const TITLE = document.title;
let missed = 0;
function setMissed(n) {
  missed = n;
  document.title = n ? `(${n}) ${TITLE}` : TITLE;
}
window.addEventListener('focus', () => setMissed(0));
document.addEventListener('visibilitychange', () => !document.hidden && setMissed(0));

socket.on('typing', ({ id }) => {
  const p = players.get(id);
  if (p) p.typingUntil = performance.now() + 3200;
});

function setCat(info) {
  catSpot = info.spot;
  scene.setCat(info);
}
const petSpots = () => PET_SPOTS[catSpot];

socket.on('cat', (info) => {
  setCat(info);
  if (!targetPet) return;
  // Kucingnya pergi saat kita menghampiri: susul ke tempat barunya
  stopMoving();
  goPet();
});

function setMusicInfo(info) {
  const prev = track;
  track = info ? info.track : null;
  if (prev !== track) {
    const now = performance.now();
    const putting = track !== null;
    vinylSound(putting);
    scene.vinylAction(putting, now);
  }
  playTrack(info);
  renderTracks();
}
socket.on('music', ({ music, by }) => {
  setMusicInfo(music);
  if (!by) return addLog(null, `Lagu berikutnya: "${TRACKS[music.track].title}".`);
  const text = music ? `${by} memutar "${TRACKS[music.track].title}".` : `${by} mematikan musik.`;
  toast(text);
  addLog(null, text);
});

socket.on('emote', ({ id, type }) => {
  const p = players.get(id);
  const now = performance.now();
  if (p) {
    p.idle = null;
    p.emote = { type, at: now, until: now + (type === 'dance' ? 5000 : 2600) };
  }
});

socket.on('idle', ({ id, kind, variant }) => {
  const p = players.get(id);
  const now = performance.now();
  if (p) p.idle = { kind, variant, at: now, until: now + 8000 };
});

socket.on('ambient', ({ kind, shocked }) => {
  const now = performance.now();
  if (kind === 'gallon') {
    gallonBubbleSound();
    scene.gallonBubble(now);
    return;
  }
  if (kind === 'freshener') {
    freshenerSound();
    scene.sprayFreshener(now, FRESHENER_MS);
    if (shocked) {
      for (const p of players.values()) {
        p.idle = null;
        const dx = 241 - p.x;
        const dy = 138 - p.y;
        p.dir = p.seat ? (dx < 0 ? 'left' : 'right')
          : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : 'up';
        p.emote = { type: 'shock', at: now, until: now + 2000 };
      }
    }
  }
});

socket.on('sip', ({ id, duration = SIP_MS }) => {
  const now = performance.now();
  const p = players.get(id);
  if (p) {
    p.idle = null;
    p.sipAt = now;
  }
  if (id === session?.id) {
    brewingUntil = Math.max(brewingUntil, now + duration);
    stopMoving();
    markActive();
  }
  sipSound();
});

socket.on('brew', ({ id, item = 'coffee', duration }) => {
  const now = performance.now();
  if (id === session?.id) {
    brewingUntil = now + duration;
    stopMoving();
  }
  if (item === 'water') {
    waterSound();
    scene.pourWater(now, duration);
  } else {
    coffeeSound();
    scene.brewCoffee(now, duration);
  }
});

socket.on('strum', ({ id, chord, tone }) => {
  const p = players.get(id);
  if (p) {
    p.strumUntil = performance.now() + 450;
    scene.strum(p);
  }
  playChord(chord, tone);
});

socket.on('tune_guitar', ({ id, tone }) => {
  const p = players.get(id);
  if (p) {
    p.strumUntil = performance.now() + 2700;
    scene.strum(p);
  }
  playTuneTab(tone);
});

socket.on('notes', (list) => {
  notes = list;
  renderNotes();
});

socket.on('pet_cat', ({ id, spot, roll, angry }) => {
  const now = performance.now();
  const p = players.get(id);
  if (p) {
    // Klik beruntun memperpanjang belaian yang sama
    p.pet = { spot, until: now + (angry ? 400 : 1300) };
    p.dir = p.pet.spot.dir;
    const self = me();
    if (id < self.id && !self.seat && !path.length && distance(self, p.pet.spot) < 2) stepAside(self, p.pet.spot);
  }
  scene.petCat(now, roll, angry);
  if (angry) hiss();
  else purr(roll);
});

socket.on('kicked', ({ minutes, by }) => leaveRoom(`Kamu dikeluarkan ${by ? `oleh ${by}` : 'lewat voting'}. Kamu bisa masuk lagi ${minutes} menit lagi.`));
socket.on('replaced', () => leaveRoom('Sesi ini dibuka di tab lain.'));

socket.on('disconnect', (reason) => {
  if (!session) {
    if (reason === 'io server disconnect') socket.connect(); // layar masuk butuh info ruangan terbaru
    return;
  }
  $('offline').hidden = false;
  brawl?.lost();
  saga?.lost(); // dunianya tetap di layar; saga.resume() melanjutkannya
  $('questDialog').close(); // masuk lagi lewat jam; progresnya tersimpan
  setInvite(null);
  setGame(null); // server juga mengakhirinya
  voice.hangUp();
  screen.hangUp();
  stopMoving();
  updateDock();
});

socket.on('connect', () => {
  if (session) join({ name: session.name, gender: session.gender, hair: session.hair, color: session.color, mode: session.mode, code: session.code, password: session.password });
});

/** Kirim event; tampilkan pesan error dari server bila ditolak. */
function send(event, data, done) {
  if (!socket.connected) return done?.(false);
  socket.timeout(5000).emit(event, data, (err, res) => {
    const ok = !err && res.ok;
    if (!ok) toast(res?.message ?? 'Server tidak menjawab. Coba lagi.');
    done?.(ok, res);
  });
}

/* ---------- Voice chat ---------- */

function sendSignal(to, data) {
  if (socket.connected) socket.emit('voice_signal', { to, data });
}

const voice = createVoice({
  signal: sendSignal,
  onFail: (id) => toast(`Suara dengan ${players.get(id)?.name ?? 'seseorang'} tidak bisa tersambung. Jaringan salah satu dari kalian mungkin memblokirnya.`, 6000),
  onMicLost: () => {
    voice.listen();
    renderVoice();
    announceVoice();
    toast('Mikrofonnya terputus. Kamu masih bisa mendengar.');
  },
});
const screen = createScreen({
  signal: sendSignal,
  onFail: (id) => toast(`Layar tidak bisa tersambung dengan ${players.get(id)?.name ?? 'seseorang'}. Jaringan salah satu dari kalian mungkin memblokirnya.`, 6000),
  onView: (stream) => { $('screenVideo').srcObject = stream; },
  onEnded: () => stopShare(),
});
let voiceStarting = false; // sedang membuka mikrofon
let channel = 'santai'; // saluran yang kita pilih: 'santai' atau 'meeting'
let backToVoice = false; // sebelum masuk meeting sudah di voice, jadi kembali ke sana saat ke Utama
const inMeeting = () => voice.active && channel === 'meeting';

/** Sambungkan ke semua orang di voice, setelah server mencatat kita ikut. */
function syncVoice() {
  if (!voice.active || !me()?.voice) return;
  const mates = others().filter((p) => p.voice && p.channel === me().channel);
  const ids = mates.map((p) => p.id);
  voice.sync(session.id, ids);
  if (me().sharing) screen.share(ids);
  else screen.watch(mates.find((p) => p.sharing)?.id ?? null);
}

function announceVoice() {
  send('voice', { state: voice.muted ? 'muted' : 'on', channel }, (ok) => {
    if (ok) {
      if (screen.active && inMeeting() && !me()?.sharing) announceShare(); // tersambung lagi saat masih berbagi
    } else if (socket.connected) {
      if (!me()?.voice) return stopVoice();
      channel = me().channel; // gagal pindah: tetap di saluran lama
      renderVoice();
    }
  });
}

/* Share layar */

function announceShare() {
  send('share', { on: true }, (ok) => {
    if (!ok) screen.stop();
    renderVoice();
  });
}

/** Siap dibagikan; kalau sedang tersambung ulang, announceVoice() yang mengumumkannya nanti. */
function sharePicked() {
  if (!inMeeting()) screen.stop(); // keburu keluar saat memilih
  else if (socket.connected) announceShare();
}

async function startShare() {
  const sharer = others().find((p) => p.sharing);
  if (sharer) return toast(`${sharer.name} sedang berbagi.`);
  if (!canShare()) return $('photoFile').click();
  try {
    await screen.pick();
  } catch (err) {
    if (err.name !== 'NotAllowedError') toast('Layar tidak bisa dibagikan.');
    return;
  }
  sharePicked();
}

$('photoFile').addEventListener('change', async () => {
  const [file] = $('photoFile').files;
  $('photoFile').value = ''; // foto yang sama bisa dipilih lagi
  if (!file) return;
  try {
    await screen.pickPhoto(file);
  } catch {
    toast('Foto itu tidak bisa dibuka. Coba JPG atau PNG.', 4000);
    return;
  }
  sharePicked();
});

function stopShare() {
  if (!screen.active) return;
  screen.stop();
  if (session) send('share', { on: false });
  renderVoice();
}

const MIC_ERRORS = {
  NotAllowedError: 'Izin mikrofon ditolak. Izinkan lewat pengaturan situs di browser, lalu coba lagi.',
  NotFoundError: 'Tidak ada mikrofon yang terdeteksi. Kamu tetap bisa mendengar.',
  NotReadableError: 'Mikrofon sedang dipakai aplikasi lain.',
};

/** Bergabung ke saluran, atau pindah kalau sudah di saluran lain. */
function joinVoice(next) {
  if (!session) return;
  if (voice.active) {
    if (next === channel) return;
    screen.stop(); // server ikut menghentikannya saat pindah saluran
    channel = next;
    backToVoice = next === 'meeting';
    renderVoice();
    announceVoice();
    return;
  }
  if (!window.RTCPeerConnection) return toast('Voice tidak didukung browser ini.');
  voice.listen(); // mikrofon baru diminta saat menekan Bicara
  channel = next;
  backToVoice = false;
  renderVoice();
  announceVoice();
}

/** Nyalakan mikrofon di tengah voice. Kalau gagal, tetap ikut mendengar. */
async function startTalking() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Browser hanya mengizinkan mikrofon di alamat HTTPS. Kamu tetap bisa mendengar.', 5000);
    return;
  }
  voiceStarting = true;
  renderVoice();
  let opened = false;
  try {
    opened = await voice.openMic();
  } catch (err) {
    toast(MIC_ERRORS[err.name] ?? 'Mikrofon tidak bisa dibuka. Kamu tetap bisa mendengar.', 5000);
  }
  voiceStarting = false;
  renderVoice();
  if (opened) announceVoice();
}

function stopVoice() {
  screen.stop();
  voice.stop();
  setDucked(false);
  renderVoice();
}

function leaveVoice() {
  stopVoice();
  if (session) send('voice', { state: null });
}

function renderVoice() {
  $('voiceJoin').hidden = voice.active;
  $('voiceBar').hidden = !voice.active;
  // Di layar sempit hanya ikonnya yang terlihat, kecuali "Bicara"
  const label = (id, icon, text, title = text) => {
    $(id).innerHTML = `${iconSvg(icon)}<span>${text}</span>`;
    $(id).title = title;
    $(id).setAttribute('aria-label', text);
  };
  if (voice.listening) label('voiceMute', 'micOff', 'Bicara', 'Kamu sedang mendengar saja. Tekan untuk menyalakan mikrofon.');
  else label('voiceMute', voice.muted ? 'micOff' : 'mic', voice.muted ? 'Mikrofon mati' : 'Mikrofon nyala');
  $('voiceMute').classList.toggle('listening', voice.listening);
  $('voiceMute').disabled = voiceStarting;
  $('voiceMute').setAttribute('aria-pressed', voice.muted && !voice.listening);
  label('voiceLeave', 'hangup', 'Keluar voice');
  for (const id of ['puzzleVoice', 'bricksVoice', 'questVoice', 'sagaVoice', 'brawlVoice', 'roofVoice', 'filmVoice']) {
    if (!voice.active) label(id, 'mic', 'Voice', 'Gabung voice chat');
    else label(id, voice.listening || voice.muted ? 'micOff' : 'mic', voice.listening ? 'Bicara' : voice.muted ? 'Mikrofon mati' : 'Mikrofon nyala');
    $(id).disabled = voiceStarting;
  }
  $('shareBtn').hidden = !inMeeting();
  label('shareBtn', 'screen', screen.active ? 'Berhenti share' : canShare() ? 'Share layar' : 'Bagikan foto');
  $('shareBtn').classList.toggle('active', screen.active);

  $('roomIcon').innerHTML = iconSvg(inMeeting() ? 'home' : 'people');
  $('roomName').textContent = inMeeting() ? 'Utama' : 'Meeting';
  $('roomBtn').title = inMeeting() ? 'Kembali ke ruang utama' : 'Pindah ke ruang meeting';
  $('roomBtn').setAttribute('aria-label', $('roomBtn').title);
  for (const b of document.querySelectorAll('.channel')) b.setAttribute('aria-pressed', voice.active && b.dataset.channel === channel);
  renderMeeting();
}

const meetingRoom = createMeetingScene($('meetingRoom'), $('meetingFront'));
let meetingSince = 0; // kapan tampilan meeting dibuka
let stageBig = false; // kamera mendekat sampai TV memenuhi layar

function renderStageBig() {
  $('stageBig').hidden = meetingRoom.tall || $('stageFull').hidden; // di HP tegak TV sudah selebar layar
  $('stageBig').innerHTML = iconSvg(stageBig ? 'zoomOut' : 'zoomIn');
  $('stageBig').title = stageBig ? 'Kembali ke ruangan' : 'Perbesar TV';
  $('stageBig').setAttribute('aria-label', $('stageBig').title);
}

function renderMeeting() {
  const open = inMeeting();
  if (open && $('meeting').hidden) {
    keys.clear();
    stopMoving();
    meetingSince = performance.now();
    stroll.stop();
    if (!store.get('localStorage', 'ir-stroll')) {
      store.set('localStorage', 'ir-stroll', '1');
      toast(`${TOUCH ? 'Tap' : 'Klik'} lantai untuk berjalan, kursi kosong untuk duduk.`, 5000);
    }
  }
  $('meeting').hidden = !open;
  $('voiceList').hidden = open || ![...players.values()].some((p) => p.voice);
  const sharer = [...players.values()].find((p) => p.sharing);
  const mine = sharer?.id === session?.id;
  if (open && sharer && $('stage').hidden) stageBig = meetingRoom.tiny; // di HP yang direbahkan, TV-nya langsung memenuhi layar
  $('stage').hidden = !sharer;
  if (!sharer) return;
  $('stageTitle').textContent = mine ? (screen.isPhoto ? 'Fotomu' : 'Layarmu') : `Dibagikan ${sharer.name}`;
  const hide = mine && !screen.isPhoto; // layar sendiri akan terlihat berulang tanpa ujung
  $('screenVideo').hidden = hide;
  $('stageFull').hidden = hide;
  renderStageBig();
  $('stageNote').hidden = !hide;
  $('stageNote').textContent = 'Kamu sedang berbagi layar. Peserta meeting lain bisa melihatnya.';
}

/* Daftar orang di voice, terlihat juga oleh yang belum bergabung */
const voiceRows = new Map(); // id -> { els, speaking }
function renderVoiceList() {
  const members = [...players.values()].filter((p) => p.voice);
  $('voiceCount').textContent = members.length;
  const meeting = members.filter((p) => p.channel === 'meeting');
  $('meetingCount').textContent = inMeeting() ? '' : meeting.length || ''; // ajakan bagi yang di luar
  voiceRows.clear();
  const mutedMark = (p) => {
    const off = document.createElement('span');
    off.className = 'off';
    off.hidden = p.voice !== 'muted';
    off.innerHTML = `${iconSvg('micOff')}<span class="sr">mikrofon mati</span>`;
    return off;
  };
  const faceOf = (p) => {
    const face = document.createElement('span');
    face.className = 'face';
    face.style.setProperty('--c', p.color);
    face.textContent = Array.from(p.name)[0].toUpperCase();
    face.setAttribute('aria-hidden', true);
    return face;
  };
  const row = (p) => {
    const li = document.createElement('li');
    const face = faceOf(p);
    const name = document.createElement('span');
    name.className = 'who';
    name.textContent = p.id === session?.id ? `${p.name} (kamu)` : p.name;
    li.append(face, name, mutedMark(p));
    voiceRows.set(p.id, { els: [li], speaking: false });
    return li;
  };
  for (const list of document.querySelectorAll('[data-members]')) {
    list.replaceChildren(...members.filter((p) => p.channel === list.dataset.members).map(row));
  }
  // Saat daftarnya dilipat, cukup wajahnya; yang bicara tetap bercincin hijau
  const shown = members.slice(0, members.length > 3 ? 2 : 3);
  $('voiceFaces').replaceChildren(...shown.map((p) => {
    const face = faceOf(p);
    voiceRows.get(p.id).els.push(face);
    return face;
  }), members.length > shown.length ? `+${members.length - shown.length}` : '');
  $('meetingPeople').replaceChildren(...meeting.map((p) => {
    const li = document.createElement('li');
    li.append(p.id === session?.id ? `${p.name} (kamu)` : p.name, mutedMark(p));
    return li;
  }));
  renderMeeting();
}

const us = createUs({
  $, socket, send, toast, openDialog, confirmTwice, players, me, others, goTo, stand: standUp, scene, log: (text) => addLog(null, text),
  updateDock: () => session && updateDock(), isHost: () => isHost, device: () => device,
  ping: () => $('pingBtn').getAttribute('aria-pressed') === 'true' && ping(),
  sound: (kind) => (kind === 'soft' ? boxSound('step', 2) : questSound(kind)),
  hush(on) {
    filmOn = on;
    setMusicAudible(!on && $('musicBtn').getAttribute('aria-pressed') === 'true');
  },
});

const meetingBig = () => !$('stage').hidden && stageBig && !$('stageBig').hidden;

/** Letakkan elemen di atas benda yang digambar di kanvas. */
function pin(el, rect) {
  const at = rect ? ['left', 'top', 'width', 'height'].map((key) => `${rect[key].toFixed(1)}px`) : [];
  if (el.dataset.at === String(at)) return;
  el.dataset.at = at;
  [el.style.left, el.style.top, el.style.width, el.style.height] = at;
}

function drawMeeting(dt, now, sky) {
  if ($('meeting').hidden) return;
  const sharing = !$('stage').hidden;
  const big = meetingBig();
  const { x, y } = big ? { x: 0, y: 0 } : heading();
  stroll.update(x, y, dt, now);
  meetingRoom.render({
    people: [...players.values()].filter(atMeeting), selfId: session?.id, notes, sky, dimTarget: DIM_LEVELS[dimIndex].value, sharing, big,
  }, dt, now);
  if (sharing) pin($('stage'), meetingRoom.tvRect());
  const board = big ? null : meetingRoom.boardRect();
  $('meetingNotes').hidden = !board;
  pin($('meetingNotes'), board);
}

function markSpeaker(p) {
  const row = voiceRows.get(p.id);
  if (!row || row.speaking === p.speaking) return;
  row.speaking = p.speaking;
  for (const el of row.els) el.classList.toggle('speaking', p.speaking);
}

socket.on('turn', setTurnServers);
socket.on('voice_signal', ({ from, data }) => (data.kind === 'screen' ? screen : voice).receive(from, data));
/** Masuk voice. Pertama kali di perangkat ini, jelaskan dulu soal mikrofon dan alamat IP. */
let voiceTarget = 'santai';
function enterVoice(next) {
  if (voice.active || store.get('localStorage', 'ir-voice-info')) return joinVoice(next);
  voiceTarget = next;
  $('voiceTitle').textContent = next === 'meeting' ? 'Masuk ruang meeting' : 'Gabung voice chat';
  voice.prepare();
  openDialog('voiceDialog');
}
$('voiceGo').addEventListener('click', () => {
  store.set('localStorage', 'ir-voice-info', '1');
  $('voiceDialog').close();
  joinVoice(voiceTarget);
});
$('voiceJoin').addEventListener('click', () => enterVoice('santai'));

/** Pindah ruangan: Meeting punya voice sendiri; kembali ke Utama memulihkan keadaan voice sebelumnya. */
$('roomBtn').addEventListener('click', () => {
  if (!inMeeting()) enterVoice('meeting');
  else if (backToVoice) joinVoice('santai');
  else leaveVoice();
});
for (const b of document.querySelectorAll('.channel')) {
  b.addEventListener('click', () => enterVoice(b.dataset.channel));
}
$('shareBtn').addEventListener('click', () => (screen.active ? stopShare() : startShare()));
$('stageBig').addEventListener('click', () => {
  stageBig = !stageBig;
  renderStageBig();
});
$('screenVideo').addEventListener('click', () => !$('stageBig').hidden && $('stageBig').click());
$('meetingNotes').addEventListener('click', () => openNotes());
let meetingTyping = false; // seperti `wasTyping`: tap pertama saat mengetik hanya menutup keyboard
$('meetingRoom').addEventListener('pointerdown', () => { meetingTyping = document.activeElement === $('chatInput'); });
$('meetingRoom').addEventListener('click', (e) => {
  if (!session || meetingBig()) return;
  document.activeElement?.blur();
  if (meetingTyping && !me()?.stroll) return;
  const spot = meetingRoom.pick(e.offsetX, e.offsetY);
  if (spot?.seat !== undefined) stroll.sitAt(spot.seat);
  else if (spot) stroll.walkTo(spot);
});
$('stageFull').addEventListener('click', () => {
  const video = $('screenVideo');
  if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
  else video.webkitEnterFullscreen?.(); // iPhone
});
$('voiceMute').addEventListener('click', () => {
  if (voice.listening) return startTalking();
  voice.setMuted(!voice.muted); // langsung berlaku, tanpa menunggu server
  renderVoice();
  announceVoice();
});
for (const id of ['puzzleVoice', 'bricksVoice', 'questVoice', 'sagaVoice', 'brawlVoice', 'roofVoice', 'filmVoice']) $(id).addEventListener('click', () => (voice.active ? $('voiceMute').click() : enterVoice('santai')));
$('voiceLeave').addEventListener('click', leaveVoice);
if (matchMedia('(max-width: 700px), (max-height: 480px)').matches) $('voiceList').open = false; // di HP dilipat dulu
renderVoice();
document.addEventListener('pointerdown', () => voice.wake());

/* ---------- Gerak ---------- */

function stopMoving() {
  path = [];
  targetSeat = null;
  targetPet = null;
  targetItem = null;
  targetVinyl = false;
  targetUse = null;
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
  send('stand', {}, () => { seatRequest = false; });
  updateDock();
  return true;
}

function walkTo(x, y) {
  const p = me();
  if (!p || seatRequest === 'sit') return;
  if (p.seat && !standUp()) return;
  stopMoving();
  path = findPath(p, { x, y });
}

function goSit(seatId) {
  const p = me();
  if (!p || p.seat === seatId) return;
  const sitter = sitterOf(seatId);
  if (sitter) {
    toast(`Tempat itu dipakai ${sitter.name}.`);
    return;
  }
  const seat = SEATS[seatId];
  walkTo(seat.exitX, seat.exitY);
  targetSeat = seatId;
}

function goNearestSeat(kind = null) {
  const p = me();
  if (!p || (p.seat && !kind) || (kind && SEATS[p.seat]?.kind === kind)) return;
  const free = Object.keys(SEATS).filter((id) => !sitterOf(id) && (!kind || SEATS[id].kind === kind));
  if (!free.length) {
    toast('Semua tempat duduk sedang dipakai.');
    return;
  }
  const reach = (id) => Math.hypot(SEATS[id].exitX - p.x, SEATS[id].exitY - p.y);
  goSit(free.sort((a, b) => reach(a) - reach(b))[0]);
}

/**
 * Jalan ke tempat barang lalu ambil, atau taruh kalau sedang membawanya.
 * Kalau tangan penuh barang lain, kembalikan itu dulu baru ambil yang baru.
 */
function goItem(name) {
  const p = me();
  if (!p) return;
  const first = p.item ?? name;
  walkTo(ITEMS[first].x, ITEMS[first].y);
  if (!p.seat) targetItem = { name: first, next: first === name ? null : name };
}

function arriveAtItem(p) {
  const { name, next } = targetItem;
  targetItem = null;
  p.dir = ITEMS[name].dir;
  sendMove(p, performance.now());
  const putting = p.item === name;
  send(putting ? 'drop_item' : 'use_item', { item: name }, (ok) => {
    if (!ok) return;
    // Lanjut setelah gerakan tangannya selesai, kecuali pemain sudah bergerak sendiri
    setTimeout(() => {
      const idle = me() === p && !p.moving && !p.seat && !path.length;
      if (!idle) return;
      if (next) goItem(next);
      else if (p.dir === 'up') p.dir = 'down';
    }, ITEM_MS);
  });
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Orang lain yang diam di titik itu; yang cuma lewat tidak dihitung. */
const petterAt = (spot) => others().find((o) => !o.seat && !o.moving && distance(o, spot) < 20);

function goVinyl() {
  const p = me();
  if (!p) return;
  walkTo(PLAYER_SPOT.x, PLAYER_SPOT.y);
  if (!p.seat) targetVinyl = true;
}

function arriveAtVinyl(p) {
  targetVinyl = false;
  p.dir = PLAYER_SPOT.dir;
  sendMove(p, performance.now());
  renderTracks();
  openDialog('vinylDialog');
}

/** Jalan ke satu titik, lalu jalankan `run`. */
function goTo(spot, run) {
  const p = me();
  if (!p) return;
  walkTo(spot.x, spot.y);
  if (!p.seat) targetUse = run;
}

function goPet() {
  const p = me();
  if (!p || targetPet) return; // sudah di jalan menuju kucing
  let spot = p.seat ? null : petSpots().find((s) => distance(p, s) < 2);
  if (!spot) {
    const free = petSpots().filter((s) => !petterAt(s));
    spot = (free.length ? free : petSpots()).reduce((a, b) => (distance(p, b) < distance(p, a) ? b : a));
    walkTo(spot.x, spot.y);
    if (p.seat || now < brewingUntil) return; // belum bisa berdiri (koneksi putus)
  }
  targetPet = spot;
}

/** Dua orang di titik yang sama: yang satu pindah ke titik kosong terdekat, lalu mengelus dari sana. */
function stepAside(p, spot) {
  const free = petSpots().filter((s) => s !== spot && !petterAt(s));
  if (!free.length) return false;
  const next = free.reduce((a, b) => (distance(p, b) < distance(p, a) ? b : a));
  walkTo(next.x, next.y);
  targetPet = next;
  return true;
}

function arriveAtCat(p) {
  if (scene.catWalking()) return; // tunggu kucingnya sampai
  const spot = targetPet;
  targetPet = null;
  if (petterAt(spot)?.id < p.id && stepAside(p, spot)) return;
  p.dir = spot.dir;
  sendMove(p, performance.now());
  if (socket.connected) socket.emit('pet_cat', {});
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

/** Jalan di ruang meeting; perubahan posisinya dikirim terpisah dari ruang Utama. */
const stroll = createMeetingWalk({
  me, send, toast, facing, speed: SPEED, every: SEND_EVERY,
  people: () => [...players.values()].filter(atMeeting),
  emit: (event, data) => socket.connected && socket.emit(event, data),
});
const heading = () => ({
  x: (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + padMove.x,
  y: (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0) + padMove.y,
});

function updateMe(p, dt, now) {
  p.moving = false;
  if (seatRequest === 'sit') return;
  const { x: kx, y: ky } = $('meeting').hidden ? heading() : { x: 0, y: 0 }; // di meeting, tombolnya menggerakkan `stroll`

  if (p.touch && p.touch.kind !== 'lean') {
    if (!kx && !ky && !path.length) { // diam: ikut ditarik, atau tetap berpelukan
      updateFriend(p, dt);
      lastSent = { x: p.x, y: p.y, dir: p.dir, at: now };
      return;
    }
    if (p.touch.kind !== 'hold') { // melangkah berarti selesai
      const other = players.get(p.touch.with);
      if (other) other.touch = null;
      p.touch = null;
    }
  }
  if (kx || ky) {
    if (p.seat && !standUp()) return;
    stopMoving();
    const step = (SPEED * dt) / Math.max(1, Math.hypot(kx, ky)); // analog setengah = jalan pelan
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
  if (p.touch?.kind === 'hold') {
    // Yang digandeng langsung ikut di layar sendiri, tanpa menunggu server
    Object.assign(p, { tx: p.x, ty: p.y });
    const tail = players.get(p.touch.with);
    if (tail && !tail.seat) {
      const next = leash(p, { x: tail.tx, y: tail.ty });
      if (next.x !== tail.tx || next.y !== tail.ty) Object.assign(tail, { tx: next.x, ty: next.y, dir: p.dir });
    }
  }
  if (!path.length && targetUse) {
    const run = targetUse;
    targetUse = null;
    sendMove(p, now);
    run();
  }
  if (!path.length && targetSeat) arriveAtSeat(p);
  if (!path.length && targetPet) arriveAtCat(p);
  if (!path.length && targetItem) arriveAtItem(p);
  if (!path.length && targetVinyl) arriveAtVinyl(p);
  if (!p.seat && now - lastSent.at >= SEND_EVERY) {
    markActive();
    sendMove(p, now);
  }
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
/** Arah dari tombol; remote TV dan sebagian browser Android mengosongkan `code`, jadi `key` ikut dibaca. */
const keyDir = (e) => KEYMAP[e.code] || KEYMAP[e.key];
const isTyping = (el) => el.matches?.('input, textarea, select') || document.querySelector('dialog[open]');

window.addEventListener('keydown', (e) => {
  if (questKey(e)) return;
  if (saga?.isOpen && !e.target.matches?.('input, textarea') && saga.key(e)) return setDevice('keys');
  if (brawl?.isOpen && brawl.key(e)) return setDevice('keys');
  if (e.code === 'Escape' && e.target === $('chatInput')) e.target.blur(); // kembali ke WASD
  if (!session || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  const meeting = !$('meeting').hidden;
  if (meeting && meetingBig() && e.code !== 'Enter') return; // orang-orangnya sedang tidak terlihat
  if (keyDir(e)) {
    e.preventDefault();
    keys.add(keyDir(e));
  } else if (e.code === 'KeyE' && !e.repeat) {
    if (meeting) stroll.toggle();
    else if (me()?.seat) standUp();
    else goNearestSeat();
  } else if (e.code === 'Enter' && e.target === document.body) {
    e.preventDefault();
    $('chatInput').focus();
  }
});
window.addEventListener('keyup', (e) => { saga?.keyUp(e); brawl?.keyUp(e); keys.delete(keyDir(e)); questKeys.delete(keyDir(e)); });
window.addEventListener('blur', () => { saga?.clear(); brawl?.clear(); keys.clear(); questKeys.clear(); });
document.addEventListener('focusin', (e) => isTyping(e.target) && keys.clear());

/* ---------- Klik / tap di ruangan ---------- */

// Saat duduk, tap pertama ketika mengetik hanya menutup keyboard, supaya tidak berdiri tanpa sengaja.
let wasTyping = false;
// Geser untuk melihat sekeliling; gerakan kecil tetap dianggap tap.
const DRAG_START = 10; // px
let drag = null; // { id, x, y, moved }
$('room').addEventListener('pointerdown', (e) => {
  wasTyping = document.activeElement === $('chatInput');
  if (e.isPrimary && e.button === 0) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
});
$('room').addEventListener('pointermove', (e) => {
  if (!session || drag?.id !== e.pointerId || !e.buttons) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < DRAG_START) return;
    drag.moved = true;
    $('room').setPointerCapture(e.pointerId); // tetap tergeser walau jari melewati tombol
  }
  drag.x = e.clientX;
  drag.y = e.clientY;
  scene.panBy(dx, dy);
});
$('chatInput').addEventListener('focus', () => scene.stopPan()); // avatar sendiri terlihat lagi saat mengetik

$('room').addEventListener('click', (e) => {
  if (!session || drag?.moved) return; // baru selesai menggeser, bukan tap
  markActive();
  if (performance.now() < brewingUntil) {
    toast('Tunggu sebentar, masih diproses ya.', 2000);
    return;
  }
  const typing = wasTyping;
  wasTyping = false;
  document.activeElement?.blur();
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  const spot = hotspotAt(pos.x, pos.y);
  const person = !spot || spot.type === 'seat' ? personAt(others(), pos.x, pos.y) : null;
  if (person) return us.touchMenu(person);
  const walks = !spot || ['item', 'vinyl', 'cat', 'seat', 'bowl'].includes(spot.type) || (spot.type === 'table' && !game);
  if (walks && typing && me()?.seat) return;
  if (spot) useSpot(spot);
  else walkTo(pos.x, pos.y);
  return undefined;
});

/** Pakai satu benda di ruangan, lewat klik, tap, atau stick. */
function useSpot(spot) {
  if (spot.type === 'board') openNotes();
  else if (spot.type === 'easel') openDialog('paintDialog');
  else if (spot.type === 'clock') openQuest();
  else if (spot.type === 'musicbox') send('music_box', {});
  else if (spot.type === 'person') us.touchMenu(spot.person);
  else if (spot.type === 'letters' || spot.type === 'parcels') us.open(spot.type);
  else if (spot.type === 'calendar') us.open('calendar');
  else if (spot.type === 'window') us.roof.open();
  else if (spot.type === 'bowl') us.feed();
  else if (spot.type === 'table' && game) openDialog('gameDialog');
  else if (spot.type === 'item') goItem(spot.item);
  else if (spot.type === 'vinyl') goVinyl();
  else if (spot.type === 'cat') goPet();
  else if (spot.type === 'seat') goSit(spot.seat);
  else if (spot.type === 'table') {
    if (SEATS[me()?.seat]?.kind === 'chair') toast('Pilih permainannya lewat tombol di bawah.');
    else goNearestSeat('chair');
  }
}

/** Seseorang sebagai "benda" yang bisa ditunjuk. */
const personSpot = (p) => ({ type: 'person', person: p, label: `Ajak ${p.name}`, x: p.x - 21, y: p.y - (p.seat ? 98 : 84), w: 42, h: 72 });

let hover = null; // benda di bawah kursor, diberi label di layar
function setHover(spot) {
  hover = spot;
  $('room').style.cursor = spot ? 'pointer' : 'default';
  $('room').dataset.spot = spot?.label ?? '';
}
$('room').addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  if (!session) return setHover(null);
  const spot = hotspotAt(pos.x, pos.y);
  const person = !spot || spot.type === 'seat' ? personAt(others(), pos.x, pos.y) : null;
  return setHover(person ? personSpot(person) : spot);
});
$('room').addEventListener('pointerleave', () => setHover(null));

/** Label yang tampil sekarang: semuanya saat panduan dibuka, atau hanya benda di bawah kursor. */
function hintsNow(now) {
  if (!session) return [];
  if (now < guideUntil) return GUIDE;
  if (padSpot) {
    const sitter = padSpot.seat && sitterOf(padSpot.seat);
    return [{ ...padSpot, label: `${pad.names.a}  ${sitter ? `Dipakai ${sitter.name}` : padSpot.label}` }];
  }
  if (!hover || (hover.seat && me()?.seat === hover.seat)) return [];
  const sitter = hover.seat && sitterOf(hover.seat);
  return [sitter ? { ...hover, label: `Dipakai ${sitter.name}` } : hover];
}

/* ---------- Dock: duduk, emote, chat ---------- */

for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = iconSvg(el.dataset.icon);

/** Menu kecil yang dibuka tombol; tertutup saat mengetuk di luar atau menekan Escape. */
function popover(button, menu) {
  const toggle = (open) => {
    menu.hidden = !open;
    button.setAttribute('aria-expanded', open);
  };
  button.addEventListener('click', () => toggle(menu.hidden));
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) toggle(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || menu.hidden) return;
    toggle(false);
    button.focus();
  });
  return toggle;
}
const toggleEmotes = popover($('emoteBtn'), $('emotes'));
popover($('audioBtn'), $('audioMenu'));

for (const type of EMOTES) {
  const b = document.createElement('button');
  b.innerHTML = iconSvg(type);
  b.append(EMOTE_LABELS[type]);
  b.addEventListener('click', () => {
    toggleEmotes(false);
    send('emote', { type });
  });
  $('emotes').append(b);
}

$('dropBtn').addEventListener('click', () => me()?.item && goItem(me().item));
$('sipBtn').addEventListener('click', () => {
  const sipping = performance.now() - (me()?.sipAt ?? -SIP_MS) < SIP_MS;
  if (!sipping && socket.connected) socket.emit('sip', {});
});
const GUITAR_TONES = [
  ['acoustic', 'Acoustic'],
  ['rock', 'Rock'],
  ['jazz', 'Jazz'],
];
let guitarTone = store.get('localStorage', 'ir-guitar-tone');
if (!GUITAR_TONES.some(([k]) => k === guitarTone)) guitarTone = 'acoustic';
for (const [key, label] of GUITAR_TONES) {
  const b = document.createElement('button');
  b.textContent = label;
  b.setAttribute('aria-pressed', String(guitarTone === key));
  b.addEventListener('click', () => {
    guitarTone = key;
    store.set('localStorage', 'ir-guitar-tone', key);
    preloadGuitar(key);
    for (const other of $('guitarTones').children) other.setAttribute('aria-pressed', String(other === b));
  });
  $('guitarTones').append(b);
}
const tuneBtn = document.createElement('button');
tuneBtn.textContent = 'Setem';
tuneBtn.className = 'tune-btn';
tuneBtn.title = 'Mainkan tab setem (90 BPM)';
tuneBtn.addEventListener('click', () => socket.connected && socket.emit('tune_guitar', { tone: guitarTone }));
$('guitarTones').append(tuneBtn);
for (const chord of CHORDS) {
  const b = document.createElement('button');
  b.textContent = chord;
  b.setAttribute('aria-label', `Kunci ${chord}`);
  b.addEventListener('click', () => socket.connected && socket.emit('strum', { chord, tone: guitarTone }));
  $('chords').append(b);
}

function updateDock() {
  renderPeople();
  renderVoiceList();
  const item = me()?.item;
  const atTable = SEATS[me()?.seat]?.kind === 'chair';
  const showPlay = atTable && !inMeeting();
  $('playMenuBtn').hidden = !showPlay;
  if (!showPlay && $('tableGamesDialog').open) $('tableGamesDialog').close();
  $('gameBtn').hidden = !showPlay || Boolean(game) || (Boolean(invite) && invite.from !== session.id);
  $('gameBtn').querySelector('.game-label').textContent = invite ? `Menunggu ${invite.toName}… Batalkan` : 'Tic-tac-toe';
  updatePuzzleSeat(showPlay);
  updateBricksSeat(showPlay);
  $('dropBtn').hidden = !item;
  $('questBtn').hidden = !questCalled || inMeeting();
  $('brawlBtn').hidden = inMeeting();
  $('brawlBtn').classList.toggle('active', brawlCalled);
  const together = us.dock(inMeeting());
  $('held').hidden = !item && !atTable && !together && $('questBtn').hidden;
  $('guitarTones').hidden = item !== 'guitar';
  $('chords').hidden = item !== 'guitar';
  $('sipBtn').hidden = item !== 'coffee' && item !== 'water';
  if (item === 'water') $('sipBtn').textContent = 'Minum air';
  else if (item === 'coffee') $('sipBtn').textContent = 'Seruput kopi';
  if (item) $('dropBtn').textContent = `Taruh ${ITEMS[item].label}`;
  $('sendBtn').disabled = !socket.connected;
  $('chatInput').placeholder = socket.connected ? 'Tulis pesan…' : 'Menunggu koneksi…';
  $('headcount').textContent = `${players.size}/${MAX_PLAYERS}`;
  $('headcount').setAttribute('aria-label', `${players.size} orang di sini, lihat daftarnya`);
}

let typingSent = 0;
$('chatInput').addEventListener('input', () => {
  const now = performance.now();
  if (!$('chatInput').value.trim() || now - typingSent < 2000 || !socket.connected) return;
  typingSent = now;
  socket.emit('typing', {});
});

$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('chatInput');
  const text = input.value.trim();
  if (!text || !socket.connected) return;
  input.value = '';
  typingSent = 0;
  const source = replyTo;
  setReply(null);
  send('chat', { text, replyTo: source?.key }, (ok) => {
    if (ok || input.value) return;
    input.value = text;
    setReply(source);
  });
});

/* ---------- Log chat ---------- */

let unread = 0;
function setUnread(n) {
  unread = n;
  if (n) $('logBtn').dataset.unread = n > 9 ? '9+' : n;
  else delete $('logBtn').dataset.unread;
}

const button = (icon, label, onClick, text = '') => {
  const b = document.createElement('button');
  b.innerHTML = iconSvg(icon);
  b.append(text);
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
};

/** Tombol "..." di samping pesan: membuka pilihan balas & reaksi. */
function addTools(li, message) {
  const more = button('more', `Balas atau beri reaksi ke ${message.name}`, () => {
    const open = li.querySelector('.tools');
    closeTools();
    if (open) return;
    const tools = document.createElement('div');
    tools.className = 'tools';
    tools.append(
      button('reply', `Balas ${message.name}`, () => { closeTools(); setReply(message); $('chatInput').focus(); }, 'Balas'),
      ...REACTIONS.map((type) => button(type, EMOTE_LABELS[type], () => { closeTools(); send('react', { key: message.key, type }); })),
    );
    li.querySelector('.reactions').before(tools);
    more.setAttribute('aria-expanded', true);
    tools.scrollIntoView({ block: 'nearest' });
  });
  more.className = 'more';
  more.setAttribute('aria-expanded', false);
  const reactions = document.createElement('div');
  reactions.className = 'reactions';
  li.dataset.key = message.key;
  li.append(reactions, more);
}
function closeTools() {
  for (const el of document.querySelectorAll('#log .tools')) el.remove();
  for (const el of document.querySelectorAll('#log .more')) el.setAttribute('aria-expanded', false);
}

function setReactions(key, reactions) {
  const box = document.querySelector(`#log li[data-key="${key}"] .reactions`);
  if (!box) return;
  const log = $('log');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  box.replaceChildren(...Object.entries(reactions).map(([type, people]) => {
    const label = `${EMOTE_LABELS[type]}: ${people.map((p) => p.name).join(', ')}`;
    const chip = button(type, label, () => send('react', { key, type }), people.length);
    chip.setAttribute('aria-pressed', people.some((p) => p.id === session?.id));
    return chip;
  }));
  if (atBottom) log.scrollTop = log.scrollHeight;
}

let replyTo = null; // pesan yang sedang dibalas
function setReply(message) {
  replyTo = message;
  $('replyBar').hidden = !message;
  if (message) $('replyText').textContent = `Membalas ${message.name}: ${message.text}`;
}
$('replyCancel').addEventListener('click', () => setReply(null));

function addLog(author, text, message = null) {
  const li = document.createElement('li');
  if (author) {
    const name = document.createElement('b');
    name.textContent = author.name;
    name.style.color = `color-mix(in srgb, ${author.color ?? '#fff'} 60%, white)`;
    const time = document.createElement('time');
    time.textContent = new Date(author.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const body = document.createElement('p');
    body.textContent = text;
    li.append(name, time);
    if (message?.reply) {
      const quote = document.createElement('blockquote');
      quote.textContent = `${message.reply.name}: ${message.reply.text}`;
      li.append(quote);
    }
    li.append(body);
    if (message) addTools(li, message);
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

/* ---------- Dialog ---------- */

function openDialog(id) {
  keys.clear();
  if (!$(id).open) $(id).showModal();
}
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const id of ['tableGamesDialog', 'gameDialog', 'paintDialog', 'vinylDialog', 'peopleDialog', 'voiceDialog', 'hairDialog', 'accessDialog', 'usDialog']) { // puzzle tidak ikut: ketukan meleset saat menggeser keping jangan menutupnya
  $(id).addEventListener('pointerdown', (e) => {
    if (e.target === $(id) && !(id === 'gameDialog' && mySide())) $(id).close(); // pemain keluar lewat tombol, bukan ketukan meleset
  });
}

/* Undangan: hanya host (masuk dengan kata sandi) yang menerima kodenya */
let isHost = false;
function setAccess(info) {
  isHost = Boolean(info);
  if (info && session) {
    session.code = info.code; // dipakai lagi saat menyambung ulang
    rememberCode('host', formatCode(info.code));
  }
  $('accessBtn').hidden = !info;
  const code = info ? formatCode(info.code) : '';
  $('inviteCode').value = code;
  $('inviteLink').value = info ? `${window.location.origin}${window.location.pathname}#undangan=${code}` : '';
  $('localHint').hidden = !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  if (!info) {
    $('newPassword').value = '';
    $('accessDialog').close();
  }
  renderPeople();
}
socket.on('access', (info) => { if (session) setAccess(info); });
$('accessBtn').addEventListener('click', () => {
  $('peopleDialog').close();
  openDialog('accessDialog');
});
/** Toast tertutup dialog, jadi hasilnya ditulis di tombolnya. */
function flash(button, text) {
  const original = button.dataset.label ??= button.textContent;
  button.textContent = text;
  clearTimeout(button.flashTimer);
  button.flashTimer = setTimeout(() => { button.textContent = original; }, 1800);
}
for (const [button, input] of [['copyCode', 'inviteCode'], ['copyLink', 'inviteLink']]) {
  $(button).addEventListener('click', async () => {
    $(input).select();
    try {
      await navigator.clipboard.writeText($(input).value);
      flash($(button), 'Tersalin');
    } catch { // tanpa HTTPS browser menolak; teksnya sudah terpilih
      flash($(button), 'Salin manual');
    }
  });
}
$('passwordForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  const password = $('newPassword').value;
  if (password.length < PASSWORD_MIN) {
    flash(button, 'Min. 8 karakter');
    $('newPassword').focus();
    return;
  }
  send('change_password', { password }, (ok) => {
    flash(button, ok ? 'Tersimpan' : 'Gagal');
    if (!ok || !session) return;
    session.password = password; // dipakai lagi saat menyambung ulang
    store.set('sessionStorage', 'ir-password', password);
    $('password').value = password;
    $('newPassword').value = '';
  });
});

/* Ganti gaya rambut di ruangan: langsung terlihat oleh semua orang */
const roomHairs = createHairPicker('roomHairs', (v) => send('hair', { hair: v }, (ok) => {
  if (!session) return;
  if (ok) {
    hair = session.hair = v; // dipakai lagi saat menyambung ulang
    store.set('localStorage', 'ir-hair', v);
    showHairs();
  } else if (me()) roomHairs({ gender: me().gender, color: me().color, hair: me().hair });
}));
$('hairBtn').addEventListener('click', () => {
  if (!me()) return;
  roomHairs({ gender: me().gender, color: me().color, hair: me().hair });
  openDialog('hairDialog');
});

/** Tombol yang menghapus: ketukan pertama bertanya, ketukan kedua menjalankan. */
function confirmTwice(button, question, action) {
  const original = [...button.childNodes];
  let timeout = null;
  const reset = () => {
    clearTimeout(timeout);
    timeout = null;
    button.classList.remove('sure');
    button.replaceChildren(...original);
  };
  button.addEventListener('click', () => {
    if (timeout) {
      reset();
      action();
      return;
    }
    button.classList.add('sure');
    button.textContent = question;
    timeout = setTimeout(reset, 3000);
  });
}

/* ---------- Daftar orang & voting ---------- */

confirmTwice($('renewCode'), 'Yakin? Kode lama akan mati', () => send('renew_code', {}));

$('headcount').addEventListener('click', () => {
  openDialog('peopleDialog');
  renderPeople();
});

function renderPeople() {
  if (!$('peopleDialog').open || $('peopleList').querySelector('.sure')) return; // jangan ganggu yang sedang konfirmasi
  $('peopleList').replaceChildren(...[...players.values()].map((p) => {
    const li = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.setProperty('--c', p.color);
    const name = document.createElement('p');
    name.append(p.id === session?.id ? `${p.name} (kamu)` : p.name);
    if (p.voice) {
      const where = document.createElement('small');
      where.textContent = `Di ${p.channel === 'meeting' ? 'meeting' : 'voice'}${p.voice === 'muted' ? ', mikrofon mati' : ''}`;
      name.append(where);
    }
    li.append(dot, name);
    if (p.id !== session?.id && isHost) {
      const b = document.createElement('button');
      b.className = 'soft';
      b.textContent = 'Keluarkan';
      b.setAttribute('aria-label', `Keluarkan ${p.name}`);
      confirmTwice(b, 'Yakin?', () => send('kick', { id: p.id }));
      li.append(b);
    } else if (p.id !== session?.id && players.size >= VOTE_MIN_PLAYERS && !vote) {
      const b = document.createElement('button');
      b.className = 'soft';
      b.textContent = 'Voting keluar';
      confirmTwice(b, 'Mulai voting?', () => {
        send('start_vote', { id: p.id });
        $('peopleDialog').close();
      });
      li.append(b);
    }
    return li;
  }));
}

function setVote(info) {
  vote = info && { ...info, endsAt: performance.now() + info.remaining };
  $('vote').hidden = !vote;
  $('voteButtons').hidden = !vote?.canVote;
  clearInterval(voteTick);
  if (vote) {
    voteTick = setInterval(renderVote, 1000);
    renderVote();
  }
  renderPeople();
}
function renderVote() {
  const who = vote.aboutMe ? 'kamu' : vote.name;
  const left = Math.max(0, Math.ceil((vote.endsAt - performance.now()) / 1000));
  $('voteText').textContent = `${vote.by} mengusulkan ${who} dikeluarkan. Setuju ${vote.yes} dari ${vote.need} yang dibutuhkan, sisa ${left} detik.`;
}
$('voteYes').addEventListener('click', () => send('cast_vote', { agree: true }));
$('voteNo').addEventListener('click', () => send('cast_vote', { agree: false }));
socket.on('vote', ({ vote: info, result }) => {
  if (!session) return;
  setVote(info);
  if (!result) return;
  const text = result.passed ? `${result.name} dikeluarkan lewat voting.` : `Voting selesai: ${result.name} tetap di sini.`;
  toast(text);
  addLog(null, text);
});

socket.on('removed', ({ name, by }) => {
  if (!session) return;
  const text = `${name} dikeluarkan oleh ${by}.`;
  toast(text);
  addLog(null, text);
});

/* ---------- Daftar lagu ---------- */

const trackButtons = TRACKS.map(({ title, mood }, i) => {
  const b = document.createElement('button');
  const name = document.createElement('b');
  name.textContent = title;
  const info = document.createElement('span');
  info.textContent = mood;
  b.append(name, info);
  b.addEventListener('click', () => send('music', { track: i }));
  $('trackList').append(b);
  return b;
});
$('musicStop').addEventListener('click', () => send('music', { track: null }));

function renderTracks() {
  trackButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === track));
  $('musicStop').disabled = track === null;
  $('vinylMuted').hidden = $('musicBtn').getAttribute('aria-pressed') === 'true';
}

/* ---------- Tic-tac-toe ---------- */

for (let cell = 0; cell < 9; cell++) {
  const b = document.createElement('button');
  b.addEventListener('click', () => send('game_move', { cell }));
  $('gameBoard').append(b);
}
$('playMenuBtn').addEventListener('click', () => openDialog('tableGamesDialog'));
$('gameBtn').addEventListener('click', () => {
  $('tableGamesDialog').close();
  if (invite) send('game_answer', { accept: false });
  else send('game_invite', {});
});
$('inviteYes').addEventListener('click', () => send('game_answer', { accept: true }));
$('inviteNo').addEventListener('click', () => send('game_answer', { accept: false }));
$('gameDialog').addEventListener('close', () => mySide() && socket.connected && send('game_leave', {})); // penonton cukup menutup

/** 'x' | 'o' kalau kita yang bermain, null kalau hanya menonton. */
function mySide() {
  if (!game || !session) return null;
  return game.x === session.id ? 'x' : game.o === session.id ? 'o' : null;
}

function setInvite(info) {
  invite = info;
  const forMe = Boolean(invite) && invite.from !== session?.id;
  $('invite').hidden = !forMe;
  if (!forMe) return;
  $('inviteText').textContent = `${invite.fromName} mengajakmu main tic-tac-toe.`;
  if (document.querySelector('#puzzleDialog[open], #bricksDialog[open], #questDialog[open]')) toast(`${invite.fromName} mengajakmu main tic-tac-toe. Tutup ini dulu untuk menjawab.`, 8000);
}
socket.on('game_invite', (info, result) => {
  if (!session) return;
  const last = invite;
  setInvite(info);
  updateDock();
  if (info && info.from !== session.id && $('pingBtn').getAttribute('aria-pressed') === 'true') ping();
  if (!last || !result) return;
  const mine = last.from === session.id;
  if (result === 'declined' && mine) toast(`${last.toName} belum mau main.`);
  else if (result === 'expired') toast(mine ? `${last.toName} tidak menjawab ajakanmu.` : 'Ajakan mainnya sudah lewat.');
  else if (result === 'cancelled' && !mine) toast(`${last.fromName} membatalkan ajakannya.`);
  else if (result === 'left') toast('Ajakan main batal.');
});
$('gameAgain').addEventListener('click', () => send('game_again', {}));

function setGame(state) {
  const started = Boolean(state) && !game;
  game = state;
  if (!game) $('gameDialog').close(); // kembali ke ruangan untuk semua yang membukanya
  const nameOf = (side) => (game[side] === session?.id ? 'Kamu' : players.get(game[side])?.name ?? '…');
  const mine = mySide();
  if (started && mine) openDialog('gameDialog');
  [...$('gameBoard').children].forEach((b, i) => {
    const mark = game?.board[i];
    b.textContent = mark ? mark.toUpperCase() : '';
    b.className = `${mark ?? ''} ${game?.line?.includes(i) ? 'win' : ''}`;
    b.disabled = !game || Boolean(mark) || Boolean(game.winner) || game.turn !== mine;
    b.setAttribute('aria-label', `Kotak ${i + 1}: ${mark ? mark.toUpperCase() : 'kosong'}`);
  });
  $('gameAgain').hidden = !game?.winner || !mine;
  $('gameScore').textContent = game ? `${nameOf('x')} (X) ${game.score.x} : ${game.score.o} ${nameOf('o')} (O)` : '';
  $('gameStatus').textContent = !game
    ? ''
    : game.winner === 'draw' ? 'Seri!'
      : game.winner ? `${nameOf(game.winner)} menang!`
        : game.turn === mine ? 'Giliranmu.' : `Giliran ${nameOf(game.turn)}.`;
}
socket.on('game', (state, by) => {
  if (!session) return;
  const played = mySide();
  setGame(state);
  updateDock();
  if (!state && played && by.id !== session.id) toast(`${by.name} keluar dari permainan.`);
});

/* ---------- Puzzle bersama ---------- */

const puzzle = createPuzzle({
  canvas: $('puzzle'),
  selfId: () => session?.id,
  colorOf: (id) => players.get(id)?.color ?? '#ffc877',
  emit(event, data, ack = () => {}) {
    if (!socket.connected) return false;
    socket.emit(event, data, (res) => ack(res.ok)); // keping yang keduluan cukup dilepas, tanpa pesan
    return true;
  },
});
let puzzleSeat = false; // sedang duduk di meja tengah
let puzzlePicking = false; // memilih gambar baru walau masih ada puzzle
let puzzleWaiting = false; // teman baru saja memulai, dan kita belum membukanya
let puzzlePhotos = []; // gambar unggahan di ruangan ini: { id, name, removable }
let cropping = false; // sedang memotong gambar yang akan diunggah
let puzzleNoteTimer;

function puzzleNote(text, ms = 2600) {
  clearTimeout(puzzleNoteTimer);
  $('puzzleStatus').textContent = text;
  puzzleNoteTimer = setTimeout(() => { puzzleNoteTimer = null; renderPuzzle(); }, ms);
}

const tablePartner = () => others().find((p) => SEATS[p.seat]?.kind === 'chair' && !atMeeting(p));

function renderPuzzle() {
  const picking = puzzlePicking || !puzzle.active;
  const done = puzzle.isDone();
  $('puzzlePicker').hidden = !picking || cropping;
  $('photoCrop').hidden = !picking || !cropping;
  $('puzzleTable').hidden = $('puzzleTools').hidden = picking;
  $('puzzleDialog').classList.toggle('table', !picking);
  $('puzzleBack').hidden = !puzzle.active;
  $('puzzlePeek').hidden = done;
  $('puzzleNew').textContent = done ? 'Main lagi' : 'Ganti puzzle';
  $('puzzleBtn').querySelector('.game-label').textContent = puzzleWaiting ? 'Ikut puzzle' : puzzle.active && !done ? 'Lanjut puzzle' : 'Puzzle';
  $('puzzleBtn').classList.toggle('waiting', puzzleWaiting);
  if (puzzleNoteTimer) return;
  const partner = tablePartner();
  $('puzzleStatus').textContent = picking ? ''
    : done ? `Selesai! ${partner ? `Kamu dan ${partner.name}` : 'Kamu'} menyusun ${puzzle.total} keping.`
      : `${puzzle.placed} dari ${puzzle.total} keping. ${partner ? `Bersama ${partner.name}.` : 'Temanmu bisa ikut dari kursi seberang.'}`;
}

function loadPuzzle(state) {
  puzzle.load(state);
  $('puzzlePeek').setAttribute('aria-pressed', false);
}

/** Dipanggil tiap keadaan ruangan berubah. Begitu duduk, ambil puzzle yang mungkin belum selesai. */
function updatePuzzleSeat(seated) {
  $('puzzleBtn').hidden = !seated;
  if (seated && !puzzleSeat) {
    send('puzzle_open', {}, (ok, res) => {
      if (!ok || !puzzleSeat) return;
      setPuzzlePhotos(res.photos);
      loadPuzzle(res.puzzle);
      renderPuzzle();
    });
  } else if (!seated && puzzleSeat) {
    if ($('puzzleDialog').open) {
      $('puzzleDialog').close();
      if (session) toast('Puzzlenya tersimpan. Duduk lagi di meja tengah untuk melanjutkan.', 4000);
    }
    loadPuzzle(null);
    puzzleWaiting = false;
  }
  puzzleSeat = seated;
  renderPuzzle();
}

$('puzzleBtn').addEventListener('click', () => {
  $('tableGamesDialog').close();
  puzzleWaiting = puzzlePicking = false;
  closeCrop();
  openDialog('puzzleDialog');
  renderPuzzle();
  puzzle.start();
});
$('puzzleDialog').addEventListener('close', () => {
  puzzle.drop();
  puzzle.stop();
  clearTimeout(puzzleNoteTimer);
  puzzleNoteTimer = null;
});

let puzzleChoice = { picture: 0, size: 24 };
function puzzleOption(parent, key, value, fill) {
  const b = document.createElement('button');
  fill(b);
  b.setAttribute('aria-pressed', puzzleChoice[key] === value);
  b.addEventListener('click', () => {
    puzzleChoice = { ...puzzleChoice, [key]: value };
    for (const other of $(parent).children) other.setAttribute('aria-pressed', other === b);
  });
  $(parent).append(b);
}
/** Gambar bawaan, unggahan ruangan ini, lalu tombol tambah. Gambar bawaan baru dibuat saat pertama kali tampil. */
const builtinThumbs = [];
function renderPictures() {
  if (!$('puzzleDialog').open) return;
  const tile = (picture, image, title) => {
    const box = document.createElement('div');
    const b = document.createElement('button');
    b.append(image, title);
    b.setAttribute('aria-pressed', puzzleChoice.picture === picture);
    b.addEventListener('click', () => {
      puzzleChoice = { ...puzzleChoice, picture };
      for (const other of $('puzzlePictures').querySelectorAll('[aria-pressed]')) other.setAttribute('aria-pressed', other === b);
    });
    box.append(b);
    return box;
  };
  const builtin = PUZZLE.pictures.map((title, i) => {
    if (!builtinThumbs[i]) {
      const thumb = builtinThumbs[i] = document.createElement('canvas');
      thumb.width = 480;
      thumb.height = 360;
      thumb.getContext('2d').drawImage(pictureOf(i), 0, 0, 480, 360);
    }
    return tile(i, builtinThumbs[i], title);
  });
  const uploaded = puzzlePhotos.map(({ id, name, removable }) => {
    const image = new Image();
    image.src = photoUrl(id);
    image.alt = '';
    const box = tile(id, image, `Dari ${name}`);
    if (removable) {
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.innerHTML = iconSvg('trash');
      remove.setAttribute('aria-label', `Hapus gambar dari ${name}`);
      confirmTwice(remove, 'Hapus?', () => send('photo_remove', { id }));
      box.append(remove);
    }
    return box;
  });
  const add = document.createElement('button');
  add.className = 'add';
  add.innerHTML = iconSvg('photo');
  add.append('Tambah gambar');
  add.addEventListener('click', () => {
    if (puzzlePhotos.length >= PUZZLE.maxPhotos) toast(`Sudah ada ${PUZZLE.maxPhotos} gambar. Hapus salah satu dulu.`);
    else $('puzzleFile').click();
  });
  const scroll = $('puzzlePictures').scrollTop;
  $('puzzlePictures').replaceChildren(...builtin, ...uploaded, add);
  $('puzzlePictures').scrollTop = scroll;
}
function setPuzzlePhotos(list) {
  puzzlePhotos = list;
  if (typeof puzzleChoice.picture === 'string' && !list.some((p) => p.id === puzzleChoice.picture)) puzzleChoice.picture = 0;
  renderPictures();
}
socket.on('puzzle_photos', (list) => { if (session) setPuzzlePhotos(list); });

const cropper = createCropper($('cropCanvas'), $('cropZoom'));
function closeCrop() {
  cropping = false;
  cropper.close();
  renderPuzzle();
}
$('puzzleFile').addEventListener('change', async () => {
  const [file] = $('puzzleFile').files;
  $('puzzleFile').value = ''; // supaya berkas yang sama bisa dipilih lagi
  if (!file) return;
  try {
    await cropper.open(file);
  } catch {
    toast('Gambar itu tidak bisa dibuka. Coba JPG atau PNG.', 4000);
    return;
  }
  cropping = true;
  clearTimeout(puzzleNoteTimer); // pesan dari berkas sebelumnya
  puzzleNoteTimer = null;
  renderPuzzle();
});
$('cropCancel').addEventListener('click', closeCrop);
$('cropSave').addEventListener('click', async () => {
  $('cropSave').disabled = true;
  try {
    const blob = await cropper.toBlob();
    if (!blob) throw new Error('Gambarnya terlalu besar.');
    const ticket = await new Promise((done) => { send('photo_ticket', {}, (ok, res) => done(ok ? res.ticket : null)); });
    if (!ticket) return; // alasannya sudah ditampilkan send()
    const res = await fetch(`/photos?ticket=${ticket}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
      .then((r) => r.json()).catch(() => null);
    if (!res?.ok) throw new Error(res?.message ?? 'Gambarnya gagal diunggah. Coba lagi.');
    puzzleChoice = { ...puzzleChoice, picture: res.id };
    closeCrop();
    renderPictures();
    $('puzzlePictures').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    toast('Gambarnya ditambahkan. Pilih jumlah keping, lalu Mulai.', 4000);
  } catch (err) {
    toast(err.message, 4000);
  } finally {
    $('cropSave').disabled = false;
  }
});

function fillPuzzlePicker() {
  renderPictures();
  if ($('puzzleSizes').children.length) return;
  Object.keys(PUZZLE.sizes).forEach((size, i) => puzzleOption('puzzleSizes', 'size', Number(size), (b) => {
    const note = document.createElement('small');
    note.textContent = ['Santai', 'Sedang', 'Menantang'][i];
    b.append(`${size} keping`, note);
  }));
}
$('puzzleBtn').addEventListener('click', fillPuzzlePicker);
$('puzzleStart').addEventListener('click', () => {
  send('puzzle_new', puzzleChoice, (ok) => {
    if (!ok) return;
    puzzlePicking = false;
    renderPuzzle();
  });
});
$('puzzleBack').addEventListener('click', () => {
  puzzlePicking = false;
  renderPuzzle();
});
$('puzzlePeek').addEventListener('click', () => $('puzzlePeek').setAttribute('aria-pressed', puzzle.togglePeek()));
$('puzzleNew').addEventListener('click', () => {
  puzzlePicking = true;
  closeCrop();
  renderPuzzle();
});

socket.on('puzzle', (state, by) => {
  if (!session || !puzzleSeat) return;
  loadPuzzle(state);
  if ($('puzzleDialog').open) {
    puzzlePicking = false;
    if (by.id !== session.id) puzzleNote(`${by.name} memulai puzzle baru.`);
  } else {
    puzzleWaiting = true;
    toast(`${by.name} memulai puzzle. Tekan Ikut puzzle untuk menyusun bersama.`, 6000);
    if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
  }
  renderPuzzle();
});
socket.on('puzzle_piece', (piece) => {
  if (!session || !puzzle.active) return;
  const before = puzzle.placed;
  puzzle.update(piece);
  if (puzzle.placed === before) return;
  const done = puzzle.isDone();
  if (done) {
    puzzle.celebrate();
    puzzleWaiting = false;
    clearTimeout(puzzleNoteTimer);
    puzzleNoteTimer = null;
  }
  if ($('puzzleDialog').open) snap(done);
  renderPuzzle();
});

/* ---------- Rakit balok bersama ---------- */

const bricks = createBricks({
  canvas: $('bricks'),
  place: (data) => send('bricks_add', data),
  remove: (n) => send('bricks_remove', { n }),
  hover: (data) => socket.connected && socket.emit('bricks_hover', data ?? {}, () => {}),
  pickPart: (part) => choosePart(part),
  partnerColor: () => tablePartner()?.color ?? '#ffc877',
});
let bricksSeat = false; // sedang duduk di meja tengah
let bricksPicking = false; // memilih rakitan baru walau masih ada yang lama
let bricksWaiting = false; // teman baru saja memulai, dan kita belum membukanya
let bricksChoice = 'hujan'; // kunci MODELS, atau null = bebas
let bricksRemoving = false;
let brickPart = null; // { w, d, c }
let bricksNoteTimer;

const samePart = (a, b) => Boolean(a && b) && a.c === b.c && Math.min(a.w, a.d) === Math.min(b.w, b.d) && Math.max(a.w, a.d) === Math.max(b.w, b.d);
const partName = (p) => `${Math.min(p.w, p.d)}x${Math.max(p.w, p.d)} ${BRICKS.colors[p.c][0].toLowerCase()}`;

function bricksNote(text, ms = 2600) {
  clearTimeout(bricksNoteTimer);
  $('bricksStatus').textContent = text;
  bricksNoteTimer = setTimeout(() => { bricksNoteTimer = null; renderBricks(); }, ms);
}

function choosePart(part) {
  brickPart = part;
  if (part) setBricksRemoving(false);
  bricks.setPart(part);
  renderParts();
}
function setBricksRemoving(on) {
  bricksRemoving = on;
  bricks.setRemoving(on);
  $('bricksRemove').setAttribute('aria-pressed', on);
}

function partButton(part, label, pressed, count = 0) {
  const b = document.createElement('button');
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 104;
  drawPart(canvas, part.w, part.d, part.c);
  b.append(canvas);
  if (count) {
    const n = document.createElement('b');
    n.textContent = `×${count}`;
    b.append(n);
  }
  b.title = label;
  b.setAttribute('aria-label', count ? `Balok ${label}, ${count} buah` : `Balok ${label}`);
  b.setAttribute('aria-pressed', pressed);
  b.addEventListener('click', () => choosePart(part));
  return b;
}

/** Pilihan balok: yang dibutuhkan lapisan ini, atau semua ukuran & warna saat merakit bebas. */
let partsShown = '';
function renderParts() {
  if (!bricks.active || !$('bricksDialog').open) return;
  const groups = [];
  if (bricks.guided) {
    for (const b of bricks.missing()) {
      const group = groups.find((g) => samePart(g.part, b));
      if (group) group.count++;
      else groups.push({ part: { w: b.w, d: b.d, c: b.c }, count: 1 });
    }
    if (!groups.some((g) => samePart(g.part, brickPart))) {
      brickPart = groups[0]?.part ?? null;
      bricks.setPart(brickPart);
    }
  } else {
    const { w, d, c } = brickPart ?? { w: 2, d: 4, c: 0 };
    if (!brickPart) bricks.setPart(brickPart = { w, d, c });
    for (const [a, b] of BRICKS.sizes) groups.push({ part: w > d ? { w: b, d: a, c } : { w: a, d: b, c }, count: 0 });
  }
  const key = JSON.stringify([groups, brickPart, bricks.guided]);
  if (key === partsShown) return;
  partsShown = key;
  const scroll = $('bricksParts').scrollLeft;
  $('bricksParts').replaceChildren(...groups.map(({ part, count }) => partButton(part, partName(part), samePart(part, brickPart), count)));
  $('bricksParts').scrollLeft = scroll;
  if (bricks.guided) return;
  $('bricksColors').replaceChildren(...BRICKS.colors.map(([label, hex], c) => {
    const b = document.createElement('button');
    b.style.setProperty('--c', hex);
    b.title = label;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', c === brickPart.c);
    b.addEventListener('click', () => choosePart({ ...brickPart, c }));
    return b;
  }));
}

const bricksDone = () => bricks.guided && bricks.count === bricks.total;
function renderBricks() {
  const picking = bricksPicking || !bricks.active;
  const { guided } = bricks;
  const done = bricksDone();
  $('bricksPicker').hidden = !picking;
  $('bricksTable').hidden = $('bricksTools').hidden = picking;
  $('bricksDialog').classList.toggle('table', !picking);
  $('bricksTable').classList.toggle('free', !guided);
  $('bricksParts').hidden = done;
  $('bricksColors').hidden = $('bricksRotate').hidden = $('bricksRemove').hidden = guided;
  $('bricksBack').hidden = !bricks.active;
  $('bricksNew').textContent = done ? 'Rakit lagi' : 'Ganti';
  $('bricksTitle').textContent = picking ? 'Rakit balok' : bricks.title;
  $('bricksBtn').querySelector('.game-label').textContent = bricksWaiting ? 'Ikut merakit' : bricks.active && !done ? 'Lanjut merakit' : 'Rakit balok';
  $('bricksBtn').classList.toggle('waiting', bricksWaiting);
  if (!picking) renderParts();
  if (bricksNoteTimer) return;
  const partner = tablePartner();
  const together = partner ? `Bersama ${partner.name}.` : 'Temanmu bisa ikut dari kursi seberang.';
  $('bricksStatus').textContent = picking ? ''
    : done ? `${bricks.title} jadi! ${partner ? `Kamu dan ${partner.name}` : 'Kamu'} memasang ${bricks.total} balok.`
      : !bricks.count ? 'Pilih balok di atas, lalu ketuk tempatnya di meja.'
        : guided ? `${bricks.count} dari ${bricks.total} balok. ${together}` : `${bricks.count} balok. ${together}`;
}

function loadBricks(state) {
  bricks.load(state);
  setBricksRemoving(false);
  brickPart = null;
  partsShown = '';
  bricks.setPart(null);
}

function updateBricksSeat(seated) {
  $('bricksBtn').hidden = !seated;
  if (seated && !bricksSeat) {
    send('bricks_open', {}, (ok, res) => {
      if (!ok || !bricksSeat) return;
      loadBricks(res.build);
      renderBricks();
    });
  } else if (!seated && bricksSeat) {
    if ($('bricksDialog').open) {
      $('bricksDialog').close();
      if (session) toast('Rakitannya tersimpan. Duduk lagi di meja tengah untuk melanjutkan.', 4000);
    }
    loadBricks(null);
    bricksWaiting = false;
  }
  bricksSeat = seated;
  if (seated && !tablePartner()) bricks.setPartner(null);
  renderBricks();
}

/** Gambar contohnya baru dibuat saat pilihannya pertama kali dibuka. */
function fillBricksPicker() {
  if ($('bricksModels').children.length) return;
  const free = [
    { x: 1, y: 3, z: 0, w: 4, d: 2, c: 0 }, { x: 5, y: 2, z: 0, w: 2, d: 4, c: 5 }, { x: 7, y: 6, z: 0, w: 4, d: 2, c: 2 }, { x: 2, y: 7, z: 0, w: 2, d: 3, c: 3 },
    { x: 4, y: 3, z: 1, w: 2, d: 2, c: 2 }, { x: 5, y: 5, z: 1, w: 4, d: 2, c: 6 }, { x: 5, y: 3, z: 2, w: 2, d: 4, c: 1 }, { x: 5, y: 4, z: 3, w: 2, d: 2, c: 4 },
  ];
  const options = [...Object.entries(MODELS).map(([key, m]) => [key, m.title, `${m.bricks.length} balok`, m.bricks]), [null, 'Rakit bebas', 'Sesuka kalian', free]];
  $('bricksModels').append(...options.map(([key, title, info, list]) => {
    const b = document.createElement('button');
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 440;
    drawModel(canvas, list);
    const small = document.createElement('small');
    small.textContent = info;
    b.append(canvas, title, small);
    b.setAttribute('aria-pressed', key === bricksChoice);
    b.addEventListener('click', () => {
      bricksChoice = key;
      for (const other of $('bricksModels').children) other.setAttribute('aria-pressed', other === b);
    });
    return b;
  }));
}

$('bricksBtn').addEventListener('click', () => {
  $('tableGamesDialog').close();
  bricksWaiting = bricksPicking = false;
  fillBricksPicker();
  openDialog('bricksDialog');
  renderBricks();
  bricks.start();
});
$('bricksDialog').addEventListener('close', () => {
  bricks.stop();
  clearTimeout(bricksNoteTimer);
  bricksNoteTimer = null;
});
$('bricksStart').addEventListener('click', () => {
  send('bricks_new', { model: bricksChoice }, (ok) => {
    if (!ok) return;
    bricksPicking = false;
    renderBricks();
  });
});
$('bricksBack').addEventListener('click', () => {
  bricksPicking = false;
  renderBricks();
});
$('bricksNew').addEventListener('click', () => {
  bricksPicking = true;
  renderBricks();
});
$('bricksTurn').addEventListener('click', () => bricks.turnView());
$('bricksRotate').addEventListener('click', () => choosePart({ w: brickPart.d, d: brickPart.w, c: brickPart.c }));
$('bricksRemove').addEventListener('click', () => {
  setBricksRemoving(!bricksRemoving);
  if (bricksRemoving) bricksNote('Ketuk balok paling atas untuk melepasnya.', 4000);
});

socket.on('bricks', (state, by) => {
  if (!session || !bricksSeat) return;
  loadBricks(state);
  if ($('bricksDialog').open) {
    bricksPicking = false;
    if (by.id !== session.id) bricksNote(`${by.name} memulai rakitan baru.`);
  } else {
    bricksWaiting = true;
    toast(`${by.name} mulai merakit balok. Tekan Ikut merakit untuk membantu.`, 6000);
    if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
  }
  renderBricks();
});
socket.on('bricks_add', (brick) => {
  if (!session || !bricks.active) return;
  bricks.add(brick);
  const done = bricksDone();
  if (done) {
    bricks.celebrate();
    bricksWaiting = false;
    clearTimeout(bricksNoteTimer);
    bricksNoteTimer = null;
  }
  if ($('bricksDialog').open) snap(done);
  renderBricks();
});
socket.on('bricks_remove', (n) => {
  if (!session) return;
  bricks.take(n);
  renderBricks();
});
socket.on('bricks_hover', (brick) => bricks.setPartner(brick));

/* ---------- Petualangan "Di Balik Jam Dinding" ---------- */

const quest = createQuest({
  canvas: $('quest'),
  emit(event, data, ack) { if (socket.connected) socket.emit(event, data, ack); },
  lookOf: (id) => players.get(id),
  note: (text) => questNote(text, 3500),
  sound: boxSound,
  rumble: (power, ms) => { if (device === 'pad') pad.rumble(power, ms); },
});
const GLYPH_LABELS = { bulan: 'Bulan', bintang: 'Bintang', tetes: 'Tetes air', daun: 'Daun' };
let questNoteTimer;
let questTick = 0;

function questNote(text, ms = 2600) {
  clearTimeout(questNoteTimer);
  $('questStatus').textContent = text;
  questNoteTimer = setTimeout(() => { questNoteTimer = null; renderQuest(); }, ms);
}

/** Tujuan sekarang menurut peran, tanpa membocorkan jawabannya. */
function questGoal(q) {
  const light = q.role === 'terang';
  const last = [
    'Jembatannya turun! Seberangi, lalu injak pelat di depan pintu, satu orang satu.',
    q.chapter === 1 ? 'Roda-rodanya berputar lagi! Bab 2 selesai.' : 'Seluruh mesin jamnya hidup lagi! Bab 3 selesai. Eh, ada kotak musik di belakang sana…',
  ];
  if (q.chapter === 3) return boxGoal(q);
  if (q.chapter === 4) return yarnGoal(q);
  if (q.chapter === 1) {
    return [
      light ? 'Berdiri di depan sebuah roda untuk melihat simbolnya, lalu ceritakan ke temanmu.' : 'Kamu tahu simbol yang benar untuk tiap roda, tapi tidak melihat isinya sekarang. Tanya temanmu, lalu putar engkolnya.',
      light ? 'Hati-hati, sekarang ada roda yang ikut terputar. Perhatikan yang mana dan ceritakan.' : 'Simbolnya baru, dan sekarang ada roda yang ikut terputar. Cari tahu urutan yang pas.',
      light ? 'Terbalik! Sekarang kamu yang memutar dan tahu simbol tujuannya. Tanya temanmu isi rodanya.' : 'Terbalik! Sekarang kamu yang berdiri di depan roda dan menceritakan simbolnya.',
      ...last,
    ][q.step];
  }
  if (q.chapter === 2) {
    return [
      light ? 'Berdiri di tempat lentera. Kamu melihat arah cermin, temanmu tahu kristal tujuannya.' : 'Kristal yang menyala adalah tujuannya. Tanya temanmu cermin mana yang perlu diputar, lalu ketuk cerminnya.',
      light ? 'Temanmu melihat bayangan bandul. Samakan tempo dan lebar bandulmu. Coba hitung bareng.' : 'Kamu melihat bayangan bandul yang benar. Ceritakan secepat apa dan selebar berapa garis. Kalau sudah sama, pukul gong.',
      light ? 'Terbalik! Kamu tahu kristal tujuannya dan memutar cermin. Tanya temanmu nomor yang mana.' : 'Terbalik! Berdiri di tempat garpu tala. Sekarang kamu yang melihat arah cermin.',
      ...last,
    ][q.step];
  }
  return [
    light ? 'Temanmu perlu menyeberang. Berdiri di tempat lentera, lalu pilih simbol yang tepat. Tanya dia melihat apa.' : 'Ada simbol melayang di atas jurang. Ceritakan ke temanmu, lalu seberangi cahayanya.',
    light ? 'Temanmu sampai di pulau. Kamu melihat sesuatu yang tidak dia lihat di antara lonceng itu.' : 'Tiga lonceng, satu yang benar. Tanya temanmu yang mana.',
    light ? 'Tempat lentera baru muncul! Pindah ke sana. Simbolnya sudah berbeda.' : 'Ada simbol baru di jurang berikutnya. Kasih tahu temanmu.',
    'Tarik tuas di sisi kanan. Dua-duanya harus siap.',
    'Jembatannya turun! Injak pelat di depan pintu, satu orang satu.',
    'Jamnya berdetak lagi! Kalian berhasil. Bab 1 selesai.',
  ][q.step];
}

function renderQuest() {
  const q = quest.state;
  if (!q || !$('questDialog').open) return;
  const playing = Boolean(q.role) && q.playing;
  const names = questNames();
  quest.keys = names;
  $('questTitle').textContent = playing ? `Bab ${q.chapter + 1}: ${CHAPTERS[q.chapter]}` : 'Di Balik Jam Dinding';
  $('questLobby').hidden = playing;
  if (playing && !$('questDialog').classList.contains('table')) document.activeElement?.blur(); // Spasi untuk karakternya, bukan tombol Voice
  $('questDialog').classList.toggle('table', playing);
  $('questPlay').hidden = $('questTools').hidden = !playing;
  $('questGlyphs').hidden = q.role !== 'terang' || q.chapter > 0 || q.step > 2;
  for (const b of $('questGlyphs').children) b.setAttribute('aria-pressed', b.dataset.glyph === q.glyph);
  const moves = playing ? quest.moves : [];
  $('questMoves').hidden = !moves.length;
  const badges = names && (moves.length > 2 ? names.poses : names.moves);
  const kinds = moves.map(([what, label], i) => `${what} ${label} ${badges?.[i]}`).join();
  if ($('questMoves').dataset.kinds !== kinds) {
    $('questMoves').dataset.kinds = kinds;
    $('questMoves').replaceChildren(...moves.map(([what, label, i], n) => {
      const b = document.createElement('button');
      b.className = 'primary';
      if (badges) {
        const key = document.createElement('kbd');
        key.textContent = badges[n];
        key.setAttribute('aria-hidden', true);
        b.append(key);
      }
      b.append(label);
      b.dataset.move = what;
      b.addEventListener('click', () => quest.move(what, i));
      return b;
    }));
  }
  const anyRole = Object.values(q.slots).some(Boolean);
  $('questChapters').replaceChildren(...CHAPTERS.map((title, chapter) => {
    const b = document.createElement('button');
    for (const [tag, text] of [['small', `Bab ${chapter + 1}${q.finished.includes(chapter) ? ' \u2713' : ''}`], ['b', title]]) {
      const el = document.createElement(tag);
      el.textContent = text;
      b.append(el);
    }
    b.setAttribute('aria-pressed', chapter === q.chapter);
    b.disabled = q.playing || (anyRole && !q.role);
    b.addEventListener('click', () => send('quest_chapter', { chapter }));
    return b;
  }));
  $('questRoles').replaceChildren(...Object.entries(ROLES).map(([role, { name, about }]) => {
    const b = document.createElement('button');
    const holder = q.slots[role];
    const mine = holder?.id === session?.id;
    for (const [tag, text] of [['b', name], ['small', about], ['span', mine ? 'Peranmu' : holder ? holder.name : 'Pilih']]) {
      const el = document.createElement(tag);
      el.textContent = text;
      b.append(el);
    }
    b.setAttribute('aria-pressed', mine);
    b.disabled = Boolean(holder) && !mine;
    b.addEventListener('click', () => send('quest_role', { role }));
    return b;
  }));
  const ripe = playing && !q.done && !q.hint && quest.stuckFor >= q.hintAfter;
  $('questHint').hidden = !ripe;
  $('questHint').disabled = q.voted;
  $('questHint').textContent = q.voted ? 'Menunggu temanmu setuju…' : q.asked ? 'Temanmu minta petunjuk. Setuju?' : 'Minta petunjuk';
  $('questNext').hidden = !q.done || q.chapter + 1 >= CHAPTERS.length;
  $('questNext').textContent = `Lanjut ke bab ${q.chapter + 2}`;
  if (!$('questNew').classList.contains('sure')) $('questNew').textContent = q.done ? 'Main lagi' : 'Ulang dari awal';
  if (questNoteTimer) return;
  $('questStatus').textContent = playing ? (q.hint ? `Petunjuk: ${q.hint}` : questGoal(q))
    : q.role ? 'Menunggu temanmu mengambil peran satunya. Dia bisa masuk lewat jam dinding.'
      : q.playing ? 'Dua perannya sedang dipakai. Tunggu giliran ya.' : q.step && !q.done ? 'Progres bab ini tersimpan. Pilih peran untuk melanjutkan.' : 'Pilih bab, lalu pilih peranmu.';
}

function openQuest() {
  send('quest_open', {}, (ok, res) => {
    if (!ok || !session) return;
    quest.load(res.quest);
    questCalled = false;
    updateDock();
    openDialog('questDialog');
    renderQuest();
    quest.start();
    clearInterval(questTick);
    questTick = setInterval(renderQuestHint, 1000);
  });
}
/** Tawaran petunjuk muncul sendiri setelah cukup lama, tanpa menunggu kabar server. */
function renderQuestHint() {
  const q = quest.state;
  if (q?.playing && $('questHint').hidden && !q.hint && !q.done && quest.stuckFor >= q.hintAfter) renderQuest();
}
$('questDialog').addEventListener('close', () => {
  questKeys.clear();
  quest.stop();
  quest.load(null);
  clearInterval(questTick);
  clearTimeout(questNoteTimer);
  questNoteTimer = null;
  if (session && socket.connected) socket.emit('quest_close', {}, () => {});
});
function pickGlyph(glyph) {
  send('quest_glyph', { glyph });
  if (quest.onStand < 0) questNote('Simbolnya siap. Sekarang berdiri di tempat lentera.');
}
$('questGlyphs').append(...GLYPHS.map((glyph) => {
  const b = document.createElement('button');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  drawGlyph(canvas.getContext('2d'), glyph, 32, 32, 25, '#ffe49a');
  b.append(canvas);
  b.dataset.glyph = glyph;
  b.title = GLYPH_LABELS[glyph];
  b.setAttribute('aria-label', GLYPH_LABELS[glyph]);
  b.addEventListener('click', () => pickGlyph(glyph));
  return b;
}));
$('questHint').addEventListener('click', () => send('quest_hint', {}));
confirmTwice($('questNew'), 'Yakin? Mulai dari awal', () => send('quest_new', {}));
confirmTwice($('questMenu'), 'Keluar ke daftar bab?', () => send('quest_lobby', {}));
$('questNext').addEventListener('click', () => send('quest_chapter', { chapter: quest.state.chapter + 1 }));

socket.on('quest', (state) => {
  if (!session || !$('questDialog').open) return;
  const before = quest.state;
  quest.load(state);
  if (before?.game === state.game && before.playing && state.playing) {
    if (state.step > before.step) {
      questSound('good');
      clearTimeout(questNoteTimer);
      questNoteTimer = null;
    } else if (state.lit.some((on, i) => on && !before.lit[i])) questSound('light');
    else if (state.turns.some((n, i) => n !== before.turns[i]) || JSON.stringify([state.swing, state.mirrors]) !== JSON.stringify([before.swing, before.mirrors])) questSound('turn');
    if (state.done && !before.done) quest.celebrate();
  }
  if (before?.playing && !state.playing && state.role) questNote('Temanmu keluar. Progres kalian tersimpan.', 4000);
  renderQuest();
});
socket.on('quest_move', (pos) => quest.partnerMoved(pos));
socket.on('quest_tug', (pos) => quest.tugged(pos));
socket.on('gifts', (list) => {
  if (!session) return;
  setGifts(list);
  if (list.at(-1) === 'music') toast('Hadiah baru: kotak musik Burung Kukuk ada di meja dapur!', 6000);
  else if (list.at(-1) === 'clock') toast('Hadiah baru: lukisan menara Nala dan Bayu tergantung di ruang tamu!', 6000);
  else toast('Hadiah baru: kucing kalian sekarang memakai pita benang!', 6000);
});
socket.on('music_box', (name) => {
  if (!session) return;
  scene.playMusicBox(3600);
  boxSound('song');
  toast(`${name} memutar kotak musik.`);
});
socket.on('quest_fx', (info) => quest.fx(info));
socket.on('quest_bell', ({ i, good }) => {
  if (!quest.state) return;
  quest.rang(i, good);
  if (good) return;
  questSound('bad');
  questNote(quest.state.chapter ? 'Belum sama. Bandingkan lagi tempo dan lebarnya.' : 'Nadanya sumbang! Mesin jamnya cuma bersin. Coba lonceng lain.');
});
$('questBtn').addEventListener('click', () => (sagaCalled ? openSaga() : openQuest()));
socket.on('quest_call', (name) => {
  if (!session) return;
  questCalled = Boolean(name);
  if (name) sagaCalled = false;
  updateDock();
  if (!name) return;
  toast(`${name} menunggu di balik jam dinding. Tekan Ikut ke balik jam.`, 6000);
  if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
});

/* ---------- Petualangan 3D "Rumah Pukul 11.11" ---------- */

let saga = null; // dimuat saat pertama kali dibuka
async function openSaga() {
  try {
    saga ??= (await import('./saga/ui.js')).createSaga({
      dialog: $('sagaDialog'), socket, send, openDialog, store, browse: browseButtons,
      lookOf: (id) => players.get(id), myId: () => session?.id,
      padNames: () => pad.names, device: () => device, isTouch: () => TOUCH,
      sound(kind, i = 0) {
        if (kind === 'note') boxSound('key', i % 7);
        else if (kind === 'detik') boxSound('step', 4 + Math.floor(Math.random() * 3), true);
        else if (kind === 'soft') boxSound('step', 0);
        else questSound(kind);
        if (device === 'pad' && ['good', 'bad'].includes(kind)) pad.rumble(kind === 'good' ? 0.35 : 0.6, 160);
      },
    });
  } catch (err) {
    console.error('Petualangan 3D gagal dimuat:', err);
    return toast('Petualangan 3D belum bisa dimuat. Periksa koneksimu, lalu coba lagi.');
  }
  if (!session) return undefined;
  $('questDialog').close();
  sagaCalled = questCalled = false;
  updateDock();
  return saga.open();
}
$('questSaga').addEventListener('click', openSaga);
socket.on('saga_call', (name) => {
  if (!session) return;
  sagaCalled = questCalled = Boolean(name);
  updateDock();
  if (!name) return;
  toast(`${name} menunggu di Rumah Pukul 11.11. Tekan Ikut ke balik jam.`, 6000);
  if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
});

/* ---------- Gulat Hewan (3D, ramai-ramai) ---------- */

let brawl = null; // dimuat saat pertama kali dibuka
async function openBrawl() {
  const fail = () => toast('Gulat Hewan belum bisa dimuat. Periksa koneksimu, atau coba browser lain.');
  try {
    brawl ??= (await import('./brawl/ui.js')).createBrawl({
      dialog: $('brawlDialog'), socket, send, openDialog, sound: brawlSound,
      rumble: (power, ms) => { if (device === 'pad') pad.rumble(power, ms); },
      padNames: () => pad.names, device: () => device, isTouch: () => TOUCH,
    });
  } catch (err) {
    console.error('Gulat Hewan gagal dimuat:', err);
    return fail();
  }
  if (!session) return undefined;
  brawlCalled = false;
  updateDock();
  return (await brawl.open()) || fail();
}
$('brawlBtn').addEventListener('click', openBrawl);
socket.on('brawl_call', (name) => {
  if (!session) return;
  brawlCalled = Boolean(name);
  updateDock();
  if (!name) return;
  toast(`${name} mengajak main Gulat Hewan. Tekan Gulat di atas untuk ikut.`, 6000);
  if ($('pingBtn').getAttribute('aria-pressed') === 'true') ping();
});

/* ---------- Stick controller, dan keyboard di petualangan ---------- */

const pad = createPad();
const padMove = { x: 0, y: 0 }; // arah jalan di ruangan
let questStick = { x: 0, y: 0 }; // arah jalan di petualangan
const questKeys = new Set();
const HAS_KEYS = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
let device = HAS_KEYS ? 'keys' : null; // yang terakhir dipakai; menentukan nama tombol di layar
let padSpot = null; // benda yang ditunjuk stick di ruangan
let padPick = 0;
let padMenu = false; // tombol Menu: memilih tombol di layar, bukan berjalan
let padChoice = false; // berdiri sambil membawa barang: D-pad sedang memilih tombol di dock
let padPlace = ''; // tempat stick bekerja sekarang, dan sejak kapan
let padSince = 0;
let padFocus = null; // letak tombol terakhir yang dipilih, supaya tidak hilang saat daftarnya digambar ulang

function setDevice(next) {
  if (device === next) return;
  device = next;
  document.body.classList.toggle('using-pad', next === 'pad');
  if (next === 'pad') toast(`Stick terhubung. ${pad.names.a}: pakai benda, ${pad.names.menu}: pilih tombol di layar.`, 5000);
  else {
    padMenu = false;
    padSpot = null;
  }
  renderQuest();
  saga?.refresh();
}
document.addEventListener('pointerdown', () => setDevice(HAS_KEYS ? 'keys' : null));

/** Nama tombol untuk petualangan, atau null di layar sentuh. */
function questNames() {
  const symbols = (text) => ($('questGlyphs').hidden ? '' : `    ${text}: simbol`);
  if (device === 'pad') {
    const { a, b, x, y, lb, rb, menu } = pad.names;
    return {
      use: a, moves: [x, y], poses: [a, b, x, y],
      help: (mirrors) => (quest.moves.length > 2 ? `Pilih gaya    ${menu}: menu` : mirrors ? `Stick: pilih cermin    ${a}: putar` : `Stick: jalan    ${a}: pakai${symbols(`${lb} ${rb}`)}    ${menu}: menu`),
    };
  }
  if (device !== 'keys') return null;
  return {
    use: 'E', moves: ['Spasi', 'Q'], poses: ['1', '2', '3', '4'],
    help: (mirrors) => (quest.moves.length > 2 ? 'Tekan 1-4 untuk memilih gaya' : mirrors ? 'WASD: pilih cermin    E: putar' : `WASD: jalan    E: pakai${symbols('1-4')}`),
  };
}
const topDialog = () => {
  const open = [...document.querySelectorAll('dialog[open]')];
  return open.find((d) => d.contains(document.activeElement)) ?? open.at(-1) ?? null;
};
const inQuest = (dialog = topDialog()) => dialog === $('questDialog') && Boolean(quest.state?.role) && quest.state.playing && !quest.state.done;

/** Tombol tindakan ke-n di bawah gambar. */
function questMove(n) {
  const move = quest.moves[n];
  if (move) quest.move(move[0], move[2]);
}
function steerQuest() {
  if (!quest.state) return;
  const kx = (questKeys.has('right') ? 1 : 0) - (questKeys.has('left') ? 1 : 0);
  const ky = (questKeys.has('down') ? 1 : 0) - (questKeys.has('up') ? 1 : 0);
  const size = Math.max(1, Math.hypot(kx, ky));
  quest.steer(kx / size || questStick.x, ky / size || questStick.y);
}

/** Keyboard di petualangan. Hasil: true kalau tombolnya sudah dipakai di sini. */
function questKey(e) {
  if (!inQuest() || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, textarea')) return false;
  const digit = /^Digit([1-4])$/.exec(e.code)?.[1];
  if (keyDir(e)) {
    questKeys.add(keyDir(e));
    document.activeElement?.blur(); // Spasi setelah ini untuk karakternya, bukan tombol yang tadi dipilih
    if (!e.repeat) quest.nudge(keyDir(e));
  } else if (e.code === 'Space' && !e.target.matches?.('button')) {
    if (!e.repeat) questMove(0);
  } else if (e.repeat) return false;
  else if (e.code === 'KeyE') quest.use();
  else if (e.key === 'Enter' && !e.target.matches?.('button, a')) quest.use(); // OK di remote TV
  else if (e.code === 'KeyQ') questMove(1);
  else if (digit && !$('questGlyphs').hidden) pickGlyph(GLYPHS[digit - 1]);
  else if (digit && quest.moves.length > 2) questMove(digit - 1);
  else return false;
  e.preventDefault();
  setDevice('keys');
  return true;
}

/** Tombol yang bisa dipilih stick di dalam `root`. */
function padButtons(root) {
  return [...root.querySelectorAll('button:not(:disabled), input[type="radio"], input[type="checkbox"], a[href]')].filter((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return false;
    if (root !== document.body) return true; // isi dialog boleh tergulung
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
}
const middle = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
function focusPad(el) {
  if (!el) return;
  el.focus({ focusVisible: true });
  padFocus = middle(el);
}
/** Menjaga selalu ada satu tombol terpilih, lalu pindah ke arah `way`. */
function browseButtons(root, way) {
  const list = padButtons(root);
  const at = document.activeElement;
  if (!list.includes(at) || (!padFocus && at.closest('header'))) { // baru dibuka: jangan mulai dari tombol Voice atau tutup
    const held = (root === document.body || root === $('dock')) && list.find((b) => b.closest('#touchMenu, #invite, #vote, #ask, #held'));
    const first = held || list.find((b) => b.matches('.primary')) || list.find((b) => !b.closest('header')) || list[0];
    const far = (b) => Math.hypot(middle(b).x - padFocus.x, middle(b).y - padFocus.y);
    focusPad(padFocus ? list.reduce((a, b) => (far(b) < far(a) ? b : a), list[0]) : first);
    return;
  }
  if (!way) return;
  const here = middle(at);
  const [ux, uy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[way];
  const mine = at.getBoundingClientRect();
  const next = list.map((el) => {
    const m = middle(el);
    const r = el.getBoundingClientRect();
    const ahead = (m.x - here.x) * ux + (m.y - here.y) * uy;
    const aside = Math.abs((m.x - here.x) * uy) + Math.abs((m.y - here.y) * ux);
    const inLine = ux ? r.top < mine.bottom && r.bottom > mine.top : r.left < mine.right && r.right > mine.left;
    return { el, ahead, score: ahead + (inLine ? aside * 0.3 : 1000 + aside * 2) }; // yang sebaris selalu didahulukan
  }).filter((c) => c.ahead > 4).sort((a, b) => a.score - b.score)[0];
  focusPad(next?.el);
}

/** Ada pilihan di atas kolom chat: permainan di meja, barang yang dibawa, atau ajakan. */
const dockChoices = () => ['invite', 'vote', 'ask', 'held'].some((id) => !$(id).hidden && padButtons($(id)).length);

function showPadHint(keys) {
  const text = JSON.stringify(keys);
  if ($('padHint').dataset.keys === text) return;
  $('padHint').dataset.keys = text;
  $('padHint').hidden = !keys;
  $('padHint').replaceChildren(...(keys ?? []).flatMap(([key, label]) => {
    const badge = document.createElement('kbd');
    badge.textContent = key;
    return [badge, label];
  }));
}

function readPad(now) {
  const g = session ? pad.read(now) : null;
  Object.assign(padMove, { x: 0, y: 0 });
  questStick = { x: 0, y: 0 };
  if (g?.busy) setDevice('pad');
  if (!g || device !== 'pad') {
    padSpot = null;
    padPlace = '';
    padChoice = false;
    showPadHint(null);
    steerQuest();
    saga?.quiet();
    brawl?.quiet();
    return;
  }
  const { move, look, pressed, nudge, cross } = g;
  const dialog = topDialog();
  const playing = inQuest(dialog);
  const inSaga = Boolean(saga?.isOpen) && dialog === $('sagaDialog');
  const inBrawl = Boolean(brawl?.isOpen) && dialog === $('brawlDialog');
  const base = inBrawl && brawl.inPlay ? 'brawl' : inSaga && saga.inPlay ? 'saga' : playing ? 'quest' : dialog ? dialog.id : $('meeting').hidden ? 'room' : 'meeting';
  if (padPlace.split('+')[0] !== base) padMenu = false;
  if (pressed.menu && (playing || base === 'room')) padMenu = !padMenu;
  const choices = base === 'room' && !padMenu && dockChoices();
  const seated = Boolean(me()?.seat);
  // Duduk dan ada pilihan: arah memindahkan pilihan, bukan membuat berdiri
  const place = padMenu ? `${base}+menu` : choices && seated ? 'room+seat' : base;
  showPadHint(!choices ? null : seated ? [[pad.names.a, 'pilih'], [pad.names.b, 'berdiri']] : [['D-pad', 'pilih'], [pad.names.a, padChoice ? 'tekan' : 'pakai benda']]);
  if (place !== padPlace) {
    // Dari bermain langsung ke layar tamat: tekanan yang terlanjur jangan memilih tombol
    padSince = now + (padPlace === 'quest' && !padMenu ? 900 : 0);
    padPlace = place;
    padPick = 0;
    padChoice = false;
    padFocus = null;
    if (place === 'quest' || place === 'room') document.activeElement?.blur();
    else if (place === 'quest+menu') focusPad(padButtons($('questTools'))[0]);
  }
  padSpot = null;
  if (saga && place !== 'saga') saga.quiet();
  if (brawl && place !== 'brawl') brawl.quiet();
  if (place === 'brawl') brawl.pad({ move, pressed: now - padSince > 250 ? pressed : {} });
  else if (place === 'saga') saga.pad({ move, look, pressed: now - padSince > 250 ? pressed : {}, nudge });
  else if (place === 'quest') {
    questStick = move;
    if (nudge) quest.nudge(nudge);
    if (quest.moves.length > 2) ['a', 'b', 'x', 'y'].forEach((name, i) => { if (pressed[name]) questMove(i); });
    else {
      if (pressed.a) quest.use();
      if (pressed.x) questMove(0);
      if (pressed.y) questMove(1);
    }
    if ((pressed.lb || pressed.rb) && !$('questGlyphs').hidden) {
      const i = GLYPHS.indexOf(quest.state.glyph);
      pickGlyph(GLYPHS[(i + (pressed.lb ? (i < 0 ? 4 : 3) : 1)) % 4]);
    }
  } else if (place === 'room' && !$('touchMenu').hidden) {
    if (pressed.b) $('touchMenu').hidden = true;
    else {
      browseButtons($('touchMenu'), nudge);
      if (pressed.a) document.activeElement?.click();
    }
  } else if (place === 'room') {
    const p = me();
    const walking = !cross && Math.hypot(move.x, move.y) > 0;
    if (padChoice && (!choices || walking || pressed.b)) {
      padChoice = false;
      padFocus = null;
      document.activeElement?.blur();
    }
    if (choices && cross) {
      padChoice = true;
      if (nudge) browseButtons($('dock'), nudge);
    } else Object.assign(padMove, move);
    if (padChoice) {
      if (pressed.a && $('dock').contains(document.activeElement)) document.activeElement.click();
    } else if (p?.seat) {
      if (pressed.a) padMenu = true;
      if (pressed.b || pressed.x) standUp();
    } else if (p) {
      const near = spotsNear(p);
      near.unshift(...others().filter((o) => distance(o, p) < 75).map(personSpot)); // orang di sebelah didahulukan
      if (pressed.rb) padPick += 1;
      if (pressed.lb) padPick += near.length - 1;
      if (Math.hypot(move.x, move.y)) padPick = 0;
      padSpot = near[padPick % near.length] ?? null;
      if (pressed.a && padSpot) useSpot(padSpot);
      if (pressed.x) goNearestSeat();
    }
  } else if (place === 'room+seat') {
    const open = document.querySelector('.dock .menu:not([hidden])');
    if (pressed.b && open) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    else if (pressed.b || pressed.x) standUp();
    else if (nudge || !isTyping(document.activeElement)) { // yang sedang mengetik jangan direbut fokusnya
      browseButtons($('dock'), nudge);
      if (pressed.a && now - padSince > 250) document.activeElement?.click();
    }
  } else {
    if (inSaga && (pressed.b || pressed.menu)) return saga.back();
    if (pressed.b) {
      if (padMenu) {
        padMenu = false;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // menu kecil ikut tertutup
      } else if (dialog !== $('usDialog') || !us.back()) dialog?.close();
      return;
    }
    if (place === 'meeting' && !meetingBig()) { // analog untuk jalan, D-pad untuk memilih tombol
      if (!cross) Object.assign(padMove, move);
      if (pressed.x) stroll.toggle();
    }
    browseButtons(inSaga ? saga.root() : dialog ?? document.body, place === 'meeting' && !cross ? null : nudge);
    if (pressed.a && now - padSince > 250) document.activeElement?.click();
  }
  steerQuest();
}

/* ---------- Papan gambar bersama ---------- */

const paint = $('paint');
paint.width = PAINT.w;
paint.height = PAINT.h;
const ink = paint.getContext('2d');
ink.lineCap = ink.lineJoin = 'round';
const strokeEnds = new Map(); // kunci goresan -> titik terakhir, supaya potongannya tersambung
let brush = { c: 0, w: 1 };
let drawing = null; // { k, points, last } selama jari / mouse menekan

function drawStroke({ k, c, w, p }) {
  const start = strokeEnds.get(k) ?? [p[0], p[1]];
  ink.strokeStyle = PAINT.colors[c];
  ink.lineWidth = PAINT.sizes[w] * (c === PAINT.colors.length - 1 ? 2 : 1);
  ink.beginPath();
  ink.moveTo(...start);
  for (let i = 0; i < p.length; i += 2) ink.lineTo(p[i], p[i + 1]);
  ink.stroke();
  strokeEnds.set(k, p.slice(-2));
}

function redrawPaint(strokes) {
  ink.clearRect(0, 0, PAINT.w, PAINT.h);
  strokeEnds.clear();
  drawing = null;
  strokes.forEach(drawStroke);
}

socket.on('draw', (stroke) => {
  drawStroke(stroke);
  if ($('paintDialog').open) brushStroke(stroke.w);
});
socket.on('strokes', (strokes, by) => {
  redrawPaint(strokes);
  if (by) toast(`${by} membersihkan papan gambar.`);
});

function flushStroke() {
  if (!drawing?.points.length) return;
  const p = drawing.points.splice(0, 200);
  if (socket.connected) {
    socket.emit('draw', { k: drawing.k, c: brush.c, w: brush.w, p }, (res) => {
      if (res.error === 'paper_full') toast(res.message);
    });
  }
}
setInterval(flushStroke, 60);

function addPoint(e) {
  const r = paint.getBoundingClientRect();
  const x = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * PAINT.w);
  const y = Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * PAINT.h);
  const { last } = drawing;
  if (last && Math.hypot(last[0] - x, last[1] - y) < 4) return;
  drawing.last = [x, y];
  drawing.points.push(x, y);
  drawStroke({ k: 'local', ...brush, p: [x, y] });
  brushStroke(brush.w);
}
paint.addEventListener('pointerdown', (e) => {
  if (drawing || e.button) return;
  paint.setPointerCapture(e.pointerId);
  strokeEnds.delete('local');
  drawing = { k: Date.now(), points: [], last: null, pointer: e.pointerId };
  addPoint(e);
});
paint.addEventListener('pointermove', (e) => {
  if (drawing?.pointer !== e.pointerId) return;
  for (const point of e.getCoalescedEvents?.() ?? [e]) addPoint(point);
});
for (const type of ['pointerup', 'pointercancel']) {
  paint.addEventListener(type, (e) => {
    if (drawing?.pointer !== e.pointerId) return;
    while (drawing.points.length) flushStroke();
    drawing = null;
  });
}

function paintOption(parent, key, value, label, fill) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.setAttribute('aria-pressed', brush[key] === value);
  fill(b);
  b.addEventListener('click', () => {
    brush = { ...brush, [key]: value };
    for (const other of $(parent).children) other.setAttribute('aria-pressed', other === b);
  });
  $(parent).append(b);
}
PAINT.colors.forEach((hex, i) => {
  const label = ['Hitam', 'Merah', 'Kuning', 'Hijau', 'Biru', 'Ungu', 'Penghapus'][i];
  paintOption('paintColors', 'c', i, label, (b) => {
    b.style.setProperty('--c', hex);
    if (label === 'Penghapus') b.innerHTML = iconSvg('close');
  });
});
PAINT.sizes.forEach((size, i) => {
  paintOption('paintSizes', 'w', i, ['Kuas kecil', 'Kuas sedang', 'Kuas besar'][i], (b) => {
    b.innerHTML = `<i style="--d:${[5, 11, 20][i]}px"></i>`;
  });
});
$('paintUndo').addEventListener('click', () => send('undo_draw', {}));
confirmTwice($('paintClear'), 'Yakin?', () => send('clear_draw', {}));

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

let notePhotoBlob = null;
let notePhotoUrl = null;
function clearNotePhoto() {
  notePhotoBlob = null;
  if (notePhotoUrl) URL.revokeObjectURL(notePhotoUrl);
  notePhotoUrl = null;
  $('notePhotoPreview').hidden = true;
  $('notePhotoImg').removeAttribute('src');
  $('notePhotoFile').value = '';
}
async function compressNotePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('notePhotoBtn').addEventListener('click', () => $('notePhotoFile').click());
$('notePhotoClear').addEventListener('click', clearNotePhoto);
$('notePhotoFile').addEventListener('change', async () => {
  const [file] = $('notePhotoFile').files;
  $('notePhotoFile').value = '';
  if (!file) return;
  try {
    const blob = await compressNotePhoto(file);
    if (!blob || blob.size > PUZZLE.photoBytes) {
      toast('Gambarnya terlalu besar.', 4000);
      return;
    }
    clearNotePhoto();
    notePhotoBlob = blob;
    notePhotoUrl = URL.createObjectURL(blob);
    $('notePhotoImg').src = notePhotoUrl;
    $('notePhotoPreview').hidden = false;
  } catch {
    toast('Gambarnya tidak bisa dibaca.', 4000);
  }
});

function renderNotes() {
  const board = $('notesList');
  const items = notes.map((n, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', n.color);
    let x = typeof n.x === 'number' ? n.x : (i % 3) * 31 + 3;
    let y = typeof n.y === 'number' ? n.y : (Math.floor(i / 3) % 3) * 30 + 4;
    let w = typeof n.w === 'number' ? n.w : 24;
    li.style.left = `${x}%`;
    li.style.top = `${y}%`;
    li.style.width = `${w}%`;

    if (n.photo) {
      const img = document.createElement('img');
      img.src = photoUrl(n.photo);
      img.alt = n.text || `Gambar catatan dari ${n.author}`;
      img.loading = 'lazy';
      img.draggable = false;
      li.append(img);
    }
    if (n.text) {
      const text = document.createElement('span');
      text.textContent = n.text;
      li.append(text);
    }
    const author = document.createElement('small');
    author.textContent = n.author;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.innerHTML = iconSvg('trash');
    remove.setAttribute('aria-label', `Hapus catatan dari ${n.author}`);
    confirmTwice(remove, 'Hapus?', () => send('delete_note', { id: n.id }));
    const foot = document.createElement('footer');
    foot.append(author, remove);
    const resize = document.createElement('span');
    resize.className = 'note-resize';
    resize.title = 'Ubah ukuran';
    resize.setAttribute('aria-hidden', 'true');
    li.append(foot, resize);

    let drag = null;
    li.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('button, .note-resize')) return;
      li.setPointerCapture(e.pointerId);
      li.classList.add('dragging');
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: x, oy: y, moved: false };
    });
    li.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      const bw = Math.max(1, board.clientWidth);
      const bh = Math.max(1, board.clientHeight);
      const maxX = Math.max(0, ((bw - li.offsetWidth) / bw) * 100);
      const maxY = Math.max(0, ((bh - li.offsetHeight) / bh) * 100);
      x = Math.max(0, Math.min(maxX, drag.ox + (dx / bw) * 100));
      y = Math.max(0, Math.min(maxY, drag.oy + (dy / bh) * 100));
      li.style.left = `${x}%`;
      li.style.top = `${y}%`;
    });
    for (const type of ['pointerup', 'pointercancel']) {
      li.addEventListener(type, (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        li.classList.remove('dragging');
        const moved = drag.moved;
        drag = null;
        if (moved && type === 'pointerup') send('move_note', { id: n.id, x, y, w });
      });
    }

    let sizing = null;
    resize.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.stopPropagation();
      resize.setPointerCapture(e.pointerId);
      li.classList.add('dragging');
      sizing = { id: e.pointerId, sx: e.clientX, ow: w, changed: false };
    });
    resize.addEventListener('pointermove', (e) => {
      if (!sizing || sizing.id !== e.pointerId) return;
      const dx = e.clientX - sizing.sx;
      if (!sizing.changed && Math.abs(dx) < 3) return;
      sizing.changed = true;
      const bw = Math.max(1, board.clientWidth);
      w = Math.max(12, Math.min(60, 100 - x, sizing.ow + (dx / bw) * 100));
      li.style.width = `${w}%`;
    });
    for (const type of ['pointerup', 'pointercancel']) {
      resize.addEventListener(type, (e) => {
        if (!sizing || sizing.id !== e.pointerId) return;
        li.classList.remove('dragging');
        const changed = sizing.changed;
        sizing = null;
        if (changed && type === 'pointerup') send('move_note', { id: n.id, x, y, w });
      });
    }
    return li;
  });
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Belum ada catatan. Tempel yang pertama di bawah.';
    items.push(li);
  }
  board.replaceChildren(...items);
}

function openNotes() {
  keys.clear();
  if (!$('notesDialog').open) $('notesDialog').showModal();
}
$('closeNotes').addEventListener('click', () => $('notesDialog').close());
$('notesDialog').addEventListener('click', (e) => e.target === $('notesDialog') && $('notesDialog').close());
$('noteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('noteText').value.trim().slice(0, LIMITS.note);
  if (!text && !notePhotoBlob) {
    $('noteText').focus();
    return;
  }
  const btn = $('noteSubmitBtn');
  btn.disabled = true;
  try {
    let photo = null;
    if (notePhotoBlob) {
      const ticket = await new Promise((done) => { send('note_photo_ticket', {}, (ok, res) => done(ok ? res.ticket : null)); });
      if (!ticket) return;
      const res = await fetch(`/photos?ticket=${ticket}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: notePhotoBlob })
        .then((r) => r.json()).catch(() => null);
      if (!res?.ok) {
        toast(res?.message ?? 'Gambarnya gagal diunggah. Coba lagi.', 4000);
        return;
      }
      photo = res.id;
    }
    send('add_note', { text, ...(photo && { photo }), color: noteColor }, (ok) => {
      if (ok) {
        $('noteText').value = '';
        clearNotePhoto();
      }
    });
  } finally {
    btn.disabled = false;
  }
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
let filmOn = false; // musik ruangan diam selama menonton
toggleButton('musicBtn', (on) => {
  setMusicAudible(on && !filmOn);
  if (on && track === null) toast('Belum ada lagu. Putar lewat piringan hitam di bawah jendela.');
});
toggleButton('soundBtn', (on) => {
  setEffects(on);
  store.set('localStorage', 'ir-sound', on ? '1' : '0');
});
if (store.get('localStorage', 'ir-sound') === '0') $('soundBtn').click();
toggleButton('cleanBtn', async (on) => {
  store.set('localStorage', 'ir-clean', on ? '1' : '0');
  try {
    await voice.setClean(on);
  } catch {
    leaveVoice();
    toast('Mikrofonnya tidak bisa dibuka lagi. Coba gabung ulang.');
    return;
  }
  if (on && voice.active && !voice.listening && !voice.cleaning) toast('Peredam bising ini tidak didukung browsermu, jadi dipakai yang bawaan.');
});
if (store.get('localStorage', 'ir-clean') === '0') $('cleanBtn').click();
toggleButton('pingBtn', (on) => store.set('localStorage', 'ir-ping', on ? '1' : '0'));
if (store.get('localStorage', 'ir-ping') === '0') $('pingBtn').click();
document.addEventListener('pointerdown', wakeAudio);

setInterval(() => {
  const self = me();
  const now = performance.now();
  if (!session || !self || self.moving || path.length || self.pet || self.idle || now < brewingUntil) return;
  if (now - lastActiveAt < 30_000) return;
  lastActiveAt = now;
  const choices = [
    { kind: 'sleep_stand' },
    { kind: 'sleep_sit' },
    { kind: 'stretch' },
    { kind: 'snack', variant: ['banana', 'snicker', 'lollipop'][Math.floor(Math.random() * 3)] },
    { kind: 'phone', variant: ['laugh', 'shock', 'love', 'lewd'][Math.floor(Math.random() * 4)] },
  ];
  const pick = choices[Math.floor(Math.random() * choices.length)];
  if (socket.connected) socket.emit('idle', pick);
}, 1000);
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

$('leaveBtn').addEventListener('click', () => {
  socket.disconnect();
  setRain(false);
  $('rainBtn').setAttribute('aria-pressed', false);
  leaveRoom();
  socket.connect();
});

/* ---------- Ukuran layar & loop utama ---------- */

function measure() {
  const vv = window.visualViewport;
  const zoomed = vv && vv.scale > 1.01;
  const h = vv && !zoomed ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${h}px`);
  document.documentElement.style.setProperty('--app-top', `${vv && !zoomed ? vv.offsetTop : 0}px`);
  const dock = $('dock').getBoundingClientRect().height; // sudah termasuk pembesaran di TV
  scene.view.bottomInset = $('hud').hidden ? 0 : dock;
  document.documentElement.style.setProperty('--dock-h', `${Math.round(dock)}px`);
  scene.resize(window.innerWidth, h);
  const top = $('hud').hidden ? 0 : document.querySelector('.top').getBoundingClientRect().bottom - $('app').getBoundingClientRect().top;
  meetingRoom.resize(window.innerWidth, h, Math.round(top), Math.round(dock));
  renderStageBig();
}
window.addEventListener('resize', measure);
window.visualViewport?.addEventListener('resize', measure);
window.visualViewport?.addEventListener('scroll', measure);
const bars = new ResizeObserver(measure);
bars.observe($('dock'));
bars.observe(document.querySelector('.top'));
measure();
updateDock();
renderNotes();

const preview = $('preview').getContext('2d');
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  readPad(now);
  const self = me();
  const speakers = voice.speakers(now);
  if (voice.active) setDucked([...speakers.keys()].some((id) => id !== session?.id));
  for (const p of players.values()) {
    p.speaking = p.voice === 'on' && speakers.has(p.id);
    markSpeaker(p);
    // Mulut mengikuti keras suara, dihaluskan supaya tidak bergetar
    const loud = p.speaking ? speakers.get(p.id) : 0;
    p.talk = (p.talk ?? 0) + (loud - (p.talk ?? 0)) * (1 - Math.exp(-22 * dt));
    if (p === self) updateMe(p, dt, now);
    else updateFriend(p, dt);
    p.stride = (p.stride ?? 0) + ((p.moving ? 1 : 0) - (p.stride ?? 0)) * (1 - Math.exp(-14 * dt));
    p.walk = p.moving || p.stride > 0.02 ? p.walk + dt * 11 : 0;
    if (p.bubble && now > p.bubble.until) p.bubble = null;
    if (p.emote && now > p.emote.until) p.emote = null;
  }

  // Di meja, kamera berpusat di tengah supaya kedua kursi terlihat di layar HP.
  let focus = { x: W / 2, y: H };
  if (self) focus = self.seat ? { x: SEATS[self.seat].kind === 'chair' ? W / 2 : self.x, y: self.y, seated: true } : { x: self.x, y: self.y };

  us.drawCat(now);
  if (saga?.covers || brawl?.covers || $('roofDialog').open) return; // ruang tamunya sedang tertutup dunia 3D
  const sky = outside();
  setRainLevel(sky.rain);
  drawMeeting(dt, now, sky);
  if (!$('meeting').hidden && now - meetingSince > 1500) return; // ruang Utama sudah tertutup sepenuhnya
  scene.render({
    sky,
    paint,
    game,
    playing: track !== null,
    players: [...players.values()],
    notes,
    tableFull: ['left', 'right'].every((id) => [...players.values()].some((p) => p.seat === id)),
    dimTarget: DIM_LEVELS[dimIndex].value,
    target: path.at(-1) ?? null,
    hints: hintsNow(now),
    focus,
    us: us.scene(),
  }, dt, now);

  if (!session) {
    preview.setTransform(1, 0, 0, 1, 0, 0);
    preview.clearRect(0, 0, 180, 210);
    preview.setTransform(2.1, 0, 0, 2.1, 90, 196);
    drawAvatar(preview, { color, gender, hair, dir: 'down', seat: null, walk: 0, moving: false }, now / 1000);
  }
}
requestAnimationFrame(frame);
