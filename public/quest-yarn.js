// Bab 5 "Dunia Benang": gambar, benda yang bisa dipakai, dan teks tujuannya.
import { drawBigCat } from './scene.js';
import { YARN, YARN_LAST, aimFrom, ballOf, padAt } from './yarn-data.js';

const TAU = Math.PI * 2;
const RED = '#e8606a';
const BALLS = ['#e8606a', '#6fb1c9', '#f0c465'];
export const YARN_ACTS = ['Babak 1: Rumah Boneka', 'Babak 2: Ayunan', 'Babak 3: Ketapel', 'Babak 4: Punggung Kucing', 'Babak 5: Kucingnya Bangun!'];

export function yarnMoves(q) {
  const { stage, box, role } = q;
  if (stage === 2 && box.rider) return box.rider === role ? [['off', 'Turun']] : [['shoot', 'Lepas!']];
  if (stage === 3) return [['pet', 'Elus kucing']];
  return stage < YARN_LAST ? [['hop', 'Loncat']] : [];
}

export function yarnThings(q, me) {
  const { stage, box, role } = q;
  const list = [];
  const pads = (label) => YARN.pads[stage].forEach((p) => list.push({ ...p, label }));
  if (stage === 0) {
    if (box.buttons.every(Boolean)) pads('Injak');
  } else if (stage === 1) {
    const floor = Number(me.zone[1]);
    const spool = YARN.spools[floor];
    if (!box.hold[role]) list.push({ ...spool, label: 'Pegangan', act: ['hold', floor], to: { x: spool.x, y: spool.y + 24 } });
    if (YARN.swings[floor]) list.push({ ...YARN.swings[floor], label: 'Berayun', act: ['swing', floor] });
    if (floor === 2) pads('Injak');
  } else if (stage === 2) {
    if (box.hits.every(Boolean)) pads('Injak');
    else if (!box.rider && box.last !== role) list.push({ ...YARN.sling, label: 'Naik ketapel', act: ['ride', 0], to: { x: YARN.sling.x, y: YARN.sling.y + 30 } });
  } else if (stage === 3) pads('Pita');
  return list;
}

export const yarnStuck = (q) => (q.stage === 1 ? 'Terlalu jauh untuk dilompati. Berayunlah dari ujung rak.' : 'Kamu lagi duduk di ketapel. Tunggu temanmu melepasnya!');

export function yarnGoal(q) {
  const riding = q.box.rider;
  return [
    'Kalian terikat satu benang! Kumpulkan lima kancing. Awas, benangnya bisa nyangkut di gulungan.',
    'Kancingnya lengkap! Injak dua pelat di atas, satu orang satu.',
    'Satu orang pegangan di gulungan besar, satu lagi berayun dari ujung rak. Lalu gantian.',
    'Sekali lagi! Pegangan, berayun, lalu gantian sampai dua-duanya di atas.',
    'Hebat! Injak dua pelat, satu orang satu.',
    riding === q.role ? 'Kamu jadi pelurunya! Minta temanmu mundur untuk membidik keranjang.' : riding ? 'Jalan ke belakang untuk menarik ketapelnya. Titik-titik menunjukkan arah terbangnya, lalu tekan Lepas!' : 'Tembakkan teman ke tiga keranjang benang. Gantian yang terbang.',
    'Semua gulungan dapat! Injak dua pelat, satu orang satu.',
    'Lewati punggung kucing sampai ke lehernya. Satu jalan pelan, satu lagi mengelus supaya dia tetap tidur.',
    'Kucingnya mau main! Bola benang ada di tengah tali kalian. Bawa bolanya ke lingkaran yang menyala.',
    'Kucingnya capek dan tidur lagi sambil mendengkur. Kalian menamatkan Dunia Benang! Lihat kucing di ruangan kalian…',
  ][q.step];
}

export function drawYarn(c, kit) {
  const { q, actors, now, t, marks, rect, disc, glow, ledge, tag, hero, pose, w, h } = kit;
  const { stage, box } = q;
  const line = (points, width, color) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.y);
    c.stroke();
  };
  const spool = (x, y, s, color) => {
    disc(c, x, y + 4 * s, 27 * s, 12 * s, 'rgba(40,20,35,.35)');
    disc(c, x, y, 25 * s, 11 * s, '#b98255');
    rect(c, x - 18 * s, y - 42 * s, 36 * s, 42 * s, 5 * s, color);
    for (let i = 0; i < 4; i++) line([{ x: x - 17 * s, y: y - (8 + i * 9) * s }, { x: x + 17 * s, y: y - (12 + i * 9) * s }], 2 * s, 'rgba(255,255,255,.35)');
    disc(c, x, y - 43 * s, 25 * s, 11 * s, '#d9a877');
    disc(c, x, y - 43 * s, 7 * s, 3.5 * s, '#7a4f33');
  };
  const wool = (x, y, r, color, turn = 0) => {
    disc(c, x, y, r, r, color);
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.strokeStyle = 'rgba(255,255,255,.4)';
    c.lineWidth = r * 0.12;
    for (const k of [0.25, 0.6]) {
      c.beginPath();
      c.ellipse(0, 0, r * 0.88, r * k, 0, 0, Math.PI);
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, r * k, r * 0.88, 0, -Math.PI / 2, Math.PI / 2);
      c.stroke();
    }
    c.restore();
  };
  const pads = () => YARN.pads[stage].forEach((p, i) => {
    const on = Object.values(actors).some((a) => padAt(YARN.pads[stage], a) === i);
    glow(c, p.x, p.y, 60, '255,220,140', on ? 0.8 : 0.4);
    disc(c, p.x, p.y + 4, 33, 15, '#4a2d24');
    disc(c, p.x, p.y, 33, 15, on ? '#fff0b8' : '#ffd98a');
  });
  const button = (x, y, i) => {
    disc(c, x, y, 17, 17, ['#7cc7c4', '#f4ad6a', '#c193d8', '#9fd08a', '#f3d272'][i]);
    disc(c, x, y, 12, 12, 'rgba(255,255,255,.25)');
    for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) disc(c, x + dx, y + dy, 2.2, 2.2, '#4a2d3a');
  };

  const g = c.createLinearGradient(0, 0, 0, h);
  const [from, to] = [['#8a6f9e', '#4d3a62'], ['#5d7f9e', '#2c3d5c'], ['#7fae8d', '#3f6b5c'], ['#4b3a5e', '#241a33'], ['#9a6a5c', '#573a3e']][Math.min(stage, 4)];
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  if (stage === 0) {
    rect(c, 26, 116, 748, 760, 26, '#f3dcc4');
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x + y) % 2) rect(c, 36 + x * 104, 126 + y * 106, 104, 106, 4, '#ecc9b0');
    // Perabot rumah boneka
    rect(c, 70, 34, 150, 96, 12, '#b9708a');
    rect(c, 84, 44, 122, 50, 10, '#f7e6ec');
    rect(c, 580, 30, 140, 100, 10, '#8c6a4c');
    for (const y of [48, 88]) rect(c, 592, y, 116, 28, 5, '#b98d63');
    rect(c, 340, 36, 120, 94, 48, '#6b4a78');
    rect(c, 352, 48, 96, 82, 38, box.buttons.every(Boolean) ? '#ffe7a8' : '#8f6c9c');
    disc(c, 400, 640, 120, 62, 'rgba(232,140,150,.35)');
    disc(c, 400, 640, 84, 42, 'rgba(255,240,230,.45)');
    if (box.buttons.every(Boolean)) pads();
    YARN.buttons.forEach((b, i) => {
      if (box.buttons[i]) return;
      const y = b.y - 6 + Math.sin(t * 2.4 + i) * 5;
      glow(c, b.x, y, 46, '255,225,140', 0.8);
      button(b.x, y, i);
    });
    YARN.buttons.forEach((_, i) => {
      disc(c, 290 + i * 55, 862, 18, 18, 'rgba(80,50,60,.25)');
      if (box.buttons[i]) button(290 + i * 55, 862, i);
    });
  } else if (stage === 1) {
    for (const name of ['g2', 'g1', 'g0']) ledge(c, YARN.zones[name]);
    // Bantal di jurang
    for (const [y, x] of [[628, 330], [358, 460]]) for (let i = 0; i < 3; i++) rect(c, x - 90 + i * 62, y - (i % 2) * 6, 72, 36, 17, ['#f5d5de', '#cfd9f5', '#fff2d8'][i]);
    pads();
    YARN.spools.forEach((s, i) => {
      const held = ['terang', 'gema'].some((r) => box.hold[r] && actors[r].zone === `g${i}`);
      if (held) glow(c, s.x, s.y - 20, 75, '160,235,170', 0.7);
      spool(s.x, s.y - 12, 1.15, BALLS[i]);
    });
    YARN.swings.forEach((s, i) => {
      disc(c, s.x, s.y, 32, 14, 'rgba(255,240,190,.45)');
      const to2 = YARN.lands[i];
      for (let k = 1; k < 7; k++) disc(c, s.x + (to2.x - s.x) * (k / 7) + Math.sin((k / 7) * Math.PI) * 34, s.y + (to2.y - s.y) * (k / 7), 4, 4, 'rgba(255,240,190,.55)');
    });
  } else if (stage === 2) {
    rect(c, 36, 540, 728, 330, 30, '#5f9a78');
    // Puding dan keranjang
    for (const [x, y] of [[270, 370], [530, 380], [400, 300]]) {
      disc(c, x, y + 14, 52, 20, 'rgba(30,60,50,.3)');
      const jig = Math.sin(t * 5 + x) * 3;
      rect(c, x - 40 + jig / 2, y - 26, 80, 42, 18, '#f3cf7a');
      rect(c, x - 32 + jig, y - 36, 64, 20, 10, '#a8642c');
    }
    YARN.baskets.forEach((b, i) => {
      if (!box.hits[i]) glow(c, b.x, b.y, 85, '255,225,140', 0.55 + Math.sin(t * 3 + i) * 0.12);
      disc(c, b.x, b.y + 20, 54, 20, '#7a4f33');
      if (!box.hits[i]) wool(b.x, b.y - 8, 28, BALLS[i], t);
      rect(c, b.x - 52, b.y + 4, 104, 36, 14, '#c08a55');
      for (let k = 0; k < 5; k++) rect(c, b.x - 46 + k * 20, b.y + 8, 10, 28, 4, '#a87043');
    });
    const { sling } = YARN;
    const seat = box.rider ? actors[box.rider] : sling;
    const puller = box.rider && actors[box.rider === 'terang' ? 'gema' : 'terang'];
    for (const dx of [-62, 62]) {
      rect(c, sling.x + dx - 7, sling.y - 52, 14, 66, 5, '#8a5f3c');
      disc(c, sling.x + dx, sling.y - 52, 12, 7, '#c9d3da');
    }
    line([{ x: sling.x - 62, y: sling.y - 44 }, { x: seat.x, y: seat.y - 14 }, { x: sling.x + 62, y: sling.y - 44 }], 7, RED);
    if (puller && puller.y > sling.y + 30) {
      const aim = aimFrom(puller);
      for (let k = 1; k <= 12; k++) disc(c, sling.x + (aim.x - sling.x) * (k / 12), sling.y + (aim.y - sling.y) * (k / 12) - Math.sin((k / 12) * Math.PI) * 60, 5, 5, 'rgba(255,255,255,.75)');
      c.strokeStyle = '#ffffff';
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(aim.x, aim.y, 40, 20, 0, 0, TAU);
      c.stroke();
    }
    if (box.hits.every(Boolean)) pads();
  } else if (stage === 3) {
    for (let i = 0; i < 26; i++) disc(c, (i * 137) % 800, (i * 71) % 330, 2, 2, `rgba(255,240,200,${0.3 + Math.sin(t * 1.5 + i) * 0.2})`);
    rect(c, -20, 760, 840, 160, 40, '#46686e');
    const roll = Math.max(0, 1 - (now - marks.roll) / 900);
    c.save();
    c.translate(462, 806);
    c.rotate(Math.sin(roll * 18) * 0.05 * roll);
    c.scale(-8.4, 8.4);
    drawBigCat(c, 'curled', t, Math.min(0.44, marks.noise / 230), false);
    c.restore();
    pads();
    // Seberapa nyenyak tidurnya
    const awake = Math.min(1, marks.noise / 100);
    rect(c, 230, 40, 340, 34, 17, 'rgba(20,12,28,.7)');
    rect(c, 236, 46, Math.max(22, 328 * awake), 22, 11, awake > 0.7 ? '#e8776a' : awake > 0.4 ? '#f0c465' : '#8fc48a');
    tag(c, awake > 0.7 ? 'Hampir bangun! Elus dulu' : awake > 0.4 ? 'Mulai terusik…' : 'Tidur nyenyak', 400, 100, awake > 0.7);
    if (awake < 0.4) {
      c.fillStyle = 'rgba(255,240,220,.75)';
      c.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.3 + i / 3) % 1;
        c.globalAlpha = Math.sin(p * Math.PI);
        c.font = `700 ${24 + p * 22}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
        c.fillText('z', 700 - p * 40, 470 - p * 170);
      }
      c.globalAlpha = 1;
    }
  } else {
    disc(c, 400, 590, 385, 285, '#7d4f58');
    disc(c, 400, 590, 360, 264, '#b9757a');
    disc(c, 400, 590, 300, 216, '#c98a86');
    if (stage < YARN_LAST) {
      const s = YARN.spots[box.order[box.caught]];
      glow(c, s.x, s.y, 110, '255,235,150', 0.7 + Math.sin(t * 4) * 0.2);
      c.strokeStyle = '#fff0b8';
      c.lineWidth = 6;
      c.setLineDash([18, 12]);
      c.lineDashOffset = -t * 30;
      c.beginPath();
      c.ellipse(s.x, s.y, 54, 34, 0, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      // Tenaga kucing
      box.order.forEach((_, i) => wool(320 + i * 40, 250, 14, i < box.caught ? '#f0c465' : 'rgba(255,255,255,.22)'));
      tag(c, tiredText(box), 400, 205, false);
    }
  }

  // Kucing yang mengejar bola
  const ball = ballOf(actors);
  const drawCat = () => {
    if (stage >= YARN_LAST) {
      c.save();
      c.translate(400, 600);
      c.scale(4, 4);
      drawBigCat(c, 'curled', t, 0, true);
      c.restore();
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.4 + i / 4) % 1;
        heart(c, 330 + i * 45 + Math.sin(p * 5 + i) * 14, 480 - p * 170, 12, `rgba(255,130,140,${1 - p})`);
      }
      return;
    }
    const dt = Math.min(0.05, (now - (marks.catNow ?? now)) / 1000);
    marks.catNow = now;
    const cat = marks.cat ??= { x: 400, y: 440, dir: 1 };
    const [dx, dy] = [ball.x - cat.x, ball.y - 26 - cat.y];
    const far = Math.hypot(dx, dy);
    const moving = far > 105;
    if (moving) {
      const k = Math.min(1, (250 * dt) / far);
      cat.x += dx * k;
      cat.y += dy * k;
    }
    if (Math.abs(dx) > 20) cat.dir = Math.sign(dx);
    const leap = (now - marks.pounce) / 800;
    const up = leap < 1 ? Math.sin(leap * Math.PI) * 90 : 0;
    disc(c, cat.x, cat.y + 2, 90, 22, 'rgba(50,20,30,.3)');
    c.save();
    c.translate(cat.x, cat.y - up);
    c.scale(cat.dir < 0 ? 2.7 : -2.7, 2.7);
    drawBigCat(c, moving || leap < 1 ? 'walking' : 'sitting', t, 1, true);
    c.restore();
    if (leap < 1) tag(c, 'Hap!', cat.x, cat.y - 200 - up, true);
  };

  // Benang di antara keduanya
  const yarn = () => {
    const hands = ['terang', 'gema'].map((r) => {
      const p = pose(r);
      return { x: p.x ?? actors[r].x, y: (p.y ?? actors[r].y) - 22 - p.lift };
    });
    const [a, b] = hands;
    if (stage >= YARN_LAST || (stage === 2 && box.rider)) return;
    const post = box.hook && YARN.posts[box.hook.post];
    for (const [width, color] of [[8, '#8f2f42'], [5, RED]]) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(a.x, a.y);
      if (post) {
        c.lineTo(post.x, post.y - 22);
        c.lineTo(b.x, b.y);
      } else {
        const slack = Math.max(0, Math.min(1, 1 - Math.hypot(a.x - b.x, a.y - b.y) / Math.min(400, YARN.lengths[stage] ?? 300)));
        c.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + (stage === 4 ? 30 : slack * 110), b.x, b.y);
      }
      c.stroke();
    }
    if (post) tag(c, 'Nyangkut!', post.x, post.y - 92, true);
  };

  const depth = ['terang', 'gema'].map((role) => ({ y: actors[role].y, draw: () => hero(role) }));
  if (stage === 0) YARN.posts.forEach((p, i) => depth.push({ y: p.y, draw: () => spool(p.x, p.y, 1.25, ['#7cc7c4', '#f4ad6a', '#c193d8', '#9fd08a', '#e58aa0'][i]) }));
  if (stage >= 4) depth.push({ y: stage >= YARN_LAST ? 560 : (marks.cat?.y ?? 440), draw: drawCat });
  if (stage === 4) depth.push({ y: ball.y + 1, draw: () => wool(ball.x, ball.y - 8 - Math.abs(Math.sin(t * 5)) * 6, 24, RED, t * 2) });
  depth.sort((a, b) => a.y - b.y).forEach((d) => d.draw());
  yarn();
}

const tiredText = ({ caught, order }) => ['Kucing: semangat!', 'Kucing: seru!', 'Kucing: masih kuat…', 'Kucing: mulai ngantuk…', 'Kucing: satu lagi… hoaam'][Math.min(caught, order.length - 1)];

export function heart(c, x, y, s, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s);
  c.bezierCurveTo(x - s * 1.8, y - s * 0.3, x - s * 0.8, y - s * 1.4, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.8, y - s * 1.4, x + s * 1.8, y - s * 0.3, x, y + s);
  c.fill();
}
