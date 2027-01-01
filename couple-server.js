// Sisi server "Kita berdua": pasangan, gestur, surat, pertanyaan harian, kenangan, hari spesial, titipan, kucing, dan bioskop.
import { createHash, randomInt } from 'node:crypto';
import { BOWL, BOWL_SPOT, CAT_SPOTS, ITEM_RANGE } from './public/world.js';
import {
  CAT_LEVELS, FLOWER_DAYS, GESTURES, MAX_STARS, PARCELS, TOUCH_RANGE, US, WEARS, besides, catLevel, leash, videoId,
} from './public/us-data.js';
import { QUESTIONS } from './pertanyaan.js';

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const ASK_MS = 45_000;
const MAX_KEYS = 6; // perangkat per orang
const MAX_NEWS = 12;
const MAX_FILMS = 8;
const DIARY_PAGE = 20;
const SONG_FOR_DANCE = 4; // "Kucing di Jendela", waltz
const LOVE_MIN = 5; // elusan sebelum kucing punya orang kesayangan

const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);
/** Penanda perangkat. Isi aslinya tidak pernah disimpan atau dikirim. */
export const whoIs = (device, token) => createHash('sha256')
  .update(typeof device === 'string' && device.length >= 16 ? `ir-device:${device.slice(0, 64)}` : `ir-token:${token}`).digest('hex').slice(0, 16);

/** Tulisan pribadi: barisnya dipertahankan, dan tidak disensor karena hanya dibaca berdua. */
function cleanLong(value, max) {
  if (typeof value !== 'string') return '';
  const text = value.slice(0, max * 8).replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ')
    .replace(/(?!\n)[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, '').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return Array.from(text).slice(0, max).join('').trim();
}

/* ---------- Tanggal: hari berganti menurut zona waktu pasangan ---------- */

const dayOf = (ms, tz) => Math.floor((ms + tz * 60_000) / DAY);
const partsOf = (day) => {
  const d = new Date(day * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
const dayNumber = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
const realDate = (y, m, d) => [y, m, d].every(Number.isInteger) && y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1
  && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Perayaan berikutnya: tinggal berapa hari, dan yang keberapa. 29 Februari dirayakan tanggal 28 di tahun biasa. */
export function nextTurn({ y, m, d }, today) {
  const now = partsOf(today).y;
  for (const year of [now, now + 1]) {
    const day = dayNumber(year, m, realDate(year, m, d) ? d : 28);
    if (day >= today) return { left: day - today, turns: y ? year - y : null };
  }
  return { left: 0, turns: null };
}

/** Urutan pertanyaan tiap pasangan berbeda, dan baru berulang setelah semuanya terpakai. */
function questionFor(couple, day) {
  const n = Math.max(0, day - dayOf(couple.since, couple.tz));
  const order = QUESTIONS.map((_, i) => i);
  let s = (couple.seed + Math.floor(n / order.length)) % 2147483647 || 1;
  for (let i = order.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order[n % order.length];
}

export function attachCouple({ io, save, fail, cleanText, broadcast, moveCat, startTrack, mealMs }) {
  const coupleOf = (room) => room.saved.couple ?? null;
  const mateIndex = (room, who) => {
    const i = coupleOf(room)?.people.findIndex((p) => p.keys.includes(who)) ?? -1;
    return i < 0 ? null : i;
  };
  const people = (room) => [...room.players.values()];
  const membersHere = (room, i) => people(room).filter((p) => p.mate === i);
  const live = (room) => (room.us ??= { asks: [], nextAsk: 1, touches: [], roof: new Set(), film: null, watchers: new Set(), fall: null, sent: new Map() });
  const today = (couple) => dayOf(Date.now(), couple.tz);

  /* ---------- Yang dikirim ke tiap orang ---------- */

  function catView(room, player) {
    const cat = room.saved.cat ?? {};
    const level = catLevel(cat.meals ?? 0);
    const love = Object.entries(cat.love ?? {}).sort((a, b) => b[1].n - a[1].n);
    const nap = Date.now() - (cat.mealAt ?? 0);
    return {
      name: cat.name ?? null, level, meals: cat.meals ?? 0, wear: cat.wear ?? null,
      hungry: nap > 20 * HOUR, full: nap < mealMs, bowl: nap < 60_000,
      love: love.slice(0, 3).map(([who, { n, name }]) => ({ n, name, me: who === player.who })),
      fan: love[0]?.[1].n >= LOVE_MIN ? love[0][1].name : null,
    };
  }

  const letterView = (l, me) => ({ id: l.id, title: l.title, mine: l.from === me, at: l.at, opensAt: l.opensAt, ready: l.opensAt <= Date.now(), openedAt: l.openedAt ?? null });

  function entryView(couple, day, me) {
    const e = couple.answers[day];
    const [mine, theirs] = [e?.a[me] ?? null, e?.a[1 - me] ?? null];
    return {
      day, date: partsOf(day), q: QUESTIONS[(e?.q ?? questionFor(couple, day)) % QUESTIONS.length],
      mine, theirs: mine && theirs ? theirs : null, waiting: Boolean(theirs) && !mine,
    };
  }

  /** Orang di luar pasangan hanya tahu benda yang terlihat di ruangan, bukan isinya. */
  function view(room, player) {
    const couple = coupleOf(room);
    const l = live(room);
    const me = player.mate;
    const day = couple && today(couple);
    const base = {
      now: Date.now(), me,
      names: couple?.people.map((p) => p.name) ?? null,
      cat: catView(room, player),
      party: couple?.days.filter((d) => nextTurn(d, day).left === 0).map((d) => ({ name: d.name, turns: nextTurn(d, day).turns })) ?? [],
      desk: {
        letters: couple?.letters.filter((x) => !x.openedAt).length ?? 0,
        parcels: couple?.parcels.map((p) => p.kind) ?? [],
        flowers: Boolean(couple?.flowers && Date.now() - couple.flowers.at < FLOWER_DAYS * DAY),
      },
      film: { on: l.watchers.size > 0, lit: Boolean(l.film) && l.watchers.size > 0, who: [...l.watchers] },
      roof: [...l.roof],
    };
    if (me === null || !couple) return base;
    return {
      ...base,
      since: couple.since,
      question: entryView(couple, day, me),
      letters: couple.letters.map((x) => letterView(x, me)),
      days: couple.days.map((d) => ({ ...d, ...nextTurn(d, day) })).sort((a, b) => a.left - b.left),
      parcels: couple.parcels.map((p) => ({ id: p.id, kind: p.kind, mine: p.from === me, at: p.at, text: p.text })),
      stars: couple.stars.length,
    };
  }

  /** Kirim hanya ke yang tampilannya berubah. */
  function push(room) {
    const { sent } = live(room);
    for (const p of people(room)) {
      const v = view(room, p);
      const text = JSON.stringify({ ...v, now: 0 });
      if (sent.get(p.id) === text) continue;
      sent.set(p.id, text);
      io.to(p.id).emit('us', v);
    }
    for (const id of sent.keys()) if (!room.players.has(id)) sent.delete(id);
  }
  function changed(room) {
    save(room);
    push(room);
  }

  /** Kabar untuk pasangan: langsung kalau sedang di ruangan, atau disimpan sampai datang lagi. */
  function tell(room, i, text) {
    const here = membersHere(room, i);
    if (here.length) for (const p of here) io.to(p.id).emit('us_news', [text]);
    else {
      const news = coupleOf(room).news ??= [[], []];
      news[i] = [...news[i], text].slice(-MAX_NEWS);
    }
  }

  function setMates(room) {
    for (const p of people(room)) p.mate = mateIndex(room, p.who);
  }

  /* ---------- Ajakan yang butuh jawaban ---------- */

  const askView = (a) => ({ id: a.id, kind: a.kind, name: a.name, gesture: a.gesture ?? null, slot: a.slotName ?? null, from: a.from });
  function sendAsks(room, id) {
    io.to(id).emit('us_asks', live(room).asks.filter((a) => a.to.includes(id)).map(askView));
  }
  function dropAsk(room, ask, result = null) {
    const l = live(room);
    if (!l.asks.includes(ask)) return;
    clearTimeout(ask.handle);
    l.asks = l.asks.filter((a) => a !== ask);
    for (const id of ask.to) sendAsks(room, id);
    if (room.players.has(ask.from)) io.to(ask.from).emit('us_asked', { kind: ask.kind, result, name: ask.toName, gesture: ask.gesture ?? null });
  }
  function ask(room, player, to, extra) {
    const l = live(room);
    for (const old of l.asks.filter((a) => a.from === player.id)) dropAsk(room, old, 'replaced');
    const item = { id: l.nextAsk++, from: player.id, name: player.name, to: to.map((p) => p.id), toName: to[0].name, ...extra };
    item.handle = setTimeout(() => dropAsk(room, item, 'expired'), ASK_MS);
    l.asks.push(item);
    for (const p of to) sendAsks(room, p.id);
  }

  /* ---------- Gestur ---------- */

  const touchOf = (room, id) => live(room).touches.find((t) => t.a === id || t.b === id) ?? null;
  function endTouch(room, touch) {
    const l = live(room);
    if (!l.touches.includes(touch)) return false;
    l.touches = l.touches.filter((t) => t !== touch);
    for (const id of [touch.a, touch.b]) {
      const p = room.players.get(id);
      if (p) p.touch = null;
    }
    return true;
  }
  const onSofa = (p) => p.seat === 'sofa1' || p.seat === 'sofa2';
  /** Alasan gesturnya belum bisa, atau null. */
  function touchBlock(kind, a, b) {
    for (const p of [a, b]) {
      const you = p === a ? 'Kamu' : p.name;
      if (p.channel === 'meeting') return `${you} sedang di Meeting.`;
      if (kind === 'lean') {
        if (!onSofa(p)) return 'Duduk dulu bersebelahan di sofa.';
      } else if (p.item) return p === a ? 'Taruh dulu barang di tanganmu.' : `Tangan ${p.name} sedang penuh.`;
    }
    return kind !== 'lean' && a.seat ? 'Berdiri dulu ya.' : null;
  }
  function startTouch(room, kind, a, b) {
    for (const p of [a, b]) {
      const old = touchOf(room, p.id);
      if (old) endTouch(room, old);
    }
    if (kind !== 'lean') {
      const spot = besides(kind, a, b);
      if (!spot) return fail('no_room', 'Tempatnya terlalu sempit. Geser sedikit dulu.');
      Object.assign(a, spot.a, { dir: kind === 'hold' ? 'down' : spot.aLeft ? 'right' : 'left' });
      Object.assign(b, spot.b, { dir: kind === 'hold' ? 'down' : spot.aLeft ? 'left' : 'right' });
    }
    const touch = { kind, a: a.id, b: b.id, at: Date.now() };
    live(room).touches.push(touch);
    a.touch = { kind, with: b.id, lead: true };
    b.touch = { kind, with: a.id, lead: false };
    if (kind === 'dance' && !room.music) startTrack(room, SONG_FOR_DANCE, a.name);
    broadcast(room);
    return undefined;
  }

  /** Dipanggil sebelum posisi baru dipakai. false = abaikan gerakannya. */
  function mayMove(room, player) {
    const touch = player.touch && touchOf(room, player.id);
    if (!touch || touch.kind === 'hold') return true;
    if (Date.now() - touch.at < 800) return false; // sisa langkah saat menghampiri
    endTouch(room, touch);
    broadcast(room);
    return true;
  }
  /** Setelah `player` melangkah: yang digandeng ikut. Mengembalikan orang yang tertarik, atau null. */
  function drag(room, player) {
    if (player.touch?.kind !== 'hold') return null;
    const other = room.players.get(player.touch.with);
    if (!other || other.seat) return null;
    const next = leash(player, other);
    if (next.x === other.x && next.y === other.y) return null;
    return Object.assign(other, next, { dir: player.dir });
  }

  /* ---------- Kucing ---------- */

  const catData = (room) => (room.saved.cat ??= { name: null, meals: 0, mealAt: 0, wear: null, love: {} });
  function love(room, player, n) {
    const cat = catData(room);
    const mine = cat.love[player.who] ??= { n: 0, name: player.name };
    mine.n += n;
    mine.name = player.name;
    const all = Object.entries(cat.love);
    if (all.length > 30) {
      const least = all.filter(([who]) => who !== player.who).sort((a, b) => a[1].n - b[1].n)[0];
      delete cat.love[least[0]];
    }
  }
  function petted(room, player) {
    if (Date.now() - (player.lovedAt ?? 0) < 1500) return; // klik beruntun dihitung sekali
    player.lovedAt = Date.now();
    love(room, player, 1);
    changed(room);
  }
  /** Tempat yang paling dekat dengan orang kesayangannya, kalau orangnya ada. */
  function catWants(room, choices) {
    const top = Object.entries(room.saved.cat?.love ?? {}).sort((a, b) => b[1].n - a[1].n)[0];
    const fan = top?.[1].n >= LOVE_MIN && people(room).find((p) => p.who === top[0] && p.channel !== 'meeting');
    if (!fan) return null;
    const far = (i) => Math.hypot(CAT_SPOTS[i].x - fan.x, CAT_SPOTS[i].y - fan.y);
    return choices.reduce((a, b) => (far(b) < far(a) ? b : a));
  }

  /* ---------- Atap ---------- */

  function roofView(room, player) {
    const couple = coupleOf(room);
    return {
      who: [...live(room).roof], count: couple?.stars.length ?? 0,
      stars: couple && player.mate !== null ? couple.stars.map((s) => ({ id: s.id, text: s.text, date: s.date, mine: s.by === player.mate })) : null,
    };
  }
  function sendRoof(room) {
    for (const id of live(room).roof) {
      const p = room.players.get(id);
      if (p) io.to(id).emit('roof', roofView(room, p));
    }
  }
  function fallLater(room) {
    const l = live(room);
    if (l.fall || !l.roof.size) return;
    l.fall = setTimeout(() => {
      l.fall = null;
      const seed = randomInt(1_000_000); // bintang jatuhnya sama di kedua layar
      for (const id of l.roof) io.to(id).emit('roof_fall', seed);
      fallLater(room);
    }, 14_000 + randomInt(26_000));
  }
  function leaveRoof(room, id) {
    if (!live(room).roof.delete(id)) return false;
    sendRoof(room);
    return true;
  }

  /* ---------- Bioskop ---------- */

  function filmView(room) {
    const { film, watchers } = live(room);
    const pos = film && film.pos + (film.playing ? (Date.now() - film.at) / 1000 : 0);
    return { film: film && { v: film.v, playing: film.playing, pos, turn: film.turn }, who: [...watchers], recent: room.saved.films ?? [] };
  }
  function sendFilm(room, by = null, act = null) {
    for (const id of live(room).watchers) io.to(id).emit('film', filmView(room), by && { id: by.id, name: by.name, act });
  }
  function leaveFilm(room, id) {
    const l = live(room);
    if (!l.watchers.delete(id)) return false;
    if (!l.watchers.size && l.film?.playing) Object.assign(l.film, { pos: l.film.pos + (Date.now() - l.film.at) / 1000, at: Date.now(), playing: false });
    sendFilm(room);
    return true;
  }

  /* ---------- Dipanggil server.js ---------- */

  /** Rapikan yang bergantung pada orang yang baru saja pergi, duduk, atau pindah saluran. Tidak menyiarkan `state`. */
  function sync(room) {
    const l = live(room);
    setMates(room);
    for (const touch of [...l.touches]) {
      const [a, b] = [room.players.get(touch.a), room.players.get(touch.b)];
      const fits = a && b && a.channel !== 'meeting' && b.channel !== 'meeting'
        && (touch.kind === 'lean' ? onSofa(a) && onSofa(b) : !a.seat && !b.seat && !a.item && !b.item);
      if (!fits) endTouch(room, touch);
    }
    for (const a of [...l.asks]) {
      a.to = a.to.filter((id) => room.players.has(id));
      if (!room.players.has(a.from) || !a.to.length) dropAsk(room, a, 'left');
    }
    for (const id of [...l.roof]) if (!room.players.has(id)) leaveRoof(room, id);
    for (const id of [...l.watchers]) if (!room.players.has(id)) leaveFilm(room, id);
    push(room);
  }

  /** Data awal untuk yang baru masuk, termasuk kabar selama ia pergi. */
  function welcome(room, player) {
    const couple = coupleOf(room);
    const v = view(room, player);
    live(room).sent.set(player.id, JSON.stringify({ ...v, now: 0 }));
    const news = player.mate !== null ? couple.news?.[player.mate] ?? [] : [];
    if (news.length) {
      couple.news[player.mate] = [];
      save(room);
    }
    if (player.mate !== null && couple.people[player.mate].name !== player.name) {
      couple.people[player.mate].name = player.name; // nama panggilannya diganti
      save(room);
    }
    return { ...v, news };
  }

  function close(room) {
    if (!room.us) return;
    clearTimeout(room.us.fall);
    for (const a of room.us.asks) clearTimeout(a.handle);
  }

  function register(onPlayer) {
    /** Handler untuk anggota pasangan saja. */
    const onMate = (event, limit, handler) => onPlayer(event, limit, (data, player, room) => {
      const couple = coupleOf(room);
      if (!couple || player.mate === null) return fail('not_couple', 'Ini hanya untuk pasangan di ruangan ini.');
      return handler(data, player, room, couple, player.mate);
    });

    /* Pasangan */

    onPlayer('us_pair', [0.5, 4], (data, player, room) => {
      if (coupleOf(room)) return fail('taken', 'Ruangan ini sudah punya pasangan.');
      const other = typeof data.id === 'string' ? room.players.get(data.id) : null;
      if (!other || other === player) return fail('invalid', 'Orangnya sudah tidak ada di ruangan.');
      if (other.who === player.who) return fail('same_device', 'Kalian memakai browser yang sama. Buka dari HP atau laptop lain, atau dari jendela penyamaran.');
      const tz = Number.isInteger(data.tz) && Math.abs(data.tz) <= 14 * 60 ? data.tz : 420;
      ask(room, player, [other], { kind: 'pair', tz });
    });

    /** Perangkat baru milik salah satu dari pasangan; yang sudah terdaftar dan sedang di ruangan yang menyetujui. */
    onPlayer('us_device', [0.5, 4], (data, player, room) => {
      const couple = coupleOf(room);
      if (!couple || player.mate !== null || (data.slot !== 0 && data.slot !== 1)) return fail('invalid', 'Tidak ada yang perlu disambungkan.');
      const here = people(room).filter((p) => p.mate !== null);
      if (!here.length) return fail('nobody', 'Salah satu perangkat kalian yang sudah tersambung harus ada di ruangan untuk menyetujui.');
      ask(room, player, here, { kind: 'device', slot: data.slot, slotName: couple.people[data.slot].name });
    });

    onPlayer('us_answer', [3, 8], (data, player, room) => {
      const item = live(room).asks.find((a) => a.id === data.id && a.to.includes(player.id));
      if (!item) return fail('gone', 'Ajakannya sudah tidak berlaku.');
      const from = room.players.get(item.from);
      if (data.accept !== true) return dropAsk(room, item, 'declined');
      if (item.kind === 'touch') {
        const reason = touchBlock(item.gesture, player, from);
        if (reason) return fail('blocked', reason);
        if (from.seat && item.gesture !== 'lean') return fail('blocked', `${from.name} sedang duduk.`);
        if (item.gesture !== 'lean' && Math.hypot(player.x - from.x, player.y - from.y) > TOUCH_RANGE) return fail('too_far', 'Dekati orangnya dulu.');
        const problem = startTouch(room, item.gesture, from, player);
        if (!problem) dropAsk(room, item, 'accepted');
        return problem;
      }
      if (item.kind === 'pair') {
        if (coupleOf(room)) return dropAsk(room, item, 'taken');
        const person = (p) => ({ name: p.name, keys: [p.who] });
        room.saved.couple = {
          people: [person(from), person(player)], since: Date.now(), tz: item.tz, seed: 1 + randomInt(2_000_000_000), next: 1,
          answers: {}, letters: [], days: [], stars: [], parcels: [], flowers: null, news: [[], []],
        };
      } else {
        const { keys } = coupleOf(room).people[item.slot];
        coupleOf(room).people[item.slot].keys = [...keys.filter((k) => k !== from.who), from.who].slice(-MAX_KEYS);
      }
      dropAsk(room, item, 'accepted');
      save(room);
      broadcast(room); // `mate` semua orang ikut berubah
      return undefined;
    });

    onPlayer('us_end', [0.5, 3], (data, player, room) => {
      if (!coupleOf(room) || data.sure !== true) return fail('invalid', 'Tidak ada yang diakhiri.');
      if (player.mate === null && !player.host) return fail('not_couple', 'Hanya pasangan itu atau host yang bisa mengakhiri.');
      delete room.saved.couple;
      save(room);
      broadcast(room);
      sendRoof(room);
      return undefined;
    });

    /* Gestur */

    onPlayer('touch', [2, 6], (data, player, room) => {
      const other = typeof data.id === 'string' ? room.players.get(data.id) : null;
      if (!has(GESTURES, data.gesture) || !other || other === player) return fail('invalid', 'Orangnya sudah tidak ada di ruangan.');
      const reason = touchBlock(data.gesture, player, other);
      if (reason) return fail('blocked', reason);
      const mates = player.mate !== null && other.mate === 1 - player.mate;
      const mutual = live(room).asks.find((a) => a.kind === 'touch' && a.gesture === data.gesture && a.from === other.id && a.to.includes(player.id));
      const near = Math.hypot(player.x - other.x, player.y - other.y) <= TOUCH_RANGE && !other.seat;
      if (data.gesture === 'lean' ? mates || mutual : mutual && near) { // saling mengajak = setuju
        if (mutual) dropAsk(room, mutual, 'accepted');
        return startTouch(room, data.gesture, player, other);
      }
      ask(room, player, [other], { kind: 'touch', gesture: data.gesture });
      return { ok: true, asked: other.name };
    });
    onPlayer('touch_end', [3, 8], (_data, player, room) => {
      const touch = touchOf(room, player.id);
      if (touch && endTouch(room, touch)) broadcast(room);
    });

    /* Pertanyaan malam ini */

    onMate('us_reply', [1, 5], (data, player, room, couple, me) => {
      const now = today(couple);
      const old = Number.isInteger(data.day) && has(couple.answers, String(data.day)) ? couple.answers[data.day] : null;
      if (data.day !== now && !old) return fail('gone', 'Pertanyaan itu sudah lewat.');
      const text = cleanLong(data.text, US.answer);
      if (!text) return fail('invalid', 'Jawabannya masih kosong.');
      const entry = old ?? { q: questionFor(couple, now), a: [null, null] };
      if (entry.a[0] && entry.a[1]) return fail('done', 'Kalian berdua sudah menjawab, jadi tidak bisa diubah lagi.');
      const first = !entry.a[me];
      entry.a[me] = text;
      couple.answers[data.day] = entry;
      if (first) tell(room, 1 - me, entry.a[1 - me] ? `${player.name} sudah menjawab juga. Jawaban kalian terbuka!` : `${player.name} sudah menjawab pertanyaan malam ini. Giliranmu.`);
      changed(room);
      return undefined;
    });
    onMate('us_diary', [2, 8], (data, _player, _room, couple, me) => {
      const before = Number.isInteger(data.before) ? data.before : Infinity;
      const list = Object.keys(couple.answers).map(Number).filter((d) => d < before).sort((a, b) => b - a);
      return { ok: true, list: list.slice(0, DIARY_PAGE).map((d) => entryView(couple, d, me)), more: list.length > DIARY_PAGE };
    });

    /* Surat bersegel */

    onMate('letter_write', [0.3, 4], (data, player, room, couple, me) => {
      const text = cleanLong(data.text, US.letter);
      if (!text) return fail('invalid', 'Suratnya masih kosong.');
      const now = Date.now();
      if (!Number.isFinite(data.opensAt) || data.opensAt > now + US.letterYears * 366 * DAY) return fail('invalid', 'Pilih tanggal bukanya dulu.');
      if (couple.letters.length >= US.letters) return fail('full', 'Rak suratnya penuh. Hapus beberapa surat lama dulu.');
      const opensAt = Math.max(now, Math.round(data.opensAt));
      couple.letters.push({ id: couple.next++, from: me, title: cleanLong(data.title, US.letterTitle).replace(/\n/g, ' '), text, at: now, opensAt });
      tell(room, 1 - me, opensAt <= now ? `Ada surat dari ${player.name} di rak surat.` : `${player.name} menaruh surat bersegel di rak surat.`);
      changed(room);
      return undefined;
    });
    onMate('letter_read', [2, 8], (data, player, room, couple, me) => {
      const letter = couple.letters.find((l) => l.id === data.id);
      if (!letter) return fail('gone', 'Suratnya sudah tidak ada.');
      if (letter.from !== me) {
        if (letter.opensAt > Date.now()) return fail('sealed', 'Segelnya belum bisa dibuka.');
        if (!letter.openedAt) {
          letter.openedAt = Date.now();
          tell(room, letter.from, `${player.name} membuka suratmu${letter.title ? ` "${letter.title}"` : ''}.`);
          changed(room);
        }
      }
      return { ok: true, letter: { ...letterView(letter, me), text: letter.text } };
    });
    onMate('letter_delete', [1, 5], (data, _player, room, couple, me) => {
      const letter = couple.letters.find((l) => l.id === data.id);
      if (!letter) return undefined;
      if (letter.from !== me && !letter.openedAt) return fail('sealed', 'Baca dulu suratnya sebelum dihapus.');
      couple.letters = couple.letters.filter((l) => l !== letter);
      changed(room);
      return undefined;
    });

    /* Hari spesial */

    onMate('day_add', [1, 5], (data, _player, room, couple) => {
      const name = cleanText(data.name, US.dayName, room.explicit); // tampil di spanduk untuk semua orang
      if (!name) return fail('invalid', 'Beri nama harinya dulu.');
      const { y, m, d } = data;
      if (!realDate(y ?? 2000, m, d)) return fail('invalid', 'Tanggalnya belum benar.');
      if (y && dayNumber(y, m, d) > today(couple)) return fail('invalid', 'Isi tanggal kejadiannya, bukan tanggal perayaan berikutnya.');
      if (couple.days.length >= US.days) return fail('full', `Maksimal ${US.days} hari spesial.`);
      couple.days.push({ id: couple.next++, name, y: y || null, m, d });
      changed(room);
      return undefined;
    });
    onMate('day_delete', [1, 5], (data, _player, room, couple) => {
      couple.days = couple.days.filter((x) => x.id !== data.id);
      changed(room);
    });

    /* Titip sesuatu */

    onMate('parcel_leave', [0.5, 4], (data, player, room, couple, me) => {
      if (!has(PARCELS, data.kind)) return fail('invalid', 'Titipan itu tidak ada.');
      if (couple.parcels.filter((p) => p.from === me).length >= US.parcels) return fail('full', 'Titipanmu sudah banyak. Tunggu diambil dulu ya.');
      couple.parcels.push({ id: couple.next++, from: me, kind: data.kind, text: cleanLong(data.text, US.parcelNote), at: Date.now() });
      tell(room, 1 - me, `${player.name} menitipkan ${PARCELS[data.kind].got} untukmu.`);
      changed(room);
      return undefined;
    });
    onMate('parcel_take', [2, 6], (data, player, room, couple, me) => {
      const parcel = couple.parcels.find((p) => p.id === data.id);
      if (!parcel || parcel.from === me) return fail('gone', 'Titipan itu sudah tidak ada.');
      couple.parcels = couple.parcels.filter((p) => p !== parcel);
      if (parcel.kind === 'flower') couple.flowers = { at: Date.now() };
      tell(room, parcel.from, `${player.name} menerima ${PARCELS[parcel.kind].got} darimu.`);
      io.to(room.code).emit('parcel', { id: player.id, kind: parcel.kind });
      const free = parcel.kind === 'coffee' && !player.item && player.channel !== 'meeting' && !player.touch;
      if (free) player.item = 'coffee';
      changed(room);
      if (free) broadcast(room);
      return undefined;
    });
    onMate('parcel_back', [1, 5], (data, _player, room, couple, me) => {
      couple.parcels = couple.parcels.filter((p) => p.id !== data.id || p.from !== me);
      changed(room);
    });

    /* Kenangan jadi bintang */

    onPlayer('roof_open', [2, 6], (_data, player, room) => {
      if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
      const l = live(room);
      l.roof.add(player.id);
      sendRoof(room);
      fallLater(room);
      push(room);
      return { ok: true, roof: roofView(room, player) };
    });
    onPlayer('roof_close', [2, 10], (_data, player, room) => {
      if (leaveRoof(room, player.id)) push(room);
    });
    onMate('star_add', [0.5, 5], (data, player, room, couple, me) => {
      const text = cleanLong(data.text, US.memory).replace(/\n/g, ' ');
      if (!text) return fail('invalid', 'Kenangannya masih kosong.');
      if (couple.stars.length >= MAX_STARS) return fail('full', 'Langit kalian sudah penuh bintang.');
      const d = data.date;
      if (d != null && !(realDate(d.y, d.m, d.d) && dayNumber(d.y, d.m, d.d) <= today(couple))) return fail('invalid', 'Tanggalnya belum benar.');
      couple.stars.push({ id: couple.next++, by: me, text, date: d ? { y: d.y, m: d.m, d: d.d } : null });
      tell(room, 1 - me, `${player.name} menambahkan satu bintang di langit kalian.`);
      changed(room);
      sendRoof(room);
      return undefined;
    });
    onMate('star_delete', [1, 5], (data, _player, room, couple) => {
      couple.stars = couple.stars.filter((s) => s.id !== data.id);
      changed(room);
      sendRoof(room);
    });

    /* Kucing */

    onPlayer('cat_feed', [1, 4], (_data, player, room) => {
      if (player.seat || Math.hypot(player.x - BOWL_SPOT.x, player.y - BOWL_SPOT.y) > ITEM_RANGE) return fail('too_far', 'Dekati mangkuknya dulu.');
      const cat = catData(room);
      const name = cat.name ?? 'Kucingnya';
      const wait = mealMs - (Date.now() - cat.mealAt);
      if (wait > 0) return fail('full', `${name} masih kenyang. Coba lagi ${wait > 90 * 60_000 ? `${Math.round(wait / HOUR)} jam` : `${Math.ceil(wait / 60_000)} menit`} lagi.`);
      const before = catLevel(cat.meals);
      cat.meals += 1;
      cat.mealAt = Date.now();
      love(room, player, 5);
      const level = catLevel(cat.meals);
      io.to(room.code).emit('cat_fed', { id: player.id, name: player.name, grew: level > before ? CAT_LEVELS[level].label : null });
      moveCat(room, CAT_SPOTS.indexOf(BOWL));
      changed(room);
      return undefined;
    });
    onPlayer('cat_name', [0.5, 4], (data, player, room) => {
      const name = cleanText(data.name, US.catName, room.explicit);
      if (!name) return fail('invalid', 'Namanya masih kosong.');
      if (catData(room).name === name) return undefined;
      catData(room).name = name;
      io.to(room.code).emit('cat_named', { by: player.name, name });
      changed(room);
      return undefined;
    });
    onPlayer('cat_wear', [2, 6], (data, _player, room) => {
      const wear = data.wear ?? null;
      const cat = catData(room);
      if (wear !== null && (!has(WEARS, wear) || WEARS[wear].level > catLevel(cat.meals))) return fail('locked', 'Aksesori itu belum terbuka.');
      cat.wear = wear;
      changed(room);
      return undefined;
    });

    /* Bioskop sofa */

    onPlayer('film_open', [2, 6], (_data, player, room) => {
      if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
      live(room).watchers.add(player.id);
      sendFilm(room, player, 'join');
      push(room);
      return { ok: true, ...filmView(room) };
    });
    onPlayer('film_close', [2, 10], (_data, player, room) => {
      if (leaveFilm(room, player.id)) push(room);
    });
    const onFilm = (event, limit, handler) => onPlayer(event, limit, (data, player, room) => (
      live(room).watchers.has(player.id) ? handler(data, player, room, live(room)) : fail('not_watching', 'Buka bioskopnya dulu.')));
    onFilm('film_load', [0.5, 4], (data, player, room, l) => {
      const v = videoId(data.v);
      if (!v) return fail('invalid', 'Tautannya bukan video YouTube.');
      l.film = { v, playing: true, pos: 0, at: Date.now(), turn: (l.film?.turn ?? 0) + 1 };
      const films = room.saved.films ?? [];
      const known = films.find((f) => f.v === v) ?? { v, title: '' };
      room.saved.films = [known, ...films.filter((f) => f !== known)].slice(0, MAX_FILMS);
      sendFilm(room, player, 'load');
      changed(room);
      return undefined;
    });
    onFilm('film_set', [4, 12], (data, player, room, l) => {
      if (!l.film || data.v !== l.film.v) return fail('gone', 'Videonya sudah diganti.');
      if (!Number.isFinite(data.pos) || data.pos < 0 || data.pos > 86_400) return fail('invalid', 'Posisinya tidak dikenal.');
      const act = data.playing === l.film.playing ? 'seek' : data.playing === true ? 'play' : 'pause';
      Object.assign(l.film, { playing: data.playing === true, pos: data.pos, at: Date.now(), turn: l.film.turn + 1 });
      sendFilm(room, player, act);
      return undefined;
    });
    onFilm('film_title', [1, 5], (data, _player, room) => {
      const film = room.saved.films?.find((f) => f.v === data.v);
      const title = cleanText(data.title, 80, room.explicit);
      if (!film || film.title || !title) return;
      film.title = title;
      save(room);
      sendFilm(room);
    });
  }

  return { sync, welcome, register, close, mayMove, drag, petted, catWants, tick: push };
}
