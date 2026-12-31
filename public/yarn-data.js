// Bab 5 "Dunia Benang": peta dan aturan. Dipakai bersama oleh server.js dan klien.
// Kedua pemain terikat satu benang: yang terlalu jauh menarik temannya.

const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const YARN = {
  zones: {
    n0: { x: 50, y: 140, w: 700, h: 710 }, // lantai rumah boneka
    g0: { x: 60, y: 690, w: 680, h: 160 }, // rak ayunan
    g1: { x: 60, y: 420, w: 680, h: 130 },
    g2: { x: 60, y: 160, w: 680, h: 120 },
    h0: { x: 60, y: 560, w: 680, h: 290 }, // lapangan ketapel
    k0: { x: 70, y: 480, w: 660, h: 90 }, // punggung kucing
    m0: { x: 50, y: 330, w: 700, h: 520 }, // karpet bermain
  },
  lengths: [250, Infinity, Infinity, 230, 320], // panjang benang tiap babak
  posts: [{ x: 230, y: 350 }, { x: 550, y: 330 }, { x: 400, y: 500 }, { x: 210, y: 640 }, { x: 590, y: 650 }],
  buttons: [{ x: 110, y: 250 }, { x: 690, y: 220 }, { x: 400, y: 370 }, { x: 100, y: 520 }, { x: 690, y: 520 }],
  spools: [{ x: 500, y: 760 }, { x: 420, y: 500 }, { x: 260, y: 235 }],
  swings: [{ x: 230, y: 712 }, { x: 590, y: 445 }],
  lands: [{ x: 230, y: 500 }, { x: 590, y: 235 }],
  sling: { x: 400, y: 600 },
  baskets: [{ x: 160, y: 250 }, { x: 640, y: 260 }, { x: 400, y: 170 }],
  spots: [{ x: 180, y: 440 }, { x: 610, y: 720 }, { x: 610, y: 440 }, { x: 190, y: 730 }, { x: 400, y: 580 }],
  pads: [
    [{ x: 340, y: 195 }, { x: 460, y: 195 }], [{ x: 400, y: 235 }, { x: 500, y: 235 }],
    [{ x: 330, y: 790 }, { x: 470, y: 790 }], [{ x: 610, y: 525 }, { x: 690, y: 525 }],
  ],
};
export const YARN_LAST = 5;
const FLOORS = ['n0', 'g0', 'h0', 'k0', 'm0'];

const inside = (zone, x, y) => {
  const z = YARN.zones[zone];
  return { x: clamp(x, z.x + 12, z.x + z.w - 12), y: clamp(y, z.y + 12, z.y + z.h - 12) };
};
const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
function inTriangle(p, a, b, c) {
  const s = [cross(a, b, p), cross(b, c, p), cross(c, a, p)];
  return s.every((v) => v >= 0) || s.every((v) => v <= 0); // tepat di garisnya juga termasuk
}
export const padAt = (pads, pos) => pads.findIndex((p) => near(pos, p, 30));
export const ballOf = ({ terang, gema }) => ({ x: (terang.x + gema.x) / 2, y: (terang.y + gema.y) / 2 });
/** Tempat mendarat kalau dilepas sekarang: makin jauh ditarik, makin jauh terbangnya. */
export function aimFrom(puller) {
  const { sling } = YARN;
  return { x: clamp(sling.x + (sling.x - puller.x) * 2.2, 60, 740), y: clamp(sling.y + (sling.y - puller.y) * 2.2, 120, 560) };
}

export function yarnZones(q, role) {
  if (q.stage === 1) return ['g0', 'g1', 'g2'];
  if (q.stage === 2 && q.box.rider === role) return [];
  return q.stage < YARN_LAST ? [FLOORS[q.stage]] : [];
}

export function setYarn(q, stage) {
  q.stage = stage;
  q.warp = (q.warp ?? 0) + 1;
  const place = (a, b, zone) => { q.pos = { terang: { ...a, zone }, gema: { ...b, zone } }; };
  if (stage === 0) {
    q.box = { hook: null, buttons: YARN.buttons.map(() => false) };
    place({ x: 350, y: 800 }, { x: 450, y: 800 }, 'n0');
  } else if (stage === 1) {
    q.box = { hold: { terang: false, gema: false } };
    place({ x: 340, y: 800 }, { x: 420, y: 800 }, 'g0');
  } else if (stage === 2) {
    q.box = { rider: null, last: null, hits: [false, false, false] };
    place({ x: 300, y: 770 }, { x: 500, y: 770 }, 'h0');
  } else if (stage === 3) {
    q.box = { noise: 0 };
    place({ x: 100, y: 525 }, { x: 170, y: 525 }, 'k0');
  } else if (stage === 4) {
    q.box = { order: YARN.spots.map((_, i) => i).sort(() => Math.random() - 0.5), caught: 0 };
    place({ x: 330, y: 800 }, { x: 470, y: 800 }, 'm0');
  }
}

/** Langkah untuk teks tujuan dan petunjuk, 0 sampai 9. */
export function yarnStep(q) {
  const { stage, box, pos } = q;
  if (stage === 0) return box.buttons.every(Boolean) ? 1 : 0;
  if (stage === 1) return ['terang', 'gema'].every((r) => pos[r].zone === 'g2') ? 4 : ['terang', 'gema'].every((r) => pos[r].zone !== 'g0') ? 3 : 2;
  if (stage === 2) return box.hits.every(Boolean) ? 6 : 5;
  return stage + 4; // 7 punggung kucing, 8 bermain, 9 selesai
}

/**
 * Benang saat `role` mau melangkah ke `point`. Hasil: null (masih kendur), false (mentok),
 * atau { x, y } = temannya ikut terseret ke sana.
 */
export function yarnTug(q, role, point) {
  const mate = q.pos[role === 'terang' ? 'gema' : 'terang'];
  const length = YARN.lengths[q.stage] ?? Infinity;
  const post = q.box.hook && YARN.posts[q.box.hook.post];
  const total = post ? dist(point, post) + dist(post, mate) : dist(point, mate);
  const over = total - length;
  if (over <= 0) return null;
  const toward = post || point;
  const far = dist(mate, toward);
  if (far - over < 26) return false; // sudah menempel di gulungan
  const k = over / far;
  return inside(FLOORS[q.stage], mate.x + (toward.x - mate.x) * k, mate.y + (toward.y - mate.y) * k);
}

/** Benang tersangkut kalau menyapu tiang, dan lepas lagi kalau diputar balik. `role` bergerak dari `from` ke `to`. */
function sweep(box, role, from, to, mate) {
  // Selalu diukur dari Terang ke Gema, siapa pun yang bergerak
  const side = (at, post) => Math.sign(role === 'terang' ? cross(at, mate, post) : cross(mate, at, post));
  if (box.buttons.every(Boolean) || dist(to, mate) < 90) { // saling mendekat selalu melepaskannya
    box.hook = null;
    return;
  }
  if (box.hook) {
    if (side(to, YARN.posts[box.hook.post]) === box.hook.side) box.hook = null;
    return;
  }
  const post = YARN.posts.findIndex((p) => side(from, p) !== 0 && inTriangle(p, from, to, mate));
  if (post >= 0) box.hook = { post, side: side(from, YARN.posts[post]) };
}

/** Setelah `role` berjalan dari `from`; `mateFrom` diisi kalau temannya ikut terseret. */
export function yarnMoved(q, fx, role, from, mateFrom) {
  const { box, pos, stage } = q;
  const other = role === 'terang' ? 'gema' : 'terang';
  const both = (zone) => {
    const pads = YARN.pads[stage];
    const at = ['terang', 'gema'].map((r) => (pos[r].zone === zone ? padAt(pads, pos[r]) : -1));
    return at.every((i) => i >= 0) && at[0] !== at[1];
  };
  let changed = false;
  if (stage === 0) {
    if (from) {
      const hook = JSON.stringify(box.hook);
      sweep(box, role, from, pos[role], mateFrom ?? pos[other]);
      if (mateFrom) sweep(box, other, mateFrom, pos[other], pos[role]);
      changed = JSON.stringify(box.hook) !== hook;
      if (changed && box.hook) fx({ kind: 'say', text: 'Benangnya nyangkut! Saling mendekat supaya lepas.' });
    }
    YARN.buttons.forEach((b, i) => {
      if (box.buttons[i] || ![pos.terang, pos.gema].some((p) => near(p, b, 32))) return;
      box.buttons[i] = true;
      if (box.buttons.every(Boolean)) box.hook = null;
      changed = true;
      fx({ kind: 'pick', x: b.x, y: b.y });
    });
    if (box.buttons.every(Boolean) && both('n0')) {
      setYarn(q, 1);
      return true;
    }
  } else if (stage === 1) {
    for (const r of ['terang', 'gema']) {
      if (!box.hold[r] || near(pos[r], YARN.spools[Number(pos[r].zone[1])], 44)) continue;
      box.hold[r] = false;
      changed = true;
    }
    if (both('g2')) {
      setYarn(q, 2);
      return true;
    }
  } else if (stage === 2) {
    if (box.hits.every(Boolean) && !box.rider && both('h0')) {
      setYarn(q, 3);
      return true;
    }
  } else if (stage === 3) {
    if (from) {
      const before = box.noise;
      box.noise += Math.min(20, dist(from, pos[role]) * 0.2);
      if (box.noise >= 100) {
        for (const r of ['terang', 'gema']) {
          const start = { x: pos[r].x, y: pos[r].y };
          Object.assign(pos[r], inside('k0', pos[r].x - 170, pos[r].y));
          fx({ kind: 'hop', role: r, from: start, to: { x: pos[r].x, y: pos[r].y }, high: 110, spin: -1 });
        }
        box.noise = 0;
        q.warp += 1;
        fx({ kind: 'roll' });
        fx({ kind: 'say', text: 'Kucingnya berguling! Kalian merosot. Elus dia dulu sebelum jalan lagi.' });
        return true;
      }
      if (Math.floor(before / 6) !== Math.floor(box.noise / 6)) fx({ kind: 'noise', v: box.noise });
    }
    if (both('k0')) {
      setYarn(q, 4);
      return true;
    }
  } else if (stage === 4 && near(ballOf(pos), YARN.spots[box.order[box.caught]], 46)) {
    fx({ kind: 'pounce', i: box.order[box.caught] });
    box.caught += 1;
    if (box.caught >= box.order.length) q.stage = YARN_LAST;
    return true;
  }
  return changed;
}

/** Satu tindakan pemain; hasilnya sama seperti `boxAct` di bab 4. */
export function yarnAct(q, role, { what, i }, fx) {
  const { box, stage, pos } = q;
  const other = role === 'terang' ? 'gema' : 'terang';
  const [me, mate] = [pos[role], pos[other]];
  const spot = ({ x, y }) => ({ x, y });
  if (what === 'hop' && (stage < 3 || stage === 4) && box.rider !== role) {
    fx({ kind: 'hop', role, from: spot(me), to: spot(me), high: 60, spin: 0 });
    return undefined;
  }
  if (stage === 1) {
    const floor = Number(me.zone[1]);
    if (what === 'hold') {
      if (!near(me, YARN.spools[floor], 44)) return 'Dekati gulungan besarnya dulu.';
      box.hold[role] = true;
      return true;
    }
    if (what === 'swing' && YARN.swings[i]) {
      if (floor !== i || !near(me, YARN.swings[i], 50)) return 'Dekati ujung raknya dulu.';
      const land = YARN.lands[i];
      if (!box.hold[other]) {
        fx({ kind: 'hop', role, from: spot(me), via: { x: me.x + 90, y: me.y - 70 }, to: spot(me), high: 40, spin: 1 });
        return 'Bruk! Jatuh ke bantal. Temanmu harus pegangan di gulungan besar dulu.';
      }
      fx({ kind: 'hop', role, from: spot(me), to: spot(land), high: -70, spin: 0, ms: 1100 });
      Object.assign(me, land, { zone: `g${i + 1}` });
      box.hold[role] = false;
      q.warp += 1;
      return true;
    }
  } else if (stage === 2) {
    if (what === 'ride') {
      if (box.rider) return 'Ketapelnya sudah ditempati.';
      if (box.last === role && !box.hits.every(Boolean)) return 'Gantian, sekarang giliran temanmu yang terbang!';
      if (!near(me, YARN.sling, 60)) return 'Dekati ketapelnya dulu.';
      box.rider = role;
      Object.assign(me, YARN.sling);
      q.warp += 1;
      return true;
    }
    if (what === 'off' && box.rider === role) {
      box.rider = null;
      return true;
    }
    if (what === 'shoot' && box.rider === other) {
      if (me.y < YARN.sling.y + 40) return 'Tarik ke belakang dulu, baru lepas!';
      const via = aimFrom(me);
      const hit = YARN.baskets.findIndex((b, k) => !box.hits[k] && near(b, via, 66));
      const to = inside('h0', via.x, 660);
      fx({ kind: 'hop', role: other, from: spot(mate), via, to, high: 150, spin: 2, ms: 1700 });
      Object.assign(mate, to);
      box.rider = null;
      q.warp += 1;
      if (hit >= 0) {
        box.hits[hit] = true;
        box.last = other;
        fx({ kind: 'say', text: 'Kena! Gulungan benangnya dapat. Sekarang gantian yang terbang.' });
      } else fx({ kind: 'say', text: 'Boing! Mendarat di puding. Geser sedikit, lalu coba lagi.' });
      return true;
    }
  } else if (stage === 3 && what === 'pet') {
    box.noise = Math.max(0, box.noise - 14);
    fx({ kind: 'noise', v: box.noise, role });
    return undefined;
  }
  return 'Tidak terjadi apa-apa.';
}
