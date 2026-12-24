import {
  CHORDS, COLORS, EMOTES, GENDERS, H, HAIRS, ITEMS, ITEM_MS, LIMITS, MAX_PLAYERS, NOTE_COLORS, PAINT, PET_SPOTS, PLAYER_SPOT, REACTIONS, SEATS, SIP_MS, TRACKS, VOTE_MIN_PLAYERS, VR_MS, W, findPath, hairFor, isBlocked,
} from './world.js';
import { GUIDE, createScene, drawAvatar, hotspotAt } from './scene.js';
import { iconSvg } from './icons.js';
import {
  ping, playChord, playTrack, purr, setDucked, setEffects, setMusicAudible, setRain, setRainLevel, unlockAudio, wakeAudio,
} from './audio.js';
import { outside } from './weather.js';
import { setTurnServers } from './rtc.js';
import { createVoice } from './voice.js';
import { canShare, createScreen } from './screen.js';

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
let session = null; // { name, gender, hair, color, password, id } selama di dalam ruangan
let notes = [];
let catSpot = 0;
let track = null; // nomor lagu yang sedang diputar
let game = null;
let invite = null; // ajakan tic-tac-toe: { from, fromName, toName }
let vote = null; // voting yang sedang berjalan
let voteTick = 0;
let lastMessage = 0;
let dimIndex = 0;

// Gerak pemain lokal
const keys = new Set();
let path = [];
let targetSeat = null;
let targetItem = null; // { name, next }
let targetVinyl = false;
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

/* ---------- Toast ---------- */

let toastTimer;
function toast(text, ms = 2600) {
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

$('password').value = store.get('sessionStorage', 'ir-password') ?? '';
socket.on('lobby', (info) => {
  if (session) return;
  $('passwordField').hidden = !info.password;
  setTakenColors(info.taken);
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
  if (!password && !$('passwordField').hidden) {
    showJoinError('Isi kata sandinya dulu ya.');
    $('password').focus();
    return;
  }
  store.set('localStorage', 'ir-gender', gender);
  store.set('localStorage', 'ir-hair', hair);
  store.set('localStorage', 'ir-color', color);
  join({ name, gender, hair, color, password });
});

function join(profile) {
  $('joinBtn').disabled = true;
  if (!socket.connected) socket.connect();
  const payload = { ...profile, token };
  socket.timeout(8000).emit('join_room', payload, (err, res) => {
    $('joinBtn').disabled = false;
    if (res?.error === 'color_taken') {
      setTakenColors(res.taken);
      // Saat menyambung ulang, langsung lanjut dengan warna kosong tanpa bertanya
      if (session) {
        toast('Warnamu keburu dipakai, jadi kami ganti.');
        join({ ...profile, color });
        return;
      }
    }
    if (err || !res.ok) {
      leaveRoom(err ? 'Server belum bisa dihubungi. Coba lagi sebentar.' : res.message);
      if (err) socket.disconnect().connect(); // jangan sampai join yang terlambat tetap diproses
      if (res?.error === 'wrong_password') $('password').select();
      return;
    }
    store.set('sessionStorage', 'ir-password', profile.password);
    const firstTime = !session;
    session = { ...profile, id: res.id };
    players.clear();
    stopMoving();
    seatRequest = false;
    notes = res.notes;
    renderNotes();
    setCat(res.cat);
    setMusicInfo(res.music);
    setInvite(null);
    setGame(res.game);
    setVote(res.vote);
    redrawPaint(res.strokes);
    applyState(res.state, true);
    $('offline').hidden = true;
    if (firstTime) enterRoom();
    if (voice.active) announceVoice(); // tersambung lagi setelah sinyal putus
    for (const m of res.history) logMessage(m);
    if (firstTime) setUnread(0);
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
    Object.assign(p, { hair: data.hair, voice: data.voice, channel: data.channel, sharing: data.sharing });
    if (p.item !== data.item) {
      p.itemMove = { item: data.item ?? p.item, taking: Boolean(data.item), at: performance.now() };
    }
    p.item = data.item;
    if (isMe && seatRequest === 'stand') continue; // sudah berdiri duluan di layar sendiri
    const seatChanged = p.seat !== data.seat;
    p.seat = data.seat;
    if (seatChanged) {
      Object.assign(p, { x: data.x, y: data.y, tx: data.x, ty: data.y, dir: data.dir, moving: false });
      if (isMe) stopMoving();
      if (isMe && data.seat && !store.get('localStorage', 'ir-stand')) {
        store.set('localStorage', 'ir-stand', '1');
        toast(`${TOUCH ? 'Tap' : 'Klik'} lantai untuk berdiri lagi.`);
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

socket.on('move', ({ id, x, y, dir }) => {
  const p = players.get(id);
  if (p && !p.seat) Object.assign(p, { tx: x, ty: y, dir });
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
  // Gelembung chat tertutup tampilan meeting
  if (!$('meeting').hidden && $('logPanel').hidden && message.id !== session?.id) toast(`${message.name}: ${message.text}`, 4000);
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
  track = info ? info.track : null;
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
  if (p) p.emote = { type, at: now, until: now + (type === 'dance' ? 5000 : 2600) };
});

socket.on('sip', ({ id }) => {
  const p = players.get(id);
  if (p) p.sipAt = performance.now();
});

socket.on('strum', ({ id, chord }) => {
  const p = players.get(id);
  if (p) {
    p.strumUntil = performance.now() + 450;
    scene.strum(p);
  }
  playChord(chord);
});

socket.on('notes', (list) => {
  notes = list;
  renderNotes();
});

socket.on('pet_cat', ({ id, spot, roll }) => {
  const now = performance.now();
  const p = players.get(id);
  if (p) {
    // Klik beruntun memperpanjang belaian yang sama
    p.pet = { spot, until: now + 1300 };
    p.dir = p.pet.spot.dir;
    const self = me();
    if (id < self.id && !self.seat && !path.length && distance(self, p.pet.spot) < 2) stepAside(self, p.pet.spot);
  }
  scene.petCat(now, roll);
  purr(roll);
});

socket.on('kicked', ({ minutes }) => leaveRoom(`Kamu dikeluarkan lewat voting. Kamu bisa masuk lagi ${minutes} menit lagi.`));
socket.on('replaced', () => leaveRoom('Sesi ini dibuka di tab lain.'));

socket.on('disconnect', (reason) => {
  if (!session) {
    if (reason === 'io server disconnect') socket.connect(); // layar masuk butuh info ruangan terbaru
    return;
  }
  $('offline').hidden = false;
  setInvite(null);
  setGame(null); // server juga mengakhirinya
  voice.hangUp();
  screen.hangUp();
  stopMoving();
  updateDock();
});

socket.on('connect', () => {
  if (session) join({ name: session.name, gender: session.gender, hair: session.hair, color: session.color, password: session.password });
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

function renderMeeting() {
  const open = inMeeting();
  if (open && $('meeting').hidden) {
    keys.clear();
    stopMoving();
  }
  $('meeting').hidden = !open;
  $('voiceList').hidden = open || ![...players.values()].some((p) => p.voice);
  const sharer = [...players.values()].find((p) => p.sharing);
  const mine = sharer?.id === session?.id;
  $('stage').hidden = !sharer;
  if (!sharer) return;
  $('stageTitle').textContent = mine ? (screen.isPhoto ? 'Fotomu' : 'Layarmu') : `Dibagikan ${sharer.name}`;
  const hide = mine && !screen.isPhoto; // layar sendiri akan terlihat berulang tanpa ujung
  $('screenVideo').hidden = hide;
  $('stageFull').hidden = hide;
  $('stageNote').hidden = !hide;
  $('stageNote').textContent = 'Kamu sedang berbagi layar. Peserta meeting lain bisa melihatnya.';
}

/* Daftar orang di voice, terlihat juga oleh yang belum bergabung */
const voiceRows = new Map(); // id -> { els, speaking }
const meetingTiles = new Map(); // id -> konteks canvas avatarnya
function renderVoiceList() {
  const members = [...players.values()].filter((p) => p.voice);
  $('voiceCount').textContent = members.length;
  const meeting = members.filter((p) => p.channel === 'meeting');
  $('meetingCount').textContent = inMeeting() ? '' : meeting.length || ''; // ajakan bagi yang di luar
  voiceRows.clear();
  meetingTiles.clear();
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
  const tile = (p) => {
    const li = document.createElement('li');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 240;
    const name = document.createElement('span');
    name.className = 'who';
    name.textContent = p.id === session?.id ? `${p.name} (kamu)` : p.name;
    li.append(canvas, name, mutedMark(p));
    voiceRows.get(p.id).els.push(li);
    meetingTiles.set(p.id, canvas.getContext('2d'));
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
  $('meetingPeople').replaceChildren(...meeting.map(tile));
  renderMeeting();
}

/** Peserta meeting digambar setengah badan, dengan gerak mulut yang sama seperti di ruangan. */
function drawMeeting(now) {
  if ($('meeting').hidden) return;
  for (const [id, c] of meetingTiles) {
    const p = players.get(id);
    if (!p) continue;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 240, 240);
    c.setTransform(2.6, 0, 0, 2.6, 120, 262);
    drawAvatar(c, { ...p, channel: null, vrMove: null, seat: null, item: null, dir: 'down', walk: 0, stride: 0, moving: false, petting: false, itemMoving: false, arms: p.tileArms ??= {} }, now / 1000);
  }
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

function goPet() {
  const p = me();
  if (!p || targetPet) return; // sudah di jalan menuju kucing
  let spot = p.seat ? null : petSpots().find((s) => distance(p, s) < 2);
  if (!spot) {
    const free = petSpots().filter((s) => !petterAt(s));
    spot = (free.length ? free : petSpots()).reduce((a, b) => (distance(p, b) < distance(p, a) ? b : a));
    walkTo(spot.x, spot.y);
    if (p.seat) return; // belum bisa berdiri (koneksi putus)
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
  if (!path.length && targetPet) arriveAtCat(p);
  if (!path.length && targetItem) arriveAtItem(p);
  if (!path.length && targetVinyl) arriveAtVinyl(p);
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
const isTyping = (el) => el.matches?.('input, textarea, select') || document.querySelector('dialog[open]');

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && e.target === $('chatInput')) e.target.blur(); // kembali ke WASD
  if (!session || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('meeting').hidden && e.code !== 'Enter') return; // ruangannya sedang tidak terlihat
  if (KEYMAP[e.code]) {
    e.preventDefault();
    keys.add(KEYMAP[e.code]);
  } else if (e.code === 'KeyE' && !e.repeat) {
    if (me()?.seat) standUp();
    else goNearestSeat();
  } else if (e.code === 'Enter' && e.target === document.body) {
    e.preventDefault();
    $('chatInput').focus();
  }
});
window.addEventListener('keyup', (e) => keys.delete(KEYMAP[e.code]));
window.addEventListener('blur', () => keys.clear());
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
  const typing = wasTyping;
  wasTyping = false;
  document.activeElement?.blur();
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  const spot = hotspotAt(pos.x, pos.y);
  if (spot?.type === 'board') openNotes();
  else if (spot?.type === 'easel') openDialog('paintDialog');
  else if (spot?.type === 'table' && game) openDialog('gameDialog');
  else if (typing && me()?.seat) return;
  else if (spot?.type === 'item') goItem(spot.item);
  else if (spot?.type === 'vinyl') goVinyl();
  else if (spot?.type === 'cat') goPet();
  else if (spot?.type === 'seat') goSit(spot.seat);
  else if (spot?.type === 'table') goNearestSeat('chair');
  else walkTo(pos.x, pos.y);
});

let hover = null; // benda di bawah kursor, diberi label di layar
function setHover(spot) {
  hover = spot;
  $('room').style.cursor = spot ? 'pointer' : 'default';
  $('room').dataset.spot = spot?.label ?? '';
}
$('room').addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const pos = scene.toWorld(e.offsetX, e.offsetY);
  setHover(session ? hotspotAt(pos.x, pos.y) : null);
});
$('room').addEventListener('pointerleave', () => setHover(null));

/** Label yang tampil sekarang: semuanya saat panduan dibuka, atau hanya benda di bawah kursor. */
function hintsNow(now) {
  if (!session) return [];
  if (now < guideUntil) return GUIDE;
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
for (const chord of CHORDS) {
  const b = document.createElement('button');
  b.textContent = chord;
  b.setAttribute('aria-label', `Kunci ${chord}`);
  b.addEventListener('click', () => socket.connected && socket.emit('strum', { chord }));
  $('chords').append(b);
}

function updateDock() {
  renderPeople();
  renderVoiceList();
  const item = me()?.item;
  const atTable = SEATS[me()?.seat]?.kind === 'chair';
  $('gameBtn').hidden = !atTable || inMeeting() || Boolean(game) || (Boolean(invite) && invite.from !== session.id);
  $('gameBtn').textContent = invite ? `Menunggu ${invite.toName}… Batalkan` : 'Tic-tac-toe';
  $('dropBtn').hidden = !item;
  $('held').hidden = !item && !atTable;
  $('chords').hidden = item !== 'guitar';
  $('sipBtn').hidden = item !== 'coffee';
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
for (const id of ['gameDialog', 'paintDialog', 'vinylDialog', 'peopleDialog', 'voiceDialog', 'hairDialog']) {
  $(id).addEventListener('pointerdown', (e) => {
    if (e.target === $(id) && !(id === 'gameDialog' && mySide())) $(id).close(); // pemain keluar lewat tombol, bukan ketukan meleset
  });
}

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
    if (p.id !== session?.id && players.size >= VOTE_MIN_PLAYERS && !vote) {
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
$('gameBtn').addEventListener('click', () => (invite ? send('game_answer', { accept: false }) : send('game_invite', {})));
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
  if (forMe) $('inviteText').textContent = `${invite.fromName} mengajakmu main tic-tac-toe.`;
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

socket.on('draw', drawStroke);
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

function renderNotes() {
  const items = notes.map((n) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', n.color);
    const text = document.createElement('span');
    text.textContent = n.text;
    const author = document.createElement('small');
    author.textContent = n.author;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.innerHTML = iconSvg('trash');
    remove.setAttribute('aria-label', `Hapus catatan dari ${n.author}`);
    confirmTwice(remove, 'Hapus?', () => send('delete_note', { id: n.id }));
    const foot = document.createElement('footer');
    foot.append(author, remove);
    li.append(text, foot);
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
toggleButton('musicBtn', (on) => {
  setMusicAudible(on);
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
  scene.view.bottomInset = $('hud').hidden ? 0 : $('dock').offsetHeight;
  document.documentElement.style.setProperty('--dock-h', `${$('dock').offsetHeight}px`);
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

  drawMeeting(now);

  // Di meja, kamera berpusat di tengah supaya kedua kursi terlihat di layar HP.
  let focus = { x: W / 2, y: H };
  if (self) focus = self.seat ? { x: SEATS[self.seat].kind === 'chair' ? W / 2 : self.x, y: self.y, seated: true } : { x: self.x, y: self.y };

  const sky = outside();
  setRainLevel(sky.rain);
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
  }, dt, now);

  if (!session) {
    preview.setTransform(1, 0, 0, 1, 0, 0);
    preview.clearRect(0, 0, 180, 210);
    preview.setTransform(2.1, 0, 0, 2.1, 90, 196);
    drawAvatar(preview, { color, gender, hair, dir: 'down', seat: null, walk: 0, moving: false }, now / 1000);
  }
}
requestAnimationFrame(frame);
