// Stick controller (Gamepad API): dibaca sekali tiap frame. Tidak ada kaitannya dengan isi permainan.

const DEAD = 0.25; // analog murah jarang benar-benar diam di tengah
const REPEAT = [380, 170]; // ms: jeda pertama, lalu berulang, saat arah ditahan di menu

/** Nama tombol menurut mereknya; urutannya: bawah, kanan, kiri, atas, bahu kiri, bahu kanan, menu. */
const NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'Menu'],
  ps: ['\u2715', '\u25cb', '\u25a1', '\u25b3', 'L1', 'R1', 'Options'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', '+'],
};
const BUTTONS = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, menu: 9 };
const brandOf = (id) => (/054c|playstation|dualsense|dualshock/i.test(id) ? 'ps' : /057e|nintendo|joy-con/i.test(id) ? 'nintendo' : 'xbox');

export function createPad() {
  let held = null; // tombol yang sedang ditekan, supaya satu tekanan dihitung sekali; null = baru tersambung
  let current = null; // { index, id }
  let heading = null; // arah terakhir di menu
  let nextAt = 0;
  let quiet = 0;
  const settled = new Set(); // stick yang analognya pernah terlihat diam

  const list = () => [...(navigator.getGamepads?.() ?? [])].filter((g) => g?.connected);
  const down = (g, i) => Boolean(g.buttons[i]?.pressed);
  const arrows = (g) => ({
    x: (down(g, 15) ? 1 : 0) - (down(g, 14) ? 1 : 0),
    y: (down(g, 13) ? 1 : 0) - (down(g, 12) ? 1 : 0),
  });
  function vector(g) {
    const d = arrows(g);
    if (d.x || d.y) return { x: d.x / Math.hypot(d.x, d.y), y: d.y / Math.hypot(d.x, d.y) };
    const [x = 0, y = 0] = g.axes;
    const size = Math.hypot(x, y);
    if (size < DEAD) settled.add(g.index);
    // Sebagian perangkat bukan stick melaporkan sumbu yang mentok terus: abaikan sampai pernah diam
    if (size < DEAD || !settled.has(g.index)) return { x: 0, y: 0 };
    const k = Math.min(1, (size - DEAD) / (0.9 - DEAD)) / size; // mulai pelan dari tepi zona diam
    return { x: x * k, y: y * k };
  }
  /** Analog kanan, untuk memutar kamera. */
  function second(g) {
    const [x = 0, y = 0] = g.axes.slice(2, 4);
    const size = Math.hypot(x, y);
    if (size < DEAD) settled.add(`${g.index}r`);
    if (size < DEAD || !settled.has(`${g.index}r`)) return { x: 0, y: 0 };
    const k = Math.min(1, (size - DEAD) / (0.9 - DEAD)) / size;
    return { x: x * k, y: y * k };
  }
  const busy = (g) => {
    const { x, y } = vector(g);
    return g.buttons.some((b) => b.pressed) || Math.hypot(x, y) > 0.3;
  };

  return {
    /** Keadaan frame ini, atau null kalau tidak ada stick (atau jendela lain yang sedang dipakai). */
    read(now) {
      const pads = document.hasFocus() ? list() : [];
      // Yang terakhir disentuh yang dipakai, kalau tersambung lebih dari satu
      const g = pads.find((p) => p.index !== current?.index && busy(p) && !pads.some((o) => o.index === current?.index && busy(o)))
        ?? pads.find((p) => p.index === current?.index) ?? pads[0];
      if (!g) {
        held = null;
        heading = null;
        return null;
      }
      if (current?.index !== g.index) held = null;
      current = { index: g.index, id: g.id };
      const move = vector(g);
      const pressed = {};
      const holding = new Set();
      for (const [name, i] of Object.entries(BUTTONS)) {
        if (!down(g, i)) continue;
        holding.add(name);
        if (held && !held.has(name)) pressed[name] = true; // tekanan yang membangunkan stick belum berarti apa-apa
      }
      held = holding;
      // Arah sebagai ketukan, untuk memilih di menu
      const way = Math.hypot(move.x, move.y) < 0.5 ? null : Math.abs(move.x) > Math.abs(move.y) ? (move.x < 0 ? 'left' : 'right') : move.y < 0 ? 'up' : 'down';
      let nudge = null;
      if (way && (way !== heading || now >= nextAt)) {
        nudge = way;
        nextAt = now + (way !== heading ? REPEAT[0] : REPEAT[1]);
      }
      heading = way;
      const cross = arrows(g);
      const look = second(g);
      return { move, look, pressed, nudge, cross: Boolean(cross.x || cross.y), busy: Boolean(way || holding.size || look.x || look.y) };
    },
    get names() {
      const [a, b, x, y, lb, rb, menu] = NAMES[brandOf(current?.id ?? '')];
      return { a, b, x, y, lb, rb, menu };
    },
    /** Getar, kalau stick dan browsernya bisa. `power` 0 sampai 1. */
    rumble(power, ms = 160) {
      const now = performance.now();
      if (now < quiet) return;
      quiet = now + ms;
      const motor = list().find((g) => g.index === current?.index)?.vibrationActuator;
      motor?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: Math.min(1, power * 1.3) })?.catch?.(() => {});
    },
  };
}
