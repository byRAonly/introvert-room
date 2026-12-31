// Atap: berbaring berdua melihat langit. Tiap kenangan jadi bintang, dan bintangnya menyusun rasi milik kalian.
import { MAX_STARS, SHAPES, shapeStart, starPlace } from './us-data.js';

const TAU = Math.PI * 2;
const field = Array.from({ length: 190 }, (_, i) => ({
  x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 997) / 997, r: 0.5 + ((i * 31) % 10) / 9, p: i * 1.7,
}));
const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const dateText = ({ y, m, d }) => `${d} ${months[m - 1]}${y ? ` ${y}` : ''}`;

export function createRoof({ $, socket, send, openDialog, confirmTwice, lookOf, drawAvatar, sound, onToggle }) {
  const canvas = $('roof');
  const c = canvas.getContext('2d');
  let view = null; // { who, count, stars } dari server; `stars` null untuk orang di luar pasangan
  let names = null;
  let page = 0;
  let picked = null; // id bintang yang sedang dibaca
  let writing = false;
  let fall = null; // bintang jatuh: { at, seed }
  let fresh = null; // bintang baru yang sedang naik: { n, at }
  let say = null; // tulisan sementara: { text, until }
  let box = { x: 0, y: 0, s: 1, w: 1, h: 1, ground: 1 };

  const isOpen = () => $('roofDialog').open;

  function layout() {
    const [w, h] = [$('roofDialog').clientWidth, $('roofDialog').clientHeight];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const card = $('roofCard').getBoundingClientRect();
    const beside = card.left > w * 0.45; // HP direbahkan: kartunya di kanan
    const top = $('roofDialog').querySelector('header').getBoundingClientRect().bottom + 6;
    const right = beside ? card.left - 8 : w;
    const man = Math.max(0.9, Math.min(4.6, h / 460)); // besar orangnya
    const ground = beside ? h - 26 * man : card.top + 6;
    const bottom = ground - 92 * man;
    const s = Math.max(60, Math.min(right * 0.86, bottom - top, Math.max(620, h * 0.6)));
    box = { w, h, man, ground, x: right / 2 - s / 2, y: top + Math.max(0, (bottom - top - s) / 2), s, mid: right / 2 };
  }
  const at = ([x, y]) => ({ x: box.x + (x / 100) * box.s, y: box.y + (y / 100) * box.s });

  function placeStars() {
    const { points } = SHAPES[page];
    const start = shapeStart(page);
    [...$('roofStars').children].forEach((b) => {
      const p = at(points[b.dataset.n - start]);
      b.style.left = `${p.x}px`;
      b.style.top = `${p.y}px`;
    });
  }

  function render() {
    if (!view) return;
    const start = shapeStart(page);
    const { name, points } = SHAPES[page];
    const lit = Math.max(0, Math.min(points.length, view.count - start));
    const small = document.createElement('small');
    small.textContent = lit === points.length ? 'rasi lengkap' : `${lit} dari ${points.length} bintang`;
    $('roofTitle').replaceChildren(name, small);
    const focused = document.activeElement?.parentElement === $('roofStars') ? document.activeElement.dataset.id : null;
    $('roofStars').replaceChildren(...(view.stars ?? []).slice(start, start + points.length).map((star, i) => {
      const b = document.createElement('button');
      b.dataset.n = start + i;
      b.dataset.id = star.id;
      b.setAttribute('aria-label', `Bintang ${i + 1}: ${star.text}`);
      b.setAttribute('aria-pressed', star.id === picked);
      b.addEventListener('click', () => {
        picked = picked === star.id ? null : star.id;
        say = null;
        sound('soft');
        render();
      });
      return b;
    }));
    if (focused) $('roofStars').querySelector(`[data-id="${focused}"]`)?.focus();
    const star = view.stars?.find((s) => s.id === picked);
    const info = document.createElement('small');
    if (star) info.textContent = [star.mine ? 'Dari kamu' : `Dari ${names?.other ?? 'pasanganmu'}`, star.date && dateText(star.date)].filter(Boolean).join(', ');
    $('roofText').replaceChildren(...(star ? [star.text, info] : [say?.text ?? idleText()]));
    $('roofDelete').hidden = !star || writing;
    $('roofWrite').hidden = !view.stars || writing || view.count >= MAX_STARS;
    $('roofForm').hidden = !writing;
    $('roofPrev').disabled = page === 0;
    $('roofNext').disabled = page === SHAPES.length - 1;
    layout();
    placeStars();
  }
  function idleText() {
    if (!view.stars) {
      return names ? `Rasi ini milik ${names.both}. Isi bintangnya hanya bisa dibaca oleh mereka.` : 'Pilih pasanganmu dulu lewat tombol Kita. Setelah itu tiap kenangan kalian jadi satu bintang di sini.';
    }
    if (!view.count) return 'Langitnya masih kosong. Tulis kenangan pertama kalian.';
    return `${view.count} kenangan di langit kalian. Pilih bintangnya untuk membaca.`;
  }

  function sky(t) {
    const { w, h } = box;
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [k, f] of [[0, '#0b1030'], [0.45, '#1c2459'], [0.78, '#4a3f7c'], [1, '#7a5a86']]) g.addColorStop(k, f);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // Kabut galaksi melintang
    c.save();
    c.translate(w * 0.5, h * 0.3);
    c.rotate(-0.42);
    const band = c.createLinearGradient(0, -h * 0.16, 0, h * 0.16);
    band.addColorStop(0, 'rgba(150,140,230,0)');
    band.addColorStop(0.5, 'rgba(170,160,240,.13)');
    band.addColorStop(1, 'rgba(150,140,230,0)');
    c.fillStyle = band;
    c.fillRect(-w - h, -h * 0.16, (w + h) * 2, h * 0.32);
    c.restore();
    c.fillStyle = '#dfe6ff';
    for (const { x, y, r, p } of field) {
      c.globalAlpha = 0.25 + 0.3 * (1 + Math.sin(t * 1.2 + p)) * 0.5;
      c.beginPath();
      c.arc(x * w, y * h * 0.86, r, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function starGlow(x, y, r, alpha = 1) {
    const g = c.createRadialGradient(x, y, 0, x, y, r * 4.4);
    g.addColorStop(0, `rgba(255,226,160,${0.75 * alpha})`);
    g.addColorStop(0.3, `rgba(255,205,130,${0.22 * alpha})`);
    g.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = g;
    c.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    c.fillStyle = `rgba(255,248,226,${alpha})`;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - TAU / 4;
      const k = i % 2 ? r * 0.42 : r * 1.35;
      c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    c.fill();
  }
  function constellation(t, now) {
    const { points, lines } = SHAPES[page];
    const start = shapeStart(page);
    const count = view?.count ?? 0;
    const rising = fresh && now - fresh.at < 1700 ? fresh : null;
    const lit = (i) => start + i < count && rising?.n !== start + i;
    const full = points.every((_, i) => lit(i));
    c.lineCap = 'round';
    for (const [a, b] of lines) {
      const [p, q] = [at(points[a]), at(points[b])];
      const on = lit(a) && lit(b);
      c.strokeStyle = on ? `rgba(255,232,190,${full ? 0.75 : 0.5})` : 'rgba(200,210,255,.08)';
      c.lineWidth = on ? (full ? 2.6 : 1.8) : 1.2;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(q.x, q.y);
      c.stroke();
    }
    const r = Math.max(4, box.s / 74);
    points.forEach((point, i) => {
      const p = at(point);
      if (lit(i)) starGlow(p.x, p.y, r * (1 + 0.14 * Math.sin(t * 2 + i * 1.9)));
      else {
        c.fillStyle = 'rgba(210,220,255,.32)';
        c.beginPath();
        c.arc(p.x, p.y, 2.2, 0, TAU);
        c.fill();
      }
    });
    if (rising && starPlace(rising.n).shape === page) { // naik dari selimut ke tempatnya
      const goal = at(points[starPlace(rising.n).point]);
      const f = (now - rising.at) / 1700;
      const e = 1 - (1 - f) ** 3;
      const from = { x: box.mid, y: box.ground - 60 * box.man };
      for (let i = 0; i < 7; i++) {
        const k = Math.max(0, e - i * 0.03);
        starGlow(from.x + (goal.x - from.x) * k + Math.sin(k * Math.PI) * 40, from.y + (goal.y - from.y) * k, r * (1.5 - i * 0.18), 1 - i * 0.14);
      }
    }
  }
  function shooting(now) {
    const f = fall ? (now - fall.at) / 1300 : 1;
    if (f >= 1) return;
    const { w, h } = box;
    const x0 = w * (0.45 + ((fall.seed % 97) / 97) * 0.5);
    const y0 = h * (0.05 + ((fall.seed % 41) / 41) * 0.18);
    const k = Math.min(1, f * 1.25);
    const [x, y] = [x0 - w * 0.42 * k, y0 + h * 0.24 * k];
    const g = c.createLinearGradient(x, y, x + 130, y - 74);
    g.addColorStop(0, `rgba(255,250,230,${(1 - f) * 0.95})`);
    g.addColorStop(1, 'rgba(255,250,230,0)');
    c.strokeStyle = g;
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 130, y - 74);
    c.stroke();
  }

  function people(t) {
    const { w, h, man, ground, mid } = box;
    // Kota jauh, lalu genting
    c.fillStyle = 'rgba(28,24,62,.75)';
    for (let i = 0; i < 26; i++) {
      const bw = w / 22;
      const bh = (26 + ((i * 53) % 46)) * man;
      c.fillRect(i * bw * 0.9, ground - 34 * man - bh, bw, bh);
    }
    c.fillStyle = 'rgba(255,214,140,.55)';
    for (let i = 0; i < 40; i++) c.fillRect(((i * 197) % 1000) / 1000 * w, ground - 40 * man - ((i * 37) % 40) * man, 2.2 * man, 3 * man);
    const top = ground - 46 * man;
    c.fillStyle = '#3a2440';
    c.beginPath();
    c.moveTo(0, top + 20 * man);
    c.lineTo(mid, top);
    c.lineTo(w, top + 20 * man);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.strokeStyle = 'rgba(255,200,190,.1)';
    c.lineWidth = 1.6 * man;
    for (let row = 0; row < 14; row++) {
      const y = top + (24 + row * 19) * man;
      for (let x = (row % 2) * 13 * man - 13 * man; x < w; x += 26 * man) {
        c.beginPath();
        c.arc(x + 13 * man, y, 13 * man, 0.15, Math.PI - 0.15);
        c.stroke();
      }
    }
    // Selimut dengan orang yang berbaring berdekatan
    const list = (view?.who ?? []).map(lookOf).filter(Boolean);
    const gap = 40;
    const wide = Math.max(2, list.length) * gap + 46;
    c.save();
    c.translate(mid, ground);
    c.scale(man, man);
    const fit = Math.min(1, (w * 0.94) / (wide * man));
    c.scale(fit, fit);
    c.fillStyle = '#5d4a8a';
    c.beginPath();
    c.roundRect(-wide / 2, -62, wide, 96, 14);
    c.fill();
    list.forEach((p, i) => {
      const x = (i - (list.length - 1) / 2) * gap;
      const lean = list.length > 1 ? (i < list.length / 2 ? 1 : -1) * 0.09 : 0; // kepalanya saling mendekat
      c.fillStyle = '#efe6f7';
      c.beginPath();
      c.roundRect(x - 21, -64, 42, 26, 10);
      c.fill();
      c.save();
      c.translate(x, 14);
      c.rotate(lean);
      drawAvatar(c, { ...p, seat: null, item: null, touch: null, pet: null, petting: false, itemMoving: false, moving: false, stride: 0, walk: 0, dir: 'down', emote: null, bubble: null, arms: undefined }, t);
      c.restore();
    });
    c.fillStyle = '#7f6ab0';
    c.beginPath();
    c.roundRect(-wide / 2 - 4, -14, wide + 8, 56, 12);
    c.fill();
    c.fillStyle = '#efe6f7';
    c.fillRect(-wide / 2 - 4, -14, wide + 8, 7);
    c.fillStyle = 'rgba(255,255,255,.12)';
    for (let x = -wide / 2 + 12; x < wide / 2; x += 26) c.fillRect(x, -7, 9, 49);
    c.restore();
  }

  function frame(now) {
    if (!isOpen()) return;
    requestAnimationFrame(frame);
    const t = now / 1000;
    layout();
    placeStars();
    if (say && now > say.until) {
      say = null;
      if (!picked) $('roofText').textContent = idleText();
    }
    sky(t);
    shooting(now);
    constellation(t, now);
    people(t);
  }

  function tell(text, ms = 4000) {
    say = { text, until: performance.now() + ms };
    picked = null;
    render();
  }
  function load(next) {
    const before = view;
    view = next;
    if (before && next.count === before.count + 1) {
      fresh = { n: next.count - 1, at: performance.now() };
      page = starPlace(fresh.n).shape;
      sound('good');
      const { shape, point } = starPlace(fresh.n);
      if (point === SHAPES[shape].points.length - 1) say = { text: `Rasi ${SHAPES[shape].name} lengkap!`, until: performance.now() + 7000 };
    }
    if (picked && !next.stars?.some((s) => s.id === picked)) picked = null;
    render();
  }
  function open() {
    send('roof_open', {}, (ok, res) => {
      if (!ok) return;
      const again = isOpen();
      openDialog('roofDialog');
      if (!again) {
        view = null;
        picked = null;
        writing = false;
        page = starPlace(Math.min(MAX_STARS - 1, res.roof.count)).shape;
        requestAnimationFrame(frame);
      }
      load(res.roof);
      onToggle();
    });
  }
  const turn = (step) => {
    page = Math.max(0, Math.min(SHAPES.length - 1, page + step));
    picked = null;
    say = null;
    render();
  };

  $('roofPrev').addEventListener('click', () => turn(-1));
  $('roofNext').addEventListener('click', () => turn(1));
  $('roofWrite').addEventListener('click', () => {
    writing = true;
    picked = null;
    render();
    $('roofNew').focus();
  });
  $('roofCancel').addEventListener('click', () => {
    writing = false;
    render();
  });
  $('roofForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('roofNew').value.trim();
    if (!text) return $('roofNew').focus();
    const [y, m, d] = $('roofDate').value.split('-').map(Number);
    return send('star_add', { text, date: d ? { y, m, d } : null }, (ok) => {
      if (!ok) return;
      $('roofNew').value = $('roofDate').value = '';
      writing = false;
      render();
    });
  });
  confirmTwice($('roofDelete'), 'Yakin? Bintangnya padam', () => send('star_delete', { id: picked }));
  $('roofDialog').addEventListener('close', () => {
    if (socket.connected) socket.emit('roof_close', {});
    onToggle();
  });
  socket.on('roof', (next) => isOpen() && load(next));
  socket.on('roof_fall', (seed) => {
    if (!isOpen()) return;
    fall = { seed, at: performance.now() };
    if (!picked && !writing) tell('Bintang jatuh! Ucapkan harapan kalian.', 5000);
  });

  return {
    open, tell,
    setNames(next) { names = next; },
    resume: () => isOpen() && open(),
  };
}
