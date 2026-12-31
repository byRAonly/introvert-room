// Meja rakit balok: gambar isometrik, memilih posisi, dan pratinjau. Yang sah ditentukan server.
import { BRICKS, MODELS, currentLayer, landing } from './bricks-data.js';

const { n: N, layers: LAYERS } = BRICKS;
export const VIEW = { w: 800, h: 880 };
const A = 32; // setengah lebar satu petak
const LH = 32; // tinggi balok
const OX = VIEW.w / 2;
const OY = VIEW.h - N * A - 34;
const DROP_MS = 230;

const mix = (hex, amount) => {
  const n = parseInt(hex.slice(1), 16);
  const to = amount < 0 ? 0 : 255;
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * Math.abs(amount)))})`;
};
const PAINTS = BRICKS.colors.map(([, hex]) => ({
  top: mix(hex, 0.12), left: mix(hex, -0.1), right: mix(hex, -0.27), stud: mix(hex, 0.26), side: mix(hex, -0.16), edge: mix(hex, -0.45),
}));

const px = (x, y) => OX + (x - y) * A;
const py = (x, y, z) => OY + ((x + y) * A) / 2 - z * LH;
/** Putar alas 90° sebanyak `rot` kali; `unturn` kebalikannya. */
const turn = (x, y, rot) => [[x, y], [y, N - 1 - x], [N - 1 - x, N - 1 - y], [N - 1 - y, x]][rot];
const unturn = (x, y, rot) => turn(x, y, (4 - rot) % 4);

const topOf = (x, y, z) => [[px(x, y), py(x, y, z + 1)], [px(x + 1, y), py(x + 1, y, z + 1)], [px(x + 1, y + 1), py(x + 1, y + 1, z + 1)], [px(x, y + 1), py(x, y + 1, z + 1)]];
const rightOf = (x, y, z) => [[px(x + 1, y), py(x + 1, y, z + 1)], [px(x + 1, y + 1), py(x + 1, y + 1, z + 1)], [px(x + 1, y + 1), py(x + 1, y + 1, z)], [px(x + 1, y), py(x + 1, y, z)]];
const leftOf = (x, y, z) => [[px(x, y + 1), py(x, y + 1, z + 1)], [px(x + 1, y + 1), py(x + 1, y + 1, z + 1)], [px(x + 1, y + 1), py(x + 1, y + 1, z)], [px(x, y + 1), py(x, y + 1, z)]];

function fill(c, points, color) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = color; // menutup celah tipis antar petak
  c.lineWidth = 0.7;
  c.stroke();
}
function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[ax, ay], [bx, by]] = [points[i], points[j]];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
function stud(c, x, y, z, paint) {
  const cx = px(x + 0.5, y + 0.5);
  const cy = py(x + 0.5, y + 0.5, z);
  const [rx, ry, h] = [A * 0.55, A * 0.275, 8];
  c.fillStyle = paint.side;
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
  c.lineTo(cx - rx, cy - h);
  c.lineTo(cx + rx, cy - h);
  c.fill();
  c.fillStyle = paint.stud;
  c.beginPath();
  c.ellipse(cx, cy - h, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = paint.edge;
  c.globalAlpha *= 0.35;
  c.lineWidth = 1;
  c.stroke();
  c.globalAlpha /= 0.35;
}

/** Petak semua balok menurut sudut pandang, urut dari yang paling belakang. */
function toCells(bricks, rot) {
  const at = new Map();
  bricks.forEach((brick, b) => {
    for (let j = brick.y; j < brick.y + brick.d; j++) {
      for (let i = brick.x; i < brick.x + brick.w; i++) {
        const [x, y] = turn(i, j, rot);
        at.set((brick.z * N + y) * N + x, { x, y, z: brick.z, b, brick });
      }
    }
  });
  return { at, list: [...at.keys()].sort((a, b) => a - b).map((k) => at.get(k)) };
}

function drawBricks(c, bricks, rot, lift = 0) {
  const { at, list } = toCells(bricks, rot);
  const get = (x, y, z) => (x < 0 || y < 0 || x >= N || y >= N ? undefined : at.get((z * N + y) * N + x));
  c.save();
  c.translate(0, -lift);
  for (const { x, y, z, b, brick } of list) {
    const paint = PAINTS[brick.c];
    const seam = (x1, y1, x2, y2) => {
      c.strokeStyle = paint.edge;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    };
    const other = (dx, dy) => get(x + dx, y + dy, z)?.b !== b;
    if (!get(x + 1, y, z)) {
      const f = rightOf(x, y, z);
      fill(c, f, paint.right);
      seam(...f[2], ...f[3]);
      if (other(0, 1)) seam(...f[1], ...f[2]);
      if (other(0, -1)) seam(...f[0], ...f[3]);
    }
    if (!get(x, y + 1, z)) {
      const f = leftOf(x, y, z);
      fill(c, f, paint.left);
      seam(...f[2], ...f[3]);
      if (other(1, 0)) seam(...f[1], ...f[2]);
      if (other(-1, 0)) seam(...f[0], ...f[3]);
    }
    if (!get(x, y, z + 1)) {
      const f = topOf(x, y, z);
      fill(c, f, paint.top);
      if (other(0, -1)) seam(...f[0], ...f[1]);
      if (other(1, 0)) seam(...f[1], ...f[2]);
      if (other(0, 1)) seam(...f[2], ...f[3]);
      if (other(-1, 0)) seam(...f[3], ...f[0]);
      stud(c, x, y, z + 1, paint);
    }
  }
  c.restore();
}

const BASE = { top: '#7fb077', stud: '#92c089', side: '#699b63', edge: '#46704a' };
function drawBase(c) {
  const [l, r, f] = [[0, N], [N, 0], [N, N]].map(([x, y]) => [px(x, y), py(x, y, 0)]);
  fill(c, [l, f, [f[0], f[1] + 14], [l[0], l[1] + 14]], '#5b8a59');
  fill(c, [f, r, [r[0], r[1] + 14], [f[0], f[1] + 14]], '#48734a');
  fill(c, [[px(0, 0), py(0, 0, 0)], r, f, l], BASE.top);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) stud(c, x, y, 0, BASE);
}

/** Garis luar balok, untuk panduan dan pratinjau. */
function outline(c, brick, rot, color, width) {
  const corners = [[brick.x, brick.y], [brick.x + brick.w - 1, brick.y + brick.d - 1]].map(([x, y]) => turn(x, y, rot));
  const [x0, x1] = [Math.min(corners[0][0], corners[1][0]), Math.max(corners[0][0], corners[1][0]) + 1];
  const [y0, y1] = [Math.min(corners[0][1], corners[1][1]), Math.max(corners[0][1], corners[1][1]) + 1];
  const z = brick.z;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.beginPath();
  [[x0, y0, z + 1], [x1, y0, z + 1], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y1, z + 1]].forEach(([x, y, k], i) => (
    i ? c.lineTo(px(x, y), py(x, y, k)) : c.moveTo(px(x, y), py(x, y, k))));
  c.closePath();
  c.moveTo(px(x0, y1), py(x0, y1, z + 1));
  c.lineTo(px(x1, y1), py(x1, y1, z + 1));
  c.lineTo(px(x1, y0), py(x1, y0, z + 1));
  c.moveTo(px(x1, y1), py(x1, y1, z + 1));
  c.lineTo(px(x1, y1), py(x1, y1, z));
  c.stroke();
}

/** Gambar kecil rakitan yang sudah jadi. */
export function drawModel(canvas, bricks) {
  const c = canvas.getContext('2d');
  c.scale(canvas.width / VIEW.w, canvas.height / VIEW.h);
  drawBase(c);
  drawBricks(c, bricks, 0);
}
/** Satu balok memenuhi canvas, untuk tombol pilihan. */
export function drawPart(canvas, w, d, color) {
  const c = canvas.getContext('2d');
  const s = Math.min(canvas.width / ((w + d) * A + 8), canvas.height / (((w + d) * A) / 2 + LH + 18));
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(s, s);
  c.translate(-px(w / 2, d / 2), -(py(0, 0, 1) - 8 + py(w, d, 0)) / 2);
  drawBricks(c, [{ x: 0, y: 0, z: 0, w, d, c: color }], 0);
}

const SEND_EVERY = 80; // ms

/**
 * @param place(data)        pasang balok: { n } saat memakai panduan, { x, y, w, d, c } saat bebas
 * @param remove(n)          lepas balok (rakitan bebas)
 * @param hover(data|null)   kabari teman posisi pratinjau kita
 * @param pickPart(part)     panduan yang diketuk butuh balok lain
 * @param partnerColor()     warna baju teman
 */
export function createBricks({ canvas, place, remove, hover, pickPart, partnerColor }) {
  const ctx = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = document.createElement('canvas'); // rakitan yang sudah diam
  const example = document.createElement('canvas');
  let build = null; // { model, bricks: [{ n, x, y, z, w, d, c }] }
  let part = null; // { w, d, c } balok yang dipilih; null = belum
  let removing = false;
  let rot = 0;
  let pointer = null; // { x, y, id, touch, startX, startY, dragged }
  let partner = null; // pratinjau teman
  let falling = new Map(); // n -> waktu mulai jatuh
  let confetti = [];
  let stale = true;
  let sent = '';
  let sentAt = 0;
  let frame = 0;
  let last = 0;

  const model = () => (build ? MODELS[build.model] : null);
  const has = (n) => build.bricks.some((b) => b.n === n);
  /** Balok panduan di lapisan sekarang yang belum terpasang. */
  function missing() {
    if (!model()) return [];
    const placed = new Set(build.bricks.map((b) => b.n));
    const layer = currentLayer(model(), (n) => placed.has(n));
    return model().bricks.map((b, n) => ({ ...b, n })).filter((b) => b.z === layer && !placed.has(b.n));
  }
  const fits = (b) => Boolean(part) && b.c === part.c && Math.min(b.w, b.d) === Math.min(part.w, part.d) && Math.max(b.w, b.d) === Math.max(part.w, part.d);

  /** Petak yang ditunjuk: { x, y, brick } dalam arah asli; sisi balok menunjuk petak di sebelahnya. */
  function cellAt(x, y) {
    const { list } = toCells(build.bricks, rot);
    for (const cell of list.reverse()) {
      const { x: cx, y: cy, z, brick } = cell;
      let to = null;
      if (inside(topOf(cx, cy, z), x, y)) to = [cx, cy];
      else if (inside(rightOf(cx, cy, z), x, y)) to = cx + 1 < N ? [cx + 1, cy] : [cx, cy];
      else if (inside(leftOf(cx, cy, z), x, y)) to = cy + 1 < N ? [cx, cy + 1] : [cx, cy];
      if (to) return { at: unturn(...to, rot), brick };
    }
    const u = (x - OX) / A;
    const v = ((y - OY) * 2) / A;
    const [gx, gy] = [Math.floor((u + v) / 2), Math.floor((v - u) / 2)];
    return gx >= 0 && gy >= 0 && gx < N && gy < N ? { at: unturn(gx, gy, rot), brick: null } : null;
  }

  const centerOf = (b) => {
    const [x, y] = turn(b.x + (b.w - 1) / 2, b.y + (b.d - 1) / 2, rot);
    return [px(x + 0.5, y + 0.5), py(x + 0.5, y + 0.5, b.z + 1)];
  };
  /** Panduan yang ditunjuk; `near` = juga yang paling dekat, bukan hanya yang tepat di bawahnya. */
  function guideAt(list, x, y, near) {
    const { at } = toCells(list, rot);
    for (const cell of [...at.values()].reverse()) {
      if ([topOf, rightOf, leftOf].some((face) => inside(face(cell.x, cell.y, cell.z), x, y))) return cell.brick;
    }
    if (!near) return null;
    const far = (b) => Math.hypot(centerOf(b)[0] - x, centerOf(b)[1] - y);
    const best = list.reduce((a, b) => (!a || far(b) < far(a) ? b : a), null);
    return best && far(best) < A * 2.6 ? best : null;
  }

  /** Balok yang akan terpasang kalau dilepas di titik ini. */
  function aim(x, y) {
    if (!build || removing) return null;
    if (model()) return guideAt(missing().filter(fits), x, y, true);
    const cell = part && cellAt(x, y);
    if (!cell) return null;
    const clamp = (v, size) => Math.max(0, Math.min(N - size, v - Math.floor((size - 1) / 2)));
    const brick = { ...part, x: clamp(cell.at[0], part.w), y: clamp(cell.at[1], part.d) };
    brick.z = landing(build.bricks, brick);
    return brick.z < LAYERS ? brick : null;
  }
  const spot = () => (pointer ? aim(pointer.x, pointer.y - (pointer.dragged && pointer.touch ? pointer.lift : 0)) : null);

  function tap(x, y, lift) {
    const target = aim(x, y - lift);
    if (target) return place(model() ? { n: target.n } : { x: target.x, y: target.y, w: target.w, d: target.d, c: target.c });
    if (removing) {
      const brick = cellAt(x, y)?.brick;
      if (brick) remove(brick.n);
    }
  }

  function load(next) {
    build = next && { ...next, bricks: [...next.bricks] };
    partner = pointer = null;
    falling = new Map();
    confetti = [];
    stale = true;
    example.width = 0;
    if (model()) {
      example.width = 300;
      example.height = 330;
      drawModel(example, model().bricks);
    }
  }
  function add(brick) {
    if (!build || has(brick.n)) return;
    build.bricks.push(brick);
    if (!calm.matches) falling.set(brick.n, performance.now());
    stale = true;
  }
  function take(n) {
    if (!build) return;
    build.bricks = build.bricks.filter((b) => b.n !== n);
    stale = true;
  }

  function celebrate() {
    if (calm.matches) return;
    confetti = Array.from({ length: 60 }, () => ({
      x: Math.random() * VIEW.w, y: -Math.random() * 500, speed: 190 + Math.random() * 190, sway: Math.random() * 6,
      color: PAINTS[Math.floor(Math.random() * PAINTS.length)],
    }));
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const width = canvas.clientWidth;
    if (!build || !width) return;
    const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / VIEW.w;
    const [w, h] = [Math.round(VIEW.w * scale), Math.round(VIEW.h * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      stale = true;
    }
    for (const [n, at] of falling) {
      if (now - at < DROP_MS) continue;
      falling.delete(n);
      stale = true;
    }
    if (stale) {
      stale = false;
      still.width = w;
      still.height = h;
      const c = still.getContext('2d');
      c.scale(scale, scale);
      drawBase(c);
      drawBricks(c, build.bricks.filter((b) => !falling.has(b.n)), rot);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(still, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const target = spot();
    // Panduan: yang cocok dengan balok pilihan dibuat jelas
    const guides = missing();
    if (guides.length) {
      const pulse = calm.matches ? 0.5 : 0.5 + Math.sin(now / 260) * 0.18;
      const [match, rest] = [guides.filter(fits), guides.filter((b) => !fits(b))];
      ctx.globalAlpha = 0.16;
      drawBricks(ctx, rest, rot);
      ctx.globalAlpha = pulse;
      drawBricks(ctx, match, rot);
      ctx.globalAlpha = 1;
      for (const b of rest) outline(ctx, b, rot, 'rgba(255,243,226,.4)', 1.5);
      for (const b of match) outline(ctx, b, rot, '#fff3e2', 3);
    }
    for (const [n, at] of falling) {
      const t = (now - at) / DROP_MS;
      const b = build.bricks.find((q) => q.n === n);
      if (b) drawBricks(ctx, [b], rot, 130 * (1 - t * t));
    }
    if (partner) {
      ctx.globalAlpha = 0.45;
      drawBricks(ctx, [partner], rot);
      ctx.globalAlpha = 1;
      outline(ctx, partner, rot, partnerColor(), 4);
    }
    if (target) {
      ctx.globalAlpha = 0.8;
      drawBricks(ctx, [target], rot, 7);
      ctx.globalAlpha = 1;
      outline(ctx, target, rot, '#ffc877', 4);
    }
    if (example.width) ctx.drawImage(example, 4, 4, 180, 198);

    confetti = confetti.filter((p) => p.y < VIEW.h + 30);
    for (const p of confetti) {
      p.y += p.speed * dt;
      const x = p.x + Math.sin(p.y / 50 + p.sway) * 18;
      ctx.fillStyle = p.color.top;
      ctx.fillRect(x, p.y, 20, 12);
      ctx.fillStyle = p.color.stud;
      ctx.fillRect(x + 2, p.y - 4, 6, 4);
      ctx.fillRect(x + 12, p.y - 4, 6, 4);
    }

    if (now - sentAt < SEND_EVERY) return;
    const data = target && { x: target.x, y: target.y, w: target.w, d: target.d, c: target.c, z: target.z };
    const key = JSON.stringify(data);
    if (key === sent) return;
    sent = key;
    sentAt = now;
    hover(data);
  }

  function locate(e) {
    const r = canvas.getBoundingClientRect();
    const k = VIEW.w / r.width;
    // Saat digeser dengan jari, baloknya tampil di atas jari supaya tidak tertutup
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, lift: 55 * k, touch: e.pointerType !== 'mouse' };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !build || pointer?.down) return;
    canvas.setPointerCapture(e.pointerId);
    const at = locate(e);
    pointer = { ...at, id: e.pointerId, down: true, dragged: false, startX: at.x, startY: at.y };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!build || (pointer?.down && pointer.id !== e.pointerId)) return;
    if (!pointer?.down && e.pointerType !== 'mouse') return;
    Object.assign(pointer ??= { id: e.pointerId, down: false, dragged: false }, locate(e));
    if (pointer.down && Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) > pointer.lift * 0.25) pointer.dragged = true;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointer?.down || pointer.id !== e.pointerId) return;
    const { x, y, touch, dragged, lift } = pointer;
    pointer = touch ? null : { ...pointer, down: false, dragged: false };
    // Mengetuk panduan yang butuh balok lain: pilihkan baloknya dulu
    const guide = model() && !dragged && guideAt(missing(), x, y, false);
    if (guide && !fits(guide)) pickPart({ w: guide.w, d: guide.d, c: guide.c });
    else tap(x, y, touch && dragged ? lift : 0);
  });
  for (const type of ['pointercancel', 'pointerleave']) {
    canvas.addEventListener(type, (e) => { if (pointer?.id === e.pointerId && !(type === 'pointerleave' && pointer.down)) pointer = null; });
  }

  return {
    load, add, take, celebrate, missing,
    start() {
      cancelAnimationFrame(frame);
      last = performance.now();
      stale = true;
      frame = requestAnimationFrame(draw);
    },
    stop() {
      cancelAnimationFrame(frame);
      pointer = null;
      if (sent !== 'null') hover(null);
      sent = 'null';
    },
    turnView() {
      rot = (rot + 1) % 4;
      stale = true;
    },
    setPart(next) { part = next; },
    setRemoving(on) { removing = on; },
    setPartner(brick) { partner = brick; },
    get active() { return Boolean(build); },
    get guided() { return Boolean(model()); },
    get count() { return build?.bricks.length ?? 0; },
    get total() { return model()?.bricks.length ?? 0; },
    get title() { return model()?.title ?? 'Rakitan bebas'; },
  };
}
