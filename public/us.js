// "Kita berdua": pasangan, gestur, pertanyaan malam ini, surat, titipan, hari spesial, dan kucing.
import { BOWL_SPOT } from './world.js';
import { drawAvatar, drawRoomCat, setCatName } from './scene.js';
import { drawParcel } from './scene-us.js';
import { iconSvg } from './icons.js';
import { CAT_LEVELS, GESTURES, PARCELS, TOUCH_RANGE, WEARS } from './us-data.js';
import { createRoof, dateText } from './roof.js';
import { createFilm } from './film.js';

const TITLES = { calendar: 'Kalender', home: 'Kita berdua', question: 'Pertanyaan malam ini', letters: 'Surat', paper: 'Surat', days: 'Hari spesial', parcels: 'Titip sesuatu', cat: 'Kucing' };
const PARENT = { paper: 'letters' };
const DAY_NAMES = ['Hari jadian', 'Ulang tahun', 'Pertama ketemu'];
const EMPTY = {
  me: null, names: null, days: [], party: [], roof: [], cat: { name: null, level: 0, meals: 0, wear: null, hungry: false, full: false, bowl: false, love: [], fan: null },
  desk: { letters: 0, parcels: [], flowers: false }, film: { on: false, lit: false, who: [] },
};
const timeText = (ms) => new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const dayText = (ms) => new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const inDays = (n) => (n === 0 ? 'hari ini' : n === 1 ? 'besok' : `${n} hari lagi`);
const dateKey = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function holidayIcon(desc = '', type = '') {
  const d = desc.toLowerCase();
  if (d.includes('imlek')) return '🏮';
  if (d.includes('nyepi')) return '🕉️';
  if (d.includes('idul fitri')) return '🕌';
  if (d.includes('idul adha')) return '🐐';
  if (d.includes('isra')) return '🌙';
  if (d.includes('maulid')) return '🕌';
  if (d.includes('tahun baru islam') || d.includes('hijriyah')) return '☪️';
  if (d.includes('tahun baru')) return '🎆';
  if (d.includes('wafat') || d.includes('jumat agung')) return '✝️';
  if (d.includes('paskah') || d.includes('kebangkitan')) return '🐣';
  if (d.includes('kenaikan')) return '🕊️';
  if (d.includes('natal')) return '🎄';
  if (d.includes('waisak')) return '🪷';
  if (d.includes('buruh')) return '🛠️';
  if (d.includes('pancasila')) return '🦅';
  if (d.includes('kemerdekaan')) return '🇮🇩';
  return type === 'cuti_bersama' ? '🏖️' : '🎉';
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { icon, ...rest } = props;
  Object.assign(node, rest);
  if (icon) node.innerHTML = iconSvg(icon);
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

/** `app` = pintu ke app.js: { $, socket, send, toast, openDialog, confirmTwice, players, me, others, goTo, stand, updateDock, scene, sound, touch, hush, voiceButtons } */
export function createUs(app) {
  const { $, socket, send, toast, openDialog, confirmTwice, players, me, others } = app;
  let us = EMPTY;
  let page = 'home';
  let asks = [];
  let news = []; // kabar selama pergi, tampil di halaman depan
  let dirtyDay = null; // hari yang jawabannya sedang ditulis
  let diary = { list: [], more: false };
  let parcelKind = 'coffee';
  let when = 'now';

  const isOpen = () => $('usDialog').open;
  const paired = () => us.me !== null;
  const mateName = () => (paired() ? us.names[1 - us.me] : 'pasanganmu');
  const mate = () => (paired() ? others().find((p) => p.mate === 1 - us.me) ?? null : null);
  const catName = () => us.cat.name ?? 'Kucing';

  const roof = createRoof({
    $, socket, send, openDialog, confirmTwice, drawAvatar, sound: app.sound, lookOf: (id) => players.get(id), onToggle: () => app.updateDock(),
  });
  const film = createFilm({
    $, socket, send, openDialog, iconSvg, nameOf: (id) => players.get(id)?.name, myId: () => me()?.id, hush: app.hush, onToggle: () => app.updateDock(),
  });

  /* ---------- Hal yang menunggu kita ---------- */

  const readyLetters = () => (us.letters ?? []).filter((l) => !l.mine && l.ready && !l.openedAt);
  const myParcels = () => (us.parcels ?? []).filter((p) => !p.mine);
  const unanswered = () => paired() && !us.question.mine;

  function renderBadge() {
    const n = readyLetters().length + myParcels().length + (unanswered() ? 1 : 0);
    $('usBadge').textContent = n || '';
    $('usBtn').setAttribute('aria-label', n ? `Kita berdua, ${n} menunggu` : 'Kita berdua');
  }

  /* ---------- Halaman ---------- */

  function go(next) {
    page = next;
    for (const s of $('usPages').children) s.hidden = s.dataset.page !== page;
    $('usTitle').textContent = page === 'cat' ? catName() : TITLES[page];
    $('usBack').hidden = page === 'home' || page === 'calendar';
    $('tabCalendar')?.setAttribute('aria-pressed', String(page === 'calendar'));
    $('tabUs')?.setAttribute('aria-pressed', String(page !== 'calendar'));
    $('usStatus').hidden = true;
    $('usPages').scrollTop = 0;
    if (page === 'question') {
      dirtyDay = null;
      loadDiary();
    }
    if (page === 'letters') setWhen('now');
    render();
  }
  function open(next = 'home') {
    if (!paired() && ['question', 'letters', 'days', 'parcels'].includes(next)) {
      openDialog('usDialog');
      go('home');
      if (us.names) tell(`Ini hanya untuk ${us.names.join(' dan ')}.`);
      else tell(others().length ? 'Pilih pasanganmu dulu.' : 'Undang pasanganmu ke ruangan ini dulu.');
      return;
    }
    openDialog('usDialog');
    go(next);
  }
  /** Mundur satu halaman; false kalau sudah di halaman depan. */
  function back() {
    if (!isOpen() || page === 'home') return false;
    go(PARENT[page] ?? 'home');
    return true;
  }
  let statusTimer;
  function tell(text, ms = 4000) {
    $('usStatus').textContent = text;
    $('usStatus').hidden = false;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { $('usStatus').hidden = true; }, ms);
  }
  const busy = (id) => Boolean($(id).querySelector('.sure')); // jangan ganggu yang sedang konfirmasi

  function render() {
    renderBadge();
    if (isOpen()) ({ calendar: renderRealCalendar, home: renderHome, question: renderQuestion, letters: renderLetters, days: renderDays, parcels: renderParcels, cat: renderCat })[page]?.();
  }

  /* ---------- Halaman depan ---------- */

  function renderPair() {
    if (busy('usPair')) return;
    const box = [];
    if (news.length) box.push(el('div', { className: 'us-both' }, el('p', {}, el('small', {}, 'Selama kamu pergi'), news.join('\n'))));
    if (paired()) {
      const days = Math.floor((Date.now() - us.since) / 864e5);
      box.push(el('p', {}, el('b', {}, us.names.join(' & ')), el('small', {}, days ? `${days} hari berdua di ruangan ini` : 'Mulai hari ini berdua di ruangan ini')));
    } else if (us.names) {
      box.push(el('p', {}, el('b', {}, us.names.join(' & ')), el('small', {}, 'Pasangan di ruangan ini. Surat, jawaban, dan kenangan mereka hanya terlihat oleh mereka.')));
      box.push(el('p', { className: 'hint' }, 'Ini kamu, dari perangkat lain? Sambungkan, lalu disetujui dari perangkat yang sudah tersambung.'));
      box.push(el('div', { className: 'us-row' }, ...us.names.map((name, slot) => el('button', {
        className: 'soft', onclick: () => send('us_device', { slot }, (ok) => ok && tell('Menunggu persetujuan di perangkat yang sudah tersambung…', 9000)),
      }, `Aku ${name}`))));
    } else {
      box.push(el('p', {}, el('b', {}, 'Siapa pasanganmu?'), el('small', {}, 'Setelah kalian berdua setuju, terbuka surat bersegel, pertanyaan tiap malam, titipan, hari spesial, dan langit penuh kenangan. Isinya hanya terlihat oleh kalian berdua.')));
      const list = others();
      box.push(list.length
        ? el('div', { className: 'us-row' }, ...list.map((p) => el('button', { className: 'primary', onclick: () => askPair(p) }, p.name)))
        : el('p', { className: 'hint' }, 'Belum ada orang lain di ruangan. Undang pasanganmu, lalu buka halaman ini lagi.'));
    }
    $('usPair').replaceChildren(...box);
  }
  const askPair = (p) => send('us_pair', { id: p.id, tz: -new Date().getTimezoneOffset() }, (ok) => ok && toast(`Menunggu jawaban ${p.name}…`, 5000));

  function cards() {
    const list = [];
    if (paired()) {
      const q = us.question;
      const [ready, sealed] = [readyLetters().length, us.letters.filter((l) => !l.openedAt).length];
      const next = us.days[0];
      list.push(['question', 'chat', 'Pertanyaan malam ini', q.theirs ? 'Jawaban kalian sudah terbuka' : q.mine ? `Menunggu jawaban ${mateName()}` : q.waiting ? `${mateName()} sudah menjawab` : 'Belum dijawab', !q.mine]);
      list.push(['letters', 'mail', 'Surat', ready ? `${ready} surat bisa dibuka` : sealed ? `${sealed} masih bersegel` : 'Tulis untuk dibuka nanti', ready]);
      list.push(['parcels', 'gift', 'Titip sesuatu', myParcels().length ? `Ada titipan dari ${mateName()}` : 'Kopi, bunga, atau pelukan', myParcels().length]);
      list.push(['days', 'calendar', 'Hari spesial', next ? `${next.name}, ${inDays(next.left)}` : 'Tambah tanggal kalian', next?.left === 0]);
    }
    list.push([roof.open, 'star', 'Lihat bintang', paired() ? (us.stars ? `${us.stars} kenangan di langit kalian` : 'Tulis kenangan pertama') : 'Berbaring di atap']);
    list.push([film.open, 'film', 'Bioskop sofa', us.film.on ? `${us.film.who.map((id) => players.get(id)?.name).filter(Boolean).join(', ')} sedang menonton` : 'Nonton YouTube bareng', us.film.on]);
    list.push(['cat', 'paw', catName(), us.cat.hungry ? 'Lapar' : CAT_LEVELS[us.cat.level].label, us.cat.hungry]);
    return list;
  }
  function renderHome() {
    renderPair();
    const at = [...$('usCards').children].indexOf(document.activeElement);
    $('usCards').replaceChildren(...cards().map(([where, icon, name, status, fresh]) => el('button', {
      className: fresh ? 'new' : '', onclick: () => {
        if (typeof where === 'string') return go(where);
        $('usDialog').close();
        return where();
      },
    }, el('i', { icon }), el('b', {}, name), el('small', {}, status))));
    $('usCards').children[at]?.focus();
    const list = others().filter((p) => p.channel !== 'meeting');
    const target = mate() ?? (list.length === 1 ? list[0] : null);
    $('usTouch').hidden = !target;
    if (target) $('usTouch').replaceChildren(...gestures(target).map(([label, run]) => el('button', { className: 'soft', onclick: () => { $('usDialog').close(); run(); } }, label)));
    $('usEnd').hidden = !(paired() || (us.names && app.isHost()));
  }

  /* ---------- Gestur ---------- */

  const onSofa = (p) => p?.seat === 'sofa1' || p?.seat === 'sofa2';
  /** Pilihan untuk satu orang: [label, tindakan]. */
  function gestures(p) {
    const kinds = onSofa(me()) && onSofa(p) ? ['lean', 'hold', 'hug', 'dance'] : ['hold', 'hug', 'dance'];
    return kinds.filter((k) => !(me()?.touch?.kind === k && me().touch.with === p.id)).map((k) => [GESTURES[k].label, () => invite(p, k)]);
  }
  function invite(p, gesture) {
    if (gesture !== 'lean' && me()?.seat && !app.stand()) return;
    send('touch', { id: p.id, gesture }, (ok, res) => ok && res.asked && toast(`Menunggu ${res.asked}…`, 4000));
  }
  function touchMenu(p) {
    const menu = $('touchMenu');
    const buttons = gestures(p).map(([label, run]) => [label, 'pair', run]);
    if (!us.names) buttons.push(['Jadikan pasangan', 'heart', () => askPair(p)]);
    menu.replaceChildren(el('p', {}, `Dengan ${p.name}`), ...buttons.map(([label, icon, run]) => {
      const b = el('button', { icon, onclick: () => { menu.hidden = true; run(); } });
      b.append(label);
      return b;
    }));
    menu.hidden = false;
    if (app.device() === 'pad') menu.querySelector('button').focus();
  }
  document.addEventListener('pointerdown', (e) => {
    if (!$('touchMenu').contains(e.target)) $('touchMenu').hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('touchMenu').hidden = true;
  });

  /* ---------- Ajakan ---------- */

  function renderAsk() {
    const [ask] = asks;
    $('ask').hidden = !ask;
    if (!ask) return;
    $('askText').textContent = ask.kind === 'pair'
      ? `${ask.name} ingin menjadikanmu pasangannya di ruangan ini. Surat, jawaban, dan kenangan kalian hanya terlihat oleh kalian berdua.`
      : ask.kind === 'device'
        ? `Perangkat baru dengan nama ${ask.name} minta disambungkan sebagai ${ask.slot}. Setujui hanya kalau itu benar ${ask.slot}.`
        : `${ask.name} mengajakmu ${GESTURES[ask.gesture].say}.`;
    $('askYes').textContent = ask.kind === 'pair' ? 'Terima' : ask.kind === 'device' ? 'Setujui' : 'Mau';
  }
  function answer(ask, accept) {
    asks = asks.filter((a) => a !== ask);
    renderAsk();
    app.updateDock();
    if (!accept || ask.kind !== 'touch' || ask.gesture === 'lean') return send('us_answer', { id: ask.id, accept });
    return approach(ask, 0);
  }
  /** Hampiri dulu yang mengajak, lalu mulai. Kalau ia keburu bergeser, disusul lagi. */
  function approach(ask, tries) {
    const p = players.get(ask.from);
    if (!p || !me()) return;
    const run = () => socket.timeout(5000).emit('us_answer', { id: ask.id, accept: true }, (err, res) => {
      if (err || res.ok) return;
      if (res.error === 'too_far' && tries < 4) approach(ask, tries + 1);
      else {
        toast(res.message);
        socket.emit('us_answer', { id: ask.id, accept: false });
      }
    });
    if (!me().seat && Math.hypot(me().x - p.x, me().y - p.y) < TOUCH_RANGE - 30) run();
    else app.goTo({ x: p.x + (me().x >= p.x ? 40 : -40), y: p.y }, run);
  }
  $('askYes').addEventListener('click', () => asks[0] && answer(asks[0], true));
  $('askNo').addEventListener('click', () => asks[0] && answer(asks[0], false));
  socket.on('us_asks', (list) => {
    if (!me()) return;
    const added = list.some((a) => !asks.some((b) => b.id === a.id));
    asks = list;
    renderAsk();
    app.updateDock();
    if (added) {
      app.ping();
      if (document.querySelector('dialog[open]')) toast(`${$('askText').textContent} Tutup ini dulu untuk menjawab.`, 8000);
    }
  });
  socket.on('us_asked', ({ kind, result, name, gesture }) => {
    if (result === 'accepted') return kind === 'touch' ? toast(`${name} mau.`, 1200) : app.sound('good');
    const what = kind === 'touch' ? GESTURES[gesture].label.toLowerCase() : 'menjawab';
    if (result === 'declined') toast(kind === 'touch' ? `${name} belum mau ${what} sekarang.` : `${name} belum menyetujuinya.`);
    else if (result === 'expired') toast(`${name} tidak menjawab.`);
    return undefined;
  });

  /* ---------- Pertanyaan ---------- */

  function loadDiary(more = false) {
    if (!paired()) return;
    send('us_diary', more ? { before: diary.list.at(-1)?.day } : {}, (ok, res) => {
      if (!ok) return;
      diary = { list: more ? [...diary.list, ...res.list] : res.list, more: res.more };
      if (page === 'question') renderQuestion();
    });
  }
  const colorOf = (i) => players.get([...players.values()].find((p) => p.mate === i)?.id)?.color ?? (i === us.me ? '#ffc877' : '#ff9fae');
  const speech = (i, text) => {
    const p = el('p', {}, el('small', {}, i === us.me ? 'Kamu' : us.names[i]), text);
    p.style.setProperty('--c', colorOf(i));
    return p;
  };
  function answers(q) {
    if (q.theirs) return [speech(us.me, q.mine), speech(1 - us.me, q.theirs)];
    if (q.mine) return [speech(us.me, q.mine), el('small', { className: 'hint' }, `Terbuka setelah ${mateName()} menjawab.`)];
    return [el('small', { className: 'hint' }, q.waiting ? `${mateName()} sudah menjawab. Terbuka setelah kamu menjawab juga.` : 'Belum ada yang menjawab.')];
  }
  function renderQuestion() {
    const q = us.question;
    $('qDate').textContent = dateText(q.date);
    $('qText').textContent = q.q;
    $('qForm').hidden = Boolean(q.theirs);
    if (dirtyDay !== q.day) { // hari baru, atau halamannya baru dibuka
      dirtyDay = q.day;
      $('qAnswer').value = q.mine ?? '';
    }
    $('qForm').querySelector('button').textContent = q.mine ? 'Ubah jawaban' : 'Simpan jawaban';
    $('qBoth').replaceChildren(...answers(q));
    const past = diary.list.filter((d) => d.day !== q.day);
    $('qPastTitle').hidden = !past.length;
    $('qMore').hidden = !diary.more;
    if ($('qPast').querySelector('textarea')?.value) return; // sedang menjawab yang terlewat
    $('qPast').replaceChildren(...past.map((d) => el('li', {}, el('div', {}, el('small', {}, dateText(d.date)), el('b', {}, d.q)), d.mine ? null : lateButton(d), el('div', { className: 'us-both' }, ...answers(d)))));
  }
  /** Pertanyaan lama yang belum sempat dijawab masih bisa disusul. */
  function lateButton(d) {
    const b = el('button', { className: 'soft' }, 'Jawab');
    b.addEventListener('click', () => {
      const text = el('textarea', { rows: 2, maxLength: 500 });
      text.setAttribute('aria-label', d.q);
      const form = el('form', { className: 'us-both' }, text, el('button', { className: 'primary' }, 'Simpan'));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (text.value.trim()) send('us_reply', { day: d.day, text: text.value }, (ok) => { if (ok) { text.value = ''; loadDiary(); } });
      });
      b.replaceWith(form);
      text.focus();
    });
    return b;
  }
  $('qMore').addEventListener('click', () => loadDiary(true));
  $('qForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('qAnswer').value.trim();
    if (!text) return $('qAnswer').focus();
    return send('us_reply', { day: dirtyDay, text }, (ok) => {
      if (!ok) return;
      app.sound('light');
      tell(us.question.theirs ? 'Jawaban kalian terbuka!' : `Tersimpan. Terbuka setelah ${mateName()} menjawab.`);
    });
  });

  /* ---------- Surat ---------- */

  const WHEN = [
    ['now', 'Sekarang', () => 0],
    ['morning', 'Besok pagi', () => new Date(new Date().setHours(30, 0, 0, 0)).getTime()],
    ['week', 'Seminggu lagi', () => Date.now() + 7 * 864e5],
    ['day', '', () => new Date(new Date().setHours(24 * us.days.find((d) => d.left > 0).left, 0, 0, 0)).getTime()],
    ['date', 'Pilih tanggal', () => new Date($('letterDate').value).getTime()],
  ];
  function setWhen(next) {
    when = next;
    $('letterDate').hidden = when !== 'date';
    renderWhen();
  }
  function renderWhen() {
    const near = us.days?.find((d) => d.left > 0);
    if (when === 'day' && !near) when = 'now';
    const list = WHEN.filter(([key]) => key !== 'day' || near);
    if ($('letterWhen').children.length !== list.length || near?.name !== $('letterWhen').dataset.day) {
      $('letterWhen').dataset.day = near?.name ?? '';
      $('letterWhen').replaceChildren(...list.map(([key, label]) => {
        const b = el('button', { type: 'button', onclick: () => setWhen(key) }, key === 'day' ? near.name : label);
        b.dataset.key = key;
        return b;
      }));
    }
    for (const b of $('letterWhen').children) b.setAttribute('aria-pressed', b.dataset.key === when);
  }
  function renderLetters() {
    renderWhen();
    if (busy('letterList')) return;
    const list = [...us.letters].sort((a, b) => Boolean(a.openedAt) - Boolean(b.openedAt) || (a.openedAt ? b.openedAt - a.openedAt : a.opensAt - b.opensAt));
    $('letterList').replaceChildren(...(list.length ? list.map((l) => {
      const who = l.mine ? `Untuk ${mateName()}` : `Dari ${mateName()}`;
      const state = l.openedAt ? `dibuka ${dayText(l.openedAt)}` : l.ready ? (l.mine ? 'menunggu dibuka' : 'sudah boleh dibuka') : `bersegel sampai ${dayText(l.opensAt)} pukul ${timeText(l.opensAt)}`;
      const li = el('li', {}, el('div', {}, l.title || 'Tanpa judul', el('small', {}, `${who}, ${state}`)));
      li.insertAdjacentHTML('afterbegin', iconSvg(l.ready || l.mine ? 'mail' : 'lock'));
      if (l.mine || l.ready) li.append(el('button', { className: l.mine || l.openedAt ? 'soft' : 'primary', onclick: () => read(l.id) }, l.mine || l.openedAt ? 'Baca' : 'Buka segel'));
      return li;
    }) : [el('li', { className: 'empty' }, `Belum ada surat. Tulis yang pertama untuk ${mateName()}.`)]));
  }
  let paper = null;
  function read(id) {
    send('letter_read', { id }, (ok, res) => {
      if (!ok) return;
      const l = res.letter;
      paper = l;
      go('paper');
      $('paperTitle').textContent = l.title;
      $('paperText').textContent = l.text;
      $('paperFoot').textContent = `${l.mine ? us.names[us.me] : mateName()}, ${dayText(l.at)}`;
      if (!l.mine) app.sound('good');
    });
  }
  confirmTwice($('paperDelete'), 'Yakin? Suratnya hilang', () => paper && send('letter_delete', { id: paper.id }, (ok) => ok && page === 'paper' && go('letters')));
  $('letterForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('letterText').value.trim();
    if (!text) return $('letterText').focus();
    const opensAt = WHEN.find(([key]) => key === when)[2]();
    if (!Number.isFinite(opensAt)) {
      tell('Pilih tanggal dan jam bukanya dulu.');
      return $('letterDate').focus();
    }
    if (when === 'date' && opensAt < Date.now()) return tell('Tanggalnya sudah lewat. Pilih yang akan datang.');
    return send('letter_write', { title: $('letterTitle').value, text, opensAt }, (ok) => {
      if (!ok) return;
      $('letterTitle').value = $('letterText').value = $('letterDate').value = '';
      setWhen('now');
      $('usPages').scrollTop = 0;
      app.sound('light');
      tell(`Suratnya sudah di rak, untuk ${mateName()}.`);
    });
  });

  /* ---------- Hari spesial & kalender sungguhan ---------- */

  let holidays = [];
  let todayHoliday = null;
  const holidayMap = new Map();
  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth();

  function renderRealCalendar() {
    const grid = $('calGrid');
    if (!grid) return;
    const first = new Date(calYear, calMonth, 1);
    const total = new Date(calYear, calMonth + 1, 0).getDate();
    const startDay = first.getDay();
    $('calTitle').textContent = first.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const now = new Date();
    const todayIso = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const specialSet = new Set((us.days ?? []).map((d) => `${d.m}-${d.d}`));

    const cells = [];
    for (let i = 0; i < startDay; i++) cells.push(el('span', { className: 'cal-cell blank' }));
    const monthHolidays = [];
    for (let day = 1; day <= total; day++) {
      const iso = dateKey(calYear, calMonth + 1, day);
      const hol = holidayMap.get(iso);
      if (hol) monthHolidays.push({ day, ...hol });
      const sun = (startDay + day - 1) % 7 === 0;
      const cls = ['cal-cell', sun && 'sun', hol && 'holiday', iso === todayIso && 'today', specialSet.has(`${calMonth + 1}-${day}`) && 'special'].filter(Boolean).join(' ');
      const btn = el('button', {
        type: 'button',
        className: cls,
        title: hol ? `${hol.description} (${hol.holiday_type === 'cuti_bersama' ? 'Cuti Bersama' : 'Libur Nasional'})` : iso,
        onclick: () => {
          $('dayDate').value = iso;
          if (hol) tell(`${day} ${first.toLocaleDateString('id-ID', { month: 'short' })}: ${hol.icon} ${hol.description}`);
        },
      }, el('span', {}, String(day)));
      if (hol) btn.append(el('span', { className: 'cal-ico', 'aria-hidden': 'true' }, hol.icon));
      cells.push(btn);
    }
    grid.replaceChildren(...cells);

    const list = $('calHolidays');
    if (monthHolidays.length) {
      list.replaceChildren(...monthHolidays.map((h) => el('li', {},
        el('span', { 'aria-hidden': 'true' }, h.icon),
        el('b', {}, `${h.day}:`),
        el('span', {}, h.description),
        el('span', { className: 'cal-tag' }, h.holiday_type === 'cuti_bersama' ? 'Cuti Bersama' : 'Libur Nasional'),
      )));
    } else {
      list.replaceChildren(el('li', {}, 'Tidak ada hari libur nasional di bulan ini.'));
    }
  }

  $('calPrev').addEventListener('click', () => {
    calMonth -= 1;
    if (calMonth < 0) { calMonth = 11; calYear -= 1; }
    renderRealCalendar();
  });
  $('calNext').addEventListener('click', () => {
    calMonth += 1;
    if (calMonth > 11) { calMonth = 0; calYear += 1; }
    renderRealCalendar();
  });
  $('calToday').addEventListener('click', () => {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
    renderRealCalendar();
  });

  fetch('/api/holidays').then((r) => r.json()).then((res) => {
    holidays = (res?.data ?? []).map((h) => ({ ...h, icon: holidayIcon(h.description, h.holiday_type) }));
    holidayMap.clear();
    for (const h of holidays) holidayMap.set(h.holiday_date, h);
    const now = new Date();
    todayHoliday = holidayMap.get(dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate())) ?? null;
    renderRealCalendar();
  }).catch(() => {});

  $('dayNames').append(...DAY_NAMES.map((name) => el('button', { type: 'button', onclick: () => { $('dayName').value = name; $('dayName').focus(); } }, name)));
  function renderDays() {
    renderRealCalendar();
    if (busy('dayList')) return;
    $('dayList').replaceChildren(...(us.days.length ? us.days.map((d) => {
      const remove = el('button', { className: 'soft' }, 'Hapus');
      remove.setAttribute('aria-label', `Hapus ${d.name}`);
      confirmTwice(remove, 'Yakin?', () => send('day_delete', { id: d.id }));
      const li = el('li', {}, el('div', {}, el('b', {}, d.name), el('small', {}, `${dateText(d)}${d.turns > 0 ? `, ${d.left ? 'berikutnya ' : ''}tahun ke-${d.turns}` : ''}`)), el('b', {}, d.left ? inDays(d.left) : 'Hari ini!'), remove);
      li.insertAdjacentHTML('afterbegin', iconSvg('calendar'));
      return li;
    }) : [el('li', { className: 'empty' }, 'Belum ada tanggal. Tambahkan hari jadian atau ulang tahun kalian.')]));
  }
  $('dayForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const [y, m, d] = $('dayDate').value.split('-').map(Number);
    if (!$('dayName').value.trim()) return $('dayName').focus();
    if (!d) {
      tell('Pilih tanggalnya dulu.');
      return $('dayDate').focus();
    }
    return send('day_add', { name: $('dayName').value, y: $('dayYear').checked ? y : null, m, d }, (ok) => {
      if (!ok) return;
      $('dayName').value = $('dayDate').value = '';
      tell('Tersimpan. Hitung mundurnya tampil di kalender ruangan.');
    });
  });

  /* ---------- Titipan ---------- */

  const kindButtons = Object.entries(PARCELS).map(([kind, { label }]) => {
    const canvas = el('canvas', { width: 120, height: 120 });
    const c = canvas.getContext('2d');
    c.setTransform(3.1, 0, 0, 3.1, 60, 108);
    drawParcel(c, kind, 0, 0, 0.4);
    const b = el('button', { type: 'button', onclick: () => { parcelKind = kind; renderParcels(); } }, canvas, label);
    b.dataset.kind = kind;
    return b;
  });
  $('parcelKinds').append(...kindButtons);
  function renderParcels() {
    for (const b of kindButtons) b.setAttribute('aria-pressed', b.dataset.kind === parcelKind);
    $('parcelTo').textContent = mate() ? `Titip untuk ${mateName()}` : `Titip untuk ${mateName()}, ditemukan saat datang nanti`;
    $('parcelList').replaceChildren(...us.parcels.map((p) => {
      const { label } = PARCELS[p.kind];
      const li = el('li', {}, el('div', {}, el('b', {}, label), el('small', {}, p.mine ? 'Belum diambil' : `Dari ${mateName()}, ${dayText(p.at)}`), p.text || null));
      li.insertAdjacentHTML('afterbegin', iconSvg(p.kind === 'coffee' ? 'coffee' : p.kind === 'hug' ? 'heart' : 'gift'));
      li.append(p.mine
        ? el('button', { className: 'soft', onclick: () => send('parcel_back', { id: p.id }) }, 'Ambil lagi')
        : el('button', { className: 'primary', onclick: () => send('parcel_take', { id: p.id }, (ok) => ok && !myParcels().length && $('usDialog').close()) }, p.kind === 'hug' ? 'Peluk' : 'Terima'));
      return li;
    }));
  }
  $('parcelForm').addEventListener('submit', (e) => {
    e.preventDefault();
    send('parcel_leave', { kind: parcelKind, text: $('parcelText').value }, (ok) => {
      if (!ok) return;
      $('parcelText').value = '';
      tell(`Sudah di meja, untuk ${mateName()}.`);
    });
  });
  socket.on('parcel', ({ id, kind }) => {
    const p = players.get(id);
    if (!p) return;
    const now = performance.now();
    p.emote = { type: kind === 'coffee' ? 'coffee' : 'heart', at: now, until: now + 3200 };
    app.scene.burst(p, kind === 'hug' ? 18 : 9);
    app.sound('light');
  });

  /* ---------- Kucing ---------- */

  function feed() {
    app.goTo(BOWL_SPOT, () => {
      me().dir = BOWL_SPOT.dir;
      send('cat_feed', {});
    });
  }
  $('catFeed').addEventListener('click', () => {
    $('usDialog').close();
    feed();
  });
  $('catWears').append(...[['', { label: 'Tanpa aksesori', level: 0 }], ...Object.entries(WEARS)].map(([wear, { label, level }]) => {
    const b = el('button', { type: 'button', onclick: () => send('cat_wear', { wear: wear || null }) }, label);
    b.dataset.wear = wear;
    b.dataset.level = level;
    if (wear) b.append(el('small', {}, CAT_LEVELS[level].label));
    return b;
  }));
  $('catForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('catName').value.trim();
    if (!name) return $('catName').focus();
    return send('cat_name', { name }, (ok) => ok && tell(`Namanya sekarang ${us.cat.name}.`));
  });
  let catShown = null;
  function renderCat() {
    const { cat } = us;
    const next = CAT_LEVELS[cat.level + 1];
    const from = CAT_LEVELS[cat.level].meals;
    $('usTitle').textContent = catName();
    $('catLevel').textContent = CAT_LEVELS[cat.level].label;
    $('catBar').firstElementChild.style.width = `${next ? ((cat.meals - from) / (next.meals - from)) * 100 : 100}%`;
    $('catInfo').textContent = `${next ? `${next.meals - cat.meals} kali makan lagi jadi ${next.label.toLowerCase()}.` : 'Sudah sebesar-besarnya.'} ${cat.full ? 'Sekarang masih kenyang.' : 'Sekarang mau makan.'}`;
    $('catFeed').disabled = cat.full;
    if (catShown !== cat.name) { // jangan menimpa nama yang sedang diketik
      catShown = cat.name;
      $('catName').value = cat.name ?? '';
    }
    for (const b of $('catWears').children) {
      b.disabled = Number(b.dataset.level) > cat.level;
      b.setAttribute('aria-pressed', (cat.wear ?? '') === b.dataset.wear);
    }
    $('catLoveTitle').hidden = !cat.love.length;
    $('catLove').replaceChildren(...cat.love.map((l) => el('li', {}, `${l.me ? 'Kamu' : l.name}, ${l.n} poin sayang`)));
  }
  function drawCat(now) {
    if (!isOpen() || page !== 'cat') return;
    const c = $('catView').getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 520, 300);
    c.setTransform(2.6, 0, 0, 2.6, 260, 262);
    drawRoomCat(c, us.cat, now / 1000);
  }
  socket.on('cat_fed', ({ name, grew }) => {
    if (!me()) return;
    app.sound('soft');
    if (grew) {
      app.sound('good');
      toast(`${catName()} tumbuh jadi ${grew.toLowerCase()}!`, 6000);
    } else toast(`${name} mengisi mangkuk ${us.cat.name ?? 'kucing'}.`);
  });
  socket.on('cat_named', ({ by, name }) => {
    if (!me()) return;
    app.log(`${by} menamai kucingnya ${name}.`);
    toast(`${by} menamai kucingnya ${name}.`);
  });

  /* ---------- Data dari server ---------- */

  function load(next) {
    const before = us;
    us = next;
    const lost = before.me !== null && us.me === null;
    if (before.names && !us.names) toast('Kalian bukan pasangan lagi di ruangan ini.');
    else if (before !== EMPTY && before.me === null && us.me !== null) toast(`Kamu dan ${mateName()} sekarang pasangan di ruangan ini.`, 5000);
    setCatName(us.cat.name);
    roof.setNames(us.names && { both: us.names.join(' dan '), other: mateName() });
    if (lost && isOpen()) go('home');
    if (before.question && us.question && Boolean(before.question.theirs) !== Boolean(us.question.theirs)) loadDiary();
    const started = before !== EMPTY && !before.film.on && us.film.on && !us.film.who.includes(me()?.id);
    if (started) toast(`${players.get(us.film.who[0])?.name ?? 'Seseorang'} membuka bioskop sofa. Tekan Ikut nonton.`, 6000);
    const up = us.roof.find((id) => !before.roof.includes(id));
    if (before !== EMPTY && up && up !== me()?.id && !before.roof.length) toast(`${players.get(up)?.name ?? 'Seseorang'} naik ke atap melihat bintang.`, 5000);
    render();
  }
  socket.on('us', (next) => {
    if (!me()) return;
    load(next);
    app.updateDock();
  });
  socket.on('us_news', (list) => {
    if (!me()) return;
    for (const text of list) app.log(text);
    toast(list.join(' '), 5000);
    app.sound('light');
  });

  $('tabCalendar')?.addEventListener('click', () => go('calendar'));
  $('tabUs')?.addEventListener('click', () => go('home'));
  $('usBtn').addEventListener('click', () => open('home'));
  $('usBack').addEventListener('click', back);
  $('usDialog').addEventListener('cancel', (e) => { if (back()) e.preventDefault(); });
  $('usDialog').addEventListener('close', () => { news = []; });
  confirmTwice($('usEnd'), 'Yakin? Semua surat, jawaban, dan kenangan ikut terhapus', () => send('us_end', { sure: true }));
  $('touchEnd').addEventListener('click', () => send('touch_end', {}));
  $('leanBtn').addEventListener('click', () => {
    const p = others().find(onSofa);
    if (p) invite(p, 'lean');
  });
  $('filmBtn').addEventListener('click', () => film.open());
  $('roofBtn').addEventListener('click', () => roof.open());

  return {
    open, back, feed, touchMenu, drawCat, tell, roof, film,
    get isOpen() { return isOpen(); },
    /** Setelah masuk atau menyambung ulang. */
    load(next) {
      us = EMPTY;
      asks = [];
      renderAsk();
      load(next);
    },
    /** Dipanggil setelah pemain tampil di layar. */
    greet(list, again) {
      roof.resume();
      film.resume();
      if (again || !list) return;
      if (list.length) {
        news = list;
        for (const text of list) app.log(text);
        toast(list.length > 2 ? `${list.length} kabar dari ${mateName()} selama kamu pergi. Buka Kita.` : list.join(' '), 8000);
      } else if (myParcels().length) toast(`${mateName()} menitipkan sesuatu untukmu di meja bawah jendela.`, 7000);
      else if (readyLetters().length) toast('Ada surat yang sudah boleh dibuka di rak surat.', 7000);
      render();
    },
    reset() {
      us = EMPTY;
      asks = [];
      news = [];
      $('touchMenu').hidden = true;
      renderAsk();
      renderBadge();
    },
    /** Tombol di atas kolom chat. true = ada yang tampil. */
    dock(meeting) {
      const p = me();
      const touch = p?.touch;
      const sofaMate = others().find(onSofa);
      $('touchEnd').hidden = !touch;
      if (touch) $('touchEnd').textContent = GESTURES[touch.kind].end;
      $('leanBtn').hidden = !(onSofa(p) && sofaMate && !touch);
      const watching = us.film.on && !us.film.who.includes(p?.id);
      $('filmBtn').hidden = meeting || !(onSofa(p) || watching);
      $('filmBtn').textContent = watching ? 'Ikut nonton' : 'Nonton bareng';
      $('filmBtn').className = watching ? 'act' : 'pill';
      $('roofBtn').hidden = meeting || !us.roof.length || us.roof.includes(p?.id);
      if (isOpen() && page === 'home') renderHome();
      return ['touchEnd', 'leanBtn', 'filmBtn', 'roofBtn'].some((id) => !$(id).hidden);
    },
    /** Yang digambar di ruangan. */
    scene() {
      const next = us.days?.find((d) => d.left > 0);
      return {
        cat: us.cat, desk: us.desk, party: us.party, left: next?.left ?? null, holiday: todayHoliday, film: us.film.lit,
        letter: readyLetters().length > 0, parcel: myParcels().length > 0,
        away: new Map([...us.film.who.map((id) => [id, 'film']), ...us.roof.map((id) => [id, 'star'])]),
      };
    },
  };
}
