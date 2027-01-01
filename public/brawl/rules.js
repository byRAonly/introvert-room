// Aturan "Gulat Hewan": fisika sederhana dan enam mode. Dijalankan server; klien memakai move() untuk menggerakkan
// hewannya sendiri tanpa menunggu kabar server. Satuan: meter mainan; (x, z) = permukaan meja, y = ke atas.

export const TABLE = 8.4; // jari-jari meja
export const BODY = 0.6; // jari-jari badan
export const STEP = 1 / 30;
export const MAX = 8; // pemain, termasuk komputer
const SPEED = 5.4;
const ACCEL = 34;
const GRAVITY = 24;
const JUMP = 8.6;
const FALL = -7; // di bawah ini dianggap jatuh

export const ANIMALS = { kucing: 'Kucing', anjing: 'Anjing', kelinci: 'Kelinci', beruang: 'Beruang', rubah: 'Rubah', bebek: 'Bebek', penguin: 'Penguin', katak: 'Katak' };

/** `sec` = lama ronde; `fall` = 'out' (gugur) atau 'back' (kembali setelah jatuh). Urutannya = urutan ronde. */
export const MODES = [
  { id: 'gulat', name: 'Gulat Meja', rule: 'Pukul sampai pingsan, angkat, lalu lempar ke luar meja. Yang terakhir bertahan menang.', sec: 60, fall: 'out', hammer: true },
  { id: 'raja', name: 'Raja Bantal', rule: 'Berdiri paling dekat ke tengah bantal. Yang paling lama jadi raja menang.', sec: 60, fall: 'back' },
  { id: 'susut', name: 'Meja Menyusut', rule: 'Pinggir meja runtuh sedikit demi sedikit. Jangan sampai ikut jatuh!', sec: 62, fall: 'out', hammer: true },
  { id: 'ikan', name: 'Rebutan Ikan', rule: 'Pegang ikan, bawa ke keranjang timmu. Tim dengan ikan terbanyak menang.', sec: 70, fall: 'back', teams: true },
  { id: 'bola', name: 'Sepak Bola Hewan', rule: 'Dorong atau pukul bola ke gawang lawan. Gol terbanyak menang.', sec: 75, fall: 'back', teams: true, fence: true },
  { id: 'cakar', name: 'Kabur dari Kucing Raksasa', rule: 'Hindari lingkaran merah, lompati ekornya. Semua yang selamat dapat poin!', sec: 45, fall: 'out', coop: true },
];
export const TEAMS = [{ name: 'Tim Biru', color: '#5b8fe0' }, { name: 'Tim Merah', color: '#e0605b' }];
export const PILLOW = { r: 2.7, h: 0.75, throne: 1.7 };
export const BASKET = { x: 6.3, r: 1.35 }; // tim 0 di kiri, tim 1 di kanan
export const GOAL = { x: 7.3, half: 1.8 }; // tim 0 menjaga gawang kiri
export const BALL = 0.8;
export const TAIL = 0.75; // setengah tebal ekor kucing raksasa
const MUG = { k: 'cangkir', x: -5.1, z: -3.6, r: 1.15 };
const BOOKS = { k: 'buku', x: 4.9, z: -3.6, r: 1.45 };
const LAMP = { k: 'lampu', x: 0, z: -6, r: 0.55 };
/** Benda yang menghalangi, per mode. */
export const PROPS = { gulat: [MUG, BOOKS, LAMP], raja: [LAMP], susut: [], ikan: [LAMP], bola: [], cakar: [MUG, BOOKS] };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hyp = Math.hypot;
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const modeOf = (w) => MODES[w.mode];

/** Tinggi lantai di satu titik; -Infinity di luar meja. */
export function floorAt(w, x, z) {
  const d = hyp(x, z);
  if (d > w.R) return -Infinity;
  if (MODES[w.mode].id === 'raja' && d < PILLOW.r) {
    const f = Math.min(1, (1 - d / PILLOW.r) * 2.2);
    return PILLOW.h * f * f * (3 - 2 * f);
  }
  return 0;
}

/** Gerakkan satu badan: kendali, gravitasi, perabot, pagar, dan lantai. `b.in` = { x, z } arah jalan. */
export function move(w, b, dt) {
  const free = b.ko <= 0 && b.stun <= 0;
  const sp = SPEED * (b.holds ? 0.66 : b.item ? 0.8 : 1);
  const grip = free ? (b.ground ? 1 : 0.4) : 0;
  if (grip) {
    const dx = b.in.x * sp - b.vx;
    const dz = b.in.z * sp - b.vz;
    const d = hyp(dx, dz);
    const f = d ? Math.min(1, (ACCEL * grip * dt) / d) : 0;
    b.vx += dx * f;
    b.vz += dz * f;
    if (hyp(b.in.x, b.in.z) > 0.15) b.dir += turn(b.dir, Math.atan2(b.in.x, b.in.z)) * (1 - Math.exp(-16 * dt));
  } else if (b.ground) {
    const f = Math.exp(-(b.ko > 0 ? 4.5 : 3) * dt);
    b.vx *= f;
    b.vz *= f;
  }
  b.vy -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  if (b.y > -0.3 && b.y < 1.5) {
    for (const p of PROPS[modeOf(w).id]) {
      const dx = b.x - p.x;
      const dz = b.z - p.z;
      const d = hyp(dx, dz) || 0.01;
      if (d < p.r + BODY * 0.8) {
        const k = (p.r + BODY * 0.8) / d;
        b.x = p.x + dx * k;
        b.z = p.z + dz * k;
      }
    }
  }
  const r = hyp(b.x, b.z);
  if (modeOf(w).fence && r > w.R - BODY) {
    const k = (w.R - BODY) / r;
    const out = (b.vx * b.x + b.vz * b.z) / r;
    if (out > 0) { b.vx -= (b.x / r) * out * 1.4; b.vz -= (b.z / r) * out * 1.4; }
    b.x *= k;
    b.z *= k;
  }
  // Yang sudah jatuh tidak menembus meja dari samping
  if (b.y < -0.5 && r < w.R + BODY && !modeOf(w).fence) {
    const k = (w.R + BODY) / (r || 0.01);
    b.x *= k;
    b.z *= k;
  }
  const floor = floorAt(w, b.x, b.z);
  // Menempel ke lantai saat menuruni bantal, supaya tidak terhitung melayang
  const stick = b.ground && b.vy <= 0 && b.y - floor < 0.25;
  if (b.y > floor - 0.5 && b.vy <= 0.01 && (b.y <= floor || stick)) {
    b.y = floor;
    b.vy = 0;
    b.ground = true;
  } else b.ground = false;
}

export function jump(b) {
  if (!b.ground || b.ko > 0 || b.stun > 0) return false;
  b.vy = b.holds ? JUMP * 0.72 : JUMP;
  b.ground = false;
  return true;
}

const spawnAt = (i, n, r = 5) => {
  const a = (i / n) * Math.PI * 2 + 0.4;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r };
};

function place(w, b) {
  const i = w.bodies.indexOf(b);
  let at = spawnAt(i, w.bodies.length, modeOf(w).id === 'raja' ? 5.6 : 4.6);
  if (b.team !== null) {
    const mates = w.bodies.filter((o) => o.team === b.team);
    at = { x: b.team ? 4 : -4, z: (mates.indexOf(b) - (mates.length - 1) / 2) * 1.7 };
  }
  Object.assign(b, { x: at.x, y: 0, z: at.z, vx: 0, vy: 0, vz: 0, dir: Math.atan2(-at.x, -at.z), ground: true, ko: 0, stun: 0, hp: 100, back: 0 });
}

/** `seats` = [{ id }]; urutannya menentukan letak dan tim. */
export function createWorld(seats, mode, rnd = Math.random) {
  const w = { mode, t: 0, R: TABLE, next: 0, bodies: [], items: [], ball: null, goals: [0, 0], order: [], cat: null, over: false, late: 0, fx: [], serial: 1, rnd };
  seats.forEach(({ id }, i) => w.bodies.push({
    id, team: MODES[mode].teams ? i % 2 : null, in: { x: 0, z: 0 }, press: { jump: 0, hit: 0, grab: 0 },
    holds: null, heldBy: null, heldFor: 0, free: 0, item: null, hitAt: -9, struck: true, hurtAt: -9, lastHit: null, out: false, gone: false, king: 0, kos: 0,
  }));
  w.bodies.forEach((b) => place(w, b));
  if (MODES[mode].id === 'ikan') for (let i = 0; i < 3; i++) dropItem(w, 'ikan');
  if (MODES[mode].id === 'bola') resetBall(w);
  if (MODES[mode].id === 'cakar') w.cat = { next: 2.2, attacks: [] };
  w.next = 9;
  return w;
}

const fx = (w, k, at, more) => w.fx.push({ k, x: +at.x.toFixed(2), y: +at.y.toFixed(2), z: +at.z.toFixed(2), ...more });
const byId = (w, id) => w.bodies.find((b) => b.id === id);

function dropItem(w, k) {
  const a = w.rnd() * Math.PI * 2;
  const r = k === 'ikan' ? w.rnd() * 2.6 : w.rnd() * Math.min(4, w.R * 0.6);
  w.items.push({ id: w.serial++, k, x: Math.sin(a) * r, y: 7, z: Math.cos(a) * r, vx: 0, vy: 0, vz: 0, uses: 4, ground: false });
}
function resetBall(w) {
  w.ball = { x: 0, y: 6, z: 0, vx: (w.rnd() - 0.5) * 1.5, vy: 0, vz: (w.rnd() < 0.5 ? -1 : 1) * (2 + w.rnd() * 3) };
}

function letGo(w, b) {
  const v = b.holds && byId(w, b.holds);
  if (v) Object.assign(v, { heldBy: null, free: 0, heldFor: 0 });
  b.holds = null;
  return v;
}
function dropCarried(w, b) {
  letGo(w, b);
  const item = b.item && w.items.find((i) => i.id === b.item);
  if (item) Object.assign(item, { vx: b.vx, vy: 3, vz: b.vz, ground: false });
  b.item = null;
}

function knockOut(w, b, sec) {
  if (b.ko > 0) return;
  b.ko = sec;
  b.hp = 100;
  b.kos++;
  dropCarried(w, b);
  fx(w, 'ko', b, { id: b.id, by: b.lastHit });
}

function hurt(w, b, { x, z, up, damage, by, stun = 0.28 }) {
  if (b.out) return;
  const holder = b.heldBy && byId(w, b.heldBy);
  if (holder) letGo(w, holder);
  b.vx = x;
  b.vz = z;
  b.vy = Math.max(b.vy, up);
  b.ground = false;
  b.stun = Math.max(b.stun, stun);
  b.hurtAt = w.t;
  if (by) b.lastHit = by;
  b.hp -= damage;
  if (b.hp <= 0) knockOut(w, b, 2.6 + Math.min(1.4, b.kos * 0.35));
  else if (b.holds || damage >= 30) dropCarried(w, b);
}

const ahead = (b, o, reach, spread) => {
  const dx = o.x - b.x;
  const dz = o.z - b.z;
  const d = hyp(dx, dz);
  return d < reach && Math.abs(o.y - b.y) < 1.3 && (d < 0.75 || Math.abs(turn(b.dir, Math.atan2(dx, dz))) < spread);
};

function strike(w, b) {
  const hammer = b.item && w.items.find((i) => i.id === b.item && i.k === 'palu');
  const flying = !b.ground;
  let hit = false;
  for (const o of w.bodies) {
    if (o === b || o.out || o.heldBy === b.id || (b.team !== null && o.team === b.team) || !ahead(b, o, hammer ? 2.1 : 1.65, hammer ? 1.3 : 1.05)) continue;
    const power = (hammer ? 10 : flying ? 5.5 : 3.2) * (o.ko > 0 ? 0.6 : 1);
    hurt(w, o, { x: Math.sin(b.dir) * power, z: Math.cos(b.dir) * power, up: hammer ? 5 : 1.8, damage: o.ko > 0 ? 0 : hammer ? 60 : flying ? 34 : 26, by: b.id });
    fx(w, 'hit', { x: (b.x + o.x) / 2, y: o.y + 1.1, z: (b.z + o.z) / 2 }, { big: Boolean(hammer) || flying });
    hit = true;
  }
  const { ball } = w;
  if (ball && hyp(ball.x - b.x, ball.z - b.z) < 2.1 && ball.y - b.y < 1.6 && Math.abs(turn(b.dir, Math.atan2(ball.x - b.x, ball.z - b.z))) < 1.3) {
    Object.assign(ball, { vx: Math.sin(b.dir) * 9.5, vz: Math.cos(b.dir) * 9.5, vy: 3.6 });
    fx(w, 'hit', ball, { big: false });
  }
  if (hammer && hit && --hammer.uses <= 0) {
    w.items.splice(w.items.indexOf(hammer), 1);
    b.item = null;
  }
}

function grab(w, b) {
  const fwd = { x: Math.sin(b.dir), z: Math.cos(b.dir) };
  if (b.holds) { // lempar
    const v = letGo(w, b);
    Object.assign(v, { x: b.x + fwd.x * 0.6, z: b.z + fwd.z * 0.6, vx: fwd.x * 9.4 + b.vx * 0.3, vz: fwd.z * 9.4 + b.vz * 0.3, vy: 5, ground: false, lastHit: b.id });
    v.stun = Math.max(v.stun, 0.75);
    fx(w, 'throw', v);
    return;
  }
  const mine = b.item && w.items.find((i) => i.id === b.item);
  if (mine) {
    Object.assign(mine, { vx: fwd.x * 8 + b.vx * 0.4, vz: fwd.z * 8 + b.vz * 0.4, vy: 4, ground: false });
    b.item = null;
    fx(w, 'throw', mine);
    return;
  }
  const near = (list, reach) => list.filter((o) => ahead(b, o, reach, 1.5)).sort((p, q) => hyp(p.x - b.x, p.z - b.z) - hyp(q.x - b.x, q.z - b.z))[0];
  const foes = w.bodies.filter((o) => o !== b && !o.out && !o.heldBy && !o.holds && (b.team === null || o.team !== b.team));
  const item = near(w.items.filter((i) => !w.bodies.some((o) => o.item === i.id)), 1.7);
  const foe = near(foes.filter((o) => o.ko > 0), 1.8) ?? (item ? null : near(foes, 1.45));
  if (foe) {
    dropCarried(w, foe);
    Object.assign(foe, { heldBy: b.id, heldFor: 0, free: 0 });
    b.holds = foe.id;
    fx(w, 'grab', b);
  } else if (item) {
    b.item = item.id;
    fx(w, 'grab', b);
  }
}

function leave(w, b) {
  dropCarried(w, b);
  const holder = b.heldBy && byId(w, b.heldBy);
  if (holder) letGo(w, holder);
  fx(w, 'out', { x: b.x, y: -2, z: b.z }, { id: b.id, by: w.t - b.hurtAt < 5 || b.ko > 0 ? b.lastHit : null });
  b.out = true;
  b.lastHit = null;
  if (modeOf(w).fall === 'out' || b.gone) w.order.push(b.id);
  else b.back = w.t + 2;
}

/** Pemain menutup permainannya atau putus. */
export function remove(w, id) {
  const b = byId(w, id);
  if (!b || b.gone) return;
  b.gone = true;
  if (!b.out) leave(w, b);
  else if (!w.order.includes(id)) w.order.push(id);
}

function stepBody(w, b, dt) {
  for (const key of ['ko', 'stun']) b[key] = Math.max(0, b[key] - dt);
  if (w.t - b.hurtAt > 2.5 && b.ko <= 0) b.hp = Math.min(100, b.hp + 9 * dt);
  const { press } = b;
  b.press = { jump: 0, hit: 0, grab: 0 };
  if (b.heldBy) {
    const h = byId(w, b.heldBy);
    b.heldFor += dt;
    if (b.ko <= 0) b.free += 0.3 * dt + 0.15 * Math.min(2, press.jump + press.hit + press.grab);
    if (b.free >= 1 || b.heldFor > 6) { // lepas dari pegangan
      letGo(w, h);
      h.stun = Math.max(h.stun, 0.5);
      Object.assign(b, { vx: -Math.sin(h.dir) * 3, vz: -Math.cos(h.dir) * 3, vy: 4, ground: false });
      fx(w, 'free', b);
    } else {
      Object.assign(b, { x: h.x, y: h.y + 1.8, z: h.z, vx: 0, vy: 0, vz: 0, dir: h.dir, ground: false });
      return;
    }
  }
  const able = b.ko <= 0 && b.stun <= 0;
  if (able) {
    if (press.jump && jump(b)) fx(w, 'jump', b);
    if (press.hit && !b.holds && w.t - b.hitAt > 0.42) {
      b.hitAt = w.t;
      b.struck = false;
      b.vx += Math.sin(b.dir) * 2.4; // sedikit maju
      b.vz += Math.cos(b.dir) * 2.4;
    }
    if (press.grab) grab(w, b);
  }
  if (!b.struck && w.t - b.hitAt > 0.09) {
    b.struck = true;
    if (able) strike(w, b);
  }
  move(w, b, dt);
}

function collide(w) {
  const list = w.bodies.filter((b) => !b.out && !b.heldBy);
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    if (Math.abs(a.y - b.y) > 1.5) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = hyp(dx, dz) || 0.01;
    const gap = BODY * 1.75 - d;
    if (gap <= 0) return;
    const nx = dx / d;
    const nz = dz / d;
    a.x -= nx * gap * 0.5;
    a.z -= nz * gap * 0.5;
    b.x += nx * gap * 0.5;
    b.z += nz * gap * 0.5;
    const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rel < 0) {
      const k = rel * 0.55;
      a.vx += nx * k; a.vz += nz * k;
      b.vx -= nx * k; b.vz -= nz * k;
    }
  }));
}

function stepItems(w, dt) {
  const fish = modeOf(w).id === 'ikan';
  for (const it of [...w.items]) {
    const by = w.bodies.find((b) => b.item === it.id);
    if (by) Object.assign(it, { x: by.x + Math.sin(by.dir) * 0.55, y: by.y + 1.5, z: by.z + Math.cos(by.dir) * 0.55, ground: false });
    else if (!it.ground) {
      it.vy -= GRAVITY * 0.8 * dt;
      it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
      const floor = floorAt(w, it.x, it.z) + 0.3;
      if (it.y <= floor && it.y > floor - 0.8) {
        it.y = floor;
        it.vx *= 0.5; it.vz *= 0.5;
        it.vy = Math.abs(it.vy) > 2.5 ? -it.vy * 0.35 : 0;
        if (!it.vy && hyp(it.vx, it.vz) < 0.6) it.ground = true;
      }
    } else if (floorAt(w, it.x, it.z) === -Infinity) it.ground = false; // pijakannya runtuh
    if (it.y < FALL) {
      w.items.splice(w.items.indexOf(it), 1);
      if (fish) dropItem(w, 'ikan');
      continue;
    }
    if (!fish) continue;
    const team = [0, 1].find((n) => hyp(it.x - (n ? BASKET.x : -BASKET.x), it.z) < BASKET.r && it.y < 2.6);
    if (team === undefined || (by && by.team !== team)) continue;
    w.goals[team]++;
    if (by) by.item = null;
    w.items.splice(w.items.indexOf(it), 1);
    fx(w, 'score', it, { team });
    dropItem(w, 'ikan');
  }
}

function stepBall(w, dt) {
  const q = w.ball;
  q.vy -= GRAVITY * 0.8 * dt;
  q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
  if (q.y < BALL) { q.y = BALL; q.vy = q.vy < -2 ? -q.vy * 0.55 : 0; }
  const drag = Math.exp(-0.55 * dt);
  q.vx *= drag; q.vz *= drag;
  for (const b of w.bodies) {
    if (b.out || b.heldBy) continue;
    const dx = q.x - b.x;
    const dz = q.z - b.z;
    const d = hyp(dx, dz) || 0.01;
    if (d > BALL + BODY || q.y - b.y > 2.2) continue;
    const nx = dx / d;
    const nz = dz / d;
    q.x = b.x + nx * (BALL + BODY);
    q.z = b.z + nz * (BALL + BODY);
    const rel = (b.vx - q.vx) * nx + (b.vz - q.vz) * nz;
    if (rel > 0) { q.vx += nx * rel * 1.35; q.vz += nz * rel * 1.35; }
  }
  const r = hyp(q.x, q.z);
  if (Math.abs(q.x) > GOAL.x && Math.abs(q.z) < GOAL.half) {
    const team = q.x > 0 ? 0 : 1;
    w.goals[team]++;
    fx(w, 'score', q, { team, goal: true });
    resetBall(w);
    for (const b of w.bodies) if (!b.gone) { dropCarried(w, b); b.heldBy = null; b.out = false; place(w, b); b.stun = 1; }
  } else if (r > w.R - BALL) {
    const nx = q.x / r;
    const nz = q.z / r;
    const out = q.vx * nx + q.vz * nz;
    if (out > 0) { q.vx -= nx * out * 1.75; q.vz -= nz * out * 1.75; }
    q.x = nx * (w.R - BALL);
    q.z = nz * (w.R - BALL);
  }
}

/** Letak ekor yang sedang menyapu (garis selebar meja), atau null. */
export const tailZ = (a, t) => (a.k === 'ekor' && t >= a.at && t < a.at + a.dur ? a.way * (-TABLE - 1 + ((t - a.at) / a.dur) * (TABLE * 2 + 2)) : null);

function stepCat(w, dt) {
  const { cat } = w;
  const f = w.t / modeOf(w).sec;
  if (w.t >= cat.next) {
    const alive = w.bodies.filter((b) => !b.out);
    if (w.rnd() < 0.3 && w.t > 6 && !cat.attacks.some((a) => a.k === 'ekor')) cat.attacks.push({ id: w.serial++, k: 'ekor', at: w.t + 1.3, dur: 1.6 - f * 0.35, way: w.rnd() < 0.5 ? 1 : -1, done: [] });
    else {
      const prey = alive[Math.floor(w.rnd() * alive.length)];
      if (prey) cat.attacks.push({ id: w.serial++, k: 'cakar', at: w.t + 1.15 - f * 0.25, r: 1.75, x: clamp(prey.x + prey.vx * 0.3, -7, 7), z: clamp(prey.z + prey.vz * 0.3, -7, 7) });
    }
    cat.next = w.t + 1.9 - f * 1.05;
  }
  for (const a of cat.attacks) {
    if (a.k === 'cakar' && !a.hit && w.t >= a.at) {
      a.hit = true;
      fx(w, 'slam', { x: a.x, y: 0, z: a.z });
      for (const b of w.bodies) {
        const d = hyp(b.x - a.x, b.z - a.z);
        if (b.out || d > a.r + 0.25 || b.y > 2.2) continue;
        const n = d > 0.1 ? { x: (b.x - a.x) / d, z: (b.z - a.z) / d } : { x: 0, z: 1 };
        hurt(w, b, { x: n.x * 9.5, z: n.z * 9.5, up: 6, damage: 60, stun: 0.5 });
      }
    }
    const z = tailZ(a, w.t);
    if (z === null) continue;
    for (const b of w.bodies) {
      if (b.out || a.done.includes(b.id) || Math.abs(b.z - z) > TAIL || b.y > 0.7 || b.y < -0.5) continue;
      a.done.push(b.id);
      hurt(w, b, { x: 0, z: a.way * 10, up: 5, damage: 20, stun: 0.55 });
      fx(w, 'hit', { x: b.x, y: 1, z: b.z }, { big: true });
    }
  }
  cat.attacks = cat.attacks.filter((a) => w.t < a.at + (a.k === 'ekor' ? a.dur : 0.45));
}

/** Meja terdiri dari 8 cincin selebar RING; `n` = yang sudah runtuh, `warn` = jari-jari berikutnya selama pinggirnya retak. */
export const RING = TABLE / 8;
export function tableAt(mode, t) {
  const { id, sec } = MODES[mode];
  const every = id === 'susut' ? 8 : 4;
  // Meja Menyusut runtuh dari awal; Gulat Meja baru runtuh setelah waktunya habis
  const from = id === 'susut' ? 0 : id === 'gulat' ? sec - 4 : Infinity;
  const k = Math.max(0, t - from) / every;
  const n = Math.min(8, Math.floor(k));
  return { n, R: TABLE - n * RING, warn: t > from && n < 8 && k % 1 > 0.65 ? TABLE - (n + 1) * RING : null };
}

export function step(w, dt = STEP) {
  if (w.over) return;
  const mode = modeOf(w);
  w.t += dt;
  w.R = tableAt(w.mode, w.t).R;
  // Yang memegang dulu, supaya yang dipegang mengikuti letak terbarunya
  // Urutannya dibalik bergantian, supaya pukulan di saat yang sama tidak selalu dimenangkan orang yang sama
  w.flip = !w.flip;
  const turns = w.flip ? [...w.bodies].reverse() : [...w.bodies];
  for (const b of turns.sort((a, c) => Boolean(a.heldBy) - Boolean(c.heldBy))) {
    if (b.out) {
      if (b.back && w.t >= b.back && !b.gone) { b.out = false; place(w, b); b.y = 4; b.ground = false; }
      continue;
    }
    stepBody(w, b, dt);
    if (b.y < FALL) leave(w, b);
  }
  collide(w);
  if (mode.hammer && w.t >= w.next) {
    w.next = w.t + 13;
    if (w.items.length < 2 && w.R > 2) dropItem(w, 'palu');
  }
  stepItems(w, dt);
  if (w.ball) stepBall(w, dt);
  if (w.cat) stepCat(w, dt);
  if (mode.id === 'raja') {
    const king = kingOf(w);
    if (king) king.king += dt;
  }
  const alive = w.bodies.filter((b) => !b.out);
  const there = w.bodies.filter((b) => !b.gone);
  if (mode.fall === 'out') w.over = alive.length <= (mode.coop ? 0 : 1) || (mode.coop && w.t >= mode.sec);
  else w.over = w.t >= mode.sec || there.length < 2;
}

/** Yang sedang jadi raja: paling dekat ke tengah bantal. */
export const kingOf = (w) => w.bodies.filter((b) => !b.out && b.ko <= 0 && !b.heldBy && hyp(b.x, b.z) < PILLOW.throne && b.y < 1.6)
  .sort((a, b) => hyp(a.x, a.z) - hyp(b.x, b.z))[0] ?? null;

/** Poin ronde: { points: { id: n }, winners: [id], title }. */
export function result(w) {
  const mode = modeOf(w);
  const here = w.bodies.filter((b) => !b.gone);
  const points = Object.fromEntries(w.bodies.map((b) => [b.id, 0]));
  let winners = [];
  let title = null;
  if (mode.teams) {
    const [a, b] = w.goals;
    title = a === b ? 'Seri!' : `${TEAMS[a > b ? 0 : 1].name} menang!`;
    for (const p of here) points[p.id] = a === b ? 1 : p.team === (a > b ? 0 : 1) ? 3 : 0;
    winners = a === b ? [] : here.filter((p) => points[p.id]).map((p) => p.id);
  } else if (mode.coop) {
    winners = here.filter((b) => !b.out).map((b) => b.id);
    for (const id of winners) points[id] = winners.length === w.bodies.length ? 3 : 2;
    title = winners.length === w.bodies.length ? 'Semua selamat!' : winners.length ? `${winners.length} hewan selamat!` : 'Kucingnya menang!';
  } else {
    const rank = mode.id === 'raja'
      ? here.filter((b) => b.king > 0.5).sort((a, b) => b.king - a.king).map((b) => b.id)
      : [...here.filter((b) => !b.out).map((b) => b.id), ...[...w.order].reverse().filter((id) => here.some((b) => b.id === id))];
    // Peringkat terakhir tidak dapat poin
    rank.slice(0, Math.min(3, Math.max(1, w.bodies.length - 1))).forEach((id, i) => { points[id] = 3 - i; });
    winners = rank.slice(0, 1);
  }
  return { points, winners, title };
}

/** Bendera per badan di kabar server. */
export const F = { ko: 1, held: 2, holds: 4, air: 8, out: 16, hit: 32, stun: 64, item: 128, king: 256 };
const r2 = (v) => Math.round(v * 100) / 100;

/** Kabar ringkas untuk dikirim ke semua pemain. */
export function snapshot(w) {
  const king = modeOf(w).id === 'raja' ? kingOf(w) : null;
  return {
    t: r2(w.t),
    b: w.bodies.map((b) => [
      r2(b.x), r2(b.y), r2(b.z), r2(b.dir),
      (b.ko > 0 && F.ko) | (b.heldBy && F.held) | (b.holds && F.holds) | (!b.ground && F.air) | (b.out && F.out) | (w.t - b.hitAt < 0.25 && F.hit) | (b.stun > 0 && F.stun) | (b.item && F.item) | (b === king && F.king),
      Math.ceil(b.hp), r2(b.king), r2(b.vx), r2(b.vz), r2(b.vy),
    ]),
    i: w.items.map((i) => [i.id, i.k === 'palu' ? 1 : 0, r2(i.x), r2(i.y), r2(i.z)]),
    q: w.ball && [r2(w.ball.x), r2(w.ball.y), r2(w.ball.z)],
    g: w.goals,
    c: w.cat?.attacks.map((a) => (a.k === 'ekor' ? [a.id, 1, r2(a.at), r2(a.dur), a.way] : [a.id, 0, r2(a.at), r2(a.x), r2(a.z)])),
  };
}
