// Menyusun ruangan 3D: lantai, dinding, pintu, dan tokohnya.
import { GLOW, GLASS, MATTE, Mold, T, newSet, setGroup, tint } from './mold.js';
import { PROPS } from './props.js';
import { DOOR } from './engine.js';

const TAU = Math.PI * 2;
export const DOOR_H = 2.5;
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

/** Suasana tiap jenis ruangan. low = tinggi dinding kalau tempatnya terbuka. */
const LOOKS = {
  kayu: { floor: ['#a8754b', '#9c6b44', '#b07d52'], wall: ['#8a5f52', '#835a4e'], base: '#5b3a2e', trim: '#c08a5a' },
  tembaga: { floor: ['#7a5f58', '#836861'], wall: ['#8f5b45', '#87553f'], base: '#4a3330', trim: '#d09052', tile: 1 },
  batu: { floor: ['#77707f', '#807988', '#6f6877'], wall: ['#6f6678', '#776e80'], base: '#4c4556', trim: '#a398ab', tile: 1 },
  buku: { floor: ['#8f5d42', '#86563c', '#976549'], wall: ['#4f6a63', '#4a645d'], base: '#5b3a2e', trim: '#c79a5c' },
  kaca: { floor: ['#8fa394', '#87a08d', '#97ab9b'], wall: ['#7fa8a0', '#79a29a'], base: '#5f7f70', trim: '#e6efe2', tile: 1, glass: 1 },
  salju: { floor: ['#b9cbd8', '#c3d3df', '#afc3d1'], wall: ['#8fb2cc', '#98bad2'], base: '#cfe0ec', trim: '#ffffff', glass: 1 },
  gurun: { floor: ['#e0bd86', '#e8c792', '#d9b57c'], wall: ['#d59a6a', '#cf9263'], base: '#b0764c', trim: '#f0d8a6', glass: 1 },
  kebun: { floor: ['#8f8452', '#988c58', '#857a4b'], wall: ['#5f7a4a', '#587345'], base: '#4a5c39', trim: '#a9b56a' },
  madu: { floor: ['#b98a48', '#c19350', '#b08040'], wall: ['#c08f45', '#b7873e'], base: '#a86a22', trim: '#ffd27a', tile: 1 },
  malam: { floor: ['#4a5680', '#525e8a', '#434f77'], wall: ['#3b466e', '#424d77'], base: '#2c355a', trim: '#8f9cd0', low: 0.9 },
  gelap: { floor: ['#4b4358', '#524a60'], wall: ['#3a3348', '#40394f'], base: '#2a2436', trim: '#6b6080', dim: 1 },
  loteng: { floor: ['#8a6a50', '#80624a', '#947257'], wall: ['#6b5560', '#735c67'], base: '#4a3a40', trim: '#a88a70' },
  menara: { floor: ['#55608c', '#5d6996', '#4e5882'], wall: ['#5a5f8f', '#626898'], base: '#3c4168', trim: '#e0b45a', tile: 1 },
};
export const lookOf = (r) => LOOKS[r.look] ?? LOOKS.kayu;
const UP = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
const hash = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;

/** Lubang pintu di satu sisi ruangan: letak di sepanjang dinding dan ketinggiannya. */
const holesOf = (E, r, side) => E.doors.filter((d) => (d.a === r.id && d.side === side) || (d.b === r.id && OPPOSITE[d.side] === side))
  .map((d) => ({ at: d.along === 'x' ? d.z - r.z : d.x - r.x, y: doorBase(E, d) - r.y })).sort((a, b) => a.at - b.at);
export const doorBase = (E, d) => Math.max(E.room[d.a].y, E.room[d.b].y);

export function buildRoom(E, r) {
  const L = lookOf(r);
  const s = newSet();
  const { m } = s;
  const [hw, hd] = [r.w / 2, r.d / 2];
  const height = L.low ?? r.h;
  // Lantai
  const [nx, nz] = L.tile ? [Math.round(r.w), Math.round(r.d)] : [Math.round(r.w / 0.55), Math.max(1, Math.round(r.d / 3))];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const [x0, x1, z0, z1] = [-hw + (i * r.w) / nx, -hw + ((i + 1) * r.w) / nx, -hd + (j * r.d) / nz, -hd + ((j + 1) * r.d) / nz];
      const color = L.floor[L.tile ? (i + j) % L.floor.length : Math.floor(hash(i, j) * L.floor.length)];
      const edge = (x, z) => 0.8 + 0.2 * Math.min(1, Math.min(hw - Math.abs(x), hd - Math.abs(z)) / 1.2); // sudut ruangan lebih teduh
      m.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], color, UP, [edge(x0, z1), edge(x1, z1), edge(x1, z0), edge(x0, z0)]);
    }
  }
  // Dinding hanya terlihat dari dalam, jadi kamera di luar bisa mengintip seperti rumah boneka
  for (const side of ['n', 's', 'e', 'w']) {
    const long = side === 'n' || side === 's' ? r.w : r.d;
    const holes = holesOf(E, r, side);
    const put = (mold, u0, u1, y0, y1, off, color, shade) => {
      if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
      const at = { n: (u, y) => [u, y, -hd + off], s: (u, y) => [-u, y, hd - off], e: (u, y) => [hw - off, y, u], w: (u, y) => [-hw + off, y, -u] }[side];
      const flip = side === 's' || side === 'w';
      const [a, b] = flip ? [-u1, -u0] : [u0, u1];
      const n = { n: [0, 0, 1], s: [0, 0, -1], e: [-1, 0, 0], w: [1, 0, 0] }[side];
      mold.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), color, [n, n, n, n], shade ?? [0.78, 0.78, 1.05, 1.05]);
    };
    /** Bidang dinding, dipotong di tempat pintu. */
    const strip = (mold, u0, u1, y0, y1, off, color, shade) => {
      let spans = [[u0, u1]];
      for (const h of holes) {
        const [a, b] = [h.at - DOOR / 2, h.at + DOOR / 2];
        if (y1 <= h.y + 0.001 || y0 >= h.y + DOOR_H - 0.001) continue;
        spans = spans.flatMap(([p, q]) => {
          if (q <= a || p >= b) return [[p, q]];
          put(mold, Math.max(p, a), Math.min(q, b), y0, h.y, off, color, shade);
          put(mold, Math.max(p, a), Math.min(q, b), h.y + DOOR_H, y1, off, color, shade);
          return [[p, a], [b, q]].filter(([x, y]) => y > x);
        });
      }
      for (const [p, q] of spans) put(mold, p, q, y0, y1, off, color, shade);
    };
    const n = Math.max(2, Math.round(long / 1.15));
    const low = L.glass ? 0.95 : height;
    for (let i = 0; i < n; i++) {
      const [a, b] = [-long / 2 + (i * long) / n, -long / 2 + ((i + 1) * long) / n];
      strip(m, a, b, 0, low, 0, L.wall[i % 2]);
      if (L.glass) {
        strip(m, a, b, low, height, 0, L.wall[i % 2] === L.wall[0] ? tint(L.wall[0], 0.42) : tint(L.wall[1], 0.48), [0.85, 0.85, 1.1, 1.1]);
        strip(m, a - 0.045, a + 0.045, low, height, 0.03, L.trim);
      }
    }
    if (L.glass) for (let y = low + 1.2; y < height; y += 1.2) strip(m, -long / 2, long / 2, y - 0.04, y + 0.04, 0.03, L.trim);
    strip(m, -long / 2, long / 2, 0, 0.2, 0.04, L.base, [0.8, 0.8, 1, 1]);
    strip(m, -long / 2, long / 2, L.low ? height - 0.1 : 1.05, L.low ? height : 1.15, 0.04, L.trim);
    if (!L.low) strip(m, -long / 2, long / 2, height - 0.22, height, 0.05, L.trim);
  }
  // Panggung dan tangga
  for (const p of r.plats) {
    if (p.lift) continue;
    const [x, z] = [p.x - r.x, p.z - r.z];
    if (!p.ramp) { m.box(x, 0, z, p.w, p.y, p.d, tint(L.wall[0], -0.1), 0.02); m.box(x, p.y - 0.1, z, p.w, 0.1 + 0.004, p.d + 0.04, L.floor[0], 0.02); continue; }
    const [axis, low, high] = p.ramp;
    const size = axis === 'x' ? p.w : p.d;
    const steps = Math.max(3, Math.round(size / 0.4));
    for (let i = 0; i < steps; i++) {
      const h = low + ((high - low) * (i + 0.5)) / steps;
      const at = -size / 2 + ((i + 0.5) * size) / steps;
      if (h > 0.02) m.box(x + (axis === 'x' ? at : 0), 0, z + (axis === 'x' ? 0 : at), axis === 'x' ? size / steps : p.w, h, axis === 'x' ? p.d : size / steps, i % 2 ? L.floor[0] : tint(L.floor[0], 0.08), 0.015);
    }
  }
  for (const p of r.props) {
    for (const k of ['m', 'g', 't']) s[k].stack.push(s[k].m.clone());
    const move = new T.Matrix4().makeRotationY(p.rot * Math.PI / 2).setPosition(p.x - r.x, p.y - r.y, p.z - r.z);
    for (const k of ['m', 'g', 't']) s[k].m.multiply(move);
    PROPS[p.name]?.(s, p.extra);
    for (const k of ['m', 'g', 't']) s[k].m = s[k].stack.pop();
  }
  const group = setGroup(s);
  group.position.set(r.x, r.y, r.z);
  return group;
}

/** Kusen, daun pintu, dan lampu tandanya. */
export function buildDoor(E, d) {
  const L = lookOf(E.room[d.a]);
  const group = new T.Group();
  const s = newSet();
  for (const x of [-1, 1]) s.m.box(x * (DOOR / 2 + 0.09), 0, 0, 0.18, DOOR_H + 0.1, 0.34, L.trim);
  s.m.box(0, DOOR_H, 0, DOOR + 0.5, 0.22, 0.4, L.trim);
  s.m.box(0, -0.02, 0, DOOR, 0.03, 0.5, L.base);
  group.add(setGroup(s));
  const p = newSet();
  for (const x of [-1, 1]) {
    p.m.box(x * DOOR / 4, 0, 0, DOOR / 2 - 0.02, DOOR_H, 0.12, '#8a5a3c');
    for (const y of [0.25, 1.4]) p.m.box(x * DOOR / 4, y, 0, DOOR / 2 - 0.26, 0.86, 0.17, '#9d6a48');
    p.m.ball(x * 0.12, 1.15, 0.12, 0.05, '#e0b45a', { n: 8 });
    p.m.ball(x * 0.12, 1.15, -0.12, 0.05, '#e0b45a', { n: 8 });
  }
  const panel = setGroup(p);
  const lamp = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: '#e05a4a' }));
  lamp.position.y = DOOR_H + 0.34;
  group.add(panel, lamp);
  group.position.set(d.x, doorBase(E, d), d.z);
  if (d.along === 'x') group.rotation.y = Math.PI / 2;
  return { group, panel, lamp, k: 0 };
}

/* ---------- Tokoh ---------- */

const SKIN = '#efc6a2';
const HAIR = '#4a3036';
function hairOf(m, hair, y) {
  m.ball(0, y + 0.05, -0.03, 0.262, HAIR, { sy: 0.92, n: 12 });
  if (hair === 'jabrik') for (let i = 0; i < 6; i++) m.at(Math.sin(i * 1.05) * 0.12, y + 0.24, Math.cos(i * 1.05) * 0.12, () => m.cyl(0, 0, 0, 0.07, 0.17, HAIR, { top: 0, n: 6 }), { rz: -Math.sin(i * 1.05) * 0.7, rx: Math.cos(i * 1.05) * 0.7 });
  else if (hair === 'keriting') for (let i = 0; i < 9; i++) m.ball(Math.sin(i * 0.7) * 0.21, y + 0.13 + (i % 3) * 0.05, Math.cos(i * 0.7) * 0.17 - 0.05, 0.095, HAIR, { n: 7 });
  else if (hair === 'belah') for (const x of [-1, 1]) m.ball(x * 0.13, y + 0.14, 0.13, 0.12, HAIR, { sy: 0.6, n: 8 });
  else if (hair === 'panjang') { m.ball(0, y - 0.16, -0.15, 0.21, HAIR, { sy: 1.5, sz: 0.6 }); for (const x of [-1, 1]) m.ball(x * 0.2, y - 0.1, 0.02, 0.09, HAIR, { sy: 2.2, n: 8 }); } else if (hair === 'bob') for (const x of [-1, 1]) m.ball(x * 0.19, y - 0.06, -0.02, 0.13, HAIR, { sy: 1.4, n: 9 });
  else if (hair === 'kuncir') { m.ball(0, y + 0.12, -0.27, 0.08, '#e0a03b', { n: 8 }); m.ball(0, y - 0.1, -0.33, 0.1, HAIR, { sy: 2, n: 8 }); } else if (hair === 'kuncir2') for (const x of [-1, 1]) { m.ball(x * 0.25, y + 0.08, -0.08, 0.06, '#e0a03b', { n: 7 }); m.ball(x * 0.31, y - 0.1, -0.08, 0.085, HAIR, { sy: 2, n: 8 }); } else if (hair === 'cepol') m.ball(0, y + 0.29, -0.06, 0.12, HAIR, { n: 9 });
  else m.ball(0, y + 0.16, 0.12, 0.13, HAIR, { sy: 0.55, sx: 1.3, n: 8 });
}
/** Boneka kecil mirip avatar 2D-nya. Menghadap +z. */
export function buildAvatar({ color = '#c8553d', hair = 'pendek' } = {}, ringColor = '#ffcf5a') {
  const group = new T.Group();
  const body = new T.Group();
  const s = new Mold();
  s.cyl(0, 0.3, 0, 0.23, 0.42, color, { top: 0.17, n: 14 });
  s.ball(0, 0.32, 0, 0.23, tint(color, -0.12), { sy: 0.45, n: 14 });
  s.ball(0, 0.7, 0, 0.175, color, { sy: 0.5 });
  for (const y of [0.42, 0.5]) s.cyl(0, y, 0, 0.226 - (y - 0.3) * 0.13, 0.025, tint(color, 0.3), { n: 14 });
  s.ball(0, 1, 0, 0.25, SKIN, { sy: 0.95, n: 14 });
  for (const x of [-1, 1]) { s.ball(x * 0.09, 1, 0.225, 0.033, '#2f2027', { n: 7, sy: 1.3 }); s.ball(x * 0.15, 0.93, 0.19, 0.035, '#e8a08e', { n: 6, sy: 0.6 }); }
  hairOf(s, hair, 1.02);
  const torso = s.mesh(MATTE);
  body.add(torso);
  const mouth = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), new T.MeshBasicMaterial({ color: '#8a3f3a' }));
  mouth.position.set(0, 0.905, 0.232);
  body.add(mouth);
  const limb = (x, y, fn) => { const m = new Mold(); fn(m); const mesh = m.mesh(MATTE); mesh.position.set(x, y, 0); body.add(mesh); mesh.castShadow = true; return mesh; };
  const legs = [-0.1, 0.1].map((x) => limb(x, 0.34, (m) => { m.cyl(0, -0.3, 0, 0.075, 0.3, '#39344a'); m.ball(0, -0.3, 0.035, 0.09, '#2f2a35', { sy: 0.6, sz: 1.3, n: 8 }); }));
  const arms = [-1, 1].map((x) => limb(x * 0.21, 0.68, (m) => { m.at(0, 0, 0, () => { m.cyl(0, -0.28, 0, 0.055, 0.28, tint(color, -0.1)); m.ball(0, -0.31, 0, 0.06, SKIN, { n: 8 }); }, { rz: x * 0.28 }); }));
  torso.castShadow = true;
  const ring = new T.Mesh(new T.RingGeometry(0.3, 0.37, 28), new T.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.75, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  const blob = new T.Mesh(new T.CircleGeometry(0.34, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.025;
  group.add(body, ring, blob);
  let [walk, stride] = [0, 0];
  return {
    group,
    body,
    update(dt, t, { moving = false, talk = 0, reach = 0 } = {}) {
      stride += ((moving ? 1 : 0) - stride) * (1 - Math.exp(-14 * dt));
      walk += dt * 11 * stride;
      const swing = Math.sin(walk) * 0.75 * stride;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.9 - reach * 1.4;
      arms[1].rotation.x = swing * 0.9 - reach * 1.4;
      body.position.y = Math.abs(Math.cos(walk)) * 0.05 * stride + Math.sin(t * 2) * 0.008;
      body.rotation.z = Math.sin(walk) * 0.04 * stride;
      mouth.scale.set(1, 0.35 + talk * 2.2, 0.5);
    },
  };
}

/** Detik: jam saku kecil yang melayang menemani. */
export function buildDetik() {
  const s = newSet();
  s.m.at(0, 0, 0, (m) => { m.cyl(0, -0.05, 0, 0.17, 0.1, '#d9a441', { n: 20 }); m.cyl(0, 0.045, 0, 0.145, 0.015, '#fbf0d8', { n: 20 }); }, { rx: Math.PI / 2 });
  s.m.ball(0, 0.21, 0, 0.045, '#d9a441', { n: 8 });
  for (const x of [-1, 1]) { s.m.ball(x * 0.055, 0.025, 0.065, 0.021, '#2f2027', { n: 7, sy: 1.4 }); s.t.at(x * 0.2, 0.06, -0.02, (m) => m.ball(0, 0, 0, 0.13, '#fff2cf', { sx: 1.1, sy: 0.7, sz: 0.12, n: 9 }), { rz: x * 0.5 }); }
  s.m.ball(0, -0.045, 0.066, 0.022, '#b5533c', { n: 7, sx: 1.6, sy: 0.6, sz: 0.4 });
  return setGroup(s);
}

/** Bentuk barang yang diambil. */
export function buildItem(icon) {
  const s = newSet();
  const { m, g } = s;
  if (icon === 'roda') m.gear(0, 0, 0, 0.3, 0.1, '#d9a441', 10);
  else if (icon === 'jarum') { m.box(0, -0.35, 0, 0.09, 0.75, 0.04, '#4a3140'); m.cyl(0, 0.4, 0, 0.1, 0.16, '#4a3140', { top: 0, n: 4 }); m.ball(0, -0.32, 0, 0.09, '#d9a441'); } else if (icon === 'kunci') { m.at(0, 0.2, 0, () => m.cyl(0, -0.03, 0, 0.16, 0.06, '#d9a441'), { rx: Math.PI / 2 }); m.box(0, -0.3, 0, 0.07, 0.42, 0.06, '#d9a441'); for (const y of [-0.28, -0.14]) m.box(0.09, y, 0, 0.13, 0.07, 0.06, '#d9a441'); } else if (icon === 'benih') { m.ball(0, 0, 0, 0.2, '#b98253', { sy: 1.25 }); g.ball(0, 0.28, 0, 0.07, '#b8f08a'); } else if (icon === 'madu') { m.cyl(0, -0.2, 0, 0.18, 0.34, '#e8a030', { n: 14 }); m.cyl(0, 0.14, 0, 0.2, 0.08, '#f6ead0', { n: 14 }); } else if (icon === 'kristal') { g.cyl(0, 0, 0, 0.17, 0.34, '#c8f0ff', { top: 0, n: 6 }); g.at(0, 0, 0, (q) => q.cyl(0, 0, 0, 0.17, 0.3, '#a5dcf5', { top: 0, n: 6 }), { rx: Math.PI }); } else if (icon === 'lensa') { m.at(0, 0.1, 0, () => m.cyl(0, -0.03, 0, 0.24, 0.06, '#d9a441', { n: 18 }), { rx: Math.PI / 2 }); s.g.at(0, 0.1, 0.02, (q) => q.cyl(0, -0.02, 0, 0.2, 0.05, '#bfe6f5', { n: 18 }), { rx: Math.PI / 2 }); m.box(0, -0.42, 0, 0.07, 0.3, 0.06, '#5b3a28'); } else if (icon === 'lentera') { m.box(0, -0.24, 0, 0.32, 0.06, 0.32, '#5b3a28'); g.box(0, -0.18, 0, 0.22, 0.34, 0.22, '#ffcf7a'); m.box(0, 0.16, 0, 0.32, 0.07, 0.32, '#5b3a28'); } else if (icon === 'lonceng') { m.cyl(0, -0.2, 0, 0.24, 0.34, '#d9a441', { top: 0.13, n: 16 }); m.ball(0, -0.22, 0, 0.07, '#8a5f2a'); } else if (icon === 'pegas') for (let i = 0; i < 6; i++) m.at(0, -0.25 + i * 0.09, 0, () => m.cyl(0, 0, 0, 0.18, 0.045, '#e8b84a', { n: 14 }), { rz: 0.18 }); else if (icon === 'rekaman') { m.at(0, 0, 0, () => { m.cyl(0, -0.02, 0, 0.28, 0.04, '#2f2a35', { n: 22 }); m.cyl(0, 0.02, 0, 0.1, 0.01, '#c8553d', { n: 14 }); }, { rx: Math.PI / 2 }); } else if (icon === 'selimut') { for (let i = 0; i < 9; i++) m.box(-0.2 + (i % 3) * 0.2, -0.2 + Math.floor(i / 3) * 0.2, 0, 0.19, 0.19, 0.08, ['#c8553d', '#e0a03b', '#3f8f95', '#d7819b', '#6f9a6a'][(i * 2) % 5], 0.02); } else if (icon === 'segel') { m.at(0, 0, 0, () => m.cyl(0, -0.03, 0, 0.2, 0.07, '#b03a3a', { n: 12 }), { rx: Math.PI / 2 }); m.ball(0, 0, 0.05, 0.08, '#d05a55', { sz: 0.4 }); } else if (icon === 'tiket') for (const [x, r] of [[-0.06, 0.12], [0.06, -0.14]]) m.at(x, 0, x, () => { m.box(0, -0.14, 0, 0.5, 0.26, 0.02, '#f6d98a', 0.01); m.box(0, -0.06, 0.012, 0.3, 0.05, 0.012, '#b5533c', 0.004); }, { rz: r }); else { m.box(0, -0.18, 0, 0.42, 0.32, 0.03, '#f6ead0', 0.01); m.at(0, 0.02, 0.02, () => m.box(0, -0.09, 0, 0.18, 0.18, 0.012, '#e0cfa8', 0.004), { rz: 0.785 }); m.ball(0, -0.02, 0.04, 0.045, '#b03a3a', { sz: 0.4 }); }
  return setGroup(s, false);
}
export { GLOW, GLASS, MATTE, Mold, T, TAU, newSet, setGroup, tint };
