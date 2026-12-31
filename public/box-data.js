// Bab 4 "Kotak Musik": peta dan aturan. Dipakai bersama oleh server.js dan klien.
// Tidak ada rahasia di bab ini: serunya dari saling menggendong, bukan dari menebak.

const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const KEY_W = 680 / 7;
const keyX = (i) => 60 + KEY_W * (i + 0.5);

export const BOX = {
  zones: {
    // Babak 1: rak bertingkat
    a0: { x: 60, y: 690, w: 680, h: 160 },
    a1: { x: 60, y: 420, w: 680, h: 130 },
    a2: { x: 60, y: 160, w: 680, h: 120 },
    rope0: { x: 600, y: 550, w: 50, h: 140 },
    rope1: { x: 130, y: 280, w: 50, h: 140 },
    // Babak 2: lantai piano dan tiga rak kecil di atasnya
    b0: { x: 60, y: 500, w: 680, h: 350 },
    s0: { x: keyX(1) - 55, y: 330, w: 110, h: 50 },
    s1: { x: keyX(3) - 55, y: 215, w: 110, h: 50 },
    s2: { x: keyX(5) - 55, y: 330, w: 110, h: 50 },
    // Babak 3: karpet kereta
    c0: { x: 50, y: 130, w: 700, h: 730 },
    // Babak 4: sarang Burung Kukuk; `back` = di atas kepalanya
    d0: { x: 60, y: 600, w: 680, h: 250 },
    back: { x: 320, y: 285, w: 160, h: 34 },
    // Babak 5: panggung kotak musik
    e0: { x: 200, y: 520, w: 400, h: 170 },
  },
  links: { rope0: ['a0', 'a1'], rope1: ['a1', 'a2'] },
  ups: [{ x: 300, y: 715 }, { x: 470, y: 445 }], // tempat Si Besar melempar temannya ke rak di atasnya
  pegs: [{ x: 625, y: 520 }, { x: 155, y: 255 }], // gulungan tali
  swaps: [[{ x: 240, y: 490 }, { x: 360, y: 490 }], [{ x: 330, y: 785 }, { x: 470, y: 785 }]], // cermin penukar ukuran di babak 1 dan 2
  exits: [{ x: 330, y: 225 }, { x: 470, y: 225 }],
  keysBottom: 690,
  shelfKeys: [1, 3, 5],
  song: [0, 2, 4, 5, 4, 2, 1, 0], // bergantian: Si Besar, Si Kecil, Si Besar, ...
  nodes: [{ x: 170, y: 760 }, { x: 630, y: 760 }, { x: 630, y: 250 }, { x: 170, y: 250 }],
  levers: [{ x: 235, y: 680 }, { x: 560, y: 680 }, { x: 560, y: 320 }, { x: 225, y: 340 }],
  bends: [[{ x: 400, y: 910 }, { x: 400, y: 690 }], [{ x: 770, y: 505 }, { x: 540, y: 505 }], [{ x: 400, y: 60 }, { x: 400, y: 210 }], [{ x: 60, y: 505 }, { x: 330, y: 250 }]],
  pickup: [1, 0, 1], // jalur yang ada penumpangnya
  goal: { x: 400, y: 480 },
  gap: { x: 308, y: 308 }, // rel putus sebelum stasiun akhir
  hold: { x: 308, y: 350 },
  tripMs: 2600,
  // Tiga barang berat untuk yang besar, tiga barang terselip untuk yang kecil
  mess: [{ x: 130, y: 780, heavy: true }, { x: 640, y: 810, heavy: true }, { x: 200, y: 660, heavy: true }, { x: 300, y: 815 }, { x: 520, y: 790 }, { x: 690, y: 680 }],
  nest: { x: 400, y: 650 },
  wing: { x: 215, y: 660 }, // tempat yang besar menahan sayap
  ramp: { x: 290, y: 640 }, // tempat yang kecil memanjat sayap itu
  belly: [{ x: 310, y: 640 }, { x: 400, y: 640 }, { x: 490, y: 640 }],
  crown: [{ x: 345, y: 302 }, { x: 400, y: 302 }, { x: 455, y: 302 }],
  tickles: [1, 0, 2, 1, 0, 2, 0, 1], // bagian yang geli, bergantian: yang besar, lalu yang kecil
  poses: ['Putar', 'Loncat', 'Goyang', 'Peluk'],
  rounds: 6,
};
export const LAST = 5; // jumlah babak

export const smallOf = (q) => (q.big === 'terang' ? 'gema' : 'terang');
export const keyAt = ({ x, y, zone }) => (zone === 'b0' && y <= BOX.keysBottom ? clamp(Math.floor((x - 60) / KEY_W), 0, 6) : -1);
export const keyCenter = (i) => ({ x: keyX(i), y: 610 });
export const padOf = (pads, pos) => pads.findIndex((p) => near(pos, p, 30));
export const closeTo = (pos, thing, r = 50) => near(pos, thing, r);

/** Titik di rel: ruas dari simpul `n` lewat cabang `b`, t dari 0 sampai 1. */
export function trackAt(n, b, t) {
  const from = BOX.nodes[n];
  const to = n === 3 && b === 1 ? BOX.goal : BOX.nodes[(n + 1) % 4];
  const mid = BOX.bends[n][b];
  const u = 1 - t;
  const mix = (k) => u * u * from[k] + 2 * u * t * mid[k] + t * t * to[k];
  return { x: mix('x'), y: mix('y') };
}

/** Tempat yang boleh diinjak peran ini. */
export function boxZones(q, role) {
  const { box, stage, big } = q;
  if (stage === 0) return role !== big && box.carry ? [] : ['a0', 'a1', 'a2', ...box.ropes.flatMap((on, i) => (on ? [`rope${i}`] : []))];
  if (stage === 1) return ['b0', 's0', 's1', 's2'];
  if (stage === 3) return ['d0', 'back'];
  if (stage === 4) return ['e0'];
  return stage === 2 && role === big ? ['c0'] : [];
}

export function setBox(q, stage) {
  const small = smallOf(q);
  q.stage = stage;
  q.warp = (q.warp ?? 0) + 1; // naik setiap kali server memindahkan pemain
  if (stage === 0) {
    q.box = { carry: false, ropes: [false, false], swapped: false };
    q.pos = { [q.big]: { x: 440, y: 800, zone: 'a0' }, [small]: { x: 320, y: 800, zone: 'a0' } };
  } else if (stage === 1) {
    q.box = { notes: [false, false, false], song: 0 };
    q.pos = { [q.big]: { x: 480, y: 760, zone: 'b0' }, [small]: { x: 320, y: 760, zone: 'b0' } };
  } else if (stage === 2) {
    q.box = { node: 0, sw: [0, 1, 0, 0], aboard: [false, false, false], hold: false, trip: null };
    q.pos = { [q.big]: { x: 400, y: 600, zone: 'c0' }, [small]: { ...BOX.nodes[0], zone: 'c0' } };
  } else if (stage === 3) {
    q.box = { mess: BOX.mess.map(() => 0), held: { terang: null, gema: null }, hold: false, tickled: 0 }; // 0 tergeletak, 1 dibawa, 2 beres
    q.pos = { [q.big]: { x: 480, y: 740, zone: 'd0' }, [small]: { x: 320, y: 740, zone: 'd0' } };
  } else if (stage === 4) {
    q.box = { picks: { terang: null, gema: null }, round: 0, match: 0 };
    q.pos = { terang: { x: 330, y: 620, zone: 'e0' }, gema: { x: 470, y: 620, zone: 'e0' } };
  }
}

/** Langkah untuk teks tujuan dan petunjuk, 0 sampai 13. */
export function boxStep(q) {
  const { box, stage } = q;
  if (stage === 0) return box.ropes[1] ? 3 : box.swapped ? 2 : box.ropes[0] ? 1 : 0;
  if (stage === 1) return box.song >= BOX.song.length ? 6 : box.notes.every(Boolean) ? 5 : 4;
  if (stage === 2) return box.aboard.every(Boolean) ? 8 : 7;
  if (stage === 3) return q.pos[smallOf(q)].zone === 'back' ? 11 : box.mess.every((m) => m === 2) ? 10 : 9;
  return stage === 4 ? 12 : 13;
}

/** Pindahkan pemain dengan lompatan; `fx` memberi tahu layar supaya terlihat melayang. */
function leap(q, fx, role, to, high, spin = 0) {
  const from = { x: q.pos[role].x, y: q.pos[role].y };
  Object.assign(q.pos[role], to);
  q.warp += 1;
  fx({ kind: 'hop', role, from, to: { x: to.x, y: to.y }, high, spin });
}
/** Titik di zona yang sama, tidak keluar dari tepinya. */
function inside(zone, x, y) {
  const z = BOX.zones[zone];
  return { x: clamp(x, z.x + 12, z.x + z.w - 12), y: clamp(y, z.y + 12, z.y + z.h - 12), zone };
}
function swapSizes(q, fx) {
  q.big = smallOf(q);
  fx({ kind: 'swap' });
}

/** Setelah seseorang berjalan. Hasil: ada yang berubah selain posisinya. */
export function boxMoved(q, fx) {
  const { box, pos, big } = q;
  const small = smallOf(q);
  const both = (pads, zone) => {
    const at = [padOf(pads, pos[big]), padOf(pads, pos[small])];
    return pos[big].zone === zone && pos[small].zone === zone && at.every((i) => i >= 0) && at[0] !== at[1];
  };
  if (q.stage === 0) {
    if (box.carry) Object.assign(pos[small], pos[big]);
    else if (!box.swapped && both(BOX.swaps[0], 'a1')) {
      box.swapped = true;
      swapSizes(q, fx);
      return true;
    } else if (both(BOX.exits, 'a2')) {
      setBox(q, 1);
      return true;
    }
  } else if (q.stage === 1 && box.song >= BOX.song.length && both(BOX.swaps[1], 'b0')) {
    swapSizes(q, fx);
    setBox(q, 2);
    return true;
  } else if (q.stage === 2 && box.hold && !box.trip && !near(pos[big], BOX.hold, 40)) {
    box.hold = false;
    return true;
  } else if (q.stage === 3 && box.hold && !near(pos[big], BOX.wing, 40)) {
    box.hold = false;
    return true;
  }
  return false;
}

/**
 * Satu tindakan pemain. Hasil: teks penolakan, true (ada yang berubah), atau undefined.
 * `fx(info)` = kejadian sesaat untuk layar keduanya; `now` = jam server.
 */
export function boxAct(q, role, { what, i, dir }, fx, now) {
  const { box, stage } = q;
  const isBig = role === q.big;
  const other = role === 'terang' ? 'gema' : 'terang';
  const [me, mate] = [q.pos[role], q.pos[other]];
  if (what === 'hop') {
    if (stage === 4) return undefined;
    if (stage < 2 || stage === 3 ? !box.carry : isBig) fx({ kind: 'hop', role, from: { x: me.x, y: me.y }, to: { x: me.x, y: me.y }, high: isBig ? 45 : 80, spin: 0 });
    return undefined;
  }
  if (stage === 0) {
    const onRope = me.zone.startsWith('rope');
    if (what === 'lift' && isBig && !box.carry) {
      if (mate.zone !== me.zone || !near(me, mate, 130)) return 'Kejar dulu temanmu!';
      box.carry = true;
      Object.assign(mate, me);
      q.warp += 1;
      fx({ kind: 'lift' });
      return true;
    }
    if (box.carry && ((isBig && (what === 'drop' || what === 'toss')) || (!isBig && what === 'tickle'))) {
      if (onRope) return 'Jangan di tangga, nanti jatuh!';
      box.carry = false;
      const small = smallOf(q);
      const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[what === 'toss' ? dir : 'left'] ?? [1, 0];
      const far = what === 'toss' ? 190 : 55;
      leap(q, fx, small, inside(me.zone, me.x + dx * far, me.y + dy * far), what === 'toss' ? 130 : 40, what === 'toss' ? 1 : 0);
      if (what === 'tickle') fx({ kind: 'laugh', role: q.big });
      return true;
    }
    if (what === 'up' && isBig && BOX.ups[i]) {
      if (!box.carry) return 'Gendong temanmu dulu.';
      if (me.zone !== `a${i}` || !near(me, BOX.ups[i], 50)) return 'Dekati raknya dulu.';
      if (i && !box.swapped) return 'Tukar ukuran dulu di cermin.';
      box.carry = false;
      const top = BOX.zones[`a${i + 1}`];
      leap(q, fx, smallOf(q), inside(`a${i + 1}`, BOX.ups[i].x, top.y + top.h - 45), 190, 1);
      return true;
    }
    if (what === 'rope' && !isBig && !box.carry && BOX.pegs[i] && !box.ropes[i]) {
      if (me.zone !== `a${i + 1}` || !near(me, BOX.pegs[i], 50)) return 'Dekati talinya dulu.';
      box.ropes[i] = true;
      return true;
    }
  } else if (stage === 1) {
    if (what === 'down' && me.zone !== 'b0') {
      leap(q, fx, role, { x: me.x, y: 640, zone: 'b0' }, 60, 0);
      return true;
    }
    if (what === 'key') {
      const key = keyAt(me);
      if (key < 0 || key !== i) return 'Berdiri di tutsnya dulu.';
      fx({ kind: 'note', i: key, role, high: !isBig });
      const singing = box.notes.every(Boolean);
      const mateKey = keyAt(mate);
      let changed = false;
      if (singing && box.song < BOX.song.length && BOX.song[box.song] === key && (box.song % 2 === 0) === isBig) {
        box.song += 1;
        changed = true;
      }
      if (mateKey >= 0 && Math.abs(mateKey - key) === 1) {
        const shelf = BOX.shelfKeys.indexOf(mateKey);
        const here = { x: mate.x, y: mate.y };
        if (!isBig) fx({ kind: 'hop', role: other, from: here, to: here, high: 14, spin: 0 });
        else if (!singing && shelf >= 0) {
          const z = BOX.zones[`s${shelf}`];
          leap(q, fx, other, { x: z.x + z.w / 2, y: z.y + 28, zone: `s${shelf}` }, 150, 1);
          box.notes[shelf] = true;
          changed = true;
        } else fx({ kind: 'hop', role: other, from: here, to: here, high: 130, spin: 1 });
      }
      return changed || undefined;
    }
  } else if (stage === 2) {
    if (what === 'switch' && isBig && BOX.levers[i]) {
      if (!near(me, BOX.levers[i], 56)) return 'Dekati tuas relnya dulu.';
      box.sw[i] = 1 - box.sw[i];
      return true;
    }
    if (what === 'horn' && !isBig) fx({ kind: 'horn' });
    if (what === 'hold' && isBig) {
      if (!box.aboard.every(Boolean)) return 'Belum perlu. Jemput semua penumpang dulu.';
      if (!near(me, BOX.hold, 40)) return 'Dekati rel yang putus dulu.';
      box.hold = true;
      return true;
    }
    if (what === 'go' && !isBig && !box.trip) {
      const branch = box.sw[box.node];
      if (box.node === 3 && branch === 1) {
        if (!box.aboard.every(Boolean)) return 'Penumpangnya belum lengkap. Minta temanmu mengarahkan rel untuk keliling lagi.';
        if (!box.hold) return 'Relnya putus! Minta temanmu menahannya.';
      }
      box.trip = { node: box.node, branch, at: now };
      return true;
    }
    if (what === 'arrive' && !isBig && box.trip && now - box.trip.at >= BOX.tripMs - 300) {
      const { node, branch } = box.trip;
      box.trip = null;
      if (node === 3 && branch === 1) {
        swapSizes(q, fx);
        setBox(q, 3);
        return true;
      }
      if (branch === BOX.pickup[node]) box.aboard[node] = true;
      box.node = (node + 1) % 4;
      Object.assign(me, BOX.nodes[box.node]);
      return true;
    }
    if (what === 'horn' || what === 'arrive' || what === 'go') return undefined;
  } else if (stage === 3) {
    const tidy = box.mess.every((m) => m === 2);
    const riding = q.pos[smallOf(q)].zone === 'back';
    if (what === 'take' && BOX.mess[i] && box.mess[i] === 0) {
      if (box.held[role] !== null) return 'Tanganmu penuh. Taruh dulu di sarang.';
      if (Boolean(BOX.mess[i].heavy) !== isBig) return isBig ? 'Jarimu kebesaran! Ini tugas temanmu yang mungil.' : 'Hrrgh, berat! Ini tugas temanmu yang besar.';
      if (!near(me, BOX.mess[i], 56)) return 'Dekati barangnya dulu.';
      box.mess[i] = 1;
      box.held[role] = i;
      return true;
    }
    if (what === 'put' && box.held[role] !== null) {
      if (!near(me, BOX.nest, 60)) return 'Bawa ke sarangnya dulu.';
      box.mess[box.held[role]] = 2;
      box.held[role] = null;
      return true;
    }
    if (what === 'hold' && isBig && tidy && !riding) {
      if (!near(me, BOX.wing, 40)) return 'Dekati sayapnya dulu.';
      box.hold = true;
      return true;
    }
    if (what === 'climb' && !isBig && tidy && !riding) {
      if (!near(me, BOX.ramp, 50)) return 'Dekati sayapnya dulu.';
      if (!box.hold) {
        leap(q, fx, role, inside('d0', me.x + 260, me.y + 120), 170, 2);
        fx({ kind: 'say', text: 'Wuuush! Terkibas sayap. Yang besar harus menahan sayapnya dulu.' });
        return true;
      }
      leap(q, fx, role, { ...BOX.crown[1], zone: 'back' }, 160, 1);
      box.hold = false;
      return true;
    }
    if (what === 'tickle' && riding) {
      const spot = BOX.tickles[box.tickled];
      if ((box.tickled % 2 === 0) !== isBig) return 'Dia sudah kebal! Gantian, sekarang temanmu.';
      if (i !== spot || !near(me, (isBig ? BOX.belly : BOX.crown)[spot], 40)) return 'Bukan di situ gelinya!';
      box.tickled += 1;
      fx({ kind: 'giggle', i: box.tickled });
      if (box.tickled >= BOX.tickles.length) setBox(q, 4);
      return true;
    }
  } else if (stage === 4 && what === 'pose' && BOX.poses[i]) {
    if (box.picks[role] !== null) return undefined;
    box.picks[role] = i;
    if (box.picks[other] === null) return true;
    const { picks } = box;
    const same = picks.terang === picks.gema;
    fx({ kind: 'dance', picks, same });
    if (same) box.match += 1;
    box.round += 1;
    box.picks = { terang: null, gema: null };
    if (box.round >= BOX.rounds) q.stage = LAST;
    return true;
  }
  return 'Tidak terjadi apa-apa.';
}
