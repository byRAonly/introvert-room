// Tampilan 3D "Rumah Pukul 11.11": kamera, lampu, dan semua yang bergerak. Tidak menentukan aturan permainan.
import { GLASS, GLOW, MATTE, Mold, T, buildAvatar, buildDetik, buildDoor, buildItem, buildRoom, doorBase, lookOf, newSet, setGroup, tint, DOOR_H } from './build.js';
import { SIZE, clueSize, drawClue, drawMachine, partsOf } from './boards.js';
import { FACE, mazeGoal, mazeWalls, met, optsOf, spotOf, stationWidth, tileAt } from './engine.js';
import { trace } from './kinds.js';

const TAU = Math.PI * 2;
const FOV = 50;
const ROLE_COLOR = { terang: '#ffcf5a', gema: '#6fc3e8' };
const ease = (dt, k) => 1 - Math.exp(-k * dt);
const basic = (color, extra) => new T.MeshBasicMaterial({ color, ...extra });

/** Kanvas yang jadi permukaan benda. */
function board(w, h, size) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture, transparent: true, fog: false }));
  return { canvas, c: canvas.getContext('2d'), texture, mesh, w, h, key: '' };
}
function label(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d');
  c.font = '700 34px ui-rounded, "Segoe UI", system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 8;
  c.strokeStyle = 'rgba(20,12,24,.8)';
  c.strokeText(text, 128, 32, 244);
  c.fillStyle = color;
  c.fillText(text, 128, 32, 244);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, transparent: true }));
  sprite.scale.set(1.5, 0.375, 1);
  sprite.renderOrder = 9;
  return sprite;
}

export function createView(canvas, E, role, { me, mate, mateName = '', low = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  const scene = new T.Scene();
  const mood = E.mood;
  scene.background = new T.Color(mood.sky);
  scene.fog = new T.Fog(mood.fog, 16, 46);
  const camera = new T.PerspectiveCamera(FOV, 1, 0.08, 90);
  const hemi = new T.HemisphereLight('#fff4e4', '#6a5a78', 1.9);
  const sun = new T.DirectionalLight(mood.light, 1.7);
  const lamps = [0, 1].map(() => { const p = new T.PointLight('#ffc98a', 0, 13, 1.6); scene.add(p); return p; });
  scene.add(hemi, sun, sun.target);
  let shadows = !low;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = 0.03;

  let state = null;
  const rooms = new Map(); // id -> { group, live: [] }
  const doors = E.doors.map((d) => { const b = buildDoor(E, d); scene.add(b.group); return { ...b, d }; });
  const things = new Map(); // id -> perilaku benda { group, sync, tick, hit, board }
  const other = role === 'terang' ? 'gema' : 'terang';

  /* ---------- Benda-benda ---------- */

  const stand = (t) => {
    const group = new T.Group();
    const r = E.room[t.room];
    group.position.set(t.x - r.x, t.y - r.y, t.z - r.z);
    group.rotation.y = t.rot * Math.PI / 2;
    return group;
  };
  const roomSpot = (r, p, y = 0) => [p.x - r.x, y, p.z - r.z];
  /** Memasang papan di depan benda dan mengingat bagian-bagiannya. */
  const setBoard = (b, x, y, z, tilt = -0.12) => { b.mesh.position.set(x, y, z); b.mesh.rotation.x = tilt; };
  const cabinet = (s, w, h, y, color) => {
    s.m.box(0, 0, -0.08, w * 0.8, y - 0.05, 0.36, tint(color, -0.25));
    s.m.box(0, y - 0.07, -0.02, w + 0.14, h + 0.14, 0.16, color, 0.05);
    s.m.box(0, 0, -0.02, w * 0.9, 0.12, 0.62, tint(color, -0.35));
  };

  /** Dinding labirin diberi pola yang berbeda-beda, supaya yang berjalan di dalamnya bisa mengenali tempat. */
  function dressWalls(m, list, r, color) {
    let seed = 7;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (const w of list) {
      const wide = w.w > w.d;
      const long = Math.max(w.w, w.d) - 0.2;
      /** Tempelan di kedua sisi: `a` sepanjang dinding, `h` tinggi, `out` tonjolannya. */
      const put = (a, y, len, h, out, c) => m.box(w.x - r.x + (wide ? a : 0), y, w.z - r.z + (wide ? 0 : a), wide ? len : 0.16 + out * 2, h, wide ? 0.16 + out * 2 : len, c, 0);
      put(0, 0, long, 0.16, 0.03, tint(color, -0.45));
      put(0, 2.32, long, 0.14, 0.03, tint(color, r.look === 'kaca' ? 0.4 : -0.3));
      if (r.look === 'kebun') {
        for (let k = 0; k < 9; k++) {
          const s = 0.16 + rnd() * 0.26;
          put((rnd() - 0.5) * (long - s), 0.2 + rnd() * 1.75, s, s * (0.6 + rnd() * 0.5), 0.015 + k * 0.004, ['#d9772f', '#b5562b', '#e0a83f', '#8f8a3a', '#a8432f'][Math.floor(rnd() * 5)]);
        }
      } else if (r.look === 'kaca') {
        const tone = ['#8fb6cc', '#b9a9d6', '#9fd0bd', '#d8b7a4'][Math.floor(rnd() * 4)];
        put(0, 0.3, long - 0.3, 1.9, 0.012, tone);
        put(-long * 0.16, 0.3, long * 0.14, 1.9, 0.018, tint(tone, 0.35));
        put(long * 0.12, 0.3, long * 0.06, 1.9, 0.018, tint(tone, 0.35));
      } else {
        for (const [y, h] of [[0.2, 0.66], [0.9, 0.66], [1.6, 0.66]]) {
          const cut = (0.3 + rnd() * 0.4) * long;
          put(-long / 2 + cut / 2, y, cut - 0.05, h, 0.02, tint(color, rnd() * 0.5 - 0.25));
          put(cut / 2, y, long - cut - 0.05, h, 0.012 + rnd() * 0.02, tint(color, rnd() * 0.5 - 0.25));
          put((rnd() - 0.5) * long * 0.7, y + h * 0.4, 0.22, 0.12, 0.045, ['#c8553d', '#4f8f95', '#e0b04a', '#efe2c4'][Math.floor(rnd() * 4)]);
        }
      }
    }
  }

  function machine(t, r) {
    const group = stand(t);
    const it = { t, group, board: null, hits: [] };
    const draw = (sel = -1) => {
      const s = state.m[t.id];
      const o = optsOf(t, s);
      const solved = Boolean(state.flags[t.id]);
      const locked = !solved && !met(state, t.needs);
      const key = JSON.stringify([s, sel, solved, locked]);
      if (it.board && it.board.key !== key) {
        it.board.key = key;
        drawMachine(it.board.c, t, o, s, { sel, locked, solved });
        it.board.texture.needsUpdate = true;
      }
    };
    it.draw = draw;
    const kind = t.t;
    if (SIZE[kind] && !['lever', 'path', 'maze', 'beam', 'pair', 'shadow'].includes(kind)) {
      const w = Math.min(stationWidth(t) - 0.12, 3.2);
      const h = Math.min(2.1, (w * SIZE[kind][1]) / SIZE[kind][0]);
      const bw = (h * SIZE[kind][0]) / SIZE[kind][1];
      const y = Math.max(0.5, 1.35 - h / 2);
      const s = newSet();
      cabinet(s, bw, h, y, { grid: '#6b5a86', wave: '#4f7f85', fuse: '#6f5a4a', pipes: '#b06a48', seq: '#8a5a70' }[kind] ?? '#8a5a3c');
      group.add(setGroup(s));
      it.board = board(bw, h, SIZE[kind]);
      setBoard(it.board, 0, y + h / 2, 0.075, 0);
      group.add(it.board.mesh);
      it.hits.push(it.board.mesh);
      it.sync = () => draw(it.sel);
    } else if (kind === 'shadow') {
      const s = newSet();
      s.m.box(0, 0, 0, 1.6, 0.62, 0.8, '#6b5a86');
      s.m.cyl(0, 0.62, -0.05, 0.62, 0.08, '#d9a441', { n: 20 });
      group.add(setGroup(s));
      it.board = board(1.5, (1.5 * SIZE.shadow[1]) / SIZE.shadow[0], SIZE.shadow);
      setBoard(it.board, 0, 0.34, 0.42, -0.05);
      group.add(it.board.mesh);
      it.hits.push(it.board.mesh);
      const pivot = new T.Group();
      pivot.position.y = 1.5;
      group.add(pivot);
      let shown = '';
      let mesh = null;
      it.turn = null;
      it.sync = () => {
        draw(it.sel);
        const { cubes } = state.m[t.id];
        const key = JSON.stringify(cubes);
        if (key === shown) return;
        const m = new Mold();
        const mid = [0, 1, 2].map((k) => (Math.max(...cubes.map((q) => q[k])) + Math.min(...cubes.map((q) => q[k]))) / 2);
        for (const q of cubes) m.box((q[0] - mid[0]) * 0.34, (q[1] - mid[1]) * 0.34 - 0.165, (q[2] - mid[2]) * 0.34, 0.33, 0.33, 0.33, t.name.includes('es') ? '#a9d8ee' : '#e0a03b', 0.04);
        if (mesh) { pivot.remove(mesh); mesh.geometry.dispose(); }
        mesh = m.mesh(MATTE);
        mesh.castShadow = true;
        pivot.add(mesh);
        if (shown && it.lastPart !== undefined) { pivot.rotation.set(0, 0, 0); pivot.rotation[['x', 'y', 'z'][it.lastPart]] = -Math.PI / 2; }
        shown = key;
      };
      it.tick = (dt) => { for (const a of ['x', 'y', 'z']) pivot.rotation[a] *= 1 - ease(dt, 9); };
    } else if (kind === 'lever') {
      const s = newSet();
      if (t.takes) {
        s.m.cyl(0, 0, 0, 0.62, 0.5, '#7d5a78', { top: 0.5, n: 16 });
        s.m.cyl(0, 0.5, 0, 0.58, 0.1, '#d9a441', { n: 16 });
        t.takes.forEach((_, i) => { const a = (i / t.takes.length) * TAU; s.g.cyl(Math.cos(a) * 0.36, 0.6, Math.sin(a) * 0.36, 0.11, 0.02, '#ffe2a6', { n: 10 }); });
        t.takes.forEach((id, i) => { const a = (i / t.takes.length) * TAU; const icon = buildItem(E.things[id].icon); icon.scale.setScalar(0.62); icon.position.set(Math.cos(a) * 0.36, 0.86, Math.sin(a) * 0.36); icon.visible = false; group.add(icon); (it.icons ??= []).push(icon); });
      } else { s.m.box(0, 0, 0, 0.62, 0.7, 0.46, '#6f5a4a'); s.m.box(0, 0.7, 0, 0.5, 0.06, 0.36, '#d9a441'); }
      const base = setGroup(s);
      group.add(base);
      it.hits.push(...base.children);
      const m = new Mold();
      m.cyl(0, 0, 0, 0.045, 0.62, '#c9cdd6');
      m.ball(0, 0.66, 0, 0.11, '#c8553d');
      const arm = m.mesh(MATTE);
      arm.position.y = t.takes ? 0.55 : 0.72;
      arm.visible = !t.takes;
      group.add(arm);
      it.hits.push(arm);
      it.tick = (dt) => { arm.rotation.x += ((state.flags[t.id] ? 0.85 : -0.6) - arm.rotation.x) * ease(dt, 8); it.icons?.forEach((icon) => { icon.visible = Boolean(state.flags[t.id]); icon.rotation.y += dt; }); };
      it.sync = () => {};
    } else if (kind === 'pair') {
      group.rotation.y = 0;
      group.position.set(0, 0, 0);
      const arms = t.at.map((p, i) => {
        const s = newSet();
        const color = Object.values(ROLE_COLOR)[i];
        s.m.cyl(0, 0, 0, 0.34, 0.8, '#5a4a66', { top: 0.26, n: 14 });
        s.m.cyl(0, 0.8, 0, 0.3, 0.07, color, { n: 14 });
        const post = setGroup(s);
        post.position.set(...roomSpot(r, p, p.y - r.y));
        const m = new Mold();
        m.cyl(0, 0, 0, 0.04, 0.55, '#c9cdd6');
        m.ball(0, 0.6, 0, 0.1, color);
        const arm = m.mesh(MATTE);
        arm.position.y = 0.84;
        post.add(arm);
        group.add(post);
        for (const h of [...post.children[0].children ?? [], arm, ...post.children]) if (h.isMesh) { h.userData.part = i; it.hits.push(h); }
        return arm;
      });
      it.tick = (dt) => arms.forEach((arm, i) => { arm.rotation.x += ((state.m[t.id].on[i] || state.flags[t.id] ? 0.8 : -0.5) - arm.rotation.x) * ease(dt, 9); });
      it.sync = () => { group.visible = met(state, t.needs) || Boolean(state.flags[t.id]); };
    } else if (kind === 'beam') {
      group.rotation.y = 0;
      group.position.set(0, 0, 0);
      const { zone, o } = t;
      const at = ([c, v]) => [zone.x - r.x - zone.w / 2 + (Math.max(-0.75, Math.min(o.cols - 0.25, c)) + 0.5) * zone.w / o.cols, zone.z - r.z - zone.d / 2 + (Math.max(-0.75, Math.min(o.rows - 0.25, v)) + 0.5) * zone.d / o.rows];
      const mirrors = o.cells.map((cell, i) => {
        const [x, z] = at(cell);
        const base = newSet();
        base.m.cyl(0, 0, 0, 0.34, 0.5, '#6b5a86', { top: 0.24, n: 14 });
        const post = setGroup(base);
        post.position.set(x, 0, z);
        const s = newSet();
        s.m.box(0, 0.52, 0, 1.1, 1.05, 0.07, '#d9a441', 0.03);
        for (const q of [-1, 1]) s.g.box(0, 0.6, q * 0.035, 0.94, 0.88, 0.02, '#cfeefa', 0.004);
        const glass = setGroup(s);
        post.add(glass);
        const tag = label(String(i + 1), '#fff');
        tag.scale.set(1.4, 0.35, 1);
        tag.position.y = 1.85;
        post.add(tag);
        group.add(post);
        for (const h of [...post.children[0].children, ...glass.children]) { h.userData.part = i; it.hits.push(h); }
        return glass;
      });
      const s = newSet();
      const [sx, sz] = at([-1, o.from]);
      s.g.ball(sx, 1.05, sz, 0.26, '#ffe08a');
      s.m.cyl(sx, 0, sz, 0.22, 0.8, '#6f5a4a');
      group.add(setGroup(s));
      const gems = new Map();
      const beam = new T.Group();
      group.add(beam);
      let beamKey = '';
      it.tick = (dt) => mirrors.forEach((g, i) => { const a = state.m[t.id].m[i] ? -Math.PI / 4 : Math.PI / 4; g.rotation.y += (a - g.rotation.y) * ease(dt, 10); });
      it.sync = () => {
        const pub = state.m[t.id];
        for (const e of pub.exits) {
          if (gems.has(e)) continue;
          const n = Number(e.slice(1));
          const [x, z] = at({ n: [n, -1], s: [n, o.rows], e: [o.cols, n], w: [-1, n] }[e[0]]);
          const gem = new T.Mesh(new T.OctahedronGeometry(0.2), basic('#5b7590'));
          gem.position.set(x, 1.05, z);
          group.add(gem);
          gems.set(e, gem);
        }
        const mine = E.clues.filter((c) => c.of === t.id && state.clues[c.id]).map((c) => state.clues[c.id]);
        const goal = mine.find((c) => c.goal)?.goal;
        for (const [e, gem] of gems) { gem.material.color.set(e === goal || state.flags[t.id] ? '#ff8fd0' : '#5b7590'); gem.scale.setScalar(e === goal ? 1.7 : 1); }
        const sees = mine.some((c) => c.points) || state.flags[t.id];
        const key = sees ? pub.m.join() : '';
        if (key === beamKey) return;
        beamKey = key;
        for (const b of [...beam.children]) { beam.remove(b); b.geometry.dispose(); }
        if (!sees) return;
        const pts = trace(o, pub.m).points.map(at);
        pts.slice(1).forEach((p, i) => {
          const q = pts[i];
          const len = Math.hypot(p[0] - q[0], p[1] - q[1]);
          const bar = new T.Mesh(new T.BoxGeometry(0.07, 0.07, len), basic('#ffe9a8'));
          bar.position.set((p[0] + q[0]) / 2, 1.05, (p[1] + q[1]) / 2);
          bar.rotation.y = Math.atan2(p[0] - q[0], p[1] - q[1]);
          beam.add(bar);
        });
      };
    } else if (kind === 'path') {
      group.rotation.y = 0;
      group.position.set(0, 0, 0);
      const { zone, o } = t;
      const [cw, cd] = [zone.w / o.cols, zone.d / o.rows];
      const pit = new T.Mesh(new T.PlaneGeometry(zone.w - 0.04, zone.d), basic('#14101c'));
      pit.rotation.x = -Math.PI / 2;
      pit.position.set(zone.x - r.x, 0.012, zone.z - r.z);
      group.add(pit);
      const m = new Mold();
      m.box(0, 0, 0, cw - 0.1, 0.07, cd - 0.1, '#ffffff', 0.03);
      const tiles = new T.InstancedMesh(m.geometry(), new T.MeshLambertMaterial({ vertexColors: true }), o.cols * o.rows);
      const place = new T.Matrix4();
      const gone = new Map();
      const put = (k, y = 0.02) => tiles.setMatrixAt(k, place.makeTranslation(zone.x - r.x - zone.w / 2 + ((k % o.cols) + 0.5) * cw, y, zone.z - r.z + zone.d / 2 - (Math.floor(k / o.cols) + 0.5) * cd));
      for (let k = 0; k < o.cols * o.rows; k++) { put(k); tiles.setColorAt(k, new T.Color('#fff')); }
      tiles.receiveShadow = true;
      tiles.frustumCulled = false;
      group.add(tiles);
      const color = new T.Color();
      const plain = tint(lookOf(r).floor[0], 0.12);
      it.sync = () => {
        const { safe } = state.m[t.id];
        for (let k = 0; k < o.cols * o.rows; k++) {
          const on = state.flags[t.id] || safe?.includes(k);
          color.set(on ? '#ffd873' : plain);
          if (safe && !on) color.multiplyScalar(0.45);
          tiles.setColorAt(k, color);
        }
        tiles.instanceColor.needsUpdate = true;
      };
      it.fall = (k) => gone.set(k, 1.6);
      it.tick = (dt) => {
        for (const [k, left] of gone) {
          if (left <= 0) { gone.delete(k); put(k); } else { gone.set(k, left - dt); put(k, left > 0.3 ? 0.02 - (1.6 - left) * 2.4 : 0.02 - left * 3); }
          tiles.instanceMatrix.needsUpdate = true;
        }
      };
    } else if (kind === 'maze') {
      group.rotation.y = 0;
      group.position.set(0, 0, 0);
      const { zone } = t;
      const walls = new Mold();
      const color = { kebun: '#c98a3c', kaca: '#a9c8d8', gelap: '#8d7452' }[r.look] ?? '#8a7a5a';
      for (const w of mazeWalls(t, state.m[t.id])) walls.box(w.x - r.x, 0, w.z - r.z, w.w, 2.5, w.d, tint(color, (Math.abs(Math.sin(w.x * 7 + w.z * 3)) - 0.5) * 0.18), 0.03);
      dressWalls(walls, mazeWalls(t, state.m[t.id]), r, color);
      const mesh = walls.mesh(MATTE);
      mesh.castShadow = false;
      group.add(mesh);
      const goal = mazeGoal(t, state.m[t.id]);
      const s = newSet();
      s.g.box(0, 0.5, 0, 0.32, 0.44, 0.32, '#ffd873', 0.06);
      s.m.cyl(0, 0, 0, 0.18, 0.5, '#5b3a28');
      const lamp = setGroup(s);
      lamp.position.set(goal.x - r.x, 0, goal.z - r.z);
      group.add(lamp);
      let roof = null;
      if (role === t.by) { // yang berjalan tidak boleh mengintip dari atas
        roof = new T.Mesh(new T.PlaneGeometry(zone.w, zone.d), new T.MeshBasicMaterial({ color: tint(color, -0.5), side: T.DoubleSide }));
        roof.rotation.x = -Math.PI / 2;
        roof.position.set(zone.x - r.x, 2.5, zone.z - r.z);
        group.add(roof);
      }
      it.tick = (dt, time) => {
        const open = Boolean(state.flags[t.id]);
        mesh.position.y += ((open ? -2.7 : 0) - mesh.position.y) * ease(dt, 2.2);
        mesh.visible = mesh.position.y > -2.6;
        if (roof) roof.visible = !open;
        lamp.position.y = Math.sin(time * 2) * 0.05;
      };
      it.sync = () => {};
    }
    return it;
  }

  function clueStand(t, r) {
    const group = stand(t);
    const target = E.things[t.of];
    const mine = !t.sees || t.sees === role;
    const it = { t, group, hits: [], board: null };
    const size = clueSize(target, target.o, t);
    const wall = t.look === 'dinding';
    const w = Math.min(wall ? 1.7 : 1.35, (1.35 * size[0]) / size[1]);
    const h = (w * size[1]) / size[0];
    const s = newSet();
    if (wall) {
      if (!mine) { it.sync = () => {}; group.visible = false; return it; } // hanya temannya yang melihat tulisan ini
      it.board = board(w, h, size);
      setBoard(it.board, 0, 1.55, 0.05, 0);
    } else {
      s.m.box(0, 0, 0, 0.9, 0.1, 0.46, '#5b3a28');
      s.m.cyl(0, 0.1, 0, 0.09, 0.75, '#7d5138');
      s.m.at(0, 0.78, -0.02, (m) => m.box(0, 0, -0.05, w + 0.12, h + 0.12, 0.07, mine ? ROLE_COLOR[role] : '#6b5f70', 0.03), { rx: -0.22 });
      group.add(setGroup(s));
      it.board = board(w, h, size);
      setBoard(it.board, 0, 0.78 + (h / 2 + 0.06) * Math.cos(0.22), 0.0 - (h / 2 + 0.06) * Math.sin(0.22) + 0.02, -0.22);
    }
    group.add(it.board.mesh);
    it.hits.push(it.board.mesh);
    let live = null; // posisi teman di peta labirin; diingat supaya tidak hilang saat papannya digambar ulang
    it.draw = (next) => {
      live = next ?? live;
      const secret = mine ? state.clues[t.id] : null;
      const o = optsOf(target, state.m[target.id]);
      const at = state.m[target.id].at;
      const key = JSON.stringify([secret, at, live?.mate?.map((v) => Math.round(v * 60)), state.flags[target.id]]);
      if (it.board.key === key) return;
      it.board.key = key;
      if (mine) drawClue(it.board.c, t, target, o, secret, { at, ...live });
      else {
        const { c } = it.board;
        c.clearRect(0, 0, ...size);
        c.fillStyle = '#4a4252';
        c.beginPath();
        c.roundRect(3, 3, size[0] - 6, size[1] - 6, 20);
        c.fill();
        c.fillStyle = '#8f8598';
        c.textAlign = 'center';
        c.font = '700 34px ui-rounded, "Segoe UI", system-ui, sans-serif';
        c.fillText(`Hanya ${t.sees === 'terang' ? 'Si Terang' : 'Si Gema'}`, size[0] / 2, size[1] / 2 - 4);
        c.fillText('yang bisa melihatnya', size[0] / 2, size[1] / 2 + 38);
      }
      it.board.texture.needsUpdate = true;
    };
    it.sync = () => {
      it.draw();
      if (wall) group.visible = Boolean(state.clues[t.id]);
    };
    return it;
  }

  function gate(t, r) {
    const group = stand(t);
    group.rotation.y = 0;
    const s = newSet();
    const long = Math.max(t.w, t.d);
    const wide = t.w >= t.d;
    const box = (m, u, y, w, h, d, color) => (wide ? m.box(u, y, 0, w, h, d, color) : m.box(0, y, u, d, h, w, color));
    if (t.look === 'jeruji') { for (let u = -long / 2 + 0.15; u < long / 2; u += 0.32) box(s.m, u, 0, 0.07, 2.4, 0.07, '#8f97a3'); for (const y of [0.25, 1.2, 2.2]) box(s.m, 0, y, long, 0.09, 0.1, '#6f7480'); } else if (t.look === 'rak') { box(s.m, 0, 0, long, 2.6, 0.55, '#7d5138'); for (let u = -long / 2 + 0.5; u < long / 2; u += 0.5) for (let y = 0.2; y < 2.3; y += 0.6) box(s.m, u, y, 0.36, 0.42, 0.62, ['#b5533c', '#d9a441', '#5c8a6a', '#4f7ea8', '#8a5a94'][Math.floor(Math.abs(u * 7 + y * 5)) % 5]); } else box(s.t, 0, 0, long, 2.2, Math.max(0.12, Math.min(t.w, t.d)), { kaca: '#cfeefa', es: '#bfe6f5', madu: '#ffb040', uap: '#ffffff' }[t.look] ?? '#cfeefa');
    group.add(setGroup(s));
    let k = 0;
    return { t, group, hits: [], sync() {}, tick(dt, time) { k += ((met(state, t.until) ? 1 : 0) - k) * ease(dt, 5); group.position.y = t.y - r.y - k * 2.7; group.visible = k < 0.98; if (t.look === 'uap') group.children[0].scale.set(1, 1 + Math.sin(time * 9) * 0.06, 1); } };
  }

  function small(t, r) {
    const group = stand(t);
    if (t.t === 'plate') {
      const s = newSet();
      s.m.cyl(0, 0, 0, 0.78, 0.03, '#4a4058', { n: 24 });
      group.add(setGroup(s));
      const disc = new T.Mesh(new T.CylinderGeometry(0.62, 0.66, 0.1, 24), new T.MeshLambertMaterial({ color: '#d9a441' }));
      group.add(disc);
      return { t, group, hits: [], sync() {}, tick(dt) { const on = state.on[t.id]; disc.position.y += ((on ? 0.01 : 0.07) - disc.position.y) * ease(dt, 12); disc.material.color.set(on ? '#9fe08a' : '#d9a441'); } };
    }
    if (t.t === 'item') {
      const icon = buildItem(t.icon);
      icon.position.y = 0.85;
      const halo = new T.Mesh(new T.RingGeometry(0.34, 0.42, 26), basic('#ffe08a', { transparent: true, opacity: 0.8, side: T.DoubleSide }));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      group.add(icon, halo);
      const hit = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), new T.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.8;
      group.add(hit);
      return { t, group, hits: [hit], sync() { group.visible = !state.flags[t.id] && met(state, t.needs); }, tick(dt, time) { icon.rotation.y += dt * 1.4; icon.position.y = 0.85 + Math.sin(time * 2.4) * 0.07; } };
    }
    // Kenangan dan surat
    const color = t.t === 'look' ? '#fbf0d8' : t.sees === 'terang' ? '#ffb95c' : '#7cc4ff';
    const orb = t.t === 'look' ? buildItem('surat') : new T.Mesh(new T.SphereGeometry(0.17, 14, 10), basic(color));
    const glow = new T.Mesh(new T.SphereGeometry(0.3, 14, 10), basic(color, { transparent: true, opacity: 0.25, depthWrite: false }));
    orb.position.y = glow.position.y = 1;
    group.add(orb, glow);
    const hit = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1;
    group.add(hit);
    return { t, group, hits: [hit], sync() { group.visible = (!t.sees || t.sees === role) && !state.flags[t.id] && met(state, t.needs); }, tick(dt, time) { orb.rotation.y += dt; orb.position.y = glow.position.y = 1 + Math.sin(time * 1.8 + t.x) * 0.09; glow.scale.setScalar(1 + Math.sin(time * 3 + t.z) * 0.14); } };
  }

  function openRoom(id) {
    if (rooms.has(id)) return rooms.get(id);
    const r = E.room[id];
    const group = buildRoom(E, r);
    const floorParts = [...group.children];
    const live = [];
    for (const t of r.things) {
      const it = t.machine ? machine(t, r) : t.t === 'clue' ? clueStand(t, r) : t.t === 'gate' ? gate(t, r) : small(t, r);
      for (const h of it.hits) h.userData.id = t.id;
      things.set(t.id, it);
      live.push(it);
      group.add(it.group);
    }
    const lifts = r.plats.filter((p) => p.lift).map((p) => {
      const s = newSet();
      s.m.box(0, -0.16, 0, p.w - 0.06, 0.2, p.d - 0.06, '#d9a441', 0.04);
      s.m.box(0, 0.04, 0, p.w - 0.4, 0.02, p.d - 0.4, '#8a5a3c', 0.01);
      const g = setGroup(s);
      g.position.set(p.x - r.x, 0, p.z - r.z);
      group.add(g);
      return { p, g };
    });
    scene.add(group);
    const room = { r, group, live, lifts, floorParts };
    rooms.set(id, room);
    for (const it of live) it.sync();
    return room;
  }

  /* ---------- Tokoh, langit, dan efek ---------- */

  const mine = buildAvatar(me, ROLE_COLOR[role]);
  const friend = buildAvatar(mate, ROLE_COLOR[other]);
  const nameTag = label(mateName, ROLE_COLOR[other]);
  nameTag.position.y = 1.65;
  friend.group.add(nameTag);
  const detik = buildDetik();
  scene.add(mine.group, friend.group, detik);
  const pings = [];

  // Bintang di kejauhan, dan butiran di udara sesuai ruangannya
  const soft = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    return new T.CanvasTexture(c);
  })();
  const cloud = (n, spread, size, color) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = (Math.random() - 0.5) * spread;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const points = new T.Points(g, new T.PointsMaterial({ size, color, map: soft, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
    points.frustumCulled = false;
    scene.add(points);
    return points;
  };
  const dust = cloud(low ? 90 : 220, 16, 0.055, '#ffe9c0');
  const stars = (() => {
    const p = cloud(low ? 160 : 420, 1, 1.1, '#dfe6ff');
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { const [u, v] = [Math.random() * TAU, Math.random() * 1.9 - 0.9]; const c = Math.sqrt(1 - Math.min(1, v * v)); a.setXYZ(i, Math.cos(u) * c * 70, v * 60, Math.sin(u) * c * 70); }
    return p;
  })();
  const DUST = { salju: ['#ffffff', -0.55], madu: ['#ffd873', 0.25], kebun: ['#e8a04a', -0.35], malam: ['#a9c8ff', 0], gurun: ['#ffe0a0', 0.12] };

  const camAt = new T.Vector3();
  const camLook = new T.Vector3();
  let primed = false;
  let current = null;
  let size = { w: 1, h: 1 };
  let ratio = 1;
  let slow = 0;
  let frames = 0;

  function setRoom(id) {
    if (current === id) return;
    current = id;
    const r = E.room[id];
    const dim = lookOf(r).dim;
    hemi.intensity = dim ? 0.75 : 1.9;
    sun.intensity = dim ? 0.45 : 1.7;
    sun.position.set(r.x + 5, r.y + 14, r.z + 7);
    sun.target.position.set(r.x, r.y, r.z);
    const bulbs = r.props.filter((p) => ['lampu', 'lampuGantung', 'lampuTaman', 'lampion', 'perapian'].includes(p.name)).slice(0, 2);
    lamps.forEach((l, i) => { const b = bulbs[i]; l.intensity = b ? (dim ? 26 : 15) : 0; if (b) l.position.set(b.x, b.y + { lampu: 2.7, lampuGantung: 4, lampuTaman: 2.2, lampion: 0.8, perapian: 0.8 }[b.name], b.z); });
    const [color, fall] = DUST[r.look] ?? ['#ffe9c0', 0.05];
    dust.material.color.set(color);
    dust.userData.fall = fall;
  }

  const ray = new T.Raycaster();
  const v = new T.Vector3();

  const api = {
    get things() { return things; },
    sync(next) {
      state = next;
      for (const room of rooms.values()) for (const it of room.live) it.sync();
    },
    /** Mesin yang baru diputar bagiannya, supaya animasinya searah. */
    turned(id, part) { const it = things.get(id); if (it) it.lastPart = part; },
    fell(id, k) { things.get(id)?.fall?.(k); },
    ping(role2, p) {
      const mesh = new T.Mesh(new T.ConeGeometry(0.2, 0.5, 4), basic(ROLE_COLOR[role2], { fog: false }));
      mesh.rotation.x = Math.PI;
      mesh.position.set(p.x, p.y + 0.7, p.z);
      mesh.renderOrder = 8;
      scene.add(mesh);
      pings.push({ mesh, y: p.y + 0.7, left: 6 });
    },
    resize(w, h, dpr) {
      size = { w, h };
      ratio = Math.min(dpr, low ? 1 : 1.75, Math.sqrt((low ? 1_000_000 : 3_000_000) / (w * h)));
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    /** Yang ditunjuk di layar: { id, part } untuk benda, atau { point } untuk lantai. */
    pick(px, py, focus = null) {
      ray.setFromCamera(new T.Vector2((px / size.w) * 2 - 1, 1 - (py / size.h) * 2), camera);
      const room = rooms.get(current);
      const list = (focus ? [things.get(focus)] : room.live.filter((it) => it.group.visible)).flatMap((it) => it.hits).filter((h) => h.parent);
      const hit = ray.intersectObjects(list, false)[0];
      const shown = [...rooms.values()].filter((q) => q.group.visible);
      const ground = focus ? null : ray.intersectObjects(shown.flatMap((q) => q.floorParts), true)[0];
      if (hit && (!ground || hit.distance < ground.distance + 0.4)) {
        const { id } = hit.object.userData;
        const it = things.get(id);
        let part = hit.object.userData.part ?? null;
        if (it.t.machine && it.board?.mesh === hit.object && hit.uv) {
          const [w, h] = SIZE[it.t.t];
          const [x, y] = [hit.uv.x * w, (1 - hit.uv.y) * h];
          part = partsOf(it.t.t, optsOf(it.t, state.m[id])).find((p) => x >= p.x - 4 && x <= p.x + p.w + 4 && y >= p.y - 4 && y <= p.y + p.h + 4)?.part ?? null;
        }
        return { id, part, point: hit.point };
      }
      return ground ? { point: ground.point } : null;
    },
    /** Titik di layar untuk sebuah tempat di dunia; null = di belakang kamera. */
    project(x, y, z) {
      v.set(x, y, z).project(camera);
      return v.z > 1 ? null : { x: (v.x + 1) / 2 * size.w, y: (1 - v.y) / 2 * size.h };
    },
    render(dt, time, f) {
      const here = E.room[f.me.room];
      setRoom(here.id);
      openRoom(here.id);
      // Ruangan tetangga hanya digambar kalau pintunya terbuka dan kameranya tidak sedang di dalamnya
      const show = new Set([here.id]);
      const p = f.me;
      /** Pintu di dinding yang sedang membelakangi kamera: dari sini hanya menghalangi pandangan. */
      const behind = (d) => primed && !f.fp && (d.along === 'x' ? (camAt.x - d.x) * (p.x - d.x) < 0 : (camAt.z - d.z) * (p.z - d.z) < 0);
      for (const d of E.doors) if ((d.a === here.id || d.b === here.id) && f.open(d) && !behind(d)) show.add(d.a === here.id ? d.b : d.a);

      /* Kamera */
      const focusIt = f.focus ? things.get(f.focus) : null;
      const goalAt = new T.Vector3();
      const goalLook = new T.Vector3();
      const head = p.y + 1.05;
      if (focusIt?.board) {
        const b = focusIt.board;
        b.mesh.updateWorldMatrix(true, false);
        const mid = b.mesh.getWorldPosition(new T.Vector3());
        const n = new T.Vector3(0, 0, 1).transformDirection(b.mesh.matrixWorld);
        let tall = b.h;
        if (focusIt.t.t === 'shadow') { mid.y += 0.66; tall = 1.72; }
        const tan = Math.tan((FOV / 2) * Math.PI / 180);
        const usable = f.portrait ? 0.86 : 0.8; // sisakan tempat untuk tulisan di atas dan bawah
        const dist = Math.max(tall / 2 / tan / usable * (f.portrait ? 1.1 : 1.15), (b.w * 1.06) / 2 / (tan * camera.aspect));
        goalLook.copy(mid);
        goalAt.copy(mid).addScaledVector(n, Math.max(0.9, dist));
      } else if (f.fp) {
        goalAt.set(p.x, p.y + 1.12, p.z);
        goalLook.set(p.x - Math.sin(f.yaw), p.y + 1.12 - Math.sin(f.pitch - 0.42) * 0.9, p.z - Math.cos(f.yaw));
      } else {
        const side = here.cam?.side;
        const tall = size.h > size.w ? 1.28 : 1;
        const far = 5.4 * (here.cam?.far ?? 1) * tall * (side ? 1.15 : 1);
        const pitch = side ? f.pitch * 0.62 : f.pitch;
        goalLook.set(p.x, head, p.z);
        goalAt.set(p.x + Math.sin(f.yaw) * Math.cos(pitch) * far, head + Math.sin(pitch) * far, p.z + Math.cos(f.yaw) * Math.cos(pitch) * far);
      }
      const k = !primed ? 1 : f.fp && !focusIt ? ease(dt, 26) : ease(dt, focusIt ? 6 : 9);
      primed = true;
      camAt.lerp(goalAt, k);
      camLook.lerp(goalLook, k);
      camera.position.copy(camAt);
      camera.lookAt(camLook);

      for (const id of show) openRoom(id);
      const within = (r, q, grow) => Math.abs(q.x - r.x) < r.w / 2 + grow && Math.abs(q.z - r.z) < r.d / 2 + grow;
      for (const [id, room] of rooms) room.group.visible = show.has(id) && (id === here.id || !within(room.r, camAt, 0.6));
      // Benda di antara kamera dan pemain disembunyikan supaya tidak menghalangi
      const dir = { x: p.x - camAt.x, z: p.z - camAt.z };
      const len = Math.hypot(dir.x, dir.z) || 1;
      const blocks = (x, z, wide) => { const along = ((x - camAt.x) * dir.x + (z - camAt.z) * dir.z) / len; const aside = Math.abs((x - camAt.x) * dir.z - (z - camAt.z) * dir.x) / len; return along > -1 && along < len - 0.25 && aside < wide; };
      for (const room of rooms.values()) {
        if (!room.group.visible) continue;
        for (const it of room.live) {
          it.tick?.(dt, time);
          if (['clue', 'dial', 'clock', 'gauge', 'pipes', 'seq', 'order', 'scale', 'fuse', 'grid', 'wave', 'choice', 'shadow'].includes(it.t.t) && !(it.t.t === 'clue' && it.t.look === 'dinding')) {
            it.group.visible = f.fp || it === focusIt || !blocks(it.t.x, it.t.z, focusIt ? 1.2 : stationWidth2(it.t) / 2 + 0.3);
          }
        }
        for (const l of room.lifts) l.g.position.y += ((met(state, l.p.lift.on) ? l.p.lift.up : l.p.lift.low) + 0.05 - l.g.position.y) * ease(dt, 4);
      }
      for (const dr of doors) {
        const open = f.open(dr.d);
        dr.k += ((open ? 1 : 0) - dr.k) * ease(dt, 4);
        dr.panel.position.y = -dr.k * (DOOR_H + 0.05);
        dr.panel.visible = dr.k < 0.98;
        dr.lamp.material.color.set(open ? '#8fe07a' : '#e05a4a');
        const near = dr.d.a === here.id || dr.d.b === here.id;
        dr.group.visible = near && !behind(dr.d);
      }

      /* Tokoh */
      mine.group.position.set(p.x, p.y, p.z);
      mine.group.rotation.y = p.turn;
      mine.group.visible = !f.fp && !focusIt;
      mine.update(dt, time, p);
      const q = f.mate;
      friend.group.visible = Boolean(q) && show.has(q.room) && !(focusIt && blocks(q.x, q.z, 0.8) );
      if (q) {
        friend.group.position.set(q.x, q.y, q.z);
        friend.group.rotation.y = q.turn;
        friend.update(dt, time, q);
      }
      const dx = Math.sin(time * 0.5) * 0.3;
      v.set(p.x + Math.cos(f.yaw) * (0.85 + dx * 0.4), p.y + 1.45 + Math.sin(time * 1.7) * 0.09, p.z - Math.sin(f.yaw) * (0.85 + dx * 0.4));
      detik.position.lerp(v, ease(dt, 3));
      if (detik.position.distanceTo(v) > 8) detik.position.copy(v);
      detik.lookAt(camAt);
      detik.visible = !f.fp && !focusIt;
      const bounce = f.speaking ? 1 + Math.sin(time * 16) * 0.05 : 1;
      detik.scale.setScalar(bounce);

      for (let i = pings.length - 1; i >= 0; i--) {
        const g = pings[i];
        g.left -= dt;
        g.mesh.position.y = g.y + Math.abs(Math.sin(time * 4)) * 0.35;
        g.mesh.rotation.y += dt * 3;
        if (g.left < 0) { scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.material.dispose(); pings.splice(i, 1); }
      }
      dust.position.set(p.x, p.y + 3, p.z);
      const pos = dust.geometry.attributes.position;
      const fall = dust.userData.fall ?? 0;
      for (let i = 0; i < pos.count; i++) { let y = pos.getY(i) + fall * dt; if (y > 4) y -= 8; if (y < -4) y += 8; pos.setY(i, Math.abs(y) > 4 ? 0 : y); }
      pos.needsUpdate = true;
      stars.position.set(p.x, 0, p.z);

      renderer.render(scene, camera);
      // Perangkat yang keberatan otomatis mendapat gambar yang lebih ringan
      if (dt < 0.2 && document.visibilityState === 'visible') { slow += dt; frames += 1; }
      if (frames >= 75) {
        const avg = slow / frames;
        if (avg > 0.034) {
          if (shadows) { shadows = false; sun.castShadow = false; } else if (ratio > 0.62) { ratio *= 0.8; renderer.setPixelRatio(ratio); renderer.setSize(size.w, size.h, false); }
        }
        slow = frames = 0;
      }
    },
    get stats() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio, shadows }; },
    dispose() {
      scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m && ![MATTE, GLOW, GLASS].includes(m)) { m.map?.dispose(); m.dispose?.(); } });
      renderer.dispose();
      // Kanvasnya diganti baru oleh pemanggil; konteks lama dilepas supaya memori GPU kembali
      renderer.forceContextLoss();
    },
  };
  const stationWidth2 = (t) => (t.machine ? stationWidth(t) : 1.3);
  return api;
}
export { FACE, spotOf, tileAt, doorBase };
