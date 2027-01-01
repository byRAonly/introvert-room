// "Gulat Hewan": layar pilih hewan, kendali, gerakan hewan sendiri tanpa menunggu server, dan tulisan di layar.
import { ANIMALS, F, MODES, TEAMS, floorAt, jump, move, tableAt } from './rules.js';

const DIRS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const JUMP = 1;
const HIT = 2;
const GRAB = 4;
const ACTIONS = { Space: JUMP, KeyJ: HIT, KeyE: GRAB, KeyF: GRAB, KeyK: GRAB };
const SEND_MS = 50;
const DELAY = 0.11; // detik: gerakan orang lain digambar sedikit di belakang supaya mulus
const SHOUTS = ['BUK!', 'DUG!', 'PLAK!', 'BAM!'];
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
};
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createBrawl({ dialog, socket, send, openDialog, sound, rumble, padNames, device, isTouch }) {
  const $ = (name) => dialog.querySelector(`[data-b="${name}"]`);
  let state = null; // kabar terakhir tentang kursi, ronde, dan skor
  let until = 0; // akhir babak ini menurut jam perangkat
  let view = null;
  let viewMod = null;
  let setKey = '';
  let faces = null;
  let snaps = [];
  let offset = null; // jam perangkat (detik) dikurangi jam dunia
  let me = null; // hewan sendiri, dihitung di perangkat ini
  let trail = []; // jejaknya, untuk dicocokkan dengan kabar server
  let sends = new Map(); // nomor kiriman -> waktunya
  let seq = 0;
  let sentAt = 0;
  let pressed = 0;
  let hitAt = -9;
  let myFlags = 0;
  let raf = 0;
  let last = 0;
  let quitAt = 0;
  let count = null;
  let noteTimer = 0;
  let offline = false;
  const keys = new Set();
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  let padMove = { x: 0, y: 0 };
  let labels = [];

  const inMatch = () => Boolean(state) && state.phase !== 'lobby';
  const live = () => state?.phase === 'play' && !offline;
  const seat = (key) => state.seats.find((s) => s.key === key);
  const mine = () => (state?.me ? seat(state.me) : null);
  const myIndex = () => state.order.findIndex(([key]) => key === state.me);
  const world = (t) => ({ mode: state.round, R: tableAt(state.round, t).R });
  const shirt = (s, team) => (team === null || team === undefined ? s.color : TEAMS[team].color);

  function say(text, ms = 2600) {
    const box = inMatch() ? $('note') : $('status');
    box.textContent = text;
    box.hidden = !text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (inMatch()) $('note').hidden = true; else renderLobby(); }, ms);
  }

  /* ---------- Buka, tutup, dan kabar dari server ---------- */

  async function open() {
    try {
      viewMod ??= await import('./view.js');
      faces ??= viewMod.portraits(['#8fc7e8', '#5b74c4', '#d9534a', '#6f9a6a', '#9a6bb5', '#3f8f95', '#e0a03b', '#d7819b']);
    } catch (err) {
      console.error('Gulat Hewan gagal dimuat:', err);
      return false;
    }
    send('brawl_open', {}, (ok, res) => {
      if (!ok) return;
      openDialog(dialog.id);
      load(res.brawl);
      if (!inMatch()) $('start').focus({ focusVisible: false });
    });
    return true;
  }
  function lost() {
    if (!dialog.open) return;
    offline = true;
    say('Sinyal terputus. Menyambung lagi…', 60_000);
  }
  function resume() {
    if (!dialog.open) return;
    send('brawl_open', {}, (ok, res) => {
      if (!ok) return dialog.close();
      offline = false;
      offset = null;
      snaps = [];
      me = null;
      $('note').hidden = true;
      return load(res.brawl);
    });
  }

  function load(next) {
    const before = state;
    state = next;
    until = performance.now() + next.ms;
    if (!inMatch()) {
      if (view) dropView();
      dialog.classList.remove('playing');
      renderLobby();
      return;
    }
    dialog.classList.add('playing');
    if (!view) {
      try { view = viewMod.createView(canvasNow()); } catch (err) {
        console.error('WebGL tidak tersedia:', err);
        dialog.close();
        return;
      }
      document.activeElement?.blur();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    const key = JSON.stringify([next.round, next.order]);
    if (key !== setKey && next.order.length) {
      setKey = key;
      snaps = [];
      offset = null;
      me = null;
      trail = [];
      sends.clear();
      view.setRound(next.round, next.order.map(([id, team]) => ({ ...(seat(id) ?? { animal: 'kucing', color: '#999' }), team })));
      makeLabels();
      $('feed').replaceChildren();
    }
    if (before?.phase !== next.phase) {
      count = null;
      keys.clear();
      if (next.phase === 'play') { sound('go'); banner('Mulai!', 900); document.activeElement?.blur(); }
      if (next.phase === 'after') { sound('win'); banner('Selesai!', 1000); }
    }
    renderChips();
    renderCard();
    if (next.phase === 'final' && before?.phase !== 'final') $('again').focus({ focusVisible: device() === 'pad' });
  }
  socket.on('brawl', (next) => { if (dialog.open && state) load(next); });
  socket.on('brawl_s', (snap) => {
    if (!dialog.open || !view || !state.order.length || snap.b.length !== state.order.length) return;
    const now = performance.now() / 1000;
    if (snaps.length && snap.t < snaps.at(-1).t) return; // sisa ronde sebelumnya
    const gap = now - snap.t;
    // Jam dunia: percaya kabar tercepat, lalu mengendur pelan kalau jaringannya melambat
    if (offset === null || state.phase === 'intro' || Math.abs(gap - offset) > 1) offset = gap;
    else offset = gap < offset ? gap : offset + (gap - offset) * 0.02;
    snaps.push({ ...snap, at: now });
    if (snaps.length > 24) snaps.shift();
    correct(snap, now);
    for (const f of snap.f ?? []) effect(f);
  });

  dialog.addEventListener('cancel', (e) => { if (inMatch()) { e.preventDefault(); leave(); } });
  dialog.addEventListener('close', () => {
    if (!state) return;
    state = null;
    offline = false;
    keys.clear();
    dialog.classList.remove('playing');
    dropView();
    if (socket.connected) socket.emit('brawl_close', {});
  });
  function dropView() {
    cancelAnimationFrame(raf);
    view?.dispose();
    view = null;
    setKey = '';
    snaps = [];
    me = null;
    // Kanvas yang konteksnya sudah dilepas tidak bisa dipakai lagi
    const fresh = canvasNow().cloneNode(false);
    canvasNow().replaceWith(fresh);
  }
  function canvasNow() { return dialog.querySelector('[data-b="canvas"]'); }
  /** Keluar di tengah pertandingan butuh dua kali tekan. */
  function leave() {
    if (!inMatch() || state.phase === 'final' || !mine() || performance.now() - quitAt < 3000) return dialog.close();
    quitAt = performance.now();
    return say('Tekan sekali lagi untuk keluar dari pertandingan.', 3000);
  }

  /* ---------- Gerakan sendiri ---------- */

  function steer() {
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const ky = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    const size = Math.max(1, Math.hypot(kx, ky));
    const x = kx / size || stick.x || padMove.x;
    const z = ky / size || stick.y || padMove.y;
    return { x, z };
  }
  function act(bit) {
    if (!live() || !me) return;
    pressed |= bit;
    if (bit === JUMP && !(myFlags & F.held) && jump(me)) sound('jump');
    if (bit === HIT && !me.holds && !(myFlags & (F.ko | F.held | F.stun)) && performance.now() / 1000 - hitAt > 0.42) {
      hitAt = performance.now() / 1000;
      me.vx += Math.sin(me.dir) * 2.4;
      me.vz += Math.cos(me.dir) * 2.4;
      sound('swing');
    }
  }
  /** Cocokkan hewan sendiri dengan perhitungan server. */
  function correct(snap, now) {
    const i = myIndex();
    if (i < 0) return;
    const [x, y, z, dir, flags, , , vx, vz, vy] = snap.b[i];
    const passive = flags & (F.ko | F.held | F.stun | F.out);
    const was = myFlags & (F.ko | F.held | F.stun | F.out);
    if ((flags & F.ko) && !(myFlags & F.ko)) rumble(0.9, 300);
    else if ((flags & F.stun) && !(myFlags & F.stun)) rumble(0.5, 140);
    myFlags = flags;
    if (!me) me = { x, y, z, dir, vx, vy, vz, ko: 0, stun: 0, in: { x: 0, z: 0 }, ground: !(flags & F.air) };
    me.holds = flags & F.holds;
    me.item = flags & F.item;
    if (passive) { me.goal = { x, y, z, dir, vx, vy, vz, now }; return; }
    if (was || me.goal) {
      me.goal = null;
      trail = [];
      Object.assign(me, { vx, vy, vz, ground: !(flags & F.air) });
      return;
    }
    const at = sends.get(snap.n[i]);
    for (const n of sends.keys()) if (n < snap.n[i]) sends.delete(n);
    const then = at === undefined ? null : trail.find((p) => p.t >= at + 0.05);
    const from = then ?? me;
    const err = { x: x - from.x, y: y - from.y, z: z - from.z };
    const far = Math.hypot(err.x, err.z);
    const k = far > 2.5 ? 1 : far > 0.7 ? 0.4 : 0.18;
    const ky = Math.abs(err.y) > 1.2 ? 0.6 : 0;
    for (const p of [me, ...trail]) { p.x += err.x * k; p.z += err.z * k; p.y += err.y * ky; }
  }

  function stepMe(dt, now) {
    if (!me) return;
    if (live()) {
      me.in = steer();
      if (me.goal) {
        const ahead = Math.min(0.15, now - me.goal.now);
        const k = 1 - Math.exp(-20 * dt);
        me.x += (me.goal.x + me.goal.vx * ahead - me.x) * k;
        me.y += (me.goal.y + me.goal.vy * ahead - me.y) * k;
        me.z += (me.goal.z + me.goal.vz * ahead - me.z) * k;
        me.dir += turn(me.dir, me.goal.dir) * k;
        Object.assign(me, { vx: me.goal.vx, vy: me.goal.vy, vz: me.goal.vz });
      } else {
        const w = world(now - offset);
        for (let left = dt; left > 0.0001; left -= 0.02) move(w, me, Math.min(0.02, left));
        trail.push({ t: now, x: me.x, y: me.y, z: me.z });
        if (trail.length > 90) trail.shift();
      }
      if (pressed || (now - sentAt) * 1000 > SEND_MS) {
        sentAt = now;
        seq += 1;
        sends.set(seq, now);
        socket.emit('brawl_in', { x: +me.in.x.toFixed(2), z: +me.in.z.toFixed(2), p: pressed, n: seq });
        pressed = 0;
      }
    } else { // pembukaan atau ronde sudah selesai: ikuti server
      const s = snaps.at(-1)?.b[myIndex()];
      if (s) { const k = 1 - Math.exp(-14 * dt); me.x += (s[0] - me.x) * k; me.y += (s[1] - me.y) * k; me.z += (s[2] - me.z) * k; me.dir += turn(me.dir, s[3]) * k; me.vx = s[7]; me.vz = s[8]; }
    }
  }

  /* ---------- Gambar ---------- */

  function bodiesAt(t) {
    let b = snaps.at(-1);
    let a = b;
    for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].t <= t) { a = snaps[i - 1]; b = snaps[i]; break; }
    const k = b.t > a.t ? Math.max(0, Math.min(1.5, (t - a.t) / (b.t - a.t))) : 1;
    const mix = (p, q) => (Math.abs(q - p) > 3 ? q : p + (q - p) * k); // lompatan jauh = dipindahkan, bukan berjalan
    const bodies = b.b.map((q, i) => {
      const p = a.b[i];
      const f = q[4];
      const moved = Math.hypot(q[0] - p[0], q[2] - p[2]) > 3;
      return {
        x: moved ? q[0] : mix(p[0], q[0]), y: moved ? q[1] : mix(p[1], q[1]), z: moved ? q[2] : mix(p[2], q[2]), dir: p[3] + turn(p[3], q[3]) * Math.min(1, k), vx: q[7], vz: q[8],
        ko: Boolean(f & F.ko), held: Boolean(f & F.held), holds: Boolean(f & F.holds), air: Boolean(f & F.air), out: Boolean(f & F.out), hit: Boolean(f & F.hit), stun: Boolean(f & F.stun), item: Boolean(f & F.item), king: Boolean(f & F.king),
      };
    });
    const old = new Map(a.i.map((i) => [i[0], i]));
    const items = b.i.map((q) => { const p = old.get(q[0]) ?? q; return { id: q[0], k: q[1], x: mix(p[2], q[2]), y: mix(p[3], q[3]), z: mix(p[4], q[4]) }; });
    return { bodies, items, ball: b.q && { x: mix(a.q[0], b.q[0]), y: mix(a.q[1], b.q[1]), z: mix(a.q[2], b.q[2]) } };
  }

  function frame(stamp) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0.001, (stamp - last) / 1000));
    last = stamp;
    const box = canvasNow().getBoundingClientRect();
    if (!snaps.length || !box.width || !box.height) return;
    view.resize(Math.round(box.width), Math.round(box.height));
    const now = performance.now() / 1000;
    const t = ['play', 'after'].includes(state.phase) ? Math.min(now - offset, snaps.at(-1).t + 0.5) : snaps.at(-1).t;
    stepMe(dt, now);
    const w = bodiesAt(state.phase === 'intro' ? t : t - DELAY);
    const i = myIndex();
    if (me && w.bodies[i]) {
      const s = w.bodies[i];
      const f = myFlags;
      Object.assign(s, { x: me.x, y: me.y, z: me.z, dir: me.dir, vx: me.vx, vz: me.vz, air: !me.goal && !me.ground, ko: Boolean(f & F.ko), held: Boolean(f & F.held), holds: Boolean(f & F.holds), stun: Boolean(f & F.stun), out: Boolean(f & F.out), item: Boolean(f & F.item), hit: now - hitAt < 0.25 });
      if (me.goal) s.air = Boolean(f & F.air);
    }
    // Yang diangkat selalu menempel di tangan pengangkatnya, walau salah satunya digambar lebih awal
    w.bodies.forEach((s) => {
      if (!s.held || s.out) return;
      const by = w.bodies.filter((o) => o.holds && !o.out).sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
      if (by) { Object.assign(s, { x: by.x, y: by.y + 1.8, z: by.z, dir: by.dir }); }
    });
    const shown = world(t);
    view.draw({
      ...w, t, me: i, table: tableAt(state.round, t), floor: i >= 0 ? floorAt(shown, w.bodies[i].x, w.bodies[i].z) : 0,
      attacks: (snaps.at(-1).c ?? []).map((c) => (c[1] ? { id: c[0], k: 'ekor', at: c[2], dur: c[3], way: c[4] } : { id: c[0], k: 'cakar', at: c[2], x: c[3], z: c[4] })),
    }, dt, stamp);
    w.bodies.forEach((s, n) => {
      const tag = labels[n];
      if (!tag) return;
      tag.hidden = s.out;
      if (s.out) return;
      const p = view.project(s.x, s.y + (s.held || s.ko ? 1.9 : 2.75), s.z);
      tag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    hud(t);
  }

  /* ---------- Tulisan di layar ---------- */

  function makeLabels() {
    labels = state.order.map(([key, team]) => {
      const s = seat(key);
      const tag = el('span', { className: key === state.me ? 'you' : '', textContent: key === state.me ? `${s.name} (kamu)` : s?.name ?? '' });
      tag.style.setProperty('--c', s ? shirt(s, team) : '#999');
      return tag;
    });
    $('labels').replaceChildren(...labels);
  }
  const teamOf = (key) => state.order.find(([k]) => k === key)?.[1];
  function renderChips() {
    const list = [...state.seats].filter((s) => s.here || s.points);
    $('chips').replaceChildren(...list.map((s) => {
      const chip = el('div', { className: `b-chip${s.key === state.me ? ' you' : ''}` }, el('img', { src: faces[s.animal], alt: '' }), el('b', { textContent: s.name }), el('small', { textContent: `${s.points} poin` }));
      chip.dataset.key = s.key;
      chip.style.setProperty('--c', shirt(s, teamOf(s.key)));
      return chip;
    }));
    $('round').textContent = `Ronde ${state.round + 1}/${MODES.length}`;
    $('watch').hidden = state.order.some(([k]) => k === state.me) || state.phase === 'final';
  }
  let hudKey = '';
  function hud(t) {
    const mode = MODES[state.round];
    const snap = snaps.at(-1);
    const left = Math.max(0, Math.ceil(mode.sec - t));
    const clock = mode.id === 'gulat' && t > mode.sec ? 'Meja runtuh!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const score = mode.teams ? `${snap.g[0]} - ${snap.g[1]}` : '';
    const more = snap.b.map((b) => `${b[4] & F.out ? 'x' : ''}${mode.id === 'raja' ? Math.floor(b[6]) : ''}`).join();
    const grab = myFlags & F.holds ? 'Lempar' : myFlags & F.item ? (mode.id === 'ikan' ? 'Lempar' : 'Lepas') : 'Pegang';
    const jumpText = myFlags & F.held ? 'Berontak' : 'Lompat';
    const key = [clock, score, more, grab, jumpText, state.phase, device(), isTouch(), padNames().a].join('|');
    if (key !== hudKey) {
      hudKey = key;
      $('time').textContent = clock;
      $('score').hidden = !score;
      $('score').replaceChildren(...(score ? [el('b', { textContent: snap.g[0] }), ' - ', el('b', { textContent: snap.g[1] })] : []));
      for (const chip of $('chips').children) {
        const i = state.order.findIndex(([k]) => k === chip.dataset.key);
        const b = snap.b[i];
        if (!b) continue;
        chip.classList.toggle('out', Boolean(b[4] & F.out) && mode.fall === 'out');
        if (mode.id === 'raja' && state.phase === 'play') chip.lastChild.textContent = `${Math.floor(b[6])} detik`;
      }
      $('grab').textContent = grab;
      $('jump').textContent = jumpText;
      const touch = isTouch() && !device();
      const playing = live() && myIndex() >= 0;
      $('touch').hidden = !touch || !playing;
      const n = padNames();
      $('help').hidden = touch || !playing;
      $('help').textContent = device() === 'pad'
        ? `Stick: jalan    ${n.a}: ${jumpText.toLowerCase()}    ${n.x}: pukul    ${n.y}: ${grab.toLowerCase()}`
        : `WASD: jalan    Spasi: ${jumpText.toLowerCase()}    J / klik: pukul    E / klik kanan: ${grab.toLowerCase()}`;
    }
    const wait = Math.ceil((until - performance.now()) / 1000);
    if (state.phase === 'intro' && wait !== count) {
      count = wait;
      $('count').textContent = wait > 0 ? wait : '';
      if (wait > 0 && wait <= 3) sound('tick');
    }
  }

  function renderCard() {
    const card = $('card');
    const mode = MODES[state.round];
    const { phase } = state;
    card.hidden = phase === 'play' || phase === 'after';
    card.classList.toggle('low', phase === 'intro');
    $('actions').hidden = phase !== 'final';
    $('count').hidden = phase !== 'intro';
    const body = $('cardBody');
    if (phase === 'intro') {
      const team = teamOf(state.me);
      body.replaceChildren(...[
        el('small', { textContent: `Ronde ${state.round + 1} dari ${MODES.length}` }), el('h3', { textContent: mode.name }), el('p', { textContent: mode.rule }),
        team === 0 || team === 1 ? Object.assign(el('p', { className: 'b-team', textContent: `Kamu di ${TEAMS[team].name}${mode.id === 'bola' ? `, serang gawang ${TEAMS[1 - team].name.slice(4)}` : ''}` }), { style: `--c:${TEAMS[team].color}` }) : null,
      ].filter(Boolean));
    } else if (phase === 'result' && state.last) {
      const names = state.last.winners.map((k) => seat(k)?.name).filter(Boolean);
      const rows = [...state.seats].filter((s) => s.here || s.points).sort((a, b) => b.points - a.points);
      body.replaceChildren(el('small', { textContent: mode.name }), el('h3', { textContent: state.last.title ?? (names.length ? `${names[0]} menang!` : 'Tidak ada pemenang') }), table(rows, state.last.points));
      sound(state.last.winners.includes(state.me) ? 'win' : 'score');
    } else if (phase === 'final') {
      const rows = [...state.seats].filter((s) => s.here || s.points).sort((a, b) => b.points - a.points);
      const top = rows.filter((s) => s.points === rows[0]?.points);
      body.replaceChildren(el('small', { textContent: 'Juara Gulat Hewan' }),
        el('div', { className: 'b-podium' }, ...top.slice(0, 4).map((s) => el('img', { src: faces[s.animal], alt: '' }))),
        el('h3', { textContent: `${top.map((s) => s.name).join(' & ')}${top.length > 1 ? ' seri!' : '!'}` }), table(rows, null));
    }
  }
  const table = (rows, gain) => el('ol', { className: 'b-rank' }, ...rows.map((s) => {
    const li = el('li', { className: s.key === state.me ? 'you' : '' }, el('img', { src: faces[s.animal], alt: '' }), el('span', { textContent: s.name }), el('em', { textContent: gain?.[s.key] ? `+${gain[s.key]}` : '' }), el('b', { textContent: s.points }));
    return li;
  }));

  let bannerTimer = 0;
  function banner(text, ms) {
    $('banner').textContent = text;
    $('banner').classList.add('on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), ms);
  }
  function feed(...parts) {
    const line = el('p', {}, ...parts);
    $('feed').append(line);
    while ($('feed').children.length > 3) $('feed').firstChild.remove();
    setTimeout(() => line.remove(), 4500);
  }
  function shout(f, text) {
    const p = view.project(f.x, f.y + 1, f.z);
    const pop = el('i', { textContent: text });
    pop.style.left = `${p.x}px`;
    pop.style.top = `${p.y}px`;
    $('pops').append(pop);
    setTimeout(() => pop.remove(), 650);
  }
  function effect(f) {
    view.hit(f);
    const name = (key) => el('b', { textContent: seat(key)?.name ?? 'Seseorang' });
    if (f.k === 'hit') { sound(f.big ? 'big' : 'hit'); shout(f, f.big ? 'BUAGH!' : SHOUTS[Math.floor(Math.random() * SHOUTS.length)]); }
    else if (f.k === 'jump') { if (Math.hypot(f.x - (me?.x ?? 99), f.z - (me?.z ?? 99)) > 1) sound('hop'); }
    else if (f.k === 'score') { sound('score'); if (f.goal) banner(`Gol ${TEAMS[f.team].name}!`, 1400); else shout(f, '+1'); }
    else if (f.k === 'ko') { sound('ko'); if (f.by) feed(name(f.by), ' membuat ', name(f.id), ' pingsan'); }
    else if (f.k === 'out') {
      sound('out');
      if (f.by && f.by !== f.id) feed(name(f.by), ' menjatuhkan ', name(f.id));
      else feed(name(f.id), ' jatuh dari meja');
      if (f.id === state.me) say(MODES[state.round].fall === 'out' ? 'Kamu jatuh! Lihat siapa yang bertahan.' : 'Kamu jatuh! Sebentar lagi kembali.', 2200);
    } else sound(f.k);
  }

  /* ---------- Layar pilih hewan ---------- */

  const picks = Object.entries(ANIMALS).map(([id, name]) => {
    const b = el('button', { type: 'button' }, el('img', { alt: '' }), el('b', { textContent: name }), el('small', {}));
    b.dataset.animal = id;
    b.addEventListener('click', () => send('brawl_animal', { animal: id }));
    return b;
  });
  $('animals').replaceChildren(...picks);
  $('modes').replaceChildren(...MODES.map((m) => el('li', { textContent: m.name })));
  function renderLobby() {
    if (!state) return;
    const mineNow = mine();
    for (const b of picks) {
      const owner = state.seats.find((s) => s.animal === b.dataset.animal);
      const img = b.querySelector('img');
      if (img.src !== faces[b.dataset.animal]) img.src = faces[b.dataset.animal];
      b.setAttribute('aria-pressed', owner === mineNow && Boolean(owner));
      b.disabled = Boolean(owner) && !owner.bot && owner !== mineNow;
      b.style.setProperty('--c', owner?.color ?? 'transparent');
      b.lastChild.textContent = owner ? (owner.bot ? 'Komputer' : owner === mineNow ? 'Kamu' : owner.name) : '';
    }
    $('bots').checked = state.bots;
    const people = state.seats.filter((s) => !s.bot).length;
    $('start').disabled = !mineNow || state.seats.length < 2;
    $('status').hidden = false;
    $('status').textContent = state.seats.length < 2 ? 'Ajak teman membuka Gulat Hewan, atau nyalakan lawan komputer.' : `${people} orang${state.seats.length > people ? ` dan ${state.seats.length - people} komputer` : ''} siap bermain.`;
  }
  $('bots').addEventListener('change', () => send('brawl_bots', { on: $('bots').checked }));
  $('start').addEventListener('click', () => send('brawl_start', {}));
  $('again').addEventListener('click', () => send('brawl_start', {}));
  $('done').addEventListener('click', () => dialog.close());
  $('exit').addEventListener('click', leave);

  /* ---------- Layar sentuh dan mouse ---------- */

  const stage = $('stage');
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0) act(HIT);
      if (e.button === 2) act(GRAB);
      return;
    }
    if (stick.id !== null || e.clientX > window.innerWidth * 0.55) return;
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    stage.setPointerCapture(e.pointerId);
    Object.assign($('stick').style, { left: `${e.clientX}px`, top: `${e.clientY}px` });
    $('stick').classList.add('on');
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.x0;
    const dy = e.clientY - stick.y0;
    const d = Math.hypot(dx, dy);
    const k = d > 8 ? Math.min(1, d / 46) / d : 0;
    stick.x = dx * k;
    stick.y = dy * k;
    $('stick').firstElementChild.style.transform = `translate(${stick.x * 40}px, ${stick.y * 40}px)`;
  });
  const release = (e) => {
    if (e.pointerId !== stick.id) return;
    Object.assign(stick, { id: null, x: 0, y: 0 });
    $('stick').classList.remove('on');
    $('stick').removeAttribute('style');
    $('stick').firstElementChild.style.transform = '';
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const [name, bit] of [['jump', JUMP], ['hit', HIT], ['grab', GRAB]]) {
    $(name).addEventListener('pointerdown', (e) => { e.preventDefault(); act(bit); });
  }

  return {
    open, lost, resume, say,
    get isOpen() { return dialog.open; },
    get inPlay() { return inMatch() && state.phase !== 'final'; },
    get covers() { return Boolean(view); },
    /** Hasil: true kalau tombolnya dipakai di sini. */
    key(e) {
      if (!inMatch() || state.phase === 'final' || e.ctrlKey || e.metaKey || e.altKey) return false;
      const dir = DIRS[e.code] ?? DIRS[e.key];
      const bit = ACTIONS[e.code] ?? (e.key === 'Enter' ? HIT : 0);
      if (!dir && !bit) return false;
      if (bit && document.activeElement?.matches('button') && ['Enter', 'Space'].includes(e.code)) return false; // tombol yang sengaja dipilih
      e.preventDefault();
      if (dir) { keys.add(dir); document.activeElement?.blur(); } else if (!e.repeat) act(bit);
      return true;
    },
    keyUp(e) { keys.delete(DIRS[e.code] ?? DIRS[e.key]); },
    clear() { keys.clear(); },
    quiet() { padMove = { x: 0, y: 0 }; },
    pad({ move: m, pressed: p }) {
      padMove = m;
      if (p.a) act(JUMP);
      if (p.x) act(HIT);
      if (p.y || p.b || p.rb) act(GRAB);
      if (p.menu) leave();
    },
  };
}
