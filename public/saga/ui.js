// Petualangan 3D "Rumah Pukul 11.11": kendali, tulisan di layar, dan pesan ke server.
import * as G from './engine.js';
import { partsOf } from './boards.js';

const EPISODES = [
  ['Bengkel Jam', 'Jam yang diam, dan dua nama di papan toko.'],
  ['Rumah Kaca', 'Empat musim dalam satu taman.'],
  ['Perpustakaan Surat', 'Ratusan surat yang tidak pernah dikirim.'],
  ['Loteng', 'Malam itu, pukul 11.11.'],
  ['Menara Jam', 'Penutup cerita, dan satu pilihan berdua.'],
];
const ROLES = {
  terang: { name: 'Si Terang', about: 'Melihat kenangan Nala' },
  gema: { name: 'Si Gema', about: 'Melihat kenangan Bayu' },
};
const OTHER = { terang: 'gema', gema: 'terang' };
const SPEED = 3.9;
const SEND_EVERY = 66; // ms
const WHO = { Detik: '#ffd98a', Nala: '#ffb95c', Bayu: '#7cc4ff' };
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
};
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Arah dari tombol; remote TV sering hanya mengirim `key`. */
const DIRS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

export function createSaga({ dialog, socket, send, lookOf, myId, sound, browse, padNames, device, openDialog, isTouch, store }) {
  const $ = (name) => dialog.querySelector(`[data-s="${name}"]`);
  let state = null; // kabar terakhir dari server
  let E = null;
  let view = null;
  let viewKey = '';
  let me = null; // { x, y, z, turn, room, moving, show }
  let mate = null;
  let yaw = 0;
  let pitch = 0.42;
  let looked = 0; // terakhir kali kamera digerakkan sendiri
  let focus = null; // benda yang sedang dilihat dari dekat
  let sel = -1;
  let target = null; // benda di depan pemain
  let walk = null; // { path, then }
  let panel = null; // 'menu' | 'end' | 'paper'
  let paper = null;
  let lines = []; // antrean percakapan
  let line = null;
  let raf = 0;
  let last = 0;
  let sent = { at: 0, x: 0, z: 0, t: 0 };
  let got = 0; // kapan kabar terakhir datang, untuk hitungan mundur petunjuk
  let shownEnd = false;
  let noteTimer = 0;
  let slowTick = 0;
  let wasRole = null; // untuk kembali ke peran yang sama setelah sinyal putus
  const keys = new Set();
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  let drag = null;
  let padMove = { x: 0, y: 0 };
  let padLook = { x: 0, y: 0 };
  const episodes = new Map();

  const touchUi = () => isTouch() && !device();
  const playing = () => Boolean(state?.playing && state.role && E && view && me);
  const role = () => state.role;
  const thing = (id) => E.things[id];
  const say = (text, ms = 2800) => {
    const box = $('note');
    box.textContent = text;
    box.hidden = !text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { box.hidden = true; }, ms);
  };

  /* ---------- Buka, tutup, dan kabar dari server ---------- */

  function open() {
    send('saga_open', {}, (ok, res) => {
      if (!ok) return;
      if (!dialog.open) { openDialog(dialog.id); document.activeElement?.blur(); }
      load(res.saga);
    });
  }
  /** Setelah sinyal kembali: masuk lagi dengan peran yang sama. */
  function resume() {
    if (!dialog.open) return;
    const again = wasRole;
    send('saga_open', {}, (ok, res) => {
      if (!ok) return dialog.close();
      // Peran dulu, baru gambar: dunia yang masih di layar tidak perlu dimuat ulang
      if (again && !res.saga.role && !res.saga.slots[again]) send('saga_role', { role: again }, (took) => { if (!took) load(res.saga); });
      else load(res.saga);
      return undefined;
    });
  }
  /** Sinyal putus: tahan dunianya sampai tersambung lagi. */
  function lost() {
    if (!dialog.open) return;
    if (!view || !state?.role) { dialog.close(); return; }
    halt();
    state = { ...state, playing: false, lobby: false, lost: true };
    render();
  }

  async function load(next) {
    const before = state;
    const hold = before?.flags && next.role && !next.playing && !next.lobby;
    state = hold ? { ...before, ...next, lost: false } : next; // teman terputus: dunianya tetap di layar
    got = performance.now();
    if (next.role) wasRole = next.role;
    if (!next.playing || !next.role) {
      if (before?.playing && before.role) halt();
      render();
      return;
    }
    if (!episodes.has(next.ep)) {
      render();
      const mod = await import(`./ep${next.ep + 1}.js`);
      episodes.set(next.ep, G.compile(mod.default));
      if (!state?.playing || state.ep !== next.ep) return;
    }
    const slot = state.slots[OTHER[state.role]];
    const look = lookOf(slot?.id);
    const key = JSON.stringify([state.ep, state.role, slot?.name, look?.color, look?.hair]); // bukan id: id-nya berganti setiap kali tersambung lagi
    if (key !== viewKey || !view) {
      if (loading === key) return; // sedang dimuat; begin() memakai kabar terakhir
      loading = key;
      const made = await begin(key, slot);
      if (loading === key) loading = '';
      if (!made) return;
    }
    if (state.flags) apply();
    render();
  }

  let loading = '';
  async function begin(key, slot) {
    stopView();
    viewKey = key;
    E = episodes.get(state.ep);
    const canvas = el('canvas', { className: 's-canvas' });
    canvas.setAttribute('aria-label', 'Dunia 3D. Klik lantai untuk berjalan, klik benda untuk memakainya.');
    $('stage').prepend(canvas);
    try {
      const { createView } = await import('./view.js');
      if (viewKey !== key || !state?.playing) return false;
      const low = store.get('localStorage', 'ir-saga-low');
      view = createView(canvas, E, state.role, { me: lookOf(myId()), mate: lookOf(slot?.id), mateName: slot?.name ?? '', low: low === null ? weak() : low === '1' });
    } catch (err) {
      console.error('Gambar 3D gagal dibuka:', err);
      canvas.remove();
      viewKey = '';
      E = null;
      $('status').textContent = 'Browser ini belum bisa menampilkan 3D (WebGL2). Coba Chrome terbaru, atau aktifkan akselerasi perangkat keras.';
      return false;
    }
    me = { ...state.pos[state.role], show: state.pos[state.role].y, moving: false };
    me.room ??= E.rooms[0].id;
    mate = { ...state.pos[OTHER[state.role]], moving: false };
    mate.goal = { ...mate };
    mate.room ??= E.rooms[0].id;
    [yaw, pitch, looked, focus, sel, walk, target] = [0, 0.42, 0, null, -1, null, null];
    [lines, line, paper, panel, shownEnd] = [[], null, null, null, Boolean(state.done)];
    for (const [ep, e] of early.splice(0)) if (ep === state.ep) happened(e);
    listen(canvas);
    resize();
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
    return true;
  }
  const early = []; // adegan yang tiba selagi dunianya masih dimuat
  const weak = () => (navigator.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 4;

  function apply() {
    state.pos[state.role] = me;
    const theirs = state.pos[OTHER[state.role]];
    Object.assign(mate.goal, theirs);
    if (Math.hypot(theirs.x - mate.x, theirs.z - mate.z) > 4) Object.assign(mate, theirs);
    mate.room = theirs.room ?? mate.room;
    view.sync(state);
    if (focus && state.flags[focus] && !focusLeaving) leaveSoon();
    else if (focus && thing(focus).t === 'clue' && state.flags[thing(focus).of] && !focusLeaving) leaveSoon();
    if (focus && thing(focus).t === 'clue' && !state.clues[focus]) blur();
  }

  let focusLeaving = 0;
  function leaveSoon() { focusLeaving = setTimeout(() => { focusLeaving = 0; blur(); }, 1100); }

  function halt() {
    keys.clear();
    walk = null;
    if (focus) blur();
  }
  function stopView() {
    cancelAnimationFrame(raf);
    clearTimeout(focusLeaving);
    focusLeaving = 0;
    view?.dispose();
    view = null;
    viewKey = '';
    dialog.querySelector('.s-canvas')?.remove();
  }
  dialog.addEventListener('close', () => {
    stopView();
    keys.clear();
    [state, E, me, panel, line, wasRole] = [null, null, null, null, null, null];
    lines = [];
    if (socket.connected) socket.emit('saga_close', {}, () => {});
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); back(); });

  socket.on('saga', (next) => { if (dialog.open) load(next); });
  socket.on('saga_move', (p) => {
    if (!mate) return;
    Object.assign(mate.goal, p);
    mate.room = p.room ?? mate.room;
    if (state?.pos) state.pos[OTHER[state.role]] = p;
  });
  socket.on('saga_back', (p) => {
    if (!me) return;
    Object.assign(me, { x: p.x, y: p.y, z: p.z, room: p.room ?? me.room });
    walk = null;
    sent = { at: performance.now(), x: p.x, z: p.z, t: me.turn };
  });
  socket.on('saga_fx', (e) => {
    if (!dialog.open) return;
    if (playing()) happened(e);
    else if (e.scene) early.push([state?.ep, e]);
  });

  function happened(e) {
    if (e.scene) {
      const sc = E.scenes.find((s) => s.id === e.scene);
      if (sc) lines.push(...sc.lines.filter(([, , sees]) => !sees || sees === state.role));
      return;
    }
    if (e.fx === 'new') { me = null; viewKey = ''; stopView(); return; }
    const t = e.id && thing(e.id);
    const mine = e.role === state.role;
    if (e.fx === 'ping') { view.ping(e.role, e); if (!mine) { sound('light'); say('Temanmu menunjuk sesuatu.'); } return; }
    if (e.fx === 'fall') { view.fell(e.id, e.k); sound('bad'); if (mine) say('Ups! Yang itu longgar. Coba lagi dari tepi.'); else say('Temanmu jatuh ke tepi. Pandu lagi dari awal.'); return; }
    if (e.fx === 'item') { sound('good'); say(`${mine ? 'Kamu' : 'Temanmu'} mengambil: ${t.name}.`, 3600); return; }
    if (e.fx === 'memory' || e.fx === 'read') {
      if (mine) { showPaper(t); sound('light'); } else say(e.fx === 'memory' ? 'Temanmu menemukan kenangan. Tanyakan isinya.' : `Temanmu membaca: ${t.title}.`, 3600);
      return;
    }
    if (e.fx === 'turn') { view.turned(e.id, e.note ?? e.part); sound('turn'); }
    if (e.fx === 'note') sound('note', e.note);
    if (e.fx === 'bad') { sound('bad'); if (focus === e.id || E.clues.some((c) => c.id === focus && c.of === e.id)) say('Belum pas. Bandingkan lagi petunjuk kalian.'); }
    if (e.solved) { sound('good'); banner(`${t.name} selesai!`); } else if (e.round) { sound('good'); banner(`Berhasil! Babak ${e.round + 1} dari ${t.o.rounds.length}.`); }
  }
  let bannerTimer = 0;
  function banner(text) {
    $('banner').textContent = text;
    $('banner').classList.add('on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2400);
  }

  /* ---------- Tindakan ---------- */

  const act = (id, i = 0) => socket.emit('saga_act', { id, i }, (res) => {
    if (res && !res.ok && res.message) { say(res.message); sound('soft'); }
  });

  function blur() {
    clearTimeout(focusLeaving); // jangan sampai menutup mesin berikutnya
    focusLeaving = 0;
    if (!focus) return;
    const it = view.things.get(focus);
    if (it) { it.sel = -1; it.draw?.(it.t.machine ? -1 : undefined); }
    focus = null;
    sel = -1;
    renderHud();
  }
  const selectable = () => (focus && thing(focus).machine ? partsOf(thing(focus).t, G.optsOf(thing(focus), state.m[focus])) : []);
  function select(n) {
    sel = n;
    const it = view.things.get(focus);
    it.sel = n;
    it.draw?.(n);
    $('back').classList.toggle('sel', n === -2);
  }
  function look(t) {
    focus = t.id;
    walk = null;
    keys.clear();
    sel = -1;
    const it = view.things.get(t.id);
    if (it && t.machine && G.allowed(t, role())) select(touchUi() ? -1 : 0);
    renderHud();
  }
  const hasBoard = (t) => Boolean(view.things.get(t.id)?.board);

  function use(tg = target) {
    if (panel === 'paper') return closePaper();
    if (!tg) return undefined;
    const { t, part } = tg;
    if (t.t === 'clue') return look(t);
    if (!t.machine) return act(t.id);
    if (!G.met(state, t.needs)) return say(t.locked ?? lockedText(t), 3600);
    if (hasBoard(t)) return look(t);
    return act(t.id, part ?? 0);
  }
  const lockedText = (t) => {
    const need = (t.needs ?? []).map((n) => E.things[n]).find((k) => k && !state.flags[k.id]);
    return need ? `Belum bisa. Selesaikan dulu: ${need.name ?? need.title}.` : 'Belum bisa dipakai.';
  };

  /** Memilih bagian mesin dengan arah. Dari baris paling bawah turun ke tombol Mundur. */
  function nudge(way) {
    const list = selectable();
    if (!list.length) return select2back();
    if (sel === -2) { if (way === 'up') select(list.at(-1).part); return undefined; }
    const at = list.find((p) => p.part === sel);
    if (!at) return select(list[0].part);
    const mid = (p) => [p.x + p.w / 2, p.y + p.h / 2];
    const [ux, uy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[way];
    const [x, y] = mid(at);
    const best = list.map((p) => { const [a, b] = mid(p); const ahead = (a - x) * ux + (b - y) * uy; const aside = Math.abs((a - x) * uy) + Math.abs((b - y) * ux); return { p, ahead, score: ahead + aside * 1.6 }; })
      .filter((q) => q.ahead > 4).sort((a, b) => a.score - b.score)[0];
    if (best) select(best.p.part);
    else if (way === 'down') select(-2);
    return undefined;
  }
  const select2back = () => { sel = -2; $('back').classList.add('sel'); };
  function confirm() {
    if (sel === -2 || !selectable().length) return blur();
    if (sel >= 0) act(focus, sel);
    return undefined;
  }

  function back() {
    if (!playing()) return dialog.close();
    if (panel === 'paper') return closePaper();
    if (panel === 'end') return undefined;
    if (panel === 'menu') return showMenu(false);
    if (focus) return blur();
    return showMenu(true);
  }

  function showPaper(t) {
    paper = t;
    panel = 'paper';
    keys.clear();
    walk = null;
    const own = Boolean(t.sees);
    $('paper').replaceChildren(
      el('small', { textContent: own ? (t.sees === 'terang' ? 'Kenangan Nala' : 'Kenangan Bayu') : 'Ditemukan' }),
      el('h3', { textContent: t.title }),
      ...t.text.split('\n').map((p) => el('p', { textContent: p })),
      own ? el('p', { className: 'hint', textContent: 'Hanya kamu yang melihat ini. Ceritakan ke temanmu.' }) : null,
      el('button', { className: 'primary', textContent: 'Tutup', onclick: closePaper }),
    );
    renderHud();
  }
  function closePaper() {
    if (panel === 'paper') panel = null;
    paper = null;
    renderHud();
  }

  /** Berjalan otomatis ke sebuah titik, lalu melakukan sesuatu. */
  function goTo(point, near, then) {
    const path = G.route(E, state, me, point, near);
    if (path) walk = { path: path.slice(1), then };
    else if (then) say('Belum ada jalan ke sana.');
  }
  function tapped(x, y) {
    const hit = view.pick(x, y, focus);
    if (focus) {
      if (hit?.part !== null && hit?.part !== undefined) { if (thing(focus).machine) { select(hit.part); act(focus, hit.part); } } else if (!hit) blur();
      return;
    }
    if (!hit) return;
    if (!hit.id) { goTo({ x: hit.point.x, z: hit.point.z }, 0.45); return; }
    const t = thing(hit.id);
    if (!t || t.t === 'gate') return;
    const part = hit.part ?? 0;
    const i = t.at ? (t.t === 'pair' ? (role() === 'terang' ? 0 : 1) : part) : 0;
    if (G.reaches(state, role(), t, i)) use({ t, part: i });
    else goTo(G.spotOf(t, i), t.at ? 1.5 : 0.7, () => use({ t, part: i }));
  }
  function point() {
    const p = focus ? null : target;
    const s = p ? (p.t.at ? G.spotOf(p.t, p.part) : p.t) : { x: me.x + Math.sin(me.turn) * 1.4, z: me.z + Math.cos(me.turn) * 1.4 };
    send('saga_ping', { x: s.x, y: me.y + (p ? 1.2 : 0.1), z: s.z });
  }

  /* ---------- Setiap frame ---------- */

  const doorOpen = (d) => G.doorOpen(state, d);
  const inMaze = () => E.room[me.room].things.find((t) => t.t === 'maze' && t.by === role() && !state.flags[t.id] && Math.abs(me.x - t.zone.x) < t.zone.w / 2 + 0.1 && Math.abs(me.z - t.zone.z) < t.zone.d / 2 + 0.25);

  /** Melangkah sejauh (dx, dz), menyusuri dinding kalau tertahan. */
  function stride(dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (const [x, z] of [[dx / n, dz / n], [dx / n, 0], [0, dz / n]]) {
        if (!x && !z) continue;
        const to = G.canStand(E, state, me.x + x, me.z + z);
        if (!to.ok || to.y - me.y > G.STEP) continue;
        Object.assign(me, { x: me.x + x, z: me.z + z, y: to.y, room: to.room.id });
        moved = true;
        break;
      }
    }
    return moved;
  }

  function steer(dt, now) {
    const busy = panel || focus;
    let ix = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + stick.x + padMove.x;
    let iy = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0) - stick.y - padMove.y;
    if (busy) ix = iy = 0;
    const turnKeys = (keys.has('lookLeft') ? 1 : 0) - (keys.has('lookRight') ? 1 : 0);
    const lx = -padLook.x + turnKeys;
    if (!busy && (lx || padLook.y)) { yaw += lx * 2.3 * dt; pitch += padLook.y * 1.3 * dt; looked = now; }
    pitch = Math.max(0.1, Math.min(1.25, pitch));
    const fp = Boolean(inMaze());
    if (fp && ix) { yaw -= Math.max(-1, Math.min(1, ix)) * 2 * dt; ix = 0; looked = now; }
    if (fp) me.turn = yaw + Math.PI; // pemandu melihat arah pandangnya di peta
    const size = Math.hypot(ix, iy);
    me.moving = false;
    if (size > 0.12) {
      walk = null;
      const k = Math.min(1, size) / size;
      const [r, f] = [ix * k, iy * k];
      const [vx, vz] = [Math.cos(yaw) * r - Math.sin(yaw) * f, -Math.sin(yaw) * r - Math.cos(yaw) * f];
      const heading = Math.atan2(vx, vz);
      me.turn += turnTo(me.turn, heading) * (1 - Math.exp(-14 * dt));
      me.moving = stride(vx * SPEED * dt, vz * SPEED * dt);
      follow(heading, dt, now, Math.min(1, size));
    } else if (walk) {
      const p = walk.path[0];
      const d = p ? Math.hypot(p.x - me.x, p.z - me.z) : 0;
      if (!p) { const { then } = walk; walk = null; then?.(); } else if (d < 0.12) walk.path.shift();
      else {
        const stepBy = Math.min(d, SPEED * dt);
        const heading = Math.atan2(p.x - me.x, p.z - me.z);
        me.turn += turnTo(me.turn, heading) * (1 - Math.exp(-14 * dt));
        me.moving = stride(Math.sin(heading) * stepBy, Math.cos(heading) * stepBy);
        if (!me.moving) walk = null;
        follow(heading, dt, now, 0.7);
      }
    }
    // Lift membawa siapa pun di atasnya
    const here = G.canStand(E, state, me.x, me.z);
    if (here.ok) me.y = here.y;
    me.show += (me.y - me.show) * (1 - Math.exp(-(me.y < me.show ? 9 : 14) * dt));
    if (E.room[me.room].cam?.side && now - looked > 2500) yaw += turnTo(yaw, 0) * (1 - Math.exp(-3 * dt));
    if (now - sent.at >= SEND_EVERY && (Math.hypot(me.x - sent.x, me.z - sent.z) > 0.004 || Math.abs(turnTo(me.turn, sent.t)) > 0.05)) {
      sent = { at: now, x: me.x, z: me.z, t: me.turn };
      socket.emit('saga_move', { x: me.x, z: me.z, t: me.turn }, () => {});
    }
    return fp;
  }
  /** Kamera pelan-pelan ikut ke belakang pemain; tidak pernah berputar saat ia berjalan ke arah kamera. */
  function follow(heading, dt, now, k) {
    if (now - looked < 2200 || E.room[me.room].cam?.side) return;
    yaw += Math.sin(turnTo(yaw, heading + Math.PI)) * 1.15 * k * dt;
  }

  function findTarget() {
    let best = null;
    for (const t of E.room[me.room].things) {
      if (['gate', 'plate', 'path', 'maze'].includes(t.t) || state.flags[t.id] || (t.sees && t.sees !== role())) continue;
      if (t.t === 'clue' && (state.flags[t.of] || !state.clues[t.id])) continue;
      if (!t.machine && !G.met(state, t.needs)) continue;
      if (t.t === 'pair' && !G.met(state, t.needs)) continue;
      const spots = t.at ? (t.t === 'pair' ? [role() === 'terang' ? 0 : 1] : t.at.map((_, i) => i)) : [0];
      for (const i of spots) {
        if (!G.reaches(state, role(), t, i)) continue;
        const p = t.at ? G.spotOf(t, i) : t;
        const d = Math.hypot(p.x - me.x, p.z - me.z);
        const face = Math.cos(turnTo(me.turn, Math.atan2(p.x - me.x, p.z - me.z)));
        const score = d - face * 0.7 + (t.machine || t.t === 'clue' ? 0 : -0.3);
        if (!best || score < best.score) best = { t, part: i, score };
      }
    }
    return best;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!view || !me || !state?.flags) { last = now; return; }
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
    last = now;
    const fp = playing() ? steer(dt, now) : Boolean(inMaze());
    // Teman bergerak halus menuju posisi terakhirnya
    const g = mate.goal;
    const d = Math.hypot(g.x - mate.x, g.z - mate.z);
    const k = d > 4 ? 1 : 1 - Math.exp(-12 * dt);
    mate.x += (g.x - mate.x) * k;
    mate.z += (g.z - mate.z) * k;
    mate.y += (g.y - mate.y) * (1 - Math.exp(-10 * dt));
    mate.turn = (mate.turn ?? 0) + turnTo(mate.turn ?? 0, g.turn ?? 0) * (1 - Math.exp(-12 * dt));
    mate.moving = d > 0.05;
    if (now - slowTick > 110) {
      slowTick = now;
      const next = focus || panel ? null : findTarget();
      if (next?.t !== target?.t || next?.part !== target?.part) target = next;
      const near = focus ? thing(focus) : target?.t;
      for (const c of E.clues) if (thing(c.of).t === 'maze' && c.room === me.room && c.sees === role()) drawMap(c);
      if (near) view.things.get(near.id)?.sync();
      talk(now);
      renderHud();
    }
    const [a, b] = [lookOf(myId()), lookOf(state.slots[OTHER[role()]]?.id)];
    // Berdiri di titik yang sama: geser gambarnya sedikit supaya tidak menyatu
    const [ax, az] = [mate.x - me.x, mate.z - me.z];
    const push = Math.abs(mate.y - me.y) < 0.6 ? Math.max(0, 0.72 - Math.hypot(ax, az)) : 0;
    const [sx, sz] = Math.hypot(ax, az) > 0.05 ? [ax / Math.hypot(ax, az), az / Math.hypot(ax, az)] : [Math.cos(yaw), -Math.sin(yaw)];
    view.render(dt, now / 1000, {
      me: { ...me, y: me.show, talk: a?.talk ?? 0 }, mate: { ...mate, x: mate.x + sx * push, z: mate.z + sz * push, talk: b?.talk ?? 0 }, yaw, pitch, fp, focus, open: doorOpen, speaking: line && line[0] === 'Detik', portrait: innerHeight > innerWidth,
    });
  }
  function drawMap(c) {
    const { zone } = thing(c.of);
    view.things.get(c.id)?.draw({ mate: [(mate.x - zone.x) / zone.w + 0.5, (mate.z - zone.z) / zone.d + 0.5, mate.turn], color: lookOf(state.slots[OTHER[role()]]?.id)?.color });
  }

  /* ---------- Percakapan ---------- */

  let until = 0;
  function talk(now) {
    if (focus || panel || !playing()) { if (line) { lines.unshift(line); line = null; $('sub').hidden = true; } return; } // jangan menutupi mesin yang sedang dipakai
    if (line && now < until) return;
    line = lines.shift() ?? null;
    if (line) until = now + 1500 + line[1].length * 58;
    const box = $('sub');
    box.hidden = !line;
    if (line) {
      const [who, text, sees] = line;
      box.replaceChildren(who ? el('b', { textContent: who, style: `color:${WHO[who] ?? '#fff'}` }) : '', el('span', { textContent: text, className: who ? '' : 'scene' }), sees ? el('small', { textContent: 'Hanya kamu yang mendengar ini' }) : '');
      if (who === 'Detik') sound('detik');
    } else if (state.done && !shownEnd && !panel) { shownEnd = true; blur(); panel = 'end'; renderEnd(); renderHud(); }
  }

  /* ---------- Tulisan di layar ---------- */

  const goalText = (t) => (Array.isArray(t.goal) ? t.goal[role() === 'terang' ? 0 : 1] : t.goal);
  /** Teka-teki yang sedang dihadapi: yang dilihat, yang di ruangan ini, atau yang masih menunggu di tempat lain. */
  function currentTask() {
    const list = state.tasks.map(thing);
    const f = focus && thing(focus);
    if (f) return f.machine ? f : thing(f.of);
    const near = target && (target.t.machine ? target.t : target.t.t === 'clue' ? thing(target.t.of) : null);
    if (near && list.includes(near)) return near;
    return list.filter((t) => t.room === me.room && !(t.takes && t.takes.some((k) => !state.bag.includes(k)) && list.some((o) => o.room === me.room && o !== t)))
      .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] ?? null;
  }
  function elsewhere() {
    const rooms = [...new Set(state.tasks.map((id) => thing(id)).filter((t) => t.room !== me.room && !(t.takes && t.takes.some((k) => !state.bag.includes(k)))).map((t) => E.room[t.room].name))];
    const fresh = [...new Set(E.doors.filter((d) => doorOpen(d) && Boolean(state.flags[`ke:${d.a}`]) !== Boolean(state.flags[`ke:${d.b}`])).map((d) => E.room[state.flags[`ke:${d.a}`] ? d.b : d.a].name))];
    const items = E.rooms.flatMap((r) => r.things).filter((t) => t.t === 'item' && !state.flags[t.id] && state.flags[`ke:${t.room}`] && G.met(state, t.needs)).map((t) => `${t.name} (${E.room[t.room].name})`);
    if (state.done) return 'Episode ini sudah tamat.';
    const unread = E.rooms.flatMap((r) => r.things).find((t) => t.t === 'look' && !state.flags[t.id] && state.flags[`ke:${t.room}`] && G.met(state, t.needs) && E.machines.some((m) => m.needs.includes(t.id)));
    if (unread) return `Masih ada yang harus kalian baca: ${unread.title} (${E.room[unread.room].name}).`;
    if (items.length) return `Jangan lupa ambil: ${items.join(', ')}.`;
    if (fresh.length) return `Belum kalian datangi: ${fresh.join(', ')}.`;
    return rooms.length ? `Yang masih menunggu: ${rooms.join(', ')}.` : 'Lihat sekeliling. Mungkin ada pintu yang baru terbuka.';
  }
  const promptFor = ({ t }) => {
    if (t.t === 'clue') return `Baca: ${t.name}`;
    if (t.t === 'item') return `Ambil: ${t.name}`;
    if (t.t === 'memory') return 'Lihat kenangan';
    if (t.t === 'look') return `Baca: ${t.title}`;
    if (!G.met(state, t.needs)) return `${t.name} (terkunci)`;
    if (!G.allowed(t, role())) return `${t.name} (dipakai ${ROLES[t.by].name})`;
    return t.takes ? `Pasang di: ${t.name}` : t.name;
  };
  /** Pintu tertutup di depan pemain: ke mana, dan apa yang kurang. */
  function doorText() {
    const d = E.doors.find((q) => (q.a === me.room || q.b === me.room) && !doorOpen(q) && Math.hypot(q.x - me.x, q.z - me.z) < 1.9);
    if (!d) return '';
    const need = d.needs.map((n) => thing(n)).filter((t) => t && !state.flags[t.id]).map((t) => (state.flags[`ke:${t.room}`] ? `${t.name} (${E.room[t.room].name})` : 'sesuatu di ruangan yang belum kalian datangi'));
    return `Pintu ke ${E.room[d.a === me.room ? d.b : d.a].name}. Butuh: ${[...new Set(need)].join(', ') || 'sesuatu'}.`;
  }

  const set = (name, text) => { const n = $(name); if (n.textContent !== text) n.textContent = text; };
  let hintKey = '';
  function renderHud() {
    if (!playing()) return;
    const t = currentTask();
    set('room', E.room[me.room].name);
    let text = t ? goalText(t) : elsewhere();
    if (t?.takes) text += `  ${t.takes.map((k) => `${state.bag.includes(k) ? '✓' : '○'} ${thing(k).name}`).join('  ')}`;
    set('goal', text);
    set('mate', inMaze() ? `Kamu menghadap ${['utara', 'barat', 'selatan', 'timur'][((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4]}` : mate.room === me.room ? '' : `Temanmu di ${E.room[mate.room].name}`);
    renderHint(t);

    const names = device() === 'pad' ? padNames() : null;
    const key = names ? names.a : touchUi() ? '' : 'E';
    const door = target || focus ? '' : doorText();
    $('prompt').hidden = Boolean(panel || focus) || !(target || door);
    $('promptKey').hidden = !key || !target;
    set('promptKey', key);
    set('promptText', target ? promptFor(target) : door);
    $('prompt').disabled = !target;
    $('back').hidden = !focus;
    set('back', names ? `${names.b}  Mundur` : 'Mundur');
    $('use').hidden = !touchUi() || Boolean(panel || focus) || !target;
    $('stick').hidden = !touchUi() || Boolean(panel || focus);
    $('ping').hidden = !touchUi() || Boolean(panel || focus);
    $('card').hidden = Boolean(panel);
    $('paper').hidden = panel !== 'paper';
    $('menu').hidden = panel !== 'menu';
    $('end').hidden = panel !== 'end';
    $('bag').hidden = Boolean(panel) || !state.bag.length;
    const bag = state.bag.map((id) => thing(id).name).join(' · ');
    set('bag', `Tas: ${bag}`);
    $('help').hidden = Boolean(panel) || touchUi();
    set('help', helpText(names));
    dialog.classList.toggle('focus', Boolean(focus));
  }
  function helpText(n) {
    if (focus) return selectable().length ? (n ? `Stick: pilih    ${n.a}: tekan    ${n.b}: mundur` : 'Panah: pilih    E: tekan    Esc: mundur') : (n ? `${n.b}: mundur` : 'Esc: mundur');
    return n ? `Stick kiri: jalan    Stick kanan: kamera    ${n.x}: tunjuk    ${n.menu}: menu` : 'WASD: jalan    Seret mouse: kamera    F: tunjuk    M: menu';
  }

  function renderHint(t) {
    const h = t && state.help?.[t.id];
    const total = t?.hints?.length ?? 0;
    const left = h ? Math.max(0, h.wait - (performance.now() - got)) : 0;
    const secs = Math.ceil(left / 1000);
    const stageOf = !h ? 'none' : left > 0 ? (secs <= 60 ? 'soon' : 'wait') : h.used < total ? 'ready' : t.t === 'choice' || t.takes ? 'none' : 'skip';
    const key = JSON.stringify([t?.id, h?.used, stageOf, h?.votes, stageOf === 'soon' ? secs : 0]);
    if (key === hintKey) return;
    hintKey = key;
    const used = h ? t.hints.slice(0, h.used) : [];
    $('hints').replaceChildren(...used.map((x) => el('li', { textContent: x })));
    const b = $('hint');
    b.hidden = !['ready', 'skip'].includes(stageOf);
    const voted = h?.votes?.includes(role());
    b.disabled = stageOf === 'skip' && voted;
    b.textContent = stageOf === 'ready' ? (h.used ? 'Petunjuk berikutnya' : 'Butuh petunjuk?') : voted ? 'Menunggu temanmu setuju…' : h?.votes?.length ? 'Temanmu mau melewati ini. Setuju?' : 'Lewati teka-teki ini berdua';
    b.onclick = () => send(stageOf === 'ready' ? 'saga_hint' : 'saga_skip', { id: t.id });
  }

  /* Menu: peta, tas, dan jurnal */
  function showMenu(on) {
    panel = on ? 'menu' : null;
    keys.clear();
    walk = null;
    if (on) renderMenu();
    renderHud();
    if (on) (device() === 'pad' || device() === 'keys') && $('resume').focus();
    else document.activeElement?.blur();
  }
  function renderMenu() {
    const found = E.rooms.flatMap((r) => r.things).filter((t) => ['memory', 'look'].includes(t.t));
    const mine = found.filter((t) => state.flags[t.id] && (!t.sees || t.sees === role()));
    const theirs = found.filter((t) => t.sees === OTHER[role()]);
    set('mapTitle', `Peta: ${E.title}`);
    set('journalTitle', `Jurnalmu (${mine.length}/${found.filter((t) => !t.sees || t.sees === role()).length})`);
    $('journal').replaceChildren(...mine.map((t) => el('details', {}, el('summary', { textContent: t.title }), el('p', { textContent: t.text }))),
      el('details', {}, el('summary', { textContent: 'Percakapan sejauh ini' }), ...E.scenes.filter((s) => state.seen[s.id]).flatMap((s) => s.lines).filter(([, , sees]) => !sees || sees === role()).map(([who, text]) => el('p', { textContent: who ? `${who}: ${text}` : text }))),
      el('p', { className: 'hint', textContent: `Temanmu punya ${theirs.filter((t) => state.flags[t.id]).length} dari ${theirs.length} kenangan lain. Tukar cerita kalian.` }));
    set('bagList', state.bag.length ? `Di tas: ${state.bag.map((id) => thing(id).name).join(', ')}.` : 'Tas kalian kosong.');
    set('quality', store.get('localStorage', 'ir-saga-low') === '1' ? 'Gambar: ringan' : store.get('localStorage', 'ir-saga-low') === '0' ? 'Gambar: bagus' : 'Gambar: otomatis');
    drawWorld();
  }
  function drawWorld() {
    const c = $('map').getContext('2d');
    const { width: W, height: H } = $('map');
    const known = E.rooms.filter((r) => state.flags[`ke:${r.id}`]);
    const near = E.rooms.filter((r) => !known.includes(r) && E.doors.some((d) => (d.a === r.id && known.some((k) => k.id === d.b)) || (d.b === r.id && known.some((k) => k.id === d.a))));
    const all = [...known, ...near];
    const [x0, x1] = [Math.min(...all.map((r) => r.x - r.w / 2)), Math.max(...all.map((r) => r.x + r.w / 2))];
    const [z0, z1] = [Math.min(...all.map((r) => r.z - r.d / 2)), Math.max(...all.map((r) => r.z + r.d / 2))];
    const k = Math.min((W - 40) / (x1 - x0), (H - 40) / (z1 - z0));
    const at = (x, z) => [W / 2 + (x - (x0 + x1) / 2) * k, H / 2 + (z - (z0 + z1) / 2) * k];
    c.clearRect(0, 0, W, H);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const todo = new Set(state.tasks.map((id) => thing(id).room));
    for (const r of all) {
      const seen = known.includes(r);
      const [x, y] = at(r.x - r.w / 2, r.z - r.d / 2);
      c.fillStyle = r.id === me.room ? '#7a5a4a' : seen ? '#4f3d4a' : '#2f2530';
      c.strokeStyle = todo.has(r.id) ? '#ffcf7a' : '#7b6272';
      c.lineWidth = todo.has(r.id) ? 4 : 2;
      c.fillRect(x, y, r.w * k, r.d * k);
      c.strokeRect(x, y, r.w * k, r.d * k);
      c.fillStyle = seen ? '#f6ead0' : '#8f7f8a';
      const words = seen ? r.name.split(' ') : ['?'];
      const rows = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
      const size = Math.min(22, (r.w * k - 8) / Math.max(...rows.map((w) => w.length)) * 1.75, (r.d * k - 6) / rows.length);
      c.font = `700 ${size}px system-ui, sans-serif`;
      const [mx, my] = at(r.x, r.z);
      rows.forEach((w, i) => c.fillText(w, mx, my + (i - (rows.length - 1) / 2) * size * 1.1));
    }
    for (const d of E.doors) {
      if (!known.some((r) => r.id === d.a || r.id === d.b)) continue;
      const [x, y] = at(d.x, d.z);
      c.fillStyle = doorOpen(d) ? '#8fe07a' : '#e05a4a';
      c.beginPath();
      c.arc(x, y, 6, 0, 7);
      c.fill();
    }
    for (const [p, color] of [[mate, '#6fc3e8'], [me, '#ffffff']]) {
      const [x, y] = at(p.x, p.z);
      c.fillStyle = p === mate ? (role() === 'gema' ? '#ffcf5a' : '#6fc3e8') : color;
      c.beginPath();
      c.arc(x, y, 8, 0, 7);
      c.fill();
      c.strokeStyle = '#1a1220';
      c.lineWidth = 3;
      c.stroke();
    }
  }

  function renderEnd() {
    const more = state.ep + 1 < EPISODES.length;
    const found = E.rooms.flatMap((r) => r.things).filter((t) => t.t === 'memory');
    set('endTitle', more ? `Episode ${state.ep + 1} tamat` : 'Tamat');
    set('endText', more
      ? `Kenangan yang kalian temukan: ${found.filter((t) => state.flags[t.id]).length} dari ${found.length}. Cerita berlanjut di episode ${state.ep + 2}: ${EPISODES[state.ep + 1][0]}.`
      : `Kenangan yang kalian temukan: ${found.filter((t) => state.flags[t.id]).length} dari ${found.length}. Terima kasih sudah menemani Nala, Bayu, dan Detik. Ada hadiah kecil di ruang tamu, dan akhir yang satunya masih bisa kalian lihat dengan mengulang episode ini.`);
    $('next').hidden = !more;
    if (device() === 'pad' || device() === 'keys') setTimeout(() => (more ? $('next') : $('endList')).focus(), 50);
  }

  /** Daftar episode dan pilihan peran. */
  function render() {
    if (!state) return;
    const on = playing();
    const hold = Boolean(view && state.role && !state.playing && !state.lobby);
    if (view && !on && !hold) stopView();
    dialog.classList.toggle('playing', on || hold);
    $('lobby').hidden = on || hold;
    $('stage').hidden = !(on || hold);
    $('gone').hidden = !hold;
    if (on) { renderHud(); if (panel === 'menu') renderMenu(); return; }
    if (hold) { for (const n of ['menu', 'paper', 'end', 'prompt', 'sub']) $(n).hidden = true; set('goneTitle', state.lost ? 'Sinyalmu putus' : 'Menunggu temanmu kembali'); set('goneText', state.lost ? 'Sedang menyambung lagi. Progres kalian tersimpan, dan permainan lanjut sendiri setelah tersambung.' : 'Progres kalian tersimpan. Kalau temanmu membuka jamnya lagi dan mengambil perannya, permainan langsung lanjut.'); $('goneList').hidden = Boolean(state.lost); $('goneList').focus(); return; }
    const taken = Object.values(state.slots).filter(Boolean).length;
    $('roles').replaceChildren(...Object.entries(ROLES).map(([key, r]) => {
      const s = state.slots[key];
      const mine = state.role === key;
      const b = el('button', { disabled: Boolean(s) && !mine, onclick: () => send('saga_role', { role: key }) }, el('b', { textContent: r.name }), el('small', { textContent: r.about }), el('span', { textContent: mine ? 'Kamu' : s ? s.name : 'Pilih' }));
      b.dataset.role = key;
      b.setAttribute('aria-pressed', mine);
      return b;
    }));
    $('episodes').replaceChildren(...EPISODES.map(([title, about], i) => {
      const locked = i > state.open;
      const b = el('button', { disabled: locked || !state.role, onclick: () => send('saga_episode', { ep: i }) }, el('small', { textContent: `Episode ${i + 1}` }), el('b', { textContent: title }), el('span', { textContent: locked ? 'Terkunci' : state.finished.includes(i) ? 'Tamat ✓' : state.started[i] ? 'Dilanjutkan' : about }));
      b.setAttribute('aria-pressed', i === state.ep);
      return b;
    }));
    $('start').disabled = !state.role || taken < 2;
    $('start').textContent = state.finished.includes(state.ep) ? 'Buka lagi episode ini' : state.started[state.ep] ? `Lanjutkan episode ${state.ep + 1}` : `Mulai episode ${state.ep + 1}`;
    $('status').textContent = !state.role ? 'Pilih peranmu dulu. Yang kalian lihat akan berbeda.' : taken < 2 ? 'Menunggu temanmu mengambil peran satunya. Dia bisa masuk lewat jam dinding.' : state.playing ? 'Memuat ruangannya…' : 'Kalian berdua siap.';
    focusPick();
  }
  function focusPick() {
    if (touchUi()) return;
    if (dialog.contains(document.activeElement) && document.activeElement !== dialog) return;
    ($('start').disabled ? $('roles').querySelector('button:not(:disabled)') : $('start'))?.focus();
  }

  /* ---------- Tombol, sentuhan, dan stick ---------- */

  const twice = (b, ask, run) => {
    const text = b.textContent;
    let timer = 0;
    b.addEventListener('click', () => {
      if (b.classList.contains('sure')) { clearTimeout(timer); b.classList.remove('sure'); b.textContent = text; run(); return; }
      b.classList.add('sure');
      b.textContent = ask;
      timer = setTimeout(() => { b.classList.remove('sure'); b.textContent = text; }, 3500);
    });
  };
  $('start').addEventListener('click', () => send('saga_start', {}));
  $('prompt').addEventListener('click', () => use());
  $('use').addEventListener('click', () => use());
  $('ping').addEventListener('click', point);
  $('back').addEventListener('click', blur);
  $('sub').addEventListener('click', () => { until = 0; });
  $('open').addEventListener('click', () => (playing() ? showMenu(panel !== 'menu') : null));
  $('resume').addEventListener('click', () => showMenu(false));
  $('leave').addEventListener('click', () => send('saga_lobby', {}));
  $('goneList').addEventListener('click', () => send('saga_lobby', {}));
  $('endList').addEventListener('click', () => send('saga_lobby', {}));
  $('endStay').addEventListener('click', () => { panel = null; renderHud(); });
  twice($('again'), 'Yakin? Episode ini mulai dari awal', () => send('saga_new', {}));
  $('quality').addEventListener('click', () => {
    const now = store.get('localStorage', 'ir-saga-low');
    store.set('localStorage', 'ir-saga-low', now === '1' ? '0' : '1');
    renderMenu();
    say('Dipakai mulai kalian masuk lagi ke episode ini.');
  });
  $('next').addEventListener('click', () => {
    const ep = state.ep + 1;
    send('saga_lobby', {}, (ok) => ok && send('saga_episode', { ep }, (ok2) => ok2 && send('saga_start', {})));
  });

  /** Hasil: true kalau tombolnya sudah dipakai di sini. */
  function key(e) {
    if (!dialog.open || e.ctrlKey || e.metaKey || e.altKey) return false;
    // Ditangani di sini, bukan lewat 'cancel': Chrome menutup paksa dialognya kalau Esc ditekan dua kali berturut-turut
    if (e.key === 'Escape' && document.querySelectorAll('dialog[open]').length === 1) { e.preventDefault(); if (!e.repeat) back(); return true; }
    const way = DIRS[e.code] ?? DIRS[e.key];
    const enter = e.key === 'Enter';
    if (!playing() || panel) {
      if (panel === 'paper' && (enter || e.code === 'KeyE' || e.code === 'Space')) { if (!e.repeat) closePaper(); e.preventDefault(); return true; }
      if (way && e.code !== 'KeyW' && e.code !== 'KeyA' && e.code !== 'KeyS' && e.code !== 'KeyD') { browse(root(), way); e.preventDefault(); return true; }
      if (e.code === 'KeyM' && panel === 'menu') { showMenu(false); return true; }
      return false;
    }
    if (focus) {
      if (way) nudge(way);
      else if (!e.repeat && (enter || e.code === 'KeyE' || e.code === 'Space')) confirm();
      else if (!e.repeat && (e.code === 'Backspace' || e.code === 'KeyQ')) blur();
      else return false;
    } else if (way) keys.add(way);
    else if (e.code === 'KeyQ') keys.add('lookLeft');
    else if (e.code === 'KeyR') keys.add('lookRight');
    else if (e.repeat) return false;
    else if (enter && !target) showMenu(true); // remote TV: OK di tempat kosong membuka menu
    else if (enter || e.code === 'KeyE') use();
    else if (e.code === 'KeyF') point();
    else if (e.code === 'KeyM') showMenu(true);
    else if (e.code === 'Space') { if (line) until = 0; else use(); } else return false;
    document.activeElement?.blur();
    e.preventDefault();
    return true;
  }
  const keyUp = (e) => { keys.delete(DIRS[e.code] ?? DIRS[e.key]); if (e.code === 'KeyQ') keys.delete('lookLeft'); if (e.code === 'KeyR') keys.delete('lookRight'); };

  function listen(canvas) {
    const spot = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r]; };
    canvas.addEventListener('pointerdown', (e) => {
      const [x, y, r] = spot(e);
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch' && x < r.width * 0.45 && stick.id === null && !focus) Object.assign(stick, { id: e.pointerId, x0: x, y0: y, x: 0, y: 0, moved: false, at: performance.now() });
      else if (!drag) drag = { id: e.pointerId, x, y, sx: x, sy: y, moved: false, at: performance.now() };
    });
    canvas.addEventListener('pointermove', (e) => {
      const [x, y] = spot(e);
      if (e.pointerId === stick.id) {
        const [dx, dy] = [x - stick.x0, y - stick.y0];
        const len = Math.hypot(dx, dy);
        if (len > 9) stick.moved = true;
        const k = stick.moved ? Math.min(1, len / 52) / (len || 1) : 0;
        Object.assign(stick, { x: dx * k, y: dy * k });
        knob();
      } else if (drag && e.pointerId === drag.id) {
        if (Math.hypot(x - drag.sx, y - drag.sy) > 9) drag.moved = true;
        if (drag.moved && !focus && !panel) { yaw -= (x - drag.x) * 0.0062; pitch += (y - drag.y) * 0.0045; looked = performance.now(); }
        Object.assign(drag, { x, y });
      }
    });
    const end = (e) => {
      const [x, y] = spot(e);
      if (e.pointerId === stick.id) {
        if (!stick.moved && performance.now() - stick.at < 400 && e.type === 'pointerup' && playing() && !panel) tapped(x, y);
        Object.assign(stick, { id: null, x: 0, y: 0 });
        knob();
      } else if (drag && e.pointerId === drag.id) {
        if (!drag.moved && e.type === 'pointerup' && playing() && !panel) tapped(x, y);
        drag = null;
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  function knob() {
    const s = $('stick');
    s.classList.toggle('on', stick.id !== null);
    s.firstElementChild.style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
    if (stick.id !== null) { s.style.left = `${stick.x0 - 60}px`; s.style.top = `${stick.y0 - 60}px`; s.style.bottom = 'auto'; } else { s.style.left = s.style.top = s.style.bottom = ''; }
  }

  function resize() {
    const r = $('stage').getBoundingClientRect();
    if (view && r.width && r.height) view.resize(r.width, r.height, devicePixelRatio || 1);
  }
  new ResizeObserver(resize).observe($('stage'));

  /** Tempat stick memilih tombol saat tidak sedang berjalan. */
  const root = () => (panel === 'menu' ? $('menu') : panel === 'end' ? $('end') : panel === 'paper' ? $('paper') : dialog);
  function pad({ move, look: turn, pressed, nudge: way }) {
    padMove = focus || panel ? { x: 0, y: 0 } : move;
    padLook = turn;
    if (pressed.menu) showMenu(true);
    else if (panel === 'paper') { if (pressed.a || pressed.b) closePaper(); } else if (focus) {
      if (way) nudge(way);
      if (pressed.a) confirm();
      if (pressed.b) blur();
    } else {
      if (pressed.a) { if (target) use(); else if (line) until = 0; }
      if (pressed.x) point();
      if (pressed.y) showMenu(true);
      if (pressed.lb) { yaw += 0.6; looked = performance.now(); }
      if (pressed.rb) { yaw -= 0.6; looked = performance.now(); }
    }
  }
  const quiet = () => { padMove = { x: 0, y: 0 }; padLook = { x: 0, y: 0 }; };

  const api = {
    open, resume, lost, key, keyUp, pad, quiet, back, root, say,
    get isOpen() { return dialog.open; },
    /** Sedang mengendalikan tokoh atau mesin (bukan memilih tombol di menu). */
    get inPlay() { return playing() && (!panel || panel === 'paper'); },
    get covers() { return Boolean(view); },
    clear() { keys.clear(); },
    refresh: () => { if (dialog.open) { hintKey = ''; render(); } },
    /** Untuk pengujian otomatis, lewat `dialog.saga`. */
    get debug() { return { state, E, me, mate, yaw, focus, sel, target, panel, line, lines, walk, stats: view?.stats, G, view, tapped, setYaw(v) { yaw = v; looked = performance.now(); } }; },
  };
  dialog.saga = api;
  return api;
}
