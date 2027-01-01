// Gambar 3D "Gulat Hewan" (Three.js): hewan, meja raksasa, perabot tiap mode, dan efeknya.
import * as T from '/vendor/three/three.module.js';
import { BALL, BASKET, GOAL, MODES, PILLOW, PROPS, RING, TABLE, TAIL, TEAMS, tailZ } from './rules.js';

const SIZE = 0.85; // skala hewan
const MID = 0.9; // titik putar badan, sebelum diskala
const UP = new T.Vector3(0, 1, 0);
const DOWN = new T.Vector3(0, -1, 0);
const V = (x, y, z) => new T.Vector3(x, y, z);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/* ---------- Model: banyak bentuk kecil dilebur jadi satu mesh berwarna ---------- */

const ball = new T.SphereGeometry(1, 22, 16);
const tube = (a, b, h, n = 40) => new T.CylinderGeometry(a, b, h, n);
const pill = (r, l) => new T.CapsuleGeometry(r, l, 6, 14);

/** Kumpulan bentuk: add(geometri, warna, letak, skala, putaran), lalu mesh(). */
function mold() {
  const parts = [];
  return {
    add(geo, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
      const m = new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(...s));
      parts.push({ geo, m, c: new T.Color(color) });
      return this;
    },
    mesh(material = MATTE) {
      const count = parts.reduce((n, p) => n + p.geo.attributes.position.count, 0);
      const pos = new Float32Array(count * 3);
      const nor = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const index = [];
      const v = new T.Vector3();
      const normal = new T.Matrix3();
      let at = 0;
      for (const { geo, m, c } of parts) {
        normal.getNormalMatrix(m);
        const a = geo.attributes;
        for (let i = 0; i < a.position.count; i++) {
          v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(pos, (at + i) * 3);
          v.fromBufferAttribute(a.normal, i).applyMatrix3(normal).normalize().toArray(nor, (at + i) * 3);
          c.toArray(col, (at + i) * 3);
        }
        const list = geo.index?.array ?? [...Array(a.position.count).keys()];
        for (const i of list) index.push(i + at);
        at += a.position.count;
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.setIndex(index);
      const mesh = new T.Mesh(g, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}
const MATTE = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
const SHINY = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 });
const GLOWY = new T.MeshBasicMaterial({ vertexColors: true });

const COATS = {
  kucing: ['#e59a52', '#fff0dc'], anjing: ['#c99a6b', '#f7e7cf'], beruang: ['#8a5f45', '#d9b08a'], kelinci: ['#f1e9ee', '#ffd3da'],
  bebek: ['#f7d14d', '#fff0a8'], katak: ['#77b95c', '#dff0b4'], penguin: ['#3d4a6b', '#f7f5ef'], rubah: ['#dd6f3c', '#fff3e4'],
};
const DARK = '#221820';
const BEAK = '#f08c3a';

function limb(r, len, sleeve, tip) {
  const m = mold().add(pill(r, len), sleeve, [0, -len / 2, 0]).add(ball, tip, [0, -len, 0], [r * 1.32, r * 1.28, r * 1.38]).mesh();
  return m;
}

function starRing() {
  const shape = new T.Shape();
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 5 + Math.PI / 2;
    const r = j % 2 ? 0.1 : 0.22;
    shape[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new T.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
  const m = mold();
  for (let i = 0; i < 4; i++) m.add(geo, '#ffcf4a', [Math.cos(i * 1.57) * 0.75, 0, Math.sin(i * 1.57) * 0.75], [1, 1, 1], [0, -i * 1.57 + 1.57, 0]);
  const mesh = m.mesh(GLOWY);
  mesh.castShadow = false;
  return mesh;
}

export function buildAnimal(kind, shirt) {
  const [fur, light] = COATS[kind];
  const root = new T.Group();
  const body = new T.Group(); // berputar di tengah badan
  root.add(body);
  const shell = new T.Group();
  shell.position.y = -MID;
  body.add(shell);

  const torso = mold().add(ball, fur, [0, 0.82, 0], [0.62, 0.72, 0.56]).add(ball, shirt, [0, 0.86, 0], [0.655, 0.56, 0.595])
    .add(new T.TorusGeometry(0.43, 0.1, 10, 28), shirt, [0, 1.3, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    .add(new T.TorusGeometry(0.6, 0.045, 8, 32), '#fff3df', [0, 0.86, 0], [1.04, 0.97, 1], [Math.PI / 2, 0, 0]);
  if (kind === 'rubah' || kind === 'kucing') {
    const r = kind === 'rubah' ? 0.2 : 0.1;
    torso.add(pill(r, 0.75), fur, [0.2, 0.75, -0.78], [1, 1, 1], [-0.75, 0, -0.5]).add(ball, kind === 'rubah' ? light : fur, [0.42, 1.02, -1.06], [r * 1.2, r * 1.5, r * 1.2]);
  } else torso.add(ball, kind === 'kelinci' ? light : fur, [0, 0.5, -0.58], [0.17, 0.17, 0.17]);
  shell.add(torso.mesh());

  const head = new T.Group();
  head.position.y = 1.72;
  shell.add(head);
  const h = mold().add(ball, fur, [0, 0, 0], [0.74, 0.66, 0.66]);
  const pair = (geo, color, p, s, r = [0, 0, 0]) => { for (const k of [-1, 1]) h.add(geo, color, [k * p[0], p[1], p[2]], s, [r[0], r[1], -k * r[2]]); };
  pair(ball, '#ee9a94', [0.44, -0.12, 0.5], [0.12, 0.07, 0.05]);
  if (kind === 'kucing' || kind === 'rubah') {
    const tall = kind === 'rubah' ? 0.62 : 0.46;
    pair(new T.ConeGeometry(0.27, tall, 20), fur, [0.42, 0.62, 0], [1, 1, 0.55], [0, 0, 0.35]);
    pair(new T.ConeGeometry(0.16, tall * 0.65, 20), light, [0.42, 0.59, 0.1], [1, 1, 0.5], [0, 0, 0.35]);
  }
  if (kind === 'beruang') { pair(ball, fur, [0.5, 0.5, 0], [0.24, 0.24, 0.15]); pair(ball, light, [0.5, 0.5, 0.09], [0.14, 0.14, 0.1]); }
  if (kind === 'anjing') pair(ball, '#8a5f45', [0.68, 0.05, 0], [0.17, 0.42, 0.25], [0, 0, -0.25]);
  if (kind === 'kelinci') { pair(pill(0.15, 0.72), fur, [0.27, 0.95, -0.05], [1, 1, 0.6], [-0.1, 0, 0.16]); pair(pill(0.08, 0.6), light, [0.27, 0.95, 0.04], [1, 1, 0.5], [-0.1, 0, 0.16]); }
  if (kind === 'katak') pair(ball, fur, [0.38, 0.52, 0.2], [0.26, 0.26, 0.26]);
  if (kind === 'penguin') h.add(ball, light, [0, -0.06, 0.16], [0.58, 0.5, 0.53]);
  if (kind === 'bebek' || kind === 'penguin') h.add(ball, BEAK, [0, -0.12, 0.72], [0.24, 0.1, 0.24]);
  else if (kind === 'katak') h.add(new T.TorusGeometry(0.24, 0.026, 6, 18, Math.PI), DARK, [0, -0.12, 0.62], [1, 0.6, 1], [0, 0, Math.PI]);
  else h.add(ball, light, [0, -0.18, 0.52], [0.31, 0.22, 0.24]).add(ball, DARK, [0, -0.07, 0.76], [0.09, 0.065, 0.05]);
  if (kind === 'bebek') h.add(new T.ConeGeometry(0.1, 0.3, 10), fur, [0, 0.72, 0], [1, 1, 1], [-0.4, 0, 0]);
  head.add(h.mesh());

  const frog = kind === 'katak';
  const open = mold();
  const shut = mold();
  for (const k of [-1, 1]) {
    const [x, y, z] = frog ? [k * 0.38, 0.55, 0.46] : [k * 0.27, 0.08, kind === 'penguin' ? 0.65 : 0.6];
    const s = frog ? 0.085 : 0.1;
    if (frog) open.add(ball, '#ffffff', [x, y, z - 0.1], [0.17, 0.18, 0.12]);
    open.add(ball, DARK, [x, y, z], [s, s * 1.15, s * 0.7]).add(ball, '#ffffff', [x + 0.03, y + 0.045, z + 0.055], [s * 0.3, s * 0.3, s * 0.2]);
    for (const a of [0.8, -0.8]) shut.add(pill(0.03, 0.17), DARK, [x, y + 0.02, z + 0.03], [1, 1, 1], [0, 0, a]);
  }
  const eyes = open.mesh(SHINY);
  const closed = shut.mesh();
  eyes.castShadow = closed.castShadow = false;
  head.add(eyes, closed);

  const feet = ['bebek', 'penguin'].includes(kind) ? BEAK : fur;
  const limbs = [-1, 1].map((k) => { const m = limb(0.17, 0.62, shirt, fur); m.position.set(k * 0.5, 1.1, 0); shell.add(m); return m; });
  const legs = [-1, 1].map((k) => { const m = limb(0.18, 0.36, fur, feet); m.position.set(k * 0.28, 0.5, 0); shell.add(m); return m; });
  const stars = starRing();
  root.add(stars);
  root.scale.setScalar(SIZE);
  return { root, body, head, eyes, closed, arms: limbs, legs, stars, pose: [V(-0.6, -0.7, 0.2), V(0.6, -0.7, 0.2), V(0, -1, 0), V(0, -1, 0)], walk: 0, lean: { x: 0, z: 0, vx: 0, vz: 0 }, roll: V(0, 0, 0), y: 0, vel: { x: 0, z: 0 }, side: 0, was: 0, squash: 0, air: false };
}

const REST = [[-0.62, -0.7, 0.2], [0.62, -0.7, 0.2], [0, -1, 0.05], [0, -1, 0.05]];
const tmpQ = new T.Quaternion();
const tmpV = new T.Vector3();

/** `s` = { x, y, z, dir, vx, vz, ko, held, holds, air, hit, stun, item } */
function poseAnimal(a, s, dt, now) {
  a.root.position.set(s.x, s.y, s.z);
  a.root.rotation.y = s.dir;
  const speed = Math.hypot(s.vx, s.vz);
  a.walk += speed * dt * 2.6;
  const swing = Math.min(1, speed / 4);
  const wave = Math.sin(a.walk);
  const P = REST.map((v) => [...v]);
  let roll = [0, 0, 0];
  let mid = MID;
  if (s.hit && !a.was) a.side = 1 - a.side;
  a.was = s.hit;

  if (s.ko) {
    roll = [-Math.PI / 2, 0, 0];
    mid = 0.6;
    P.splice(0, 4, [-1, 0.25, 0.1], [1, 0.05, 0.1], [-0.35, -1, 0.1], [0.4, -1, 0.2]);
  } else if (!s.held) {
    P[0][2] += wave * swing * 0.8; P[1][2] -= wave * swing * 0.8;
    P[2][2] -= wave * swing * 0.9; P[3][2] += wave * swing * 0.9;
    roll = [swing * 0.12, 0, wave * swing * 0.09];
    mid += Math.abs(Math.cos(a.walk)) * swing * 0.1;
    if (s.air) P.splice(0, 4, [-0.9, 0.75, 0.1], [0.9, 0.75, 0.1], [-0.35, -0.9, 0.4], [0.35, -0.9, -0.4]);
    if (s.stun) { roll = [-0.5, 0, Math.sin(now / 60) * 0.15]; P.splice(0, 2, [-0.9, 0.5, 0.5], [0.9, 0.5, 0.5]); }
    if (s.holds) P.splice(0, 2, [-0.28, 1, 0.15], [0.28, 1, 0.15]);
    else if (s.item) P.splice(0, 2, [0.1, s.hit ? 0 : 0.35, 1], [-0.1, s.hit ? 0 : 0.35, 1]);
    else if (s.hit) { P[a.side] = [a.side ? -0.1 : 0.1, 0.05, 1]; P[1 - a.side] = [a.side ? -0.8 : 0.8, -0.3, -0.6]; roll = [0.16, a.side ? 0.5 : -0.5, 0]; }
  }
  if (s.held) {
    roll = [0, 0, Math.PI / 2];
    mid = 0.62;
    const f = now / (s.ko ? 400 : 90);
    const k = s.ko ? 0.15 : 0.8;
    P.splice(0, 4, [-0.9, Math.sin(f) * k, 0.5], [0.9, Math.cos(f) * k, 0.5], [-0.3, -1, Math.sin(f) * k], [0.3, -1, Math.cos(f * 1.1) * k]);
  }

  // Badan kenyal: miring tertinggal dari perubahan kecepatan, lalu mengayun balik
  const L = a.lean;
  const ax = (s.vx - a.vel.x) * 0.09;
  const az = (s.vz - a.vel.z) * 0.09;
  a.vel = { x: s.vx, z: s.vz };
  const c = Math.cos(s.dir);
  const n = Math.sin(s.dir);
  L.vx += -(az * c + ax * n) * 9 - (L.x * 170 + L.vx * 11) * dt;
  L.vz += (ax * c - az * n) * 9 - (L.z * 170 + L.vz * 11) * dt;
  const cap = (v) => Math.max(-0.75, Math.min(0.75, v));
  L.x = cap(L.x + L.vx * dt);
  L.z = cap(L.z + L.vz * dt);
  if (a.air && !s.air) a.squash = 0.22; // mendarat
  a.air = s.air;
  a.squash *= Math.exp(-9 * dt);
  const breath = Math.sin(now / 420 + a.root.id) * 0.012;
  const sq = 1 - a.squash + breath + (s.air && !s.held ? 0.05 : 0);
  a.body.scale.set(2 - sq, sq, 2 - sq);

  const quick = ease(s.hit ? 40 : 16, dt);
  a.roll.lerp(tmpV.set(...roll), quick);
  a.y += (mid - a.y) * ease(18, dt);
  a.body.position.y = a.y;
  a.body.rotation.set(a.roll.x + (s.ko ? 0 : L.x), a.roll.y, a.roll.z + (s.ko ? 0 : L.z));
  a.head.rotation.set(s.ko ? 0.2 : -L.x * 0.8, 0, s.ko ? 0.3 : -L.z * 0.8);
  [...a.arms, ...a.legs].forEach((m, i) => {
    a.pose[i].lerp(tmpV.set(...P[i]), quick);
    m.quaternion.copy(tmpQ.setFromUnitVectors(DOWN, tmpV.copy(a.pose[i]).normalize()));
    m.scale.y += ((i < 2 && (s.hit || s.holds) ? 1.35 : 1) - m.scale.y) * quick;
  });
  a.eyes.visible = !s.ko;
  a.closed.visible = Boolean(s.ko);
  a.stars.visible = Boolean(s.ko);
  if (s.ko) { a.stars.position.y = s.held ? 1.9 : 1.55; a.stars.rotation.y = now / 300; }
}

/* ---------- Dunia ---------- */

function skyline() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 448;
  const q = cv.getContext('2d');
  const g = q.createLinearGradient(0, 0, 0, 448);
  g.addColorStop(0, '#141a38'); g.addColorStop(1, '#5a4770');
  q.fillStyle = g; q.fillRect(0, 0, 1024, 448);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [color, low] of [['#2f3462', 190], ['#1c2044', 90]]) {
    for (let x = -14; x < 1024;) {
      const w = 52 + rnd() * 58;
      const h = low + rnd() * 140;
      q.fillStyle = color; q.fillRect(x, 448 - h, w, h);
      q.fillStyle = '#ffcb80';
      for (let y = 458 - h; y < 442; y += 18) for (let a = x + 7; a < x + w - 9; a += 15) if (rnd() < 0.28) q.fillRect(a, y, 6, 8);
      x += w + 4;
    }
  }
  q.strokeStyle = 'rgba(200,215,255,.3)'; q.lineWidth = 2;
  for (let i = 0; i < 130; i++) { const x = rnd() * 1024; const y = rnd() * 448; q.beginPath(); q.moveTo(x, y); q.lineTo(x - 5, y + 24); q.stroke(); }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

const mug = (m, { x, z }) => m.add(tube(1.3, 1.3, 0.12), '#e9dcc6', [x, 0.06, z]).add(tube(0.95, 0.8, 1.45), '#c8553d', [x, 0.83, z]).add(tube(0.84, 0.84, 0.04), '#3b2119', [x, 1.55, z]).add(new T.TorusGeometry(0.42, 0.13, 10, 24), '#c8553d', [x - 1.05, 0.88, z]);
const books = (m, { x, z }) => [['#3f8f95', 0.3], ['#e0a03b', 0.46], ['#8d63ad', 0.18]].forEach(([c, a], i) => {
  m.add(new T.BoxGeometry(2.5, 0.42, 1.8), c, [x, 0.21 + i * 0.44, z], [1, 1, 1], [0, a, 0]).add(new T.BoxGeometry(2.42, 0.3, 1.74), '#f4e6cd', [x + 0.07, 0.21 + i * 0.44, z + 0.07], [1, 1, 1], [0, a, 0]);
});
const lamp = (m, { x, z }) => m.add(tube(0.9, 1, 0.2), '#2d2430', [x, 0.1, z]).add(tube(0.09, 0.09, 2.8), '#2d2430', [x, 1.5, z]);

function hammerModel() {
  const m = mold().add(pill(0.09, 1.2), '#f6d978', [0, 0, 0]).add(tube(0.36, 0.36, 0.9, 24), '#e5484d', [0, 0.75, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (const k of [-1, 1]) m.add(tube(0.42, 0.42, 0.14, 24), '#ffe08a', [0, 0.75, k * 0.45], [1, 1, 1], [Math.PI / 2, 0, 0]);
  return m.mesh();
}
const fishModel = () => mold().add(ball, '#7cc4ff', [0, 0, 0], [0.24, 0.3, 0.52]).add(ball, '#dff2ff', [0, -0.09, 0.03], [0.2, 0.2, 0.44])
  .add(new T.ConeGeometry(0.3, 0.42, 4), '#4d9be0', [0, 0, -0.62], [0.35, 1, 1], [Math.PI / 2, 0, 0]).add(new T.ConeGeometry(0.16, 0.3, 4), '#4d9be0', [0, 0.32, -0.03], [0.4, 1, 1])
  .add(ball, DARK, [0.2, 0.06, 0.28], [0.05, 0.06, 0.06]).add(ball, DARK, [-0.2, 0.06, 0.28], [0.05, 0.06, 0.06]).mesh();
function yarnBall() {
  const m = mold().add(ball, '#e07a8f', [0, 0, 0], [BALL * 0.97, BALL * 0.97, BALL * 0.97]);
  for (let i = 0; i < 9; i++) m.add(new T.TorusGeometry(BALL * 0.97, 0.035, 6, 36), i % 3 ? '#f4a9b8' : '#fff0e0', [0, 0, 0], [1, 1, 1], [i * 0.75, i * 1.3, 0]);
  return m.mesh();
}
function crownModel() {
  const m = mold().add(tube(0.36, 0.32, 0.2, 20), '#ffcf4a');
  for (let i = 0; i < 5; i++) m.add(new T.ConeGeometry(0.1, 0.26, 8), '#ffcf4a', [Math.cos(i * 1.257) * 0.3, 0.2, Math.sin(i * 1.257) * 0.3]).add(ball, '#e5484d', [Math.cos(i * 1.257) * 0.35, 0, Math.sin(i * 1.257) * 0.35], [0.05, 0.05, 0.05]);
  return m.mesh(SHINY);
}
function giantCat() {
  const fur = '#4a4558';
  const group = new T.Group();
  const m = mold().add(ball, fur, [0, 0, 0], [4.2, 3.5, 3]).add(ball, fur, [0, -6.5, -1], [5.4, 6, 3.6]).add(ball, '#d9d2e2', [0, -1.2, 2.3], [1.6, 1, 1]).add(ball, '#e58a95', [0, -0.55, 3.2], [0.42, 0.28, 0.2]);
  for (const k of [-1, 1]) {
    m.add(new T.ConeGeometry(1.35, 2.6, 24), fur, [k * 2.5, 3.1, 0], [1, 1, 0.55], [0, 0, -k * 0.35]).add(new T.ConeGeometry(0.8, 1.7, 24), '#e58a95', [k * 2.5, 2.95, 0.45], [1, 1, 0.4], [0, 0, -k * 0.35]);
    for (const a of [-0.12, 0.1]) m.add(pill(0.035, 2.4), '#f4eefa', [k * 2.7, -1.1 + a * 3, 2.3], [1, 1, 1], [0, k * 0.3, Math.PI / 2 + a * k]);
  }
  group.add(m.mesh());
  const eyes = mold();
  for (const k of [-1, 1]) eyes.add(ball, '#ffd75a', [k * 1.5, 0.6, 2.35], [0.72, 0.82, 0.4]).add(ball, '#181020', [k * 1.5, 0.6, 2.68], [0.2, 0.62, 0.16]);
  const e = eyes.mesh(GLOWY);
  e.castShadow = false;
  group.add(e);
  const paw = mold().add(ball, '#f4eefa', [0, 0.75, 0.15], [1.5, 0.95, 1.6]).add(pill(1.05, 16), fur, [0, 7.6, -4.4], [1, 1, 1], [-0.57, 0, 0]);
  for (const k of [-1, 0, 1]) paw.add(ball, '#f4eefa', [k * 0.75, 0.5, 1.4], [0.5, 0.5, 0.5]);
  const tail = mold();
  for (let i = -9; i <= 9; i++) tail.add(ball, i % 2 ? fur : '#6c6580', [i * 1.15, 0, 0], [1, TAIL * 0.85, TAIL * 0.85]);
  return { group, eyes: e, paw: paw.mesh(), tail: tail.mesh() };
}

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color('#2b2140');
  const camera = new T.PerspectiveCamera(38.5, 1, 0.5, 160);
  scene.add(new T.HemisphereLight('#c9c4ff', '#5a3a3a', 1.35));
  const sun = new T.DirectionalLight('#ffe0b0', 3);
  sun.position.set(-7, 15, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
  sun.shadow.normalBias = 0.04;
  const rim = new T.DirectionalLight('#8fa8ff', 1.4);
  rim.position.set(8, 7, -12);
  const glow = new T.PointLight('#ffc06a', 60, 16);
  glow.position.set(0, 3, -5);
  scene.add(sun, rim, glow);

  // Ruang Utama, dilihat dari atas meja
  const room = mold().add(new T.PlaneGeometry(120, 120), '#5c3d31', [0, -7, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  for (let i = -12; i < 13; i++) room.add(new T.BoxGeometry(120, 0.02, 0.06), '#452c24', [0, -6.98, i * 1.9]);
  room.add(tube(15.5, 15.5, 0.1, 64), '#8c4a44', [0, -6.93, 0]).add(tube(14.3, 14.3, 0.1, 64), '#d3a873', [0, -6.9, 0]).add(tube(13.8, 13.8, 0.1, 64), '#7a3d42', [0, -6.87, 0])
    .add(new T.BoxGeometry(160, 60, 1), '#65506f', [0, 15, -24]).add(new T.BoxGeometry(34, 15, 0.6), '#54342a', [0, 8.5, -23.4])
    .add(tube(1.5, 2.2, 6.2), '#4a2d24', [0, -4.1, 0]).add(ball, '#3f5a66', [12, -6.3, 7], [4, 0.9, 3]).add(ball, '#c9973f', [-12, -6.3, 5], [4, 0.9, 3]);
  const roomMesh = room.mesh();
  roomMesh.castShadow = false;
  scene.add(roomMesh);
  const glass = new T.Mesh(new T.PlaneGeometry(32, 13.4), new T.MeshBasicMaterial({ map: skyline() }));
  glass.position.set(0, 8.5, -23);
  scene.add(glass);
  const bars = mold();
  for (const x of [-5.4, 5.4]) bars.add(new T.BoxGeometry(0.5, 13.4, 0.3), '#54342a', [x, 8.5, -22.8]);
  scene.add(bars.mesh());

  // Meja: 8 cincin yang bisa runtuh satu per satu
  const rings = Array.from({ length: 8 }, (_, i) => {
    const r0 = i * RING;
    const r1 = r0 + RING;
    const tone = i % 2 ? '#a87049' : '#b07a52';
    const profile = [[r0, -0.85], [r1, -0.85], [r1, -0.06], [r1 - 0.05, 0], [r0, 0]].map(([x, y]) => new T.Vector2(x, y));
    const geo = new T.LatheGeometry(profile, 72).toNonIndexed();
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color: tone, roughness: 0.75, side: T.DoubleSide }));
    mesh.receiveShadow = true;
    mesh.castShadow = i === 7;
    scene.add(mesh);
    return { mesh, tone: new T.Color(tone), fall: 0 };
  });
  const RED = new T.Color('#e0503c');

  let set = new T.Group(); // perabot mode ini
  scene.add(set);
  let animals = [];
  let mode = 0;
  let cat = null;
  let yarn = null;
  const items = new Map();
  const marks = new Map(); // tanda bahaya kucing raksasa
  const crown = crownModel();
  crown.visible = false;
  scene.add(crown);
  const foot = new T.Mesh(new T.RingGeometry(0.62, 0.78, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, depthWrite: false }));
  foot.rotation.x = -Math.PI / 2;
  foot.visible = false;
  scene.add(foot);

  const PUFFS = 48;
  const puffs = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshStandardMaterial({ color: '#fff1dc', transparent: true, opacity: 0.75, depthWrite: false }), PUFFS);
  puffs.frustumCulled = false;
  const dust = Array.from({ length: PUFFS }, () => ({ life: 0 }));
  let nextPuff = 0;
  scene.add(puffs);
  const puff = (x, y, z, n, power) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      Object.assign(dust[nextPuff++ % PUFFS], { life: 1, x, y, z, vx: Math.cos(a) * power * (0.4 + Math.random()), vy: power * Math.random() * 0.7, vz: Math.sin(a) * power * (0.4 + Math.random()), r: 0.1 + Math.random() * 0.16 });
    }
  };

  const drop = (o) => {
    o.removeFromParent();
    o.traverse((m) => { if (m.geometry && m.geometry !== ball) m.geometry.dispose(); if (m.material && ![MATTE, SHINY, GLOWY].includes(m.material)) m.material.dispose(); });
  };

  let size = { w: 0, h: 0 };
  let ratio = 1;
  let shake = 0;
  let pan = 0;
  let slow = 0;
  let frames = 0;

  return {
    /** Siapkan ronde: `roster` = [{ animal, color, team }], urutannya sama dengan badan di kabar server. */
    setRound(nextMode, roster) {
      mode = nextMode;
      const { id } = MODES[mode];
      drop(set);
      for (const a of animals) drop(a.root);
      for (const m of items.values()) drop(m.mesh);
      for (const m of marks.values()) drop(m.mesh);
      items.clear();
      marks.clear();
      set = new T.Group();
      scene.add(set);
      yarn = null;
      cat = null;
      glow.visible = false;
      for (const r of rings) { r.fall = 0; r.mesh.visible = true; r.mesh.position.set(0, 0, 0); r.mesh.rotation.set(0, 0, 0); r.mesh.material.color.copy(r.tone); }
      const m = mold();
      let any = false;
      for (const p of PROPS[id]) {
        any = true;
        if (p.k === 'cangkir') mug(m, p);
        if (p.k === 'buku') books(m, p);
        if (p.k === 'lampu') {
          lamp(m, p);
          const shade = new T.Mesh(tube(0.75, 1.5, 1.25), new T.MeshStandardMaterial({ color: '#ffd99a', emissive: '#ffb65c', emissiveIntensity: 0.9 }));
          shade.position.set(p.x, 3.3, p.z);
          set.add(shade);
          glow.visible = true;
        }
      }
      if (id === 'raja') {
        any = true;
        const line = Array.from({ length: 15 }, (_, i) => {
          const d = (i / 14) * PILLOW.r;
          const f = Math.min(1, (1 - d / PILLOW.r) * 2.2);
          return new T.Vector2(d, PILLOW.h * f * f * (3 - 2 * f) + 0.005);
        }).reverse();
        m.add(new T.LatheGeometry(line, 48), '#7d5ba6').add(new T.TorusGeometry(PILLOW.r, 0.09, 8, 48), '#ffcf7a', [0, 0.05, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
          .add(new T.TorusGeometry(PILLOW.throne, 0.04, 6, 48), '#ffcf7a', [0, PILLOW.h * 0.93, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      }
      if (id === 'ikan') {
        any = true;
        TEAMS.forEach((t, i) => {
          const x = i ? BASKET.x : -BASKET.x;
          m.add(tube(BASKET.r, BASKET.r, 0.05), t.color, [x, 0.03, 0]);
          for (const y of [0.14, 0.32]) m.add(new T.TorusGeometry(BASKET.r, 0.11, 8, 36), y > 0.2 ? '#fff3df' : t.color, [x, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
        });
      }
      if (id === 'bola') {
        any = true;
        TEAMS.forEach((t, i) => {
          const k = i ? 1 : -1;
          const x = k * GOAL.x;
          for (const z of [-GOAL.half, GOAL.half]) m.add(tube(0.1, 0.1, 2.2, 12), t.color, [x, 1.1, z]).add(pill(0.05, 1), '#fff3df', [x + k * 0.5, 2, z], [1, 1, 1], [0, 0, Math.PI / 2]);
          m.add(tube(0.1, 0.1, GOAL.half * 2, 12), t.color, [x, 2.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
          for (let z = -GOAL.half; z <= GOAL.half; z += 0.45) m.add(tube(0.02, 0.02, 2.1, 5), '#fff3df', [x + k * 0.95, 1.05, z]);
          for (let y = 0.3; y < 2.2; y += 0.45) m.add(tube(0.02, 0.02, GOAL.half * 2, 5), '#fff3df', [x + k * 0.95, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
          m.add(new T.RingGeometry(0, 1.9, 24, 1, 0, Math.PI), t.color, [x, 0.015, 0], [1, 1, 1], [-Math.PI / 2, 0, k * Math.PI / 2]);
        });
        m.add(new T.TorusGeometry(1.6, 0.04, 6, 48), '#fff3df', [0, 0.02, 0], [1, 1, 1], [Math.PI / 2, 0, 0]).add(new T.BoxGeometry(0.08, 0.02, TABLE * 1.96), '#fff3df', [0, 0.01, 0])
          .add(new T.TorusGeometry(TABLE, 0.12, 8, 72), '#fff3df', [0, 0.75, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 24; i++) m.add(tube(0.07, 0.07, 0.8, 8), '#e9dcc6', [Math.cos(i * 0.2618) * TABLE, 0.37, Math.sin(i * 0.2618) * TABLE]);
        yarn = yarnBall();
        set.add(yarn);
      }
      if (any) set.add(m.mesh());
      if (id === 'cakar') {
        cat = giantCat();
        cat.group.position.set(0, 1, -13);
        cat.paw.visible = cat.tail.visible = false;
        set.add(cat.group, cat.paw, cat.tail);
      }
      animals = roster.map((r) => {
        const a = buildAnimal(r.animal, r.team === null ? r.color : TEAMS[r.team].color);
        scene.add(a.root);
        return a;
      });
    },

    hit(f) {
      if (f.k === 'hit') { puff(f.x, f.y, f.z, f.big ? 8 : 4, f.big ? 4 : 2.5); if (f.big) shake = Math.max(shake, 0.25); }
      if (f.k === 'slam') { puff(f.x, 0.2, f.z, 14, 6); shake = 0.5; }
      if (f.k === 'jump') puff(f.x, f.y + 0.1, f.z, 3, 1.5);
      if (f.k === 'score') puff(f.x, f.y, f.z, 12, 5);
      if (f.k === 'throw') puff(f.x, f.y, f.z, 3, 2);
    },

    /** `w` = { bodies: [pose], items, ball, attacks, t, table, me } */
    draw(w, dt, now) {
      animals.forEach((a, i) => {
        const s = w.bodies[i];
        a.root.visible = Boolean(s) && !s.out;
        if (a.root.visible) poseAnimal(a, s, dt, now);
      });
      const mine = w.bodies[w.me];
      foot.visible = Boolean(mine) && !mine.out && !mine.held && Number.isFinite(w.floor) && mine.y > -0.2;
      if (foot.visible) foot.position.set(mine.x, w.floor + 0.03, mine.z);
      const king = w.bodies.findIndex((s) => s.king);
      crown.visible = king >= 0;
      if (king >= 0) crown.position.set(w.bodies[king].x, w.bodies[king].y + 2.35 + Math.sin(now / 200) * 0.06, w.bodies[king].z);

      rings.forEach((r, i) => {
        const outer = (i + 1) * RING;
        const gone = outer > w.table.R + 0.01;
        if (gone) {
          r.fall += dt;
          r.mesh.position.y = -9 * r.fall * r.fall;
          r.mesh.rotation.z = r.fall * 0.25;
          r.mesh.visible = r.fall < 1.3;
        } else {
          const crack = w.table.warn !== null && outer > w.table.warn + 0.01;
          r.mesh.position.y = crack ? Math.sin(now / 24) * 0.03 : 0;
          r.mesh.material.color.copy(r.tone);
          if (crack) r.mesh.material.color.lerp(RED, 0.4 + Math.sin(now / 110) * 0.35);
        }
      });

      for (const [id, x] of items) if (!w.items.some((i) => i.id === id)) { drop(x.mesh); items.delete(id); }
      for (const it of w.items) {
        if (!items.has(it.id)) { const mesh = it.k ? hammerModel() : fishModel(); scene.add(mesh); items.set(it.id, { mesh }); }
        const { mesh } = items.get(it.id);
        mesh.position.set(it.x, it.y, it.z);
        const by = w.bodies.find((s) => s.item && !s.out && Math.hypot(s.x - it.x, s.z - it.z) < 1.1);
        if (by) {
          mesh.position.set(by.x + Math.sin(by.dir) * 0.75, by.y + (it.k ? 1.25 : 1.1), by.z + Math.cos(by.dir) * 0.75);
          mesh.rotation.set(it.k ? (by.hit ? 1.5 : 0.1) : 0, by.dir + (it.k ? 0 : 1.57), 0, 'YXZ');
        } else if (it.k) mesh.rotation.set(Math.PI / 2, it.id, 0, 'YXZ');
        else mesh.rotation.set(0, it.id * 2, Math.PI / 2 + Math.sin(now / 90 + it.id) * 0.2, 'YXZ');
      }

      if (yarn && w.ball) {
        const dx = w.ball.x - yarn.position.x;
        const dz = w.ball.z - yarn.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 2) yarn.quaternion.premultiply(tmpQ.setFromAxisAngle(tmpV.set(dz / d, 0, -dx / d), d / BALL));
        yarn.position.set(w.ball.x, w.ball.y, w.ball.z);
      }

      if (cat) {
        cat.group.position.y = 2.2 + Math.sin(now / 900) * 0.3;
        cat.group.rotation.y = Math.sin(now / 1400) * 0.15;
        cat.eyes.scale.y = now % 4200 < 130 ? 0.15 : 1;
        cat.paw.visible = cat.tail.visible = false;
        for (const [id, m] of marks) if (!w.attacks.some((a) => a.id === id)) { drop(m.mesh); marks.delete(id); }
        let soonest = null;
        for (const a of w.attacks) {
          const left = a.at - w.t;
          if (!marks.has(a.id)) {
            const mesh = new T.Mesh(a.k === 'cakar' ? new T.CircleGeometry(1.75, 36) : new T.PlaneGeometry(TABLE * 2, 1.4), new T.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.5, depthWrite: false }));
            mesh.rotation.x = -Math.PI / 2;
            mesh.position.set(a.x ?? 0, 0.03, a.z ?? -a.way * (TABLE - 1.2));
            scene.add(mesh);
            marks.set(a.id, { mesh });
          }
          const { mesh } = marks.get(a.id);
          mesh.visible = left > -0.1;
          mesh.material.opacity = 0.55 + 0.25 * Math.sin(now / 60);
          if (a.k === 'cakar') mesh.scale.setScalar(Math.max(0.2, Math.min(1, 1.1 - left * 0.6)));
          const z = tailZ(a, w.t);
          if (z !== null) { cat.tail.visible = true; cat.tail.position.set(0, 0.5, z); cat.tail.rotation.x = z; }
          if (a.k === 'cakar' && left < 0.32 && left > -0.45 && (!soonest || Math.abs(left) < Math.abs(soonest.at - w.t))) soonest = a;
        }
        if (soonest) {
          const left = soonest.at - w.t;
          cat.paw.visible = true;
          cat.paw.position.set(soonest.x, left > 0 ? left * 32 : Math.max(0, -left - 0.2) * 24, soonest.z);
        }
      }

      const still = new T.Object3D();
      dust.forEach((p, i) => {
        p.life -= dt * 2.2;
        if (p.life > 0) {
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          still.position.set(p.x, p.y, p.z);
          still.scale.setScalar(p.r * Math.sin(Math.min(1, p.life) * Math.PI * 0.8 + 0.5));
        } else still.scale.setScalar(0);
        still.updateMatrix();
        puffs.setMatrixAt(i, still.matrix);
      });
      puffs.instanceMatrix.needsUpdate = true;

      // Kamera: di layar sempit lebih tinggi dan mengikuti hewanmu
      const aspect = size.w / size.h;
      const narrow = Math.max(0, Math.min(1, (1.35 - aspect) / 0.85));
      pan += (((mine && !mine.out ? mine.x : 0) * narrow * 0.42) - pan) * ease(4, dt);
      const half = 9.9 - narrow * 2.9;
      const dist = Math.max(20.6, half / (Math.tan((38.5 * Math.PI) / 360) * aspect) + 1.5);
      const tilt = 0.4 + narrow * 0.3;
      shake *= Math.exp(-7 * dt);
      const jig = () => (Math.random() - 0.5) * shake;
      camera.position.set(pan + jig(), 1.2 + Math.sin(tilt) * dist + jig(), Math.cos(tilt) * dist);
      camera.lookAt(pan, 1.2 - narrow * 0.6, 0);
      renderer.render(scene, camera);

      // Perangkat lemah: kurangi ketajaman, lalu matikan bayangan
      frames++;
      if (frames > 30) slow = slow * 0.97 + dt * 0.03;
      if (frames > 120 && slow > 1 / 36) {
        frames = 0;
        if (ratio > 0.75) { ratio = Math.max(0.7, ratio * 0.75); renderer.setPixelRatio(ratio); renderer.setSize(size.w, size.h, false); } else if (sun.castShadow) sun.castShadow = false;
      }
    },

    /** Letak di layar (piksel CSS) untuk label. */
    project(x, y, z) {
      tmpV.set(x, y, z).project(camera);
      return { x: ((tmpV.x + 1) / 2) * size.w, y: ((1 - tmpV.y) / 2) * size.h };
    },
    resize(w, h) {
      if (w === size.w && h === size.h) return;
      if (!size.w) ratio = Math.min(2, window.devicePixelRatio || 1);
      size = { w, h };
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    dispose() {
      for (const a of animals) drop(a.root);
      for (const c of [...scene.children]) drop(c);
      glass.material.map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** Foto kecil tiap hewan untuk layar pilih: { kucing: dataURL, ... }. */
export function portraits(colors) {
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(176, 176, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 1.5, 4.9);
  camera.lookAt(0, 1.13, 0);
  const light = new T.DirectionalLight('#ffe9cc', 3);
  light.position.set(-3, 5, 6);
  scene.add(light, new T.HemisphereLight('#dcd8ff', '#6a4a4a', 1.7));
  const out = {};
  Object.keys(COATS).forEach((kind, i) => {
    const a = buildAnimal(kind, colors[i % colors.length]);
    for (let k = 0; k < 30; k++) poseAnimal(a, { x: 0, y: 0, z: 0, dir: 0.25, vx: 0, vz: 0 }, 0.05, 0);
    scene.add(a.root);
    renderer.render(scene, camera);
    out[kind] = canvas.toDataURL();
    a.root.removeFromParent();
    a.root.traverse((o) => { if (o.geometry && o.geometry !== ball) o.geometry.dispose(); });
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
