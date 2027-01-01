// Lawan komputer untuk "Gulat Hewan". Mengisi b.in dan b.press, sama seperti masukan pemain.
import { BASKET, GOAL, MODES, PILLOW, tableAt, tailZ } from './public/brawl/rules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function think(w, b, rnd = Math.random) {
  if (b.out) return;
  const mode = MODES[w.mode].id;
  const mind = b.mind ??= { at: 0, goal: null, lazy: 0.35 + rnd() * 0.5 };
  const go = (p, stop = 0.3) => {
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const d = Math.hypot(dx, dz);
    b.in = d > stop ? { x: dx / d, z: dz / d } : { x: 0, z: 0 };
  };
  const press = (key, chance) => { if (rnd() < chance) b.press[key] = 1; };
  if (b.ko > 0) return;
  if (b.heldBy) return press('jump', 0.16);

  const edge = tableAt(w.mode, w.t).warn ?? w.R;
  const r = Math.hypot(b.x, b.z);
  const foes = w.bodies.filter((o) => o !== b && !o.out && (b.team === null || o.team !== b.team));
  const foe = [...foes].sort((p, q) => dist(b, p) - dist(b, q))[0];
  const fight = (reach) => {
    if (!foe || dist(b, foe) > reach) return false;
    go(foe, 0.9);
    if (foe.ko > 0) { if (dist(b, foe) < 1.5 && !b.item) press('grab', 0.15); } else if (dist(b, foe) < 1.5) press('hit', 0.14 * (1.4 - mind.lazy));
    return true;
  };

  if (b.holds) { // bawa ke pinggir, lalu lempar
    const out = r > 0.5 ? { x: b.x / r, z: b.z / r } : { x: 1, z: 0 };
    go({ x: out.x * 20, z: out.z * 20 });
    const facing = Math.sin(b.dir) * out.x + Math.cos(b.dir) * out.z;
    if (r > w.R - 3.2 && facing > 0.9) b.press.grab = 1;
    return undefined;
  }
  if (r > edge - 1.1 && mode !== 'bola') return go({ x: 0, z: 0 });

  if (mode === 'cakar') {
    for (const a of w.cat.attacks) {
      const z = tailZ(a, w.t);
      if (z !== null && (b.z - z) * a.way > 0 && Math.abs(b.z - z) < 2.6 && mind.lazy < 0.78) b.press.jump = 1;
      if (a.k === 'cakar' && !a.hit && dist(b, a) < a.r + 0.9 && w.t > a.at - 1.05 + mind.lazy * 0.9) {
        const d = dist(b, a) || 0.1;
        const away = { x: b.x + ((b.x - a.x) / d) * 3, z: b.z + ((b.z - a.z) / d) * 3 };
        return go(Math.hypot(away.x, away.z) > 7 ? { x: -b.z, z: b.x } : away);
      }
    }
    if (!mind.goal || w.t > mind.at) Object.assign(mind, { at: w.t + 1 + rnd(), goal: { x: (rnd() - 0.5) * 8, z: (rnd() - 0.5) * 8 } });
    return go(mind.goal);
  }
  if (mode === 'raja') {
    if (r > PILLOW.throne || !fight(1.7)) go({ x: 0, z: 0 }, 0.2);
    return undefined;
  }
  if (mode === 'ikan') {
    if (b.item) return go({ x: b.team ? BASKET.x : -BASKET.x, z: 0 });
    const loose = w.items.filter((i) => i.y < 1 && !w.bodies.some((o) => o.item === i.id)).sort((p, q) => dist(b, p) - dist(b, q))[0];
    if (foe?.item && fight(2.2)) return undefined;
    if (!loose) return void fight(9);
    go(loose);
    if (dist(b, loose) < 1.4) press('grab', 0.3);
    return undefined;
  }
  if (mode === 'bola') {
    const way = b.team ? -1 : 1; // arah gawang lawan
    const q = w.ball;
    const dx = way * GOAL.x - q.x;
    const d = Math.hypot(dx, q.z) || 1;
    const behind = { x: q.x - (dx / d) * 1.3, z: q.z + (q.z / d) * 1.3 };
    const ready = (q.x - b.x) * way > 0.5;
    go(ready && dist(b, q) < 2.4 ? q : ready ? behind : { x: behind.x - way * 1.5, z: q.z + (b.z > q.z ? 2 : -2) }, 0.1);
    if (ready && dist(b, q) < 1.9) press('hit', 0.1);
    return undefined;
  }
  const hammer = !b.item && w.items.find((i) => i.k === 'palu' && i.y < 1 && dist(b, i) < 4 && !w.bodies.some((o) => o.item === i.id));
  if (hammer) {
    go(hammer);
    if (dist(b, hammer) < 1.4) press('grab', 0.3);
    return undefined;
  }
  if (w.t > mind.at) Object.assign(mind, { at: w.t + 0.8 + rnd() * 1.5, goal: rnd() < mind.lazy ? { x: (rnd() - 0.5) * edge, z: (rnd() - 0.5) * edge } : null });
  if (mind.goal && foe && dist(b, foe) > 1.6) go(mind.goal);
  else fight(30);
  return undefined;
}
