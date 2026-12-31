// Ruang meeting: meja panjang, TV untuk layar yang dibagikan, dan papan catatan. Murni Canvas 2D, seperti scene.js.
import { SKIES, box, drawAvatar, drawCity, drawLabels, drawPlant, glow, oval, rng, wrap } from './scene.js';

const FONT = 'ui-rounded, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const AVATAR = 1.22;
const CITY = { x: 370, y: 40, w: 660, h: 200 }; // sama dengan WINDOW di scene.js, tempat drawCity menggambar

/*
 * Tiga tata letak: layar lebar, HP direbahkan (lebih renggang supaya namanya terbaca), dan HP tegak. `view` = bagian yang harus selalu terlihat, `tv` = area gambarnya.
 * Kursi diisi berurutan menurut `meetingSeat` dari server, jadi jumlahnya harus >= MAX_PLAYERS.
 * row: 'far' menghadap kita, 'side' di ujung meja, 'near' membelakangi kita.
 */
const WIDE = {
  view: { x: 40, y: 44, w: 1320, h: 680 },
  tv: { x: 455, y: 56, w: 490, h: 276 },
  wall: 352,
  rug: { x: 190, y: 424, w: 1020, h: 316 },
  table: { x: 318, y: 478, w: 764, h: 130 },
  window: { x: 84, y: 82, w: 280, h: 176 },
  board: { x: 1036, y: 76, w: 280, h: 190 },
  plants: [[120, 414], [1280, 414]],
  gap: 160,
  seats: [
    { row: 'far', x: 618, y: 504 }, { row: 'far', x: 782, y: 504 }, { row: 'far', x: 455, y: 504 }, { row: 'far', x: 945, y: 504 },
    { row: 'side', x: 262, y: 586, dir: 'right' }, { row: 'side', x: 1138, y: 586, dir: 'left' },
    { row: 'near', x: 620, y: 690 }, { row: 'near', x: 780, y: 690 }, { row: 'near', x: 460, y: 690 }, { row: 'near', x: 940, y: 690 },
  ],
};
const LOW = {
  ...WIDE,
  view: { x: -200, y: 44, w: 1800, h: 680 },
  rug: { x: -100, y: 424, w: 1600, h: 316 },
  table: { x: 130, y: 478, w: 1140, h: 130 },
  window: { x: -60, y: 82, w: 400, h: 176 },
  board: { x: 1066, y: 76, w: 400, h: 190 },
  plants: [[-140, 414], [1540, 414]],
  gap: 260,
  seats: [
    { row: 'far', x: 570, y: 504 }, { row: 'far', x: 830, y: 504 }, { row: 'far', x: 310, y: 504 }, { row: 'far', x: 1090, y: 504 },
    { row: 'side', x: 60, y: 586, dir: 'right' }, { row: 'side', x: 1340, y: 586, dir: 'left' },
    { row: 'near', x: 570, y: 690 }, { row: 'near', x: 830, y: 690 }, { row: 'near', x: 310, y: 690 }, { row: 'near', x: 1090, y: 690 },
  ],
};
const TALL = {
  view: { x: 10, y: 0, w: 680, h: 960 },
  tv: { x: 32, y: 16, w: 636, h: 358 },
  wall: 410,
  rug: { x: 14, y: 520, w: 672, h: 420 },
  table: { x: 150, y: 590, w: 400, h: 240 },
  window: null,
  board: null,
  plants: [],
  gap: 180,
  seats: [
    { row: 'far', x: 350, y: 616 }, { row: 'far', x: 190, y: 616 }, { row: 'far', x: 510, y: 616 },
    { row: 'side', x: 82, y: 690, dir: 'right' }, { row: 'side', x: 618, y: 690, dir: 'left' },
    { row: 'side', x: 82, y: 836, dir: 'right' }, { row: 'side', x: 618, y: 836, dir: 'left' },
    { row: 'near', x: 350, y: 912 }, { row: 'near', x: 190, y: 912 }, { row: 'near', x: 510, y: 912 },
  ],
};

/** Dinding, lantai, karpet, dan perabot yang diam; mengisi seluruh area `x0,y0` sampai `x1,y1`. */
function drawStatic(c, room, x0, y0, x1, y1) {
  const { wall, rug, tv, window: win, board } = room;
  const width = x1 - x0;
  const g = c.createLinearGradient(0, 0, 0, wall);
  g.addColorStop(0, '#3f3a58');
  g.addColorStop(1, '#66506a');
  c.fillStyle = g;
  c.fillRect(x0, y0, width, wall - y0);
  c.fillStyle = 'rgba(255,235,220,.035)';
  for (let x = Math.floor(x0 / 56) * 56; x < x1; x += 56) c.fillRect(x, y0, 28, wall - y0);

  c.fillStyle = '#4b3028';
  c.fillRect(x0, wall, width, Math.max(0, y1 - wall));
  const rand = rng(9);
  const tones = ['#613f32', '#583a2f', '#66443a', '#533529'];
  for (let y = wall, row = 0; y < y1; row++) {
    const h = 26 + row * 2.2;
    for (let x = x0 - rand() * 200; x < x1;) {
      const len = 150 + rand() * 170;
      c.fillStyle = tones[Math.floor(rand() * tones.length)];
      c.fillRect(x, y, len - 2, h - 2);
      x += len;
    }
    y += h;
  }
  c.fillStyle = '#3f2a2b';
  c.fillRect(x0, wall - 14, width, 16);
  c.fillStyle = 'rgba(0,0,0,.22)';
  c.fillRect(x0, wall + 2, width, 9);

  box(c, rug.x, rug.y + 8, rug.w, rug.h, 60, 'rgba(20,8,14,.3)');
  box(c, rug.x, rug.y, rug.w, rug.h, 60, '#3f5a66');
  box(c, rug.x + 14, rug.y + 12, rug.w - 28, rug.h - 24, 50, '#c9b48a');
  box(c, rug.x + 21, rug.y + 18, rug.w - 42, rug.h - 36, 45, '#4a6874');

  if (win) {
    box(c, win.x - 14, win.y - 14, win.w + 28, win.h + 28, 6, '#54342a');
    box(c, win.x - 22, win.y + win.h + 8, win.w + 44, 14, 4, '#7a4e38');
  }
  if (board) {
    box(c, board.x - 9, board.y - 5, board.w + 18, board.h + 18, 6, 'rgba(0,0,0,.25)');
    box(c, board.x - 9, board.y - 9, board.w + 18, board.h + 18, 6, '#6d4630');
    box(c, board.x, board.y, board.w, board.h, 3, '#f4f1ea');
    box(c, board.x + board.w / 2 - 60, board.y + board.h + 8, 120, 8, 3, '#8a6248');
  }
  glow(c, tv.x + tv.w / 2, tv.y + tv.h / 2, tv.w * 0.8, '150,190,255', 0.2);
}

function drawRainyWindow(c, { x, y, w, h }, sky, city, drops, dt) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const crop = Math.min(CITY.w, (w / h) * CITY.h) * 2; // gambar kotanya dua kali ukuran dunia
  const paste = (name) => c.drawImage(city(name), 0, 0, crop, CITY.h * 2, x, y, w, h);
  paste(sky.from);
  if (sky.mix > 0 && sky.to !== sky.from) {
    c.globalAlpha = sky.mix;
    paste(sky.to);
    c.globalAlpha = 1;
  }
  c.strokeStyle = sky.daylight > 0.7 ? 'rgba(240,247,255,.6)' : 'rgba(190,210,255,.36)';
  c.lineWidth = 1.3;
  c.beginPath();
  drops.slice(0, Math.round(drops.length * sky.rain)).forEach((d) => {
    d.y = (d.y + d.v * dt) % 1;
    const px = x + d.x * w;
    const py = y + d.y * (h + 30) - 20;
    c.moveTo(px, py);
    c.lineTo(px - 3, py + 14);
  });
  c.stroke();
  c.fillStyle = '#54342a';
  c.fillRect(x + w / 2 - 4, y, 8, h);
  c.restore();
}

/** Enam catatan terbaru dari papan yang sama dengan di ruang Utama. */
function drawBoard(c, { x, y, w }, notes) {
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#3f7fae';
  c.font = `700 17px ${FONT}`;
  c.fillText('Catatan', x + 14, y + 26);
  c.font = `600 11.5px ${FONT}`;
  if (!notes.length) {
    c.fillStyle = '#7c6d78';
    c.fillText('Belum ada. Klik untuk menempel.', x + 14, y + 52);
    return;
  }
  const cw = (w - 28 - 16) / 3;
  notes.slice(-6).forEach((n, i) => {
    c.save();
    c.translate(x + 14 + (i % 3) * (cw + 8) + cw / 2, y + 38 + Math.floor(i / 3) * 74 + 33);
    c.rotate((((n.id * 37) % 11) - 5) * 0.008);
    box(c, -cw / 2, -33, cw, 66, 2, n.color);
    c.fillStyle = '#3a2630';
    wrap(c, n.text, cw - 14, 4).forEach((line, r) => c.fillText(line, -cw / 2 + 7, -17 + r * 14));
    c.restore();
  });
}

/** TV; gambar yang dibagikan adalah elemen <video> di atas kanvas, tepat menutupi `tv`. */
function drawTv(c, { x, y, w, h }, on) {
  box(c, x - 10, y - 10, w + 20, h + 20, 12, '#1d1726');
  box(c, x, y, w, h, 4, on ? '#120c17' : '#2a2138');
  if (on) return;
  const mid = x + w / 2;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffe3ae';
  c.font = `700 ${h * 0.24}px ${FONT}`;
  const now = new Date();
  c.fillText(`${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`, mid, y + h * 0.42);
  c.fillStyle = '#b9a9c4';
  c.font = `500 ${h * 0.062}px ${FONT}`;
  c.fillText('Belum ada yang berbagi layar', mid, y + h * 0.66);
}

function drawTable(c, { x, y, w, h }) {
  box(c, x + 4, y + 34, w - 8, h + 10, 54, 'rgba(0,0,0,.32)');
  for (const px of [x + w * 0.15, x + w * 0.85 - 30]) box(c, px, y + h - 10, 30, 54, 5, '#4a2d24');
  box(c, x, y + 14, w, h + 2, 56, '#5a3626');
  box(c, x, y, w, h, 56, '#9a6542');
  box(c, x + 12, y + 7, w - 24, h - 16, 48, '#a87049');
  const mid = x + w / 2;
  const mug = (mx, my, color) => {
    oval(c, mx, my + 7, 14, 5, '#d9cbb4');
    box(c, mx - 8, my - 7, 16, 13, 4, color);
    oval(c, mx, my - 7, 8, 3, '#3b2119');
  };
  mug(x + w * 0.27, y + 38, '#c8553d');
  mug(x + w * 0.73, y + 38, '#3f8f95');
  mug(x + w * 0.11, y + h * 0.55, '#e0a03b');
  mug(x + w * 0.89, y + h * 0.55, '#9a6bb5');
  // Vas bunga
  box(c, mid - 20, y + 38, 40, 24, 6, '#8a4a3a');
  oval(c, mid, y + 38, 20, 7, '#6b3529');
  [[-9, 22], [8, 18], [0, 28]].forEach(([dx, dy], i) => oval(c, mid + dx, y + dy, 9, 9, ['#e58aa0', '#f6d978', '#fff3df'][i]));
}

/** Kursi yang digambar sebelum (`behind`) atau sesudah orangnya. */
function drawChair(c, { row, x, y, dir }, behind) {
  if (row === 'far') {
    if (!behind) return;
    box(c, x - 33, y - 102, 66, 60, 14, '#4f3024');
    box(c, x - 28, y - 97, 56, 50, 11, '#4f7f7c');
  } else if (row === 'side') {
    if (!behind) return;
    const s = dir === 'right' ? -1 : 1; // sandaran di sisi luar
    oval(c, x, y + 14, 40, 11, 'rgba(0,0,0,.28)');
    c.fillStyle = '#4a2d24';
    c.fillRect(x - 24, y - 22, 6, 34);
    c.fillRect(x + 18, y - 22, 6, 34);
    box(c, x + s * 30 - 7, y - 112, 14, 100, 6, '#6b4230');
    oval(c, x, y - 20, 36, 14, '#6b4230');
    oval(c, x, y - 25, 32, 12, '#4f7f7c');
  } else if (behind) {
    oval(c, x, y + 24, 30, 8, 'rgba(0,0,0,.3)');
    c.fillStyle = '#39303a';
    c.fillRect(x - 3, y + 2, 6, 20);
  } else {
    box(c, x - 33, y - 66, 66, 72, 14, '#4f3024');
    box(c, x - 28, y - 61, 56, 61, 11, '#4f7f7c');
  }
}

/** Potong nama yang lebih lebar dari jarak antar kursi. */
function fitName(c, name, max) {
  c.font = `700 14px ${FONT}`;
  if (c.measureText(name).width <= max) return name;
  const chars = Array.from(name);
  while (chars.length > 1 && c.measureText(`${chars.join('')}…`).width > max) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

const ease = (dt, speed) => 1 - Math.exp(-speed * dt);

export function createMeetingScene(canvas) {
  const c = canvas.getContext('2d', { alpha: false });
  const base = document.createElement('canvas');
  const size = { w: 0, h: 0, full: 0, dpr: 1, top: 0, bottom: 0 };
  const drops = Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8 }));
  const cities = {};
  const joined = new Map(); // id -> kapan ia muncul di kursinya
  let room = WIDE;
  let rest = null; // kamera saat menampilkan seluruh ruangan: { scale, x, y } = letak dunia (0,0) di layar
  let baseAt = null;
  let cam = null;
  let dim = 1;

  function city(name) {
    if (!cities[name]) {
      const img = document.createElement('canvas');
      img.width = CITY.w * 2;
      img.height = CITY.h * 2;
      const ic = img.getContext('2d');
      ic.scale(2, 2);
      ic.translate(-CITY.x, -CITY.y);
      drawCity(ic, SKIES[name]);
      cities[name] = img;
    }
    return cities[name];
  }

  /** Kamera yang memuat kotak `r` di antara tombol atas dan bawah. */
  function fit(r, height) {
    const h = Math.max(60, height - size.top - size.bottom);
    const scale = Math.min(size.w / r.w, h / r.h);
    return { scale, x: size.w / 2 - (r.x + r.w / 2) * scale, y: size.top + h / 2 - (r.y + r.h / 2) * scale };
  }

  /** `top` dan `bottom` = tinggi tombol yang menutupi tepi layar (px). */
  function resize(w, h, top, bottom) {
    // Keyboard HP menyusutkan layar; skala ruangannya dipertahankan
    const keep = matchMedia('(pointer: coarse)').matches && w === size.w;
    const full = keep ? Math.max(size.full, h) : h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === size.w && h === size.h && full === size.full && dpr === size.dpr && top === size.top && bottom === size.bottom) return;
    Object.assign(size, { w, h, full, dpr, top, bottom });
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    room = w < 700 && full > w ? TALL : full < 520 && w > full * 1.7 ? LOW : WIDE;
    rest = fit(room.view, full);
    base.width = canvas.width;
    base.height = Math.round(full * dpr);
    const bc = base.getContext('2d');
    bc.setTransform(rest.scale * dpr, 0, 0, rest.scale * dpr, rest.x * dpr, rest.y * dpr);
    baseAt = { x: -rest.x / rest.scale, y: -rest.y / rest.scale, w: w / rest.scale, h: full / rest.scale };
    drawStatic(bc, room, baseAt.x, baseAt.y, baseAt.x + baseAt.w, baseAt.y + baseAt.h);
    cam = null; // langsung di tempat yang baru, tanpa animasi
  }

  function goal(big) {
    if (big) return fit({ x: room.tv.x - 10, y: room.tv.y - 10, w: room.tv.w + 20, h: room.tv.h + 20 }, size.h);
    if (size.h === size.full) return rest;
    // Keyboard terbuka: orang-orangnya yang ditampilkan, bukan bagian atas TV
    const middle = size.top + Math.max(60, size.h - size.top - size.bottom) / 2;
    const y = middle - (room.seats[0].y - 40) * rest.scale;
    return { ...rest, y: Math.min(rest.y, Math.max(y, size.h - size.full + rest.y)) };
  }

  /** Letak kotak dunia di layar (px). */
  const onScreen = (r) => r && { left: cam.x + r.x * cam.scale, top: cam.y + r.y * cam.scale, width: r.w * cam.scale, height: r.h * cam.scale };

  /** Satu frame. `s` = { people, selfId, notes, sky, dimTarget, sharing, big } */
  function render(s, dt, now) {
    if (!rest) return;
    const t = now / 1000;
    const to = goal(s.big);
    if (!cam) cam = { ...to };
    for (const key of ['scale', 'x', 'y']) {
      cam[key] += (to[key] - cam[key]) * ease(dt, 9);
      if (Math.abs(to[key] - cam[key]) < (key === 'scale' ? 0.001 : 0.3)) cam[key] = to[key];
    }
    dim += (s.dimTarget - dim) * ease(dt, 3.5);

    const k = cam.scale * size.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#2c1f2a';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.setTransform(k, 0, 0, k, cam.x * size.dpr, cam.y * size.dpr);
    c.drawImage(base, baseAt.x, baseAt.y, baseAt.w, baseAt.h);
    if (room.window) drawRainyWindow(c, room.window, s.sky, city, drops, dt);
    if (room.board) drawBoard(c, room.board, s.notes);
    room.plants.forEach(([x, y], i) => drawPlant(c, x, y, 1, t, i * 2));

    const seated = new Map(); // kursi -> orangnya
    for (const p of s.people) {
      const seat = room.seats[p.meetingSeat];
      if (seat) seated.set(seat, p);
      if (!joined.has(p.id)) joined.set(p.id, now);
    }
    for (const id of joined.keys()) if (!s.people.some((p) => p.id === id)) joined.delete(id);

    const drawRow = (row) => {
      for (const seat of room.seats) {
        if (seat.row !== row) continue;
        drawChair(c, seat, true);
        const p = seated.get(seat);
        if (p) {
          const pop = AVATAR * (1 - Math.exp(-(now - joined.get(p.id)) / 90));
          c.save();
          c.translate(seat.x, seat.y);
          c.scale(pop, pop);
          drawAvatar(c, {
            ...p, channel: null, vrMove: null, item: null, touch: null, moving: false, petting: false, itemMoving: false, walk: 0, stride: 0,
            seat: { far: 'sofa1', side: 'left', near: null }[row], // cara duduknya sama dengan di sofa dan di kursi meja
            dir: { far: 'down', side: seat.dir, near: 'up' }[row],
            arms: p.meetingArms ??= {},
          }, t);
          c.restore();
        }
        drawChair(c, seat, false);
      }
    };
    drawRow('far');
    drawTable(c, room.table);
    drawRow('side');
    drawRow('near');

    if (dim < 0.99) {
      c.fillStyle = `rgba(18,10,34,${(1 - dim) * 0.5})`;
      c.fillRect(baseAt.x, baseAt.y, baseAt.w, baseAt.h);
    }
    drawTv(c, room.tv, s.sharing); // setelah redup, supaya layarnya tetap menyala
    if (s.big) return;

    const label = Math.min(2, Math.max(1, 0.9 / cam.scale)); // tetap terbaca di layar kecil
    const left = -cam.x / cam.scale;
    const right = left + size.w / cam.scale;
    const drawName = ([seat, p]) => {
      // Gelembung di dekat TV akan tertutup videonya; selama ada yang berbagi, pesannya muncul sebagai toast
      const bubble = p.bubble && !s.sharing ? { ...p.bubble, lines: null } : null;
      const max = (room.gap - 8) / label - 44;
      const full = `${p.name} (kamu)`;
      const name = p.id === s.selfId && fitName(c, full, max) === full ? full : fitName(c, p.name, max);
      c.font = `700 14px ${FONT}`;
      const half = Math.max(c.measureText(name).width / 2 + 34, bubble ? 103 / label : 0) * label;
      const x = Math.max(left + half, Math.min(right - half, seat.x));
      const up = { far: 120, side: 122, near: 102 }[seat.row];
      drawLabels(c, { ...p, name, bubble }, { x, y: seat.y, label: up }, now, label, null, null);
    };
    // Yang sedang berkirim pesan digambar terakhir, supaya gelembungnya tidak tertutup nama orang lain
    [...seated].sort(([a, p], [b, q]) => Boolean(p.bubble) - Boolean(q.bubble) || a.y - b.y).forEach(drawName);
  }

  return {
    resize,
    render,
    get tall() { return room === TALL; },
    /** Skala terlalu kecil untuk membaca TV, mis. HP yang direbahkan. */
    get tiny() { return room !== TALL && Boolean(rest) && rest.scale < 0.6; },
    tvRect: () => cam && onScreen(room.tv),
    boardRect: () => cam && onScreen(room.board),
  };
}
