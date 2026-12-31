// Cetakan mainan 3D: semua benda diam di satu ruangan dilebur jadi satu bentuk supaya ringan di HP dan TV.
import * as T from '/vendor/three/three.module.js';

const cache = new Map();
/** Warna '#rrggbb' menjadi tiga angka yang dimengerti lampunya. */
const rgb = (hex) => {
  if (!cache.has(hex)) { const c = new T.Color(hex); cache.set(hex, [c.r, c.g, c.b]); }
  return cache.get(hex);
};
export const tint = (hex, k) => {
  const c = new T.Color(hex);
  const hsl = c.getHSL({});
  return `#${c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * (1 + k)))).getHexString()}`;
};

const A = new T.Vector3();
const B = new T.Vector3();
const C = new T.Vector3();
const N = new T.Vector3();

export class Mold {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.m = new T.Matrix4();
    this.stack = [];
  }

  /** Menggambar `fn` di tempat lain: geser, putar (radian), besarkan. */
  at(x, y, z, fn, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
    this.stack.push(this.m.clone());
    this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(s, s, s)));
    fn(this);
    this.m = this.stack.pop();
    return this;
  }

  tri(a, b, c, color, normals, shade) {
    const [r, g, bl] = rgb(color);
    A.fromArray(a).applyMatrix4(this.m);
    B.fromArray(b).applyMatrix4(this.m);
    C.fromArray(c).applyMatrix4(this.m);
    [A, B, C].forEach((p, i) => {
      this.pos.push(p.x, p.y, p.z);
      const k = shade ? shade[i] : 1;
      this.col.push(r * k, g * k, bl * k);
    });
    if (normals) for (const n of normals) { N.fromArray(n).transformDirection(this.m); this.nor.push(N.x, N.y, N.z); }
    else {
      N.copy(B).sub(A).cross(C.sub(A)).normalize();
      for (let i = 0; i < 3; i++) this.nor.push(N.x, N.y, N.z);
    }
  }
  quad(a, b, c, d, color, normals, shade) {
    this.tri(a, b, c, color, normals && [normals[0], normals[1], normals[2]], shade && [shade[0], shade[1], shade[2]]);
    this.tri(a, c, d, color, normals && [normals[0], normals[2], normals[3]], shade && [shade[0], shade[2], shade[3]]);
  }

  /** Balok bertepi tumpul. y = sisi bawah. */
  box(x, y, z, w, h, d, color, bevel = 0.035) {
    const half = [w / 2, h / 2, d / 2];
    const b = Math.min(bevel, w / 3, h / 3, d / 3);
    const mid = [x, y + h / 2, z];
    const p = (s, axis) => s.map((v, i) => mid[i] + v * (i === axis ? half[i] : half[i] - b));
    const dark = (q) => (q[1] < mid[1] ? 0.84 : 1.04); // bagian bawah sedikit lebih gelap
    const out = (...pts) => {
      const [q, r, s] = pts;
      const n = [(r[1] - q[1]) * (s[2] - q[2]) - (r[2] - q[2]) * (s[1] - q[1]), (r[2] - q[2]) * (s[0] - q[0]) - (r[0] - q[0]) * (s[2] - q[2]), (r[0] - q[0]) * (s[1] - q[1]) - (r[1] - q[1]) * (s[0] - q[0])];
      if (n[0] * (q[0] - mid[0]) + n[1] * (q[1] - mid[1]) + n[2] * (q[2] - mid[2]) < 0) pts.reverse();
      if (pts.length === 4) this.quad(...pts, color, null, pts.map(dark)); else this.tri(...pts, color, null, pts.map(dark));
    };
    for (let axis = 0; axis < 3; axis++) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const sign = (a, su, sv) => { const s = []; s[axis] = a; s[u] = su; s[v] = sv; return s; };
      for (const a of [-1, 1]) {
        out(p(sign(a, -1, -1), axis), p(sign(a, 1, -1), axis), p(sign(a, 1, 1), axis), p(sign(a, -1, 1), axis));
        if (b < 0.012) continue;
        for (const su of [-1, 1]) out(p(sign(a, su, -1), axis), p(sign(a, su, 1), axis), p(sign(a, su, 1), u), p(sign(a, su, -1), u));
      }
    }
    if (b >= 0.012) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) out(p([sx, sy, sz], 0), p([sx, sy, sz], 1), p([sx, sy, sz], 2));
    return this;
  }

  /** Tabung tegak. y = sisi bawah; `top` = jari-jari atas. */
  cyl(x, y, z, r, h, color, { top = r, n = 12, cap = color } = {}) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      const slope = (r - top) / h;
      const [na, nb] = [[ca, slope, sa], [cb, slope, sb]];
      const low = [[x + ca * r, y, z + sa * r], [x + cb * r, y, z + sb * r]];
      const up = [[x + ca * top, y + h, z + sa * top], [x + cb * top, y + h, z + sb * top]];
      if (top > 0.001) this.quad(low[0], up[0], up[1], low[1], color, [na, na, nb, nb], [0.84, 1.04, 1.04, 0.84]);
      else this.tri(low[0], up[0], low[1], color, [na, na, nb], [0.84, 1.04, 0.84]);
      if (top > 0.001) this.tri([x, y + h, z], up[1], up[0], cap);
      this.tri([x, y, z], low[0], low[1], color);
    }
    return this;
  }
  /** Bola, boleh digepengkan. */
  ball(x, y, z, r, color, { sx = 1, sy = 1, sz = 1, n = 10 } = {}) {
    const rows = Math.max(4, Math.round(n * 0.6));
    const at = (i, j) => {
      const [a, b] = [(i / n) * Math.PI * 2, (j / rows) * Math.PI];
      const q = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
      return { p: [x + q[0] * r * sx, y + q[1] * r * sy, z + q[2] * r * sz], n: [q[0] / sx, q[1] / sy, q[2] / sz], k: 0.9 + q[1] * 0.12 };
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < rows; j++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (j) this.tri(a.p, b.p, c.p, color, [a.n, b.n, c.n], [a.k, b.k, c.k]);
        if (j < rows - 1) this.tri(a.p, c.p, d.p, color, [a.n, c.n, d.n], [a.k, c.k, d.k]);
      }
    }
    return this;
  }
  /** Roda gigi pipih menghadap +z. */
  gear(x, y, z, r, d, color, teeth = 10, hub = tint(color, -0.35)) {
    return this.at(x, y, z, () => {
      this.at(0, 0, -d / 2, () => this.cyl(0, 0, 0, r * 0.84, d, color, { n: 18 }), { rx: Math.PI / 2 });
      for (let i = 0; i < teeth; i++) this.at(0, 0, 0, () => this.box(0, r * 0.76, 0, r * 0.26, r * 0.26, d * 0.9, color, 0.02), { rz: (i / teeth) * Math.PI * 2 });
      this.at(0, 0, -d * 0.7, () => this.cyl(0, 0, 0, r * 0.26, d * 1.4, hub, { n: 10 }), { rx: Math.PI / 2 });
    });
  }

  get empty() { return !this.pos.length; }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(material) { return new T.Mesh(this.geometry(), material); }
}

export const MATTE = new T.MeshLambertMaterial({ vertexColors: true });
export const GLOW = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
export const GLASS = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, side: T.DoubleSide });
/** Tiga cetakan: benda biasa, yang bercahaya, dan yang tembus pandang. */
export const newSet = () => ({ m: new Mold(), g: new Mold(), t: new Mold() });
export function setGroup(set, shadow = true) {
  const group = new T.Group();
  if (!set.m.empty) { const mesh = set.m.mesh(MATTE); mesh.castShadow = mesh.receiveShadow = shadow; group.add(mesh); }
  if (!set.g.empty) group.add(set.g.mesh(GLOW));
  if (!set.t.empty) { const mesh = set.t.mesh(GLASS); mesh.renderOrder = 2; group.add(mesh); }
  return group;
}
export { T };
