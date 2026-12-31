// Puzzle bersama di meja tengah: gambar, bentuk keping, dan meja yang bisa digeser-geser.
// Posisi yang benar dan siapa yang memegang keping ditentukan server.
import { PUZZLE } from './world.js';

const PIC_W = 1200;
const PIC_H = 900;

/* ---------- Gambar ---------- */

/** Acak yang selalu sama untuk benih yang sama, supaya semua orang melihat gambar & keping yang sama. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gradient(c, y0, y1, colors) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function shape(c, fill, draw) {
  c.fillStyle = fill;
  c.beginPath();
  draw();
  c.fill();
}
const circle = (c, x, y, r, fill) => shape(c, fill, () => c.arc(x, y, r, 0, Math.PI * 2));
const oval = (c, x, y, rx, ry, fill, turn = 0) => shape(c, fill, () => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2));
const poly = (c, fill, points) => shape(c, fill, () => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))));
function line(c, color, width, draw) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  draw();
  c.stroke();
}
function cloud(c, x, y, s, fill) {
  shape(c, fill, () => {
    for (const [dx, dy, r] of [[-60, 8, 26], [-28, -8, 36], [14, -16, 42], [52, 4, 30]]) {
      c.moveTo(x + (dx + r) * s, y + dy * s);
      c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    }
  });
}
function hill(c, fill, base, height, phase, waves) {
  shape(c, fill, () => {
    c.moveTo(0, PIC_H);
    for (let x = 0; x <= PIC_W; x += 20) c.lineTo(x, base - height * Math.sin(phase + (x / PIC_W) * waves * Math.PI));
    c.lineTo(PIC_W, PIC_H);
  });
}
function flower(c, x, y, r, petal, heart = '#ffd86b') {
  for (let i = 0; i < 6; i++) circle(c, x + Math.cos(i * 1.047) * r * 0.75, y + Math.sin(i * 1.047) * r * 0.75, r * 0.52, petal);
  circle(c, x, y, r * 0.45, heart);
}

function drawBeach(c, rnd) {
  c.fillStyle = gradient(c, 0, 520, ['#4a3a78', '#a3558d', '#f0806f', '#ffc06e']);
  c.fillRect(0, 0, PIC_W, 520);
  for (let i = 0; i < 45; i++) circle(c, rnd() * PIC_W, rnd() * 190, 1.5 + rnd() * 2, 'rgba(255,240,220,.75)');
  for (const [x, y, s] of [[190, 170, 1.3], [520, 110, 0.9], [930, 210, 1.5], [1120, 90, 0.8], [330, 330, 0.9]]) cloud(c, x, y, s, 'rgba(255,190,170,.6)');
  circle(c, 640, 430, 150, 'rgba(255,225,150,.35)');
  circle(c, 640, 430, 105, '#ffe9a8');
  poly(c, '#6b4a7c', [[0, 520], [0, 440], [90, 400], [180, 450], [290, 420], [400, 520]]);
  poly(c, '#7d5486', [[860, 520], [960, 440], [1050, 470], [1130, 410], [1200, 450], [1200, 520]]);
  c.fillStyle = gradient(c, 510, 720, ['#f08a72', '#a95a86', '#4d5a96']);
  c.fillRect(0, 510, PIC_W, 220);
  for (let i = 0; i < 90; i++) {
    const y = 520 + rnd() * 185;
    const x = i % 2 ? 640 + (rnd() - 0.5) * (120 + (y - 510)) : rnd() * PIC_W;
    line(c, i % 2 ? 'rgba(255,233,168,.75)' : 'rgba(255,205,190,.35)', 4, () => { c.moveTo(x - 22, y); c.quadraticCurveTo(x, y - 6, x + 22, y); });
  }
  poly(c, '#5b3650', [[225, 575], [375, 575], [345, 610], [255, 610]]);
  poly(c, '#fff0d8', [[295, 565], [295, 455], [375, 565]]);
  poly(c, '#e8655f', [[285, 565], [285, 475], [230, 565]]);
  shape(c, '#e9b98a', () => { c.moveTo(0, 740); c.bezierCurveTo(350, 660, 750, 760, 1200, 690); c.lineTo(1200, 900); c.lineTo(0, 900); });
  line(c, 'rgba(255,245,230,.9)', 9, () => { c.moveTo(0, 740); c.bezierCurveTo(350, 660, 750, 760, 1200, 690); });
  for (let i = 0; i < 130; i++) circle(c, rnd() * PIC_W, 765 + rnd() * 130, 2 + rnd() * 3, i % 2 ? '#d49d70' : '#f7d3a6');
  // Pohon kelapa
  line(c, '#5a3a3a', 24, () => { c.moveTo(1090, 860); c.quadraticCurveTo(1100, 560, 1010, 350); });
  for (const [dx, dy] of [[-170, 40], [-140, -50], [-50, -110], [70, -90], [150, -20], [140, 70], [-80, 110]]) {
    shape(c, dx % 20 ? '#3f6b57' : '#2f5a50', () => {
      c.moveTo(1010, 350);
      c.quadraticCurveTo(1010 + dx * 0.5, 350 + dy - 45, 1010 + dx, 350 + dy + 25);
      c.quadraticCurveTo(1010 + dx * 0.5, 350 + dy + 10, 1010, 362);
    });
  }
  for (const [x, y] of [[1000, 375], [1025, 372], [1012, 390]]) circle(c, x, y, 14, '#7a4a35');
  // Payung dan dua orang di tikar
  poly(c, '#5b8fa8', [[420, 830], [760, 830], [800, 875], [380, 875]]);
  for (let i = 0; i < 6; i++) poly(c, '#f3e2c4', [[440 + i * 58, 830], [462 + i * 58, 830], [452 + i * 64, 875], [425 + i * 64, 875]]);
  line(c, '#f7e7cf', 10, () => { c.moveTo(590, 850); c.lineTo(570, 610); });
  for (let i = 0; i < 6; i++) {
    shape(c, i % 2 ? '#fff0d8' : '#e8655f', () => {
      c.moveTo(568, 580);
      c.arc(568, 700, 165, Math.PI * (1.13 + i * 0.1233), Math.PI * (1.13 + (i + 1) * 0.1233));
    });
  }
  for (const [x, shirt, hair] of [[525, '#ffc877', '#3a2630'], [650, '#7fd0d4', '#5a3626']]) {
    oval(c, x, 815, 36, 45, shirt);
    circle(c, x, 750, 29, '#f2c39a');
    shape(c, hair, () => c.arc(x, 745, 31, Math.PI * 0.95, Math.PI * 2.05));
  }
  oval(c, 725, 838, 20, 12, '#c8553d');
  flower(c, 90, 850, 26, '#ff9c83');
  flower(c, 170, 820, 20, '#f7b7c8');
}

function drawBalloons(c, rnd) {
  c.fillStyle = gradient(c, 0, 620, ['#5aa7d8', '#a6d8ec', '#fdeccb']);
  c.fillRect(0, 0, PIC_W, PIC_H);
  circle(c, 1040, 130, 95, 'rgba(255,240,180,.5)');
  circle(c, 1040, 130, 62, '#fff1b0');
  for (const [x, y, s] of [[130, 120, 1.2], [470, 70, 0.8], [800, 220, 1.1], [330, 330, 1], [1090, 370, 1.2], [650, 420, 0.8]]) cloud(c, x, y, s, 'rgba(255,255,255,.85)');
  const balloon = (x, y, r, colors) => {
    line(c, '#6b4a3a', 3, () => { for (const s of [-1, 1]) { c.moveTo(x + s * r * 0.4, y + r * 0.95); c.lineTo(x + s * r * 0.17, y + r * 1.55); } });
    c.save();
    c.beginPath();
    c.moveTo(x - r * 0.22, y + r * 1.25);
    c.bezierCurveTo(x - r * 1.5, y + r * 0.2, x - r * 1.05, y - r, x, y - r);
    c.bezierCurveTo(x + r * 1.05, y - r, x + r * 1.5, y + r * 0.2, x + r * 0.22, y + r * 1.25);
    c.closePath();
    c.clip();
    c.fillStyle = colors[0];
    c.fillRect(x - r * 1.5, y - r, r * 3, r * 2.4);
    [[0.95, 1], [0.6, 0], [0.25, 1]].forEach(([w, i]) => oval(c, x, y + r * 0.1, r * w, r * 1.25, colors[i]));
    c.fillStyle = colors[2];
    c.fillRect(x - r * 1.5, y + r * 0.05, r * 3, r * 0.22);
    oval(c, x - r * 0.45, y - r * 0.4, r * 0.16, r * 0.3, 'rgba(255,255,255,.35)', 0.5);
    c.restore();
    c.fillStyle = '#8a5a3c';
    c.fillRect(x - r * 0.2, y + r * 1.5, r * 0.4, r * 0.28);
  };
  hill(c, '#8fc0a8', 620, 60, 0.4, 3);
  hill(c, '#6fae83', 690, 55, 2, 2.4);
  balloon(250, 230, 120, ['#e8655f', '#ffd27a', '#fff3df']);
  balloon(620, 210, 85, ['#5b74c4', '#a8c8ec', '#ffc877']);
  balloon(905, 380, 105, ['#9a6bb5', '#f2a9c0', '#fff3df']);
  balloon(490, 480, 62, ['#3f8f95', '#f6d978', '#e8655f']);
  balloon(1100, 230, 48, ['#e0a03b', '#fff3df', '#c8553d']);
  balloon(80, 470, 50, ['#d7819b', '#fff3df', '#9a6bb5']);
  hill(c, '#549a68', 770, 45, 4, 2);
  // Rumah kecil
  c.fillStyle = '#fbe6c8';
  c.fillRect(735, 655, 135, 95);
  poly(c, '#b8503f', [[715, 660], [802, 590], [890, 660]]);
  c.fillStyle = '#7a4a35';
  c.fillRect(788, 695, 34, 55);
  c.fillStyle = '#8fc7e8';
  c.fillRect(748, 680, 28, 28);
  c.fillRect(833, 680, 28, 28);
  for (const [x, y, r] of [[190, 700, 42], [250, 715, 34], [1010, 705, 45], [1085, 695, 36], [650, 735, 30]]) {
    line(c, '#6b4a3a', 10, () => { c.moveTo(x, y); c.lineTo(x, y + r + 26); });
    circle(c, x, y, r, '#3f7f58');
    circle(c, x - r * 0.3, y - r * 0.3, r * 0.5, '#5a9c6d');
  }
  hill(c, '#3f8557', 825, 25, 1, 3);
  const petals = ['#ffd27a', '#f2a9c0', '#fff3df', '#e8655f', '#c9a4e0'];
  for (let i = 0; i < 75; i++) flower(c, rnd() * PIC_W, 815 + rnd() * 80, 9 + rnd() * 9, petals[i % 5], i % 5 ? '#ffc83d' : '#c8553d');
}

function drawCats(c, rnd) {
  c.fillStyle = gradient(c, 0, 640, ['#1c2350', '#3b3a78', '#8a5a92']);
  c.fillRect(0, 0, PIC_W, PIC_H);
  for (let i = 0; i < 100; i++) circle(c, rnd() * PIC_W, rnd() * 400, 1.5 + rnd() * 2.5, i % 3 ? '#fff3df' : '#ffd98a');
  circle(c, 820, 200, 125, 'rgba(255,240,200,.18)');
  circle(c, 820, 200, 88, '#fff0c4');
  for (const [x, y, r] of [[790, 180, 16], [845, 225, 22], [855, 165, 11]]) circle(c, x, y, r, '#eed9a4');
  cloud(c, 420, 230, 1.1, 'rgba(180,160,210,.45)');
  cloud(c, 960, 300, 0.9, 'rgba(180,160,210,.45)');
  const lights = ['#ffd98a', '#ffb56b', '#8fd0e8', '#2a2850'];
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 90; x < 1110;) {
      const w = 70 + rnd() * 60;
      const top = 370 + layer * 85 + rnd() * 110;
      c.fillStyle = layer ? ['#2b2a55', '#33305f', '#25264d'][Math.floor(rnd() * 3)] : '#4a4580';
      c.fillRect(x, top, w, 700 - top);
      if (layer) {
        for (let y = top + 16; y < 660; y += 30) {
          for (let wx = x + 12; wx < x + w - 16; wx += 24) {
            c.fillStyle = lights[Math.floor(rnd() * 4)];
            c.fillRect(wx, y, 12, 16);
          }
        }
      }
      x += w + 3;
    }
  }
  // Kusen, lampu gantung, dan tirai
  c.fillStyle = '#7a4a3a';
  c.fillRect(586, 0, 28, 690);
  c.fillRect(0, 0, PIC_W, 34);
  line(c, '#3a2630', 4, () => { c.moveTo(90, 45); c.quadraticCurveTo(345, 150, 600, 50); c.quadraticCurveTo(855, 150, 1110, 45); });
  for (let i = 0; i < 15; i++) {
    const t = (i % 7.5) / 7.5;
    const x = 90 + (i / 15) * 1020 + 30;
    circle(c, x, 58 + Math.sin(t * Math.PI) * 45, 19, 'rgba(255,217,138,.3)');
    circle(c, x, 58 + Math.sin(t * Math.PI) * 45, 9, ['#ffd98a', '#ff9c83', '#7fd0d4'][i % 3]);
  }
  for (const side of [0, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = (n) => (side ? PIC_W - n : n);
      shape(c, i % 2 ? '#b85a5f' : '#cf7069', () => {
        c.moveTo(x(i * 38), 0);
        c.lineTo(x(i * 38 + 40), 0);
        c.quadraticCurveTo(x(i * 38 + 30), 400, x(i * 26 + 27), 700);
        c.lineTo(x(i * 26), 700);
      });
    }
  }
  // Ambang jendela
  c.fillStyle = '#a5694a';
  c.fillRect(0, 685, PIC_W, 60);
  c.fillStyle = '#c08058';
  c.fillRect(0, 685, PIC_W, 16);
  c.fillStyle = '#5a3a4a';
  c.fillRect(0, 745, PIC_W, 155);
  for (let x = 30; x < PIC_W; x += 60) for (let y = 775; y < 900; y += 50) flower(c, x + (y % 100 ? 0 : 30), y, 11, '#8a5a6a', '#cf9a7a');
  // Dua kucing bersandar, ekornya membentuk hati
  const cat = (x, fur, dark, dir) => {
    line(c, fur, 26, () => { c.moveTo(x - dir * 30, 680); c.bezierCurveTo(x - dir * 150, 720, x - dir * 190, 560, x - dir * 120, 545); });
    oval(c, x, 615, 78, 98, fur);
    for (const s of [-1, 1]) poly(c, fur, [[x + dir * 14 + s * 52, 500], [x + dir * 14 + s * 50, 420], [x + dir * 14 + s * 8, 465]]);
    oval(c, x + dir * 14, 505, 62, 55, fur);
    for (let i = 0; i < 3; i++) line(c, dark, 10, () => { c.moveTo(x - 34, 575 + i * 34); c.quadraticCurveTo(x, 588 + i * 34, x + 34, 575 + i * 34); });
    for (const s of [-1, 0, 1]) line(c, dark, 8, () => { c.moveTo(x + dir * 14 + s * 17, 458); c.lineTo(x + dir * 14 + s * 13, 482); });
    line(c, dir > 0 ? '#7fd0d4' : '#ff9c83', 13, () => { c.moveTo(x - 40, 548); c.quadraticCurveTo(x, 568, x + 40, 548); });
  };
  cat(520, '#e79a55', '#b56a35', 1);
  cat(668, '#efe6dc', '#a99c98', -1);
  // Pot tanaman dan cangkir
  for (const [dx, dy] of [[-70, -90], [-35, -135], [10, -150], [50, -115], [75, -65]]) oval(c, 250 + dx * 0.6, 610 + dy * 0.6, 18, 62, dx % 2 ? '#4f9a6a' : '#3c7d5a', dx / 90);
  poly(c, '#d97b52', [[195, 610], [305, 610], [288, 688], [212, 688]]);
  c.fillStyle = '#ea8f64';
  c.fillRect(188, 600, 124, 22);
  line(c, '#7fd0d4', 12, () => c.arc(975, 648, 22, -1.4, 1.4));
  c.fillStyle = '#7fd0d4';
  c.fillRect(885, 612, 88, 74);
  oval(c, 929, 613, 44, 11, '#5a3626');
  for (const dx of [-16, 14]) line(c, 'rgba(255,243,223,.6)', 6, () => { c.moveTo(929 + dx, 590); c.bezierCurveTo(910 + dx, 565, 950 + dx, 550, 929 + dx, 520); });
}

function drawWindmill(c, rnd) {
  c.fillStyle = gradient(c, 0, 520, ['#7a86c8', '#f2a9c0', '#ffe3b8']);
  c.fillRect(0, 0, PIC_W, 520);
  for (const [x, y, s] of [[180, 110, 1.4], [560, 90, 1], [420, 260, 0.9], [1080, 110, 1.2], [90, 330, 0.8], [1050, 330, 1]]) cloud(c, x, y, s, 'rgba(255,245,235,.75)');
  hill(c, '#8d8fc0', 480, 50, 0.6, 3);
  hill(c, '#7fae98', 520, 30, 2.4, 4);
  for (let i = 0; i < 14; i++) {
    const x = 30 + i * 88 + rnd() * 20;
    poly(c, i % 2 ? '#3f7f68' : '#4f9176', [[x - 26, 535], [x, 410 + rnd() * 50], [x + 26, 535]]);
  }
  // Baris bunga makin besar ke depan
  const rows = ['#e8655f', '#ffc83d', '#f2a9c0', '#9a6bb5', '#ff9c5a', '#fff3df', '#d7476b'];
  c.fillStyle = '#5a9a62';
  c.fillRect(0, 515, PIC_W, 385);
  rows.forEach((petal, r) => {
    const y = 535 + r * r * 5 + r * 24;
    const size = 8 + r * 3.6;
    c.fillStyle = r % 2 ? '#4b8a56' : '#5a9a62';
    c.fillRect(0, y, PIC_W, PIC_H - y);
    for (let k = 0; k < 2; k++) {
      for (let x = (k * size * 1.2) - 10; x < PIC_W + 20; x += size * 2.4) {
        const fx = x + (rnd() - 0.5) * size * 0.6;
        const fy = y + k * size * 1.1 + (rnd() - 0.5) * 6;
        line(c, '#2f6b45', Math.max(2, size * 0.14), () => { c.moveTo(fx, fy); c.lineTo(fx, fy + size * 1.7); });
        flower(c, fx, fy, size, petal, r === 1 ? '#c8553d' : '#ffe08a');
      }
    }
  });
  // Kincir angin
  poly(c, '#f6e3c5', [[735, 640], [765, 330], [875, 330], [905, 640]]);
  poly(c, '#dcbf9a', [[845, 640], [835, 330], [875, 330], [905, 640]]);
  shape(c, '#b8503f', () => { c.moveTo(750, 335); c.quadraticCurveTo(820, 215, 890, 335); });
  c.fillStyle = '#7a4a35';
  c.fillRect(797, 560, 46, 80);
  for (const [x, y] of [[806, 390], [806, 475]]) { c.fillStyle = '#5b74c4'; c.fillRect(x, y, 28, 36); }
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(820, 312);
    c.rotate(0.45 + (i * Math.PI) / 2);
    c.fillStyle = ['#fff3df', '#ffd27a', '#fff3df', '#ffb3a0'][i];
    c.fillRect(8, -215, 52, 175);
    line(c, '#7a4a35', 5, () => {
      for (let y = -215; y <= -40; y += 35) { c.moveTo(8, y); c.lineTo(60, y); }
      c.moveTo(34, -215); c.lineTo(34, -40);
    });
    line(c, '#5a3626', 11, () => { c.moveTo(0, 0); c.lineTo(0, -220); });
    c.restore();
  }
  circle(c, 820, 312, 17, '#5a3626');
  // Sepeda berdua
  for (const x of [255, 445]) {
    line(c, '#3a2630', 9, () => c.arc(x, 700, 62, 0, Math.PI * 2));
    line(c, 'rgba(255,243,223,.8)', 3, () => { for (let a = 0; a < 6; a++) { c.moveTo(x, 700); c.lineTo(x + Math.cos(a * 1.047) * 57, 700 + Math.sin(a * 1.047) * 57); } });
  }
  line(c, '#3f8f95', 12, () => { c.moveTo(255, 700); c.lineTo(310, 610); c.lineTo(420, 610); c.lineTo(350, 700); c.lineTo(255, 700); c.moveTo(350, 700); c.lineTo(302, 592); c.moveTo(445, 700); c.lineTo(412, 575); c.lineTo(450, 560); });
  oval(c, 300, 586, 32, 11, '#5a3626');
  poly(c, '#c98f5a', [[440, 575], [525, 575], [512, 630], [453, 630]]);
  for (const [x, y, p] of [[455, 565, '#f2a9c0'], [482, 552, '#ffc83d'], [510, 566, '#e8655f']]) flower(c, x, y, 17, p, '#fff3df');
}

const DRAWERS = [drawBeach, drawBalloons, drawCats, drawWindmill];
const pictures = [];
const photos = new Map(); // id unggahan -> Image
export const photoUrl = (id) => `/photos/${id}`;
function photoOf(id) {
  if (!photos.has(id)) {
    const image = new Image();
    image.onerror = () => setTimeout(() => photos.delete(id), 3000); // dicoba lagi
    image.src = photoUrl(id);
    photos.set(id, image);
  }
  const image = photos.get(id);
  return image.complete && image.naturalWidth ? image : null;
}
/** `i` = nomor gambar bawaan, atau id unggahan. null = unggahannya belum selesai dimuat. */
export function pictureOf(i) {
  if (typeof i === 'string') return photoOf(i);
  if (!pictures[i]) {
    const canvas = document.createElement('canvas');
    canvas.width = PIC_W;
    canvas.height = PIC_H;
    DRAWERS[i](canvas.getContext('2d'), seeded(i + 11));
    pictures[i] = canvas;
  }
  return pictures[i];
}

/* ---------- Memotong gambar sebelum diunggah ---------- */

/** Geser dan perbesar gambar di dalam bingkai 4:3; `toBlob` menghasilkan JPEG baru, tanpa data lokasi dari kamera. */
export function createCropper(canvas, zoom) {
  canvas.width = PIC_W;
  canvas.height = PIC_H;
  const c = canvas.getContext('2d');
  let image = null;
  let center = { x: 0, y: 0 }; // titik gambar asli yang ada di tengah bingkai
  let grab = null;
  const scaleNow = () => Math.max(PIC_W / image.naturalWidth, PIC_H / image.naturalHeight) * Number(zoom.value);
  function draw() {
    if (!image) return;
    const s = scaleNow();
    const inside = (v, size, view) => Math.max(view / 2 / s, Math.min(size - view / 2 / s, v));
    center = { x: inside(center.x, image.naturalWidth, PIC_W), y: inside(center.y, image.naturalHeight, PIC_H) };
    c.fillStyle = '#fff'; // untuk gambar tembus pandang
    c.fillRect(0, 0, PIC_W, PIC_H);
    c.drawImage(image, PIC_W / 2 - center.x * s, PIC_H / 2 - center.y * s, image.naturalWidth * s, image.naturalHeight * s);
  }
  zoom.addEventListener('input', draw);
  canvas.addEventListener('pointerdown', (e) => {
    if (!image || grab || e.button) return;
    canvas.setPointerCapture(e.pointerId);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!image || grab?.id !== e.pointerId) return;
    const k = PIC_W / canvas.getBoundingClientRect().width / scaleNow();
    center = { x: center.x - (e.clientX - grab.x) * k, y: center.y - (e.clientY - grab.y) * k };
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
    draw();
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { grab = null; });
  return {
    async open(file) {
      const url = URL.createObjectURL(file);
      try {
        const next = new Image();
        next.src = url;
        await next.decode();
        image = next;
      } finally {
        URL.revokeObjectURL(url);
      }
      zoom.value = 1;
      center = { x: image.naturalWidth / 2, y: image.naturalHeight / 2 };
      draw();
    },
    close() { image = grab = null; },
    async toBlob() {
      for (const quality of [0.88, 0.78, 0.65, 0.5, 0.35, 0.2]) {
        const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', quality); });
        if (blob && blob.size <= PUZZLE.photoBytes) return blob;
      }
      return null;
    },
  };
}

/* ---------- Bentuk keping ---------- */

/** Satu sisi dari A ke B; `tab` 1 = tonjolan keluar, -1 = lekukan, 0 = rata. Bentuknya simetris, jadi selalu pas. */
function addEdge(path, [ax, ay], [bx, by], tab, depth) {
  if (!tab) return path.lineTo(bx, by);
  const length = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  const at = (t, s) => [ax + ux * t * length + uy * s * tab * depth, ay + uy * t * length - ux * s * tab * depth];
  path.bezierCurveTo(...at(0.2, 0), ...at(0.45, -0.07), ...at(0.4, 0.07));
  path.bezierCurveTo(...at(0.32, 0.27), ...at(0.68, 0.27), ...at(0.6, 0.07));
  path.bezierCurveTo(...at(0.55, -0.07), ...at(0.8, 0), bx, by);
}

/** Bentuk semua keping, dengan titik tengah keping di 0,0. */
function cutPieces({ size, seed }) {
  const [cols, rows] = PUZZLE.sizes[size];
  const w = PUZZLE.pw / cols;
  const h = PUZZLE.ph / rows;
  const rnd = seeded(seed);
  const flips = () => Array.from({ length: cols * rows }, () => (rnd() < 0.5 ? 1 : -1));
  const across = flips(); // sisi kanan keping i
  const down = flips(); // sisi bawah keping i
  return across.map((_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const [l, t, r, b] = [-w / 2, -h / 2, w / 2, h / 2];
    const depth = Math.min(w, h);
    const path = new Path2D();
    path.moveTo(l, t);
    addEdge(path, [l, t], [r, t], row ? -down[i - cols] : 0, depth);
    addEdge(path, [r, t], [r, b], col < cols - 1 ? across[i] : 0, depth);
    addEdge(path, [r, b], [l, b], row < rows - 1 ? down[i] : 0, depth);
    addEdge(path, [l, b], [l, t], col ? -across[i - 1] : 0, depth);
    path.closePath();
    return { path, w, h, homeX: PUZZLE.x + (col + 0.5) * w, homeY: PUZZLE.y + (row + 0.5) * h };
  });
}

/* ---------- Meja ---------- */

const SEND_EVERY = 50; // ms

/**
 * @param emit(event, data, ack)  kirim ke server; ack(ok)
 * @param selfId()                id pemain sendiri
 * @param colorOf(id)             warna baju pemegang keping
 */
export function createPuzzle({ canvas, emit, selfId, colorOf }) {
  const ctx = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let puzzle = null;
  let cuts = [];
  let sprites = []; // keping yang sudah digambar, sesuai ukuran layar
  let spriteScale = 0;
  let held = null; // { i, dx, dy, pointer, sentAt, moved } keping yang sedang kita pegang
  let peek = false;
  let hearts = [];
  let frame = 0;
  let last = 0;

  const isDone = () => Boolean(puzzle) && puzzle.pieces.every((p) => p.placed);

  function load(next) {
    puzzle = next && { ...next, pieces: next.pieces.map((p) => ({ ...p, sx: p.x, sy: p.y })) };
    cuts = puzzle ? cutPieces(puzzle) : [];
    spriteScale = 0;
    held = null;
    hearts = [];
    peek = false;
  }

  /** Satu keping berubah di server. `sx,sy` = posisi di layar, menyusul halus. */
  function update({ i, ...piece }) {
    const p = puzzle?.pieces[i];
    if (!p) return;
    const mine = held?.i === i;
    // Sedang kita pegang: posisi jari yang berlaku, termasuk saat kabar dari pegangan sebelumnya baru sampai
    if (mine && !piece.placed && (!piece.by || piece.by === selfId())) return;
    if (mine) held = null;
    Object.assign(p, piece);
  }

  function celebrate() {
    if (calm.matches) return;
    const colors = ['#ff9c83', '#f2a9c0', '#ffc877', '#7fd0d4', '#c9a4e0'];
    hearts = Array.from({ length: 36 }, (_, n) => ({
      x: PUZZLE.x + Math.random() * PUZZLE.pw, y: PUZZLE.y + PUZZLE.ph + Math.random() * 260,
      size: 10 + Math.random() * 16, speed: 130 + Math.random() * 150, sway: Math.random() * 6, color: colors[n % 5],
    }));
  }

  function makeSprites(scale) {
    spriteScale = scale;
    const picture = pictureOf(puzzle.picture);
    sprites = cuts.map(({ path, w, h, homeX, homeY }) => {
      const pad = Math.min(w, h) * 0.26;
      const sprite = document.createElement('canvas');
      sprite.width = Math.ceil((w + pad * 2) * scale);
      sprite.height = Math.ceil((h + pad * 2) * scale);
      const c = sprite.getContext('2d');
      c.scale(scale, scale);
      c.translate(w / 2 + pad, h / 2 + pad);
      c.save();
      c.clip(path);
      c.drawImage(picture, PUZZLE.x - homeX, PUZZLE.y - homeY, PUZZLE.pw, PUZZLE.ph);
      c.restore();
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(30,16,28,.55)';
      c.stroke(path);
      return { sprite, w: w + pad * 2, h: h + pad * 2 };
    });
  }

  const order = () => puzzle.pieces.map((_, i) => i)
    .sort((a, b) => puzzle.pieces[b].placed - puzzle.pieces[a].placed || puzzle.pieces[a].z - puzzle.pieces[b].z);

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sendHeld(now);
    const width = canvas.clientWidth;
    if (!puzzle || !width) return;
    const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / PUZZLE.w;
    const [pw, ph] = [Math.round(PUZZLE.w * scale), Math.round(PUZZLE.h * scale)];
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (!pictureOf(puzzle.picture)) return ctx.clearRect(0, 0, pw, ph);
    if (spriteScale !== scale) makeSprites(scale);

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, PUZZLE.w, PUZZLE.h);
    const done = isDone();
    ctx.fillStyle = 'rgba(12,7,17,.45)';
    ctx.fillRect(PUZZLE.x, PUZZLE.y, PUZZLE.pw, PUZZLE.ph);
    ctx.globalAlpha = done ? 1 : peek ? 0.75 : 0.13;
    ctx.drawImage(pictureOf(puzzle.picture), PUZZLE.x, PUZZLE.y, PUZZLE.pw, PUZZLE.ph);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = done ? '#ffc877' : 'rgba(255,226,190,.4)';
    ctx.lineWidth = done ? 6 : 3;
    ctx.strokeRect(PUZZLE.x - 2, PUZZLE.y - 2, PUZZLE.pw + 4, PUZZLE.ph + 4);

    const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 18);
    for (const i of order()) {
      const p = puzzle.pieces[i];
      p.sx += (p.x - p.sx) * ease;
      p.sy += (p.y - p.sy) * ease;
      if (held?.i === i) [p.sx, p.sy] = [p.x, p.y];
      if (done && Math.hypot(p.sx - p.x, p.sy - p.y) < 1) continue; // gambarnya sudah utuh
      const { sprite, w, h } = sprites[i];
      ctx.save();
      ctx.translate(p.sx, p.sy);
      if (p.by) ctx.scale(1.06, 1.06);
      if (!p.placed) {
        ctx.shadowColor = 'rgba(0,0,0,.5)';
        ctx.shadowBlur = (p.by ? 12 : 4) * scale;
        ctx.shadowOffsetY = (p.by ? 7 : 2) * scale;
      }
      ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
      if (p.by) {
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 4;
        ctx.strokeStyle = p.by === selfId() ? '#fff3e2' : colorOf(p.by);
        ctx.stroke(cuts[i].path);
      }
      ctx.restore();
    }

    hearts = hearts.filter((s) => s.y > -40);
    for (const s of hearts) {
      s.y -= s.speed * dt;
      const x = s.x + Math.sin(s.y / 45 + s.sway) * 14;
      const r = s.size;
      shape(ctx, s.color, () => {
        ctx.moveTo(x, s.y + r);
        ctx.bezierCurveTo(x - r * 1.9, s.y - r * 0.3, x - r * 0.8, s.y - r * 1.5, x, s.y - r * 0.45);
        ctx.bezierCurveTo(x + r * 0.8, s.y - r * 1.5, x + r * 1.9, s.y - r * 0.3, x, s.y + r);
      });
    }
  }

  function start() {
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function pointAt(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PUZZLE.w, y: ((e.clientY - r.top) / r.height) * PUZZLE.h };
  }

  function pieceAt({ x, y }, touch) {
    const free = order().reverse().filter((i) => !puzzle.pieces[i].placed && !puzzle.pieces[i].by);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hit = free.find((i) => ctx.isPointInPath(cuts[i].path, x - puzzle.pieces[i].sx, y - puzzle.pieces[i].sy));
    ctx.restore();
    if (hit !== undefined || !touch) return hit;
    // Jari sering sedikit meleset dari keping kecil
    const away = (i) => Math.hypot(x - puzzle.pieces[i].sx, y - puzzle.pieces[i].sy);
    const near = free.sort((a, b) => away(a) - away(b))[0];
    return near !== undefined && away(near) < 60 ? near : undefined;
  }

  function moveHeld(e) {
    const at = pointAt(e);
    const p = puzzle.pieces[held.i];
    p.x = Math.round(Math.max(20, Math.min(PUZZLE.w - 20, at.x + held.dx)));
    p.y = Math.round(Math.max(20, Math.min(PUZZLE.h - 20, at.y + held.dy)));
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!puzzle || held || e.button || !pictureOf(puzzle.picture)) return;
    const at = pointAt(e);
    const i = pieceAt(at, e.pointerType !== 'mouse');
    if (i === undefined) return;
    const p = puzzle.pieces[i];
    const before = puzzle;
    if (!emit('puzzle_grab', { i }, (ok) => {
      if (ok || puzzle !== before) return;
      if (held?.i === i) held = null; // keduluan
      if (p.by === selfId()) p.by = null;
    })) return;
    canvas.setPointerCapture(e.pointerId);
    held = { i, dx: p.sx - at.x, dy: p.sy - at.y, pointer: e.pointerId, sentAt: 0, moved: false };
    p.by = selfId();
    p.z = Math.max(...puzzle.pieces.map((q) => q.z)) + 1;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (held?.pointer !== e.pointerId) return;
    moveHeld(e);
    held.moved = true; // dikirim dari draw(), supaya posisi terakhir tetap terkirim saat jari berhenti
  });
  function sendHeld(now) {
    if (!held?.moved || now - held.sentAt < SEND_EVERY) return;
    held.sentAt = now;
    held.moved = false;
    const { x, y } = puzzle.pieces[held.i];
    emit('puzzle_move', { i: held.i, x, y });
  }
  function drop() {
    if (!held) return;
    const { i } = held;
    const p = puzzle.pieces[i];
    held = null;
    p.by = null;
    emit('puzzle_drop', { i, x: p.x, y: p.y });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => {
      if (held?.pointer !== e.pointerId) return;
      if (type === 'pointerup') moveHeld(e);
      drop();
    });
  }

  return {
    load, update, start, celebrate, drop, isDone,
    stop: () => cancelAnimationFrame(frame),
    togglePeek: () => (peek = !peek),
    get active() { return Boolean(puzzle); },
    get placed() { return puzzle?.pieces.filter((p) => p.placed).length ?? 0; },
    get total() { return puzzle?.pieces.length ?? 0; },
  };
}
